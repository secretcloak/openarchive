import 'server-only';
import { z } from 'zod';
import { DEV_APP_SECRET } from '../totp';

/**
 * All configuration comes from environment variables and is validated at start-up, so a
 * misconfigured deployment fails fast instead of running with unsafe defaults.
 */
const isProd = process.env.NODE_ENV === 'production';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().url().default('postgres://openarchive:openarchive@localhost:5432/openarchive'),
  // Public address of the site, used in emails and permanent links
  APP_URL: z.string().url().default('http://localhost:3000'),
  SMTP_URL: z.string().optional().default(''),
  MAIL_FROM: z.string().default('OpenArchive <no-reply@openarchive.local>'),
  STORAGE_DIR: z.string().default('./storage'),
  // 'database' also keeps every stored file in PostgreSQL and restores missing ones on start,
  // for hosts whose disk is wiped on restart (see docs/DEPLOYMENT.md, Render)
  STORAGE_BACKUP: z.enum(['off', 'database']).default('off'),
  // 'off' activates new accounts at once, for demo sites that cannot send email
  EMAIL_VERIFICATION: z.enum(['on', 'off']).default('on'),
  // Optional inbox that also receives a copy of every contact-form message
  CONTACT_EMAIL: z.union([z.literal(''), z.string().email()]).optional().default(''),
  // Encrypts two-step login secrets. Required in production: at least 32 random characters (openssl rand -base64 32)
  APP_SECRET: z.string().min(32, 'APP_SECRET must be at least 32 characters.').optional(),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).optional(),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  throw new Error(`Invalid environment configuration:\n${z.prettifyError(parsed.error)}`);
}

/** The app secret, or a fixed development one. Production must set APP_SECRET (checked where it is used). */
export function appSecret() {
  if (parsed.data!.APP_SECRET) return parsed.data!.APP_SECRET;
  if (isProd) throw new Error('APP_SECRET is not set. Generate one with: openssl rand -base64 32');
  return DEV_APP_SECRET;
}

export const env = {
  ...parsed.data,
  APP_URL: parsed.data.APP_URL.replace(/\/$/, ''),
  isProd,
  isTest: parsed.data.NODE_ENV === 'test',
  // Secure cookies whenever the public URL is HTTPS
  secureCookies: parsed.data.APP_URL.startsWith('https://'),
};
