import { Inject, Injectable, Logger } from '@nestjs/common';
import { createTransport, type Transporter } from 'nodemailer';
import { ENV, type Env } from '../config/env.js';

/** Works with any email account that offers SMTP, such as Gmail with an app password. */
@Injectable()
export class Mailer {
  private readonly log = new Logger('Email');
  private readonly transport: Transporter | null;

  constructor(@Inject(ENV) private readonly env: Env) {
    this.transport = env.SMTP_URL ? createTransport(env.SMTP_URL) : null;
  }

  get isReal(): boolean {
    return this.transport !== null;
  }

  async send(to: string, subject: string, text: string): Promise<void> {
    if (!this.transport) {
      this.log.log(`No SMTP_URL is set, so this email is only printed.\nTo: ${to}\n${text}`);
      return;
    }
    await this.transport.sendMail({ from: this.env.MAIL_FROM, to, subject, text });
  }
}
