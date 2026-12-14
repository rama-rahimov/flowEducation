import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomBytes } from 'crypto';
import { DataSource, EntityManager, IsNull, MoreThan } from 'typeorm';
import { ActivationToken } from '../database/entities/auth.entity.js';
import { User, UserRole, UserStatus } from '../database/entities/user.entity.js';
import { MAIL_SENDER, MailSender } from '../mail/mail-sender.js';
import { renderMail } from '../mail/mail-template.js';
import { PasswordService } from './password.service.js';
import { formatWait } from './rate-limit.guard.js';

export const ACTIVATION_TTL_MS = 24 * 60 * 60 * 1000;
/** One activation email per account per minute… */
const RESEND_INTERVAL_MS = 60 * 1000;
/** …and at most this many per account per day. */
const DAILY_LIMIT = 10;

export type ActivationMailKind = 'invitation' | 'resend';

export interface ActivationMailContext {
  /** Who invited the student, for the email text. */
  teacherName?: string;
}

@Injectable()
export class ActivationService {
  private readonly logger = new Logger(ActivationService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly passwords: PasswordService,
    private readonly config: ConfigService,
    @Inject(MAIL_SENDER) private readonly mail: MailSender,
  ) {}

  /**
   * Revokes the user's older links, creates a new 24-hour link and emails it.
   * Runs inside the caller's transaction (or its own): if the email cannot be
   * sent nothing is saved, so the previous link stays valid.
   * Throws 429 when an email for this account was sent less than a minute ago.
   */
  async issue(
    user: User,
    kind: ActivationMailKind,
    context: ActivationMailContext = {},
    manager?: EntityManager,
  ) {
    const run = async (tx: EntityManager) => {
      // Lock the account row so two parallel requests cannot both pass the limit.
      await tx.findOne(User, { where: { id: user.id }, lock: { mode: 'pessimistic_write' } });
      await this.assertCanSend(tx, user.id);

      const now = new Date();
      await revokeOpenLinks(tx, user.id, now);

      const token = randomBytes(32).toString('base64url');
      const expiresAt = new Date(now.getTime() + ACTIVATION_TTL_MS);
      await tx.save(
        tx.create(ActivationToken, {
          user: { id: user.id } as User,
          tokenHash: this.passwords.tokenHash(token),
          expiresAt,
        }),
      );

      await this.mail.send({
        to: user.email,
        subject:
          kind === 'invitation'
            ? `${context.teacherName ?? 'Your teacher'} invited you to FlowEdu`
            : 'Your new FlowEdu activation link',
        ...this.activationMail(user, token, kind, context),
      });
      return { expiresAt };
    };

    return manager ? run(manager) : this.dataSource.transaction(run);
  }

  /** What the activation page shows before the student types a password. */
  async check(token: string) {
    const record = await this.find(token);
    this.assertUsable(record);
    return {
      email: record!.user.email,
      name: record!.user.displayName ?? null,
      expiresAt: record!.expiresAt,
    };
  }

  /** Sets the student's own password and activates the account. Does not sign in. */
  async activate(token: string, password: string) {
    const tokenHash = this.passwords.tokenHash(token);
    const passwordHash = await this.passwords.hash(password);

    return this.dataSource.transaction(async (tx) => {
      const record = await tx.findOne(ActivationToken, {
        where: { tokenHash },
        relations: { user: true },
      });
      this.assertUsable(record);

      const now = new Date();
      // Conditional update: the same link clicked twice at once activates only once.
      const claimed = await tx.update(
        ActivationToken,
        { id: record!.id, usedAt: IsNull(), revokedAt: IsNull(), expiresAt: MoreThan(now) },
        { usedAt: now },
      );
      if (claimed.affected !== 1) throw invalidLink();

      const activated = await tx.update(
        User,
        { id: record!.user.id, status: UserStatus.PENDING_ACTIVATION },
        { passwordHash, status: UserStatus.ACTIVE, activatedAt: now },
      );
      if (activated.affected !== 1) throw alreadyActive();
      // Any other unused link of this account is useless now.
      await revokeOpenLinks(tx, record!.user.id, now);
      return { email: record!.user.email };
    });
  }

  /**
   * "Send me a new link" from the activation page (with the old, maybe expired,
   * token) or from the sign-in page (with an email). The email form always gives
   * the same answer, so it does not tell whether an address is registered.
   */
  async resendPublic(input: { token?: string; email?: string }) {
    if (input.token) {
      const record = await this.find(input.token);
      if (!record) throw invalidLink();
      if (record.user.status === UserStatus.ACTIVE) throw alreadyActive();
      if (record.user.status !== UserStatus.PENDING_ACTIVATION) throw invalidLink();
      const { expiresAt } = await this.issue(record.user, 'resend');
      return { message: `We sent a new activation link to ${maskEmail(record.user.email)}.`, expiresAt };
    }

    const generic = {
      message: 'If this email belongs to an account waiting for activation, we sent a new link to it.',
    };
    const email = input.email?.trim().toLowerCase();
    if (!email) throw new BadRequestException('Enter your email.');

    const user = await this.dataSource.getRepository(User).findOne({ where: { email } });
    if (!user || user.role !== UserRole.STUDENT || user.status !== UserStatus.PENDING_ACTIVATION) {
      return generic;
    }
    try {
      await this.issue(user, 'resend');
    } catch (error) {
      // A per-account limit would reveal that the account exists: answer the same way.
      if (error instanceof HttpException && error.getStatus() === HttpStatus.TOO_MANY_REQUESTS) {
        return generic;
      }
      throw error;
    }
    return generic;
  }

