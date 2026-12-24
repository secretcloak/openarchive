import { sql } from 'drizzle-orm';
import { db } from '@/db';

/** Empties every table (the audit log trigger does not block TRUNCATE). */
export async function resetDb() {
  await db.execute(sql`TRUNCATE users, sessions, user_tokens, rate_limits, audit_log, items, resources, file_blobs, item_daily_stats, captures, snapshots, archive_exclusions, reports, favorites, collections, collection_items, site_daily_stats, contact_messages, capture_schedules RESTART IDENTITY CASCADE`);
}
