import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';
import { MailMessage, MailSender } from './mail-sender.js';

type MailDriver = 'brevo' | 'smtp' | 'log';

/**
 * Sends email through one of:
 *  - "brevo": Brevo's HTTP API (port 443). Free plan: 300 emails a day. Use it on Render:
 *    free Render services block outbound SMTP ports 25, 465 and 587.
 *  - "smtp": any SMTP server, e.g. Gmail with an app password (local development).
 *  - "log": no credentials; the email is only written to the API log.
 * MAIL_DRIVER picks one; by default Brevo when BREVO_API_KEY is set, else SMTP when
 * MAIL_USER and MAIL_PASSWORD are set, else the log.
 */
@Injectable()
export class MailService implements MailSender {
  private readonly logger = new Logger(MailService.name);
  private readonly driver: MailDriver;
  private readonly transporter: Transporter | null = null;
  private readonly brevoKey: string;
  private readonly sender: { name: string; email: string };

  constructor(private readonly config: ConfigService) {
    const user = this.get('MAIL_USER');
    const password = this.get('MAIL_PASSWORD');
    this.brevoKey = this.get('BREVO_API_KEY') ?? '';

    const wanted = (this.get('MAIL_DRIVER') ?? '').toLowerCase();
    this.driver =
      wanted === 'brevo' || wanted === 'smtp' || wanted === 'log'
        ? wanted
        : this.brevoKey
          ? 'brevo'
          : user && password
            ? 'smtp'
            : 'log';

    this.sender = parseAddress(this.get('MAIL_FROM'), user);

    if (this.driver === 'smtp' && user && password) {
      const configuredPort = Number(config.get('MAIL_PORT'));
      const port = Number.isFinite(configuredPort) && configuredPort > 0 ? configuredPort : 587;
      this.transporter = nodemailer.createTransport({
        host: this.get('MAIL_HOST') || 'smtp.gmail.com',
        port,
        secure: port === 465,
        requireTLS: port !== 465,
        auth: { user, pass: password },
        connectionTimeout: 15_000,
        greetingTimeout: 15_000,
      });
    }
    if (this.driver === 'brevo' && !this.brevoKey) {
      this.logger.error('MAIL_DRIVER=brevo but BREVO_API_KEY is empty: emails will fail.');
    }
    this.logger.log(`Mail driver: ${this.driver}${this.driver === 'log' ? ' (emails are only logged)' : `, from ${this.sender.email}`}`);
  }

  private get(name: string) {
    const value = this.config.get<string>(name);
    return value === undefined || value === null ? undefined : String(value).trim() || undefined;
  }

  async send(message: MailMessage): Promise<void> {
    if (this.driver === 'brevo') return this.sendBrevo(message);
    if (this.driver === 'smtp' && this.transporter) {
      try {
        await this.transporter.sendMail({ from: `${this.sender.name} <${this.sender.email}>`, ...message });
      } catch (error) {
        this.logger.error(`SMTP send to ${message.to} failed: ${(error as Error).message}`);
        throw new ServiceUnavailableException('The email could not be sent. Try again later.');
      }
      return;
    }
    this.logger.warn(`[mail:log] To: ${message.to}\nSubject: ${message.subject}\n${message.text}`);
  }

  private async sendBrevo(message: MailMessage) {
    let response: globalThis.Response;
    try {
      response = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'api-key': this.brevoKey,
          'content-type': 'application/json',
          accept: 'application/json',
        },
        body: JSON.stringify({
          sender: this.sender,
          to: [{ email: message.to }],
          subject: message.subject,
          textContent: message.text,
          ...(message.html ? { htmlContent: message.html } : {}),
        }),
        signal: AbortSignal.timeout(20_000),
      });
    } catch (error) {
      this.logger.error(`Brevo is not reachable: ${(error as Error).message}`);
      throw new ServiceUnavailableException('The email service is not reachable. Try again later.');
    }
    if (!response.ok) {
      const body = (await response.json().catch(() => ({}))) as { code?: string; message?: string };
      // Typical causes: wrong API key, or MAIL_FROM is not a verified sender in Brevo.
      this.logger.error(`Brevo rejected the email to ${message.to} (HTTP ${response.status}): ${body.code ?? ''} ${body.message ?? ''}`);
      throw new ServiceUnavailableException('The email could not be sent. Try again later.');
    }
  }
}

/** "FlowEdu <x@y.z>" or "x@y.z" → { name, email }. */
function parseAddress(value: string | undefined, fallbackEmail: string | undefined) {
  const match = /^\s*(.*?)\s*<([^>]+)>\s*$/.exec(value ?? '');
  if (match) return { name: match[1].replace(/^"|"$/g, '') || 'FlowEdu', email: match[2].trim() };
  if (value && value.includes('@')) return { name: 'FlowEdu', email: value };
  return { name: 'FlowEdu', email: fallbackEmail ?? 'no-reply@flowedu.local' };
}
