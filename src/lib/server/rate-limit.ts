import 'server-only';
import { sql } from 'drizzle-orm';
import { db } from '@/db';

/**
 * Fixed-window rate limiting stored in PostgreSQL, so limits hold across restarts and across
 * several app containers. `hit` counts an attempt and reports whether it is still allowed.
 */
export async function hit(key: string, limit: number, windowMs: number) {
  const { rows } = await db.execute<{ count: number; reset_at: Date }>(sql`
    INSERT INTO rate_limits (key, count, reset_at)
    VALUES (${key}, 1, now() + (${windowMs} * interval '1 millisecond'))
    ON CONFLICT (key) DO UPDATE SET
      count = CASE WHEN rate_limits.reset_at <= now() THEN 1 ELSE rate_limits.count + 1 END,
      reset_at = CASE WHEN rate_limits.reset_at <= now()
                      THEN now() + (${windowMs} * interval '1 millisecond') ELSE rate_limits.reset_at END
    RETURNING count, reset_at
  `);
  const row = rows[0];
  return { allowed: row.count <= limit, remaining: Math.max(0, limit - row.count), resetAt: new Date(row.reset_at) };
}

/** Checks the limit without counting an attempt. */
export async function isLimited(key: string, limit: number) {
  const { rows } = await db.execute<{ count: number }>(
    sql`SELECT count FROM rate_limits WHERE key = ${key} AND reset_at > now()`,
  );
  return rows.length > 0 && rows[0].count >= limit;
}

export async function reset(key: string) {
  await db.execute(sql`DELETE FROM rate_limits WHERE key = ${key}`);
}
