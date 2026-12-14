import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, randomBytes, timingSafeEqual } from 'crypto';
import { In, IsNull, Not, Repository } from 'typeorm';
import { UserSession } from '../database/entities/auth.entity.js';
import { User, UserStatus } from '../database/entities/user.entity.js';
import { revokedAccess } from './revoked-access.js';

export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
export const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;
/**
 * Several requests of one browser may refresh with the same token at once; the
 * token that was current a moment ago is still accepted for this long (it then
 * yields only a new access token, not another refresh token).
 */
const ROTATION_GRACE_MS = 60 * 1000;

export type SessionRevokeReason =
  | 'logout'
  | 'logout_all'
  | 'password_changed'
  | 'blocked'
  | 'reuse_detected'
  | 'user_revoked';

export interface ClientMeta {
  userAgent?: string | null;
  ip?: string | null;
}

export interface TokenPair {
  accessToken: string;
  accessExpiresAt: string;
  /** Null when the browser already holds the newest refresh token (grace window). */
  refreshToken: string | null;
  refreshExpiresAt: string;
}

@Injectable()
export class SessionService {
  private readonly logger = new Logger(SessionService.name);

  constructor(
    private readonly jwt: JwtService,
    @InjectRepository(UserSession)
    private readonly sessions: Repository<UserSession>,
  ) {}

  /** Starts a new session (a new refresh-token family) after a successful sign-in. */
  async start(user: User, meta: ClientMeta): Promise<TokenPair> {
    await this.removeStale(user.id);
    const secret = newSecret();
    const session = await this.sessions.save(
      this.sessions.create({
        user,
        tokenHash: hash(secret),
        expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
        userAgent: meta.userAgent?.slice(0, 255) ?? null,
        ip: meta.ip?.slice(0, 64) ?? null,
        lastUsedAt: new Date(),
      }),
    );
    return this.pair(user, session, `${session.id}.${secret}`);
  }

  /**
   * Exchanges a refresh token for a new pair and rotates it. A token that was
   * rotated away earlier (outside the grace window) means it leaked: the whole
   * session is revoked, so both the thief and the owner must sign in again.
   */
  async refresh(refreshToken: string, meta: ClientMeta): Promise<TokenPair> {
    const parsed = parse(refreshToken);
    if (!parsed) throw invalidSession();

    const session = await this.sessions.findOne({
      where: { id: parsed.sessionId },
      relations: { user: true },
    });
    if (!session || session.revokedAt || session.expiresAt.getTime() <= Date.now()) {
      throw invalidSession();
    }
    if (session.user.status !== UserStatus.ACTIVE) {
      await this.revokeIds([session.id], 'blocked');
      throw invalidSession();
    }

    const presented = hash(parsed.secret);
    if (sameHash(presented, session.tokenHash)) {
      const secret = newSecret();
      const now = new Date();
      // Conditional update: of two parallel refreshes only one rotates.
      const result = await this.sessions.update(
        { id: session.id, tokenHash: session.tokenHash, revokedAt: IsNull() },
        {
          tokenHash: hash(secret),
          previousTokenHash: session.tokenHash,
          rotatedAt: now,
          expiresAt: new Date(now.getTime() + REFRESH_TOKEN_TTL_MS),
          lastUsedAt: now,
          ...(meta.userAgent ? { userAgent: meta.userAgent.slice(0, 255) } : {}),
          ...(meta.ip ? { ip: meta.ip.slice(0, 64) } : {}),
        },
      );
      if (result.affected === 1) {
        const updated = { ...session, expiresAt: new Date(now.getTime() + REFRESH_TOKEN_TTL_MS) };
        return this.pair(session.user, updated, `${session.id}.${secret}`);
      }
      // Lost the race: the other request rotated it a moment ago.
      return this.refreshInGrace(session.id, presented);
    }

    if (
      session.previousTokenHash &&
      sameHash(presented, session.previousTokenHash) &&
      session.rotatedAt &&
      Date.now() - session.rotatedAt.getTime() <= ROTATION_GRACE_MS
    ) {
      return this.pair(session.user, session, null);
    }

    this.logger.warn(`Refresh token reuse detected; session ${session.id} of user ${session.user.id} revoked`);
    await this.revokeIds([session.id], 'reuse_detected');
    throw invalidSession();
  }

