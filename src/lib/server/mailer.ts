import 'server-only';
import nodemailer, { type Transporter } from 'nodemailer';
import { env } from './env';
import { logger } from './logger';

export type Mail = { to: string; subject: string; text: string };

/** Emails sent during tests, so tests can read verification and reset links. */
export const outbox: Mail[] = [];

let transport: Transporter | null = null;

export async function sendMail(mail: Mail) {
  if (env.isTest) {
    outbox.push(mail);
    return;
  }
  if (!env.SMTP_URL) {
    // Development without SMTP: print the email so its link can be opened from the log
    logger.info({ to: mail.to, subject: mail.subject }, `email not sent (SMTP_URL is empty):\n${mail.text}`);
    return;
  }
  transport ??= nodemailer.createTransport(env.SMTP_URL);
  await transport.sendMail({ from: env.MAIL_FROM, ...mail });
}