  private async assertCanSend(tx: EntityManager, userId: string) {
    const repo = tx.getRepository(ActivationToken);
    const latest = await repo.findOne({
      where: { user: { id: userId } },
      order: { createdAt: 'DESC' },
    });
    if (latest) {
      const wait = RESEND_INTERVAL_MS - (Date.now() - latest.createdAt.getTime());
      if (wait > 0) {
        const seconds = Math.ceil(wait / 1000);
        throw new HttpException(
          {
            statusCode: HttpStatus.TOO_MANY_REQUESTS,
            code: 'RESEND_TOO_SOON',
            retryAfter: seconds,
            message: `An activation email was sent less than a minute ago. Try again in ${formatWait(seconds)}.`,
          },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }

    const today = await repo.count({
      where: {
        user: { id: userId },
        createdAt: MoreThan(new Date(Date.now() - 24 * 60 * 60 * 1000)),
      },
    });
    if (today >= DAILY_LIMIT) {
      this.logger.warn(`Daily activation email limit reached for user ${userId}`);
      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          code: 'RESEND_DAILY_LIMIT',
          message: 'Too many activation emails were sent to this address today. Try again tomorrow.',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  private find(token: string) {
    if (!token || token.length > 200) return Promise.resolve(null);
    return this.dataSource.getRepository(ActivationToken).findOne({
      where: { tokenHash: this.passwords.tokenHash(token) },
      relations: { user: true },
    });
  }

  private assertUsable(record: ActivationToken | null) {
    if (!record) throw invalidLink();
    if (record.user.status === UserStatus.ACTIVE) throw alreadyActive();
    if (record.user.status !== UserStatus.PENDING_ACTIVATION) throw invalidLink();
    if (record.usedAt || record.revokedAt) {
      throw new BadRequestException({
        statusCode: 400,
        code: 'ACTIVATION_LINK_REPLACED',
        message: 'This link was replaced by a newer one. Use the latest email or request a new link.',
      });
    }
    if (record.expiresAt.getTime() <= Date.now()) {
      throw new BadRequestException({
        statusCode: 400,
        code: 'ACTIVATION_LINK_EXPIRED',
        message: 'This activation link has expired. Request a new one below.',
      });
    }
  }

  private activationMail(user: User, token: string, kind: ActivationMailKind, context: ActivationMailContext) {
    const origin = (this.config.get<string>('WEB_ORIGIN') ?? 'http://localhost:3000').replace(/\/+$/, '');
    const name = user.displayName?.trim();
    const intro =
      kind === 'invitation'
        ? `${context.teacherName ?? 'Your teacher'} invited you to FlowEdu, where you will find your lessons, words, homework and schedule.`
        : 'Here is a new link to activate your FlowEdu student account. Earlier links no longer work.';
    return renderMail({
      title: kind === 'invitation' ? 'Activate your student account' : 'Your new activation link',
      greeting: name ? `Hello ${name},` : 'Hello,',
      paragraphs: [intro, 'Open the link below and choose your own password to finish setting up the account.'],
      details: [{ label: 'Your email for signing in', value: user.email }],
      button: { label: 'Activate my account', url: `${origin}/activate?token=${token}` },
      footer: [
        'The link works for 24 hours and only once. If it expires, open it anyway and request a new one.',
        'If you did not expect this email, you can ignore it.',
      ],
    });
  }
}

function revokeOpenLinks(tx: EntityManager, userId: string, now: Date) {
  return tx
    .createQueryBuilder()
    .update(ActivationToken)
    .set({ revokedAt: now })
    .where('"userId" = :userId AND "usedAt" IS NULL AND "revokedAt" IS NULL', { userId })
    .execute();
}

function invalidLink() {
  return new BadRequestException({
    statusCode: 400,
    code: 'ACTIVATION_LINK_INVALID',
    message: 'This activation link is not valid. Check that you copied the whole link.',
  });
}

function alreadyActive() {
  return new ConflictException({
    statusCode: 409,
    code: 'ALREADY_ACTIVE',
    message: 'This account is already active. Sign in with your email and password.',
  });
}

function maskEmail(email: string) {
  const [local, domain] = email.split('@');
  if (!domain) return email;
  return `${local.slice(0, 2)}${'*'.repeat(Math.max(1, local.length - 2))}@${domain}`;
}
