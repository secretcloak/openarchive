import 'server-only';
import { sql } from 'drizzle-orm';
import { db } from '@/db';
import type { SITE_METRICS } from '@/db/schema';
import { logger } from './logger';

export type SiteMetric = (typeof SITE_METRICS)[number];

/** Adds one to today's counter. Never fails the request that triggered it. */
export async function recordMetric(metric: SiteMetric) {
  try {
    await db.execute(sql`
      INSERT INTO site_daily_stats (day, metric, count) VALUES (current_date, ${metric}, 1)
      ON CONFLICT (day, metric) DO UPDATE SET count = site_daily_stats.count + 1`);
  } catch (err) {
    logger.warn({ err, metric }, 'could not record metric');
  }
}

export const TREND_DAYS = 30;

export type Series = { key: string; label: string; total: number; previous: number; days: { day: string; value: number }[] };

/**
 * Daily counts for the last 30 days, with the 30 days before for comparison (FR-27).
 * Each series comes from the table that already records the event.
 */
export async function usageTrends(): Promise<Series[]> {
  const since = sql.raw(`(current_date - ${2 * TREND_DAYS - 1})`);
  const { rows } = await db.execute<{ metric: string; day: string; value: number }>(sql`
    WITH days AS (
      SELECT d::date AS day FROM generate_series(${since}::timestamp, current_date::timestamp, interval '1 day') d
    ),
    events AS (
      SELECT 'registrations' AS metric, created_at::date AS day, count(*)::int AS value FROM users
        WHERE created_at >= ${since} GROUP BY 2
      UNION ALL
      SELECT 'uploads', created_at::date, count(*)::int FROM items
        WHERE created_at >= ${since} GROUP BY 2
      UNION ALL
      SELECT 'views', day, sum(views)::int FROM item_daily_stats WHERE day >= ${since} GROUP BY 2
      UNION ALL
      SELECT 'downloads', day, sum(downloads)::int FROM item_daily_stats WHERE day >= ${since} GROUP BY 2
      UNION ALL
      SELECT 'searches', day, sum(count)::int FROM site_daily_stats WHERE metric = 'search' AND day >= ${since} GROUP BY 2
      UNION ALL
      SELECT 'captures', created_at::date, count(*)::int FROM captures
        WHERE created_at >= ${since} GROUP BY 2
      UNION ALL
      SELECT 'api', day, sum(count)::int FROM site_daily_stats WHERE metric = 'api' AND day >= ${since} GROUP BY 2
    )
    SELECT m.metric, to_char(d.day, 'YYYY-MM-DD') AS day, coalesce(e.value, 0)::int AS value
    FROM days d
    CROSS JOIN (VALUES ('registrations'), ('uploads'), ('views'), ('downloads'), ('searches'), ('captures'), ('api')) m(metric)
    LEFT JOIN events e ON e.metric = m.metric AND e.day = d.day
    ORDER BY m.metric, d.day`);

  const labels: Record<string, string> = {
    uploads: 'Uploads', downloads: 'Downloads', searches: 'Searches', captures: 'Web captures',
    views: 'Item views', registrations: 'New accounts', api: 'API requests',
  };
  return Object.entries(labels).map(([key, label]) => {
    const all = rows.filter((r) => r.metric === key);
    const recent = all.slice(-TREND_DAYS);
    const before = all.slice(0, all.length - TREND_DAYS);
    const sum = (list: typeof all) => list.reduce((s, r) => s + Number(r.value), 0);
    return { key, label, total: sum(recent), previous: sum(before), days: recent.map((r) => ({ day: r.day, value: Number(r.value) })) };
  });
}

/** Totals for the top of the dashboard. */
export async function siteTotals() {
  const { rows } = await db.execute<Record<string, number>>(sql`
    SELECT
      (SELECT count(*)::int FROM users WHERE status = 'active') AS active_users,
      (SELECT count(*)::int FROM users WHERE status = 'suspended') AS suspended_users,
      (SELECT count(*)::int FROM items WHERE status = 'approved') AS published_items,
      (SELECT count(*)::int FROM items WHERE status = 'pending') AS pending_items,
      (SELECT count(*)::int FROM snapshots WHERE NOT hidden) AS snapshots,
      (SELECT count(*)::int FROM collections WHERE visibility = 'public') AS public_collections,
      (SELECT count(*)::int FROM reports WHERE status = 'open') AS open_reports,
      (SELECT coalesce(sum(size_bytes), 0)::bigint FROM resources) AS storage_bytes`);
  const r = rows[0];
  return Object.fromEntries(Object.entries(r).map(([k, v]) => [k, Number(v)])) as Record<string, number>;
}

/** Most downloaded and most viewed items in the last 30 days. */
export async function topItems(limit = 5) {
  const { rows } = await db.execute<{ slug: string; title: string; views: number; downloads: number }>(sql`
    SELECT i.slug, i.title, sum(s.views)::int AS views, sum(s.downloads)::int AS downloads
    FROM item_daily_stats s JOIN items i ON i.id = s.item_id
    WHERE s.day > current_date - ${sql.raw(String(TREND_DAYS))} AND i.status = 'approved'
    GROUP BY i.id ORDER BY downloads DESC, views DESC LIMIT ${limit}`);
  return rows;
}
