import 'server-only';
import pino from 'pino';
import { env } from './env';

/** Structured JSON logs (NFR-20). Secrets and cookies are redacted. */
export const logger = pino({
  level: env.LOG_LEVEL ?? (env.isTest ? 'silent' : 'info'),
  redact: ['password', '*.password', 'token', '*.token', 'headers.cookie'],
});
