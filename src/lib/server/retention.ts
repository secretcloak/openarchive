import 'server-only';
import { sql } from 'drizzle-orm';
import { db } from '@/db';
import { logger } from './logger';

/** How long reports and contact messages are kept (see the Privacy page, NFR-16). */
export const CORRESPONDENCE_RETENTION_DAYS = 730;

/**
 * Deletes personal data the site no longer needs (NFR-16): expired sessions, used or expired
 * email tokens, finished rate-limit windows, and reports and contact messages older than two
 * years. Safe to run often and from several processes; the capture worker runs it hourly.
 */
export async function runRetention() {
  const days = sql.raw(String(CORRESPONDENCE_RETENTION_DAYS));
  const counts = await db.transaction(async (tx) => {
    const run = async (q: ReturnType<typeof sql>) => (await tx.execute(q)).rowCount ?? 0;
    return {
      sessions: await run(sql`DELETE FROM sessions WHERE expires_at < now()`),
      tokens: await run(sql`DELETE FROM user_tokens WHERE expires_at < now() - interval '1 day' OR used_at < now() - interval '1 day'`),
      rateLimits: await run(sql`DELETE FROM rate_limits WHERE reset_at < now()`),
      reports: await run(sql`DELETE FROM reports WHERE created_at < now() - make_interval(days => ${days}) AND status <> 'open'`),
      contactMessages: await run(sql`DELETE FROM contact_messages WHERE created_at < now() - make_interval(days => ${days})`),
    };
  });
  if (Object.values(counts).some((n) => n > 0)) logger.info(counts, 'retention: removed old personal data');
  return counts;
}
