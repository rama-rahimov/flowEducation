import {
  BadRequestException,
  Controller,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User, UserRole, UserStatus } from '../database/entities/user.entity.js';
import { JwtAuthGuard, RequestWithUser } from './jwt-auth.guard.js';
import { revokedAccess } from './revoked-access.js';
import { Roles } from './roles.decorator.js';
import { RolesGuard } from './roles.guard.js';
import { SessionService } from './session.service.js';

@Controller('admin/users')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
export class AdminUsersController {
  constructor(
    private readonly sessions: SessionService,
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  /**
   * Student account numbers for the admin dashboard. Only accounts count:
   * an invitation always creates the account, so there are no "invitation only" rows.
   */
  @Get('student-stats')
  async studentStats() {
    const row = await this.users
      .createQueryBuilder('u')
      .select('COUNT(*)', 'total')
      .addSelect(`COUNT(*) FILTER (WHERE u.status = :active)`, 'active')
      .addSelect(`COUNT(*) FILTER (WHERE u.status = :active AND u."firstLoginAt" IS NULL)`, 'neverLoggedIn')
      .addSelect(`COUNT(*) FILTER (WHERE u.status = :pending)`, 'pendingActivation')
      .addSelect(
        `COUNT(*) FILTER (WHERE u.status = :pending AND EXISTS (
          SELECT 1 FROM activation_tokens t
          WHERE t."userId" = u.id AND t."usedAt" IS NULL AND t."revokedAt" IS NULL AND t."expiresAt" > now()
        ))`,
        'invitationsPending',
      )
      .addSelect(`COUNT(*) FILTER (WHERE u.status = :blocked)`, 'blocked')
      .where('u.role = :role', { role: UserRole.STUDENT })
      .setParameters({
        active: UserStatus.ACTIVE,
        pending: UserStatus.PENDING_ACTIVATION,
        blocked: UserStatus.BLOCKED,
      })
      .getRawOne<Record<string, string>>();

    const count = (key: string) => Number(row?.[key] ?? 0);
    return {
      totalStudents: count('total'),
      activeStudents: count('active'),
      neverLoggedIn: count('neverLoggedIn'),
      pendingActivation: count('pendingActivation'),
      /** Pending accounts whose activation link is still valid (not expired). */
      invitationsPending: count('invitationsPending'),
      blocked: count('blocked'),
    };
  }

  /** Blocks sign-in and ends every session of the user at once. */
  @Post(':id/block')
  @HttpCode(200)
  async block(@Req() request: RequestWithUser, @Param('id', ParseUUIDPipe) id: string) {
    if (id === request.user!.sub) throw new BadRequestException('You cannot block yourself.');
    const user = await this.users.findOne({ where: { id } });
    if (!user) throw new NotFoundException('User not found');
    if (user.status !== UserStatus.BLOCKED) {
      await this.users.update({ id }, { status: UserStatus.BLOCKED });
    }
    const revoked = await this.sessions.revokeAll(id, 'blocked');
    revokedAccess.revokeUser(id);
    return { id, status: UserStatus.BLOCKED, revokedSessions: revoked };
  }

  /** Unblocks: an account that was never activated goes back to waiting for activation. */
  @Post(':id/unblock')
  @HttpCode(200)
  async unblock(@Param('id', ParseUUIDPipe) id: string) {
    const user = await this.users.findOne({ where: { id } });
    if (!user) throw new NotFoundException('User not found');
    const status = user.passwordHash ? UserStatus.ACTIVE : UserStatus.PENDING_ACTIVATION;
    if (user.status === UserStatus.BLOCKED) await this.users.update({ id }, { status });
    return { id, status: user.status === UserStatus.BLOCKED ? status : user.status };
  }
}