  /** Signs out the session of this refresh token. Unknown or foreign tokens are ignored. */
  async logout(refreshToken: string | undefined) {
    const parsed = refreshToken ? parse(refreshToken) : null;
    if (!parsed) return;
    const session = await this.sessions.findOne({ where: { id: parsed.sessionId, revokedAt: IsNull() } });
    if (!session) return;
    const presented = hash(parsed.secret);
    const owns =
      sameHash(presented, session.tokenHash) ||
      (session.previousTokenHash ? sameHash(presented, session.previousTokenHash) : false);
    if (owns) await this.revokeIds([session.id], 'logout');
  }

  /** Active sessions of a user, newest first, for the "Signed-in devices" list. */
  async list(userId: string, currentSessionId?: string) {
    const items = await this.sessions.find({
      where: { user: { id: userId }, revokedAt: IsNull() },
      order: { lastUsedAt: 'DESC' },
    });
    return items
      .filter((item) => item.expiresAt.getTime() > Date.now())
      .map((item) => ({
        id: item.id,
        userAgent: item.userAgent ?? null,
        ip: item.ip ?? null,
        createdAt: item.createdAt,
        lastUsedAt: item.lastUsedAt,
        expiresAt: item.expiresAt,
        current: item.id === currentSessionId,
      }));
  }

  async revokeOne(userId: string, sessionId: string) {
    const session = await this.sessions.findOne({
      where: { id: sessionId, user: { id: userId }, revokedAt: IsNull() },
    });
    if (session) await this.revokeIds([session.id], 'user_revoked');
  }

  /** Revokes every session of the user, optionally keeping one (the one asking). */
  async revokeAll(userId: string, reason: SessionRevokeReason, keepSessionId?: string) {
    const active = await this.sessions.find({
      select: { id: true },
      where: {
        user: { id: userId },
        revokedAt: IsNull(),
        ...(keepSessionId ? { id: Not(keepSessionId) } : {}),
      },
    });
    await this.revokeIds(
      active.map((item) => item.id),
      reason,
    );
    return active.length;
  }

  private async refreshInGrace(sessionId: string, presented: string): Promise<TokenPair> {
    const session = await this.sessions.findOne({ where: { id: sessionId }, relations: { user: true } });
    if (
      session &&
      !session.revokedAt &&
      session.previousTokenHash &&
      sameHash(presented, session.previousTokenHash)
    ) {
      return this.pair(session.user, session, null);
    }
    throw invalidSession();
  }

  private async revokeIds(ids: string[], reason: SessionRevokeReason) {
    if (!ids.length) return;
    await this.sessions.update(
      { id: In(ids), revokedAt: IsNull() },
      { revokedAt: new Date(), revokedReason: reason },
    );
    revokedAccess.revokeSessions(ids);
  }

  /** Keeps the table small: expired sessions and ones revoked over 30 days ago. */
  private async removeStale(userId: string) {
    await this.sessions
      .createQueryBuilder()
      .delete()
      .where('"userId" = :userId', { userId })
      .andWhere('("expiresAt" < now() OR "revokedAt" < :monthAgo)', {
        monthAgo: new Date(Date.now() - REFRESH_TOKEN_TTL_MS),
      })
      .execute();
  }

  private async pair(user: User, session: UserSession, refreshToken: string | null): Promise<TokenPair> {
    const accessToken = await this.jwt.signAsync(
      { sub: user.id, email: user.email, role: user.role, sid: session.id },
      { expiresIn: ACCESS_TOKEN_TTL_SECONDS },
    );
    return {
      accessToken,
      accessExpiresAt: new Date(Date.now() + ACCESS_TOKEN_TTL_SECONDS * 1000).toISOString(),
      refreshToken,
      refreshExpiresAt: session.expiresAt.toISOString(),
    };
  }
}

function newSecret() {
  return randomBytes(32).toString('base64url');
}

function hash(value: string) {
  return createHash('sha256').update(value).digest('hex');
}

function sameHash(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function parse(token: string) {
  const dot = token.indexOf('.');
  if (dot < 0) return null;
  const sessionId = token.slice(0, dot);
  const secret = token.slice(dot + 1);
  if (!UUID.test(sessionId) || secret.length < 20 || secret.length > 100) return null;
  return { sessionId, secret };
}

function invalidSession() {
  return new UnauthorizedException({
    statusCode: 401,
    code: 'SESSION_EXPIRED',
    message: 'Your session has ended. Please sign in again.',
  });
}
