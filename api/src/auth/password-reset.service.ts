import { BadRequestException, HttpException, Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { randomBytes } from 'crypto';
import { IsNull, Repository } from 'typeorm';
import { PasswordResetToken } from '../database/entities/password-reset.entity.js';
import { UserStatus } from '../database/entities/user.entity.js';
import { MAIL_SENDER, MailSender } from '../mail/mail-sender.js';
import { renderMail } from '../mail/mail-template.js';
import { UsersService } from '../users/users.service.js';
import { ForgotPasswordDto } from './dto/forgot-password.dto.js';
import { ResetPasswordDto } from './dto/reset-password.dto.js';
import { ActivationService } from './activation.service.js';
import { PasswordService } from './password.service.js';
import { revokedAccess } from './revoked-access.js';
import { SessionService } from './session.service.js';

const RESET_TTL_MS = 60 * 60 * 1000;

@Injectable()
export class PasswordResetService {
  constructor(
    private readonly users: UsersService,
    private readonly passwords: PasswordService,
    private readonly config: ConfigService,
    private readonly sessions: SessionService,
    private readonly activation: ActivationService,
    @Inject(MAIL_SENDER) private readonly mail: MailSender,
    @InjectRepository(PasswordResetToken)
    private readonly tokens: Repository<PasswordResetToken>,
  ) {}

  async requestReset(dto: ForgotPasswordDto) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.users.findByEmail(email);

    const generic = { message: 'If the email exists, a reset link has been sent.' };
    if (!user || user.status === UserStatus.BLOCKED) return generic;

    // A student who never activated has no password to reset: send the activation link again.
    if (user.status === UserStatus.PENDING_ACTIVATION) {
      await this.activation.issue(user, 'resend').catch((error: unknown) => {
        if (!(error instanceof HttpException && error.getStatus() === 429)) throw error;
      });
      return generic;
    }

    await this.tokens.update(
      { user: { id: user.id }, usedAt: IsNull() },
      { usedAt: new Date() },
    );

    const token = randomBytes(32).toString('hex');
    await this.tokens.save(
      this.tokens.create({
        user,
        tokenHash: this.passwords.tokenHash(token),
        expiresAt: new Date(Date.now() + RESET_TTL_MS),
      }),
    );

    const origin = this.config.get<string>('WEB_ORIGIN') ?? 'http://localhost:3000';
    const resetUrl = `${origin}/reset-password?token=${token}`;

    await this.mail.send({
      to: email,
      subject: 'Choose a new FlowEdu password',
      ...renderMail({
        title: 'Reset your password',
        greeting: 'Hello,',
        paragraphs: ['We received a request to reset your FlowEdu password.'],
        button: { label: 'Choose a new password', url: resetUrl },
        footer: [
          'This link works for one hour and can be used once.',
          'If you did not request this, you can ignore this email.',
        ],
      }),
    });

    return generic;
  }

  async resetPassword(dto: ResetPasswordDto) {
    const tokenHash = this.passwords.tokenHash(dto.token);
    const record = await this.tokens.findOne({
      where: { tokenHash },
      relations: { user: true },
    });

    if (
      !record ||
      record.usedAt ||
      record.expiresAt.getTime() < Date.now() ||
      record.user.status !== UserStatus.ACTIVE
    ) {
      throw new BadRequestException('This reset link is invalid or expired');
    }

    const user = record.user;
    user.passwordHash = await this.passwords.hash(dto.password);
    await this.users.update(user);

    record.usedAt = new Date();
    await this.tokens.save(record);

    // Whoever knew the old password is signed out everywhere.
    await this.sessions.revokeAll(user.id, 'password_changed');
    revokedAccess.revokeUser(user.id);

    // Only a notice: the password is already changed, so a mail error must not fail the request.
    await this.mail
      .send({
        to: user.email,
        subject: 'Your FlowEdu password was changed',
        ...renderMail({
          title: 'Your password was changed',
          greeting: 'Hello,',
          paragraphs: ['Your FlowEdu password has been changed successfully.'],
          footer: ['If you did not do this, contact your teacher or support.'],
        }),
      })
      .catch(() => undefined);

    return { message: 'Password updated.' };
  }
}
