import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';
import { MailMessage, MailSender } from './mail-sender.js';

@Injectable()
export class MailService implements MailSender {
  private readonly logger = new Logger(MailService.name);
  private readonly transporter: Transporter | null;
  private readonly from: string;

  constructor(private readonly config: ConfigService) {
    const user = config.get<string>('MAIL_USER')?.trim() || undefined;
    const password = config.get<string>('MAIL_PASSWORD')?.trim() || undefined;
    const host = config.get<string>('MAIL_HOST')?.trim() || 'smtp.gmail.com';
    const configuredPort = Number(config.get('MAIL_PORT'));
    const port =
      Number.isFinite(configuredPort) && configuredPort > 0 ? configuredPort : 587;
    const configuredFrom = config.get<string>('MAIL_FROM')?.trim();

    this.from = configuredFrom || `FlowEdu <${user ?? 'no-reply@flowedu.local'}>`;
    this.transporter =
      user && password
        ? nodemailer.createTransport({
            host,
            port,
            secure: port === 465,
            requireTLS: port !== 465,
            auth: { user, pass: password },
          })
        : null;
  }

  async send(message: MailMessage): Promise<void> {
    if (!this.transporter) {
      this.logger.warn(
        `[mail:dev] To: ${message.to}\nSubject: ${message.subject}\n${message.text}`,
      );
      return;
    }

    await this.transporter.sendMail({ from: this.from, ...message });
  }
}
