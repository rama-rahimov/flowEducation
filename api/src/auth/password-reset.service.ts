import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { randomBytes } from 'crypto';
import { IsNull, Repository } from 'typeorm';
import { PasswordResetToken } from '../database/entities/password-reset.entity.js';
import { MAIL_SENDER, MailSender } from '../mail/mail-sender.js';
import { renderMail } from '../mail/mail-template.js';
import { UsersService } from '../users/users.service.js';
import { ForgotPasswordDto } from './dto/forgot-password.dto.js';
import { ResetPasswordDto } from './dto/reset-password.dto.js';
import { PasswordService } from './password.service.js';

const RESET_TTL_MS = 60 * 60 * 1000;

@Injectable()
export class PasswordResetService {
  constructor(
    private readonly users: UsersService,
    private readonly passwords: PasswordService,
    private readonly config: ConfigService,
    @Inject(MAIL_SENDER) private readonly mail: MailSender,
    @InjectRepository(PasswordResetToken)
    private readonly tokens: Repository<PasswordResetToken>,
  ) {}

  async requestReset(dto: ForgotPasswordDto) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.users.findByEmail(email);

    if (!user) return { message: 'If the email exists, a reset link has been sent.' };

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

    return { message: 'If the email exists, a reset link has been sent.' };
  }

  async resetPassword(dto: ResetPasswordDto) {
    const tokenHash = this.passwords.tokenHash(dto.token);
    const record = await this.tokens.findOne({
      where: { tokenHash },
      relations: { user: true },
    });

    if (!record || record.usedAt || record.expiresAt.getTime() < Date.now()) {
      throw new BadRequestException('This reset link is invalid or expired');
    }

    const user = record.user;
    user.passwordHash = await this.passwords.hash(dto.password);
    await this.users.update(user);

    record.usedAt = new Date();
    await this.tokens.save(record);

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
