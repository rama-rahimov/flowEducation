import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';
import { MailMessage, MailSender } from './mail-sender.js';

type MailDriver = 'brevo' | 'mailjet' | 'smtp' | 'log';

/**
 * Sends email through one of:
 *  - "brevo": Brevo's HTTP API (port 443). Free plan: 300 emails a day. Use it on Render:
 *    free Render services block outbound SMTP ports 25, 465 and 587.
 *  - "mailjet": Mailjet's Send API v3.1 (port 443). Free plan: 6000 emails a month.
 *  - "smtp": any SMTP server, e.g. Gmail with an app password (local development).
 *  - "log": no credentials; the email is only written to the API log.
 * MAIL_DRIVER picks one; by default Brevo when BREVO_API_KEY is set, else Mailjet when
 * MAILJET_API_KEY and MAILJET_SECRET_KEY are set, else SMTP when MAIL_USER and
 * MAIL_PASSWORD are set, else the log. The sender (MAIL_FROM) must be verified in Brevo/Mailjet.
 */
@Injectable()
export class MailService implements MailSender {
  private readonly logger = new Logger(MailService.name);
  private readonly driver: MailDriver;
  private readonly transporter: Transporter | null = null;
  private readonly brevoKey: string;
  private readonly mailjet: { apiKey: string; secretKey: string };
  private readonly sender: { name: string; email: string };

  constructor(private readonly config: ConfigService) {
    const user = this.get('MAIL_USER');
    const password = this.get('MAIL_PASSWORD');
    this.brevoKey = this.get('BREVO_API_KEY') ?? '';
    this.mailjet = {
      apiKey: this.get('MAILJET_API_KEY') ?? '',
      secretKey: this.get('MAILJET_SECRET_KEY') ?? '',
    };

    const wanted = (this.get('MAIL_DRIVER') ?? '').toLowerCase();
    this.driver =
      wanted === 'brevo' || wanted === 'mailjet' || wanted === 'smtp' || wanted === 'log'
        ? wanted
        : this.brevoKey
          ? 'brevo'
          : this.mailjet.apiKey && this.mailjet.secretKey
            ? 'mailjet'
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
    if (this.driver === 'mailjet' && !(this.mailjet.apiKey && this.mailjet.secretKey)) {
      this.logger.error('MAIL_DRIVER=mailjet but MAILJET_API_KEY or MAILJET_SECRET_KEY is empty: emails will fail.');
    }
    this.logger.log(`Mail driver: ${this.driver}${this.driver === 'log' ? ' (emails are only logged)' : `, from ${this.sender.email}`}`);
  }

  private get(name: string) {
    const value = this.config.get<string>(name);
    return value === undefined || value === null ? undefined : String(value).trim() || undefined;
  }

  async send(message: MailMessage): Promise<void> {
    if (this.driver === 'brevo') return this.sendBrevo(message);
    if (this.driver === 'mailjet') return this.sendMailjet(message);
    if (this.driver === 'smtp' && this.transporter) {
      try {
        await this.transporter.sendMail({ from: `${this.sender.name} <${this.sender.email}>`, ...message });
      } catch (error) {
        this.logger.error(`SMTP send to ${message.to} failed: ${(error as Error).message}`);
        throw new ServiceUnavailableException('The email could not be sent. Try again later.');
      }
      return;
    }
    // Local development needs the links from the log; in production one-time tokens are hidden.
    const text =
      process.env.NODE_ENV === 'production'
        ? message.text.replace(/([?&]token=)[^\s&]+/g, '$1[hidden]')
        : message.text;
    this.logger.warn(`[mail:log] To: ${message.to}\nSubject: ${message.subject}\n${text}`);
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

  private async sendMailjet(message: MailMessage) {
    const auth = Buffer.from(`${this.mailjet.apiKey}:${this.mailjet.secretKey}`).toString('base64');
    let response: globalThis.Response;
    try {
      response = await fetch('https://api.mailjet.com/v3.1/send', {
        method: 'POST',
        headers: {
          authorization: `Basic ${auth}`,
          'content-type': 'application/json',
          accept: 'application/json',
        },
        body: JSON.stringify({
          Messages: [
            {
              From: { Email: this.sender.email, Name: this.sender.name },
              To: [{ Email: message.to }],
              Subject: message.subject,
              TextPart: message.text,
              ...(message.html ? { HTMLPart: message.html } : {}),
            },
          ],
        }),
        signal: AbortSignal.timeout(20_000),
      });
    } catch (error) {
      this.logger.error(`Mailjet is not reachable: ${(error as Error).message}`);
      throw new ServiceUnavailableException('The email service is not reachable. Try again later.');
    }
    const body = (await response.json().catch(() => ({}))) as {
      ErrorMessage?: string;
      Messages?: { Status?: string; Errors?: { ErrorMessage?: string; ErrorRelatedTo?: string[] }[] }[];
    };
    const result = body.Messages?.[0];
    if (!response.ok || (result && result.Status !== 'success')) {
      // Typical causes: wrong key pair, or MAIL_FROM is not a validated sender in Mailjet.
      const details =
        result?.Errors?.map((item) => `${item.ErrorMessage ?? ''} ${item.ErrorRelatedTo?.join(',') ?? ''}`.trim()).join('; ') ||
        body.ErrorMessage ||
        '';
      this.logger.error(`Mailjet rejected the email to ${message.to} (HTTP ${response.status}): ${details}`);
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
