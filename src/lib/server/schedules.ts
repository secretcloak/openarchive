import 'server-only';
import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import { db, schema } from '@/db';
import { SCHEDULE_FREQUENCIES, type CaptureSchedule } from '@/db/schema';
import { normalizeUrl } from '@/lib/archive-url';
import { ArchiveError, isExcluded } from './archive';
import { audit } from './audit';
import type { PublicUser } from './auth';
import { logger } from './logger';

/**
 * Scheduled recapture (FR-23): members ask for a page to be archived again every week or month;
 * administrators can also go daily and schedule the pages people archive most. The capture
 * worker turns due schedules into ordinary capture jobs, so every safety check still applies.
 */
const { captureSchedules, captures, users } = schema;

export type Frequency = (typeof SCHEDULE_FREQUENCIES)[number];

export const FREQUENCY_LABELS: Record<Frequency, { label: string; every: string }> = {
  daily: { label: 'Every day', every: 'day' },
  weekly: { label: 'Every week', every: 'week' },
  monthly: { label: 'Every month', every: 'month' },
};

const INTERVAL: Record<Frequency, string> = { daily: '1 day', weekly: '7 days', monthly: '1 month' };

/** How many pages one account may keep on a schedule. */
export const SCHEDULE_LIMIT = { user: 10, admin: 500 } as const;
export { MAX_SCHEDULE_FAILURES } from './archive';

export const frequenciesFor = (user: Pick<PublicUser, 'role'>): Frequency[] =>
  user.role === 'admin' ? [...SCHEDULE_FREQUENCIES] : ['weekly', 'monthly'];

function checkFrequency(user: PublicUser, value: unknown): Frequency {
  if (typeof value !== 'string' || !(SCHEDULE_FREQUENCIES as readonly string[]).includes(value)) {
    throw new ArchiveError('Choose how often to archive the page.');
  }
  if (!frequenciesFor(user).includes(value as Frequency)) throw new ArchiveError('Daily archiving is only available to administrators.', 403);
  return value as Frequency;
}

/** Loads a schedule its owner (or an administrator) may change. */
async function ownSchedule(id: number, user: PublicUser) {
  const [row] = await db.select().from(captureSchedules).where(eq(captureSchedules.id, id)).limit(1);
  if (!row || (row.userId !== user.id && user.role !== 'admin')) throw new ArchiveError('This schedule no longer exists.', 404);
  return row;
}

/**
 * Starts archiving a page on a schedule, or changes how often if this account already does.
 * The first run is due straight away unless the page was archived within the chosen interval.
 */
export async function createSchedule(user: PublicUser, rawUrl: string, frequency: unknown) {
  const freq = checkFrequency(user, frequency);
  const n = normalizeUrl(typeof rawUrl === 'string' ? rawUrl : '');
  if (!n) throw new ArchiveError('Enter a full web address, such as https://example.com/page.');
  if (await isExcluded(n.host)) throw new ArchiveError('The owner of this site asked us not to archive it.', 403);

  const [{ count }] = await db.select({ count: sql<number>`count(*)::int` }).from(captureSchedules)
    .where(and(eq(captureSchedules.userId, user.id), sql`${captureSchedules.urlKey} <> ${n.key}`));
  const limit = user.role === 'admin' ? SCHEDULE_LIMIT.admin : SCHEDULE_LIMIT.user;
  if (count >= limit) throw new ArchiveError(`You can keep up to ${limit} pages on a schedule. Remove one to add another.`, 429);

  const interval = sql.raw(`'${INTERVAL[freq]}'::interval`);
  const nextRun = sql`GREATEST(now(), coalesce((SELECT max(s.captured_at) FROM snapshots s WHERE s.url_key = ${n.key} AND NOT s.hidden), '-infinity') + ${interval})`;
  const [row] = await db.insert(captureSchedules)
    .values({ userId: user.id, url: n.url, urlKey: n.key, frequency: freq, nextRunAt: nextRun })
    .onConflictDoUpdate({
      target: [captureSchedules.userId, captureSchedules.urlKey],
      set: { frequency: freq, nextRunAt: nextRun, pausedAt: null, pausedReason: null, failures: 0 },
    })
    .returning();
  await audit('schedule.save', { actorId: user.id, target: `schedule:${row.id}`, details: { url: n.url, frequency: freq } });
  return row;
}

export async function setFrequency(id: number, user: PublicUser, frequency: unknown) {
  const row = await ownSchedule(id, user);
  const freq = checkFrequency(user, frequency);
  const interval = sql.raw(`'${INTERVAL[freq]}'::interval`);
  const [updated] = await db.update(captureSchedules)
    .set({ frequency: freq, nextRunAt: sql`GREATEST(now(), coalesce(${captureSchedules.lastRunAt}, '-infinity') + ${interval})` })
    .where(eq(captureSchedules.id, row.id)).returning();
  return updated;
}

export async function pauseSchedule(id: number, user: PublicUser) {
  const row = await ownSchedule(id, user);
  const [updated] = await db.update(captureSchedules)
    .set({ pausedAt: new Date(), pausedReason: 'Paused by you.' }).where(eq(captureSchedules.id, row.id)).returning();
  return updated;
}

/** Resumes a paused schedule; the next run is due at once if one was missed. */
export async function resumeSchedule(id: number, user: PublicUser) {
  const row = await ownSchedule(id, user);
  const host = normalizeUrl(row.url)?.host;
  if (host && (await isExcluded(host))) throw new ArchiveError('The owner of this site asked us not to archive it.', 403);
  const interval = sql.raw(`'${INTERVAL[row.frequency]}'::interval`);
  const [updated] = await db.update(captureSchedules)
    .set({ pausedAt: null, pausedReason: null, failures: 0, nextRunAt: sql`GREATEST(now(), coalesce(${captureSchedules.lastRunAt}, '-infinity') + ${interval})` })
    .where(eq(captureSchedules.id, row.id)).returning();
  return updated;
}

export async function deleteSchedule(id: number, user: PublicUser) {
  const row = await ownSchedule(id, user);
  await db.delete(captureSchedules).where(eq(captureSchedules.id, row.id));
  await audit('schedule.delete', { actorId: user.id, target: `schedule:${row.id}`, details: { url: row.url } });
}

/** The signed-in member's schedule for one page, if any (shown on the timeline). */
export async function scheduleFor(userId: number, urlKey: string) {
  const [row] = await db.select().from(captureSchedules)
    .where(and(eq(captureSchedules.userId, userId), eq(captureSchedules.urlKey, urlKey))).limit(1);
  return row ?? null;
}

export type ScheduleRow = {
  schedule: CaptureSchedule;
  copies: number;
  lastCapture: { id: number; status: string; error: string | null; snapshotId: number | null } | null;
  latest: { capturedAt: Date } | null;
};

/** A member's schedules with the outcome of the last run and the newest copy of each page. */
export async function listSchedules(userId: number): Promise<ScheduleRow[]> {
  const rows = await db.select({
    schedule: captureSchedules,
    copies: sql<number>`(SELECT count(*)::int FROM snapshots s WHERE s.url_key = capture_schedules.url_key AND NOT s.hidden)`,
    latestAt: sql<string | null>`(SELECT max(s.captured_at) FROM snapshots s WHERE s.url_key = capture_schedules.url_key AND NOT s.hidden)`,
    lastId: sql<number | null>`(SELECT max(c.id) FROM captures c WHERE c.schedule_id = capture_schedules.id)`,
  }).from(captureSchedules).where(eq(captureSchedules.userId, userId)).orderBy(desc(captureSchedules.createdAt));

  const ids = rows.map((r) => r.lastId).filter((v): v is number => v !== null).map(Number);
  const last = ids.length
    ? await db.select({ id: captures.id, status: captures.status, error: captures.error, snapshotId: captures.snapshotId })
      .from(captures).where(sql`${captures.id} IN (${sql.join(ids.map((i) => sql`${i}`), sql`, `)})`)
    : [];
  const byId = new Map(last.map((c) => [c.id, c]));
  return rows.map((r) => ({
    schedule: r.schedule,
    copies: r.copies,
    lastCapture: r.lastId !== null ? byId.get(Number(r.lastId)) ?? null : null,
    latest: r.latestAt ? { capturedAt: new Date(r.latestAt) } : null,
  }));
}

/**
 * Turns due schedules into capture jobs. Run by the worker each time round its loop; several
 * workers can run it at once because due rows are claimed with FOR UPDATE SKIP LOCKED.
 * Returns how many jobs were queued.
 */
export async function enqueueDueSchedules(limit = 50) {
  const queued = await db.transaction(async (tx) => {
    const { rows } = await tx.execute<{ id: string; user_id: string; url: string; url_key: string; frequency: Frequency; user_status: string }>(sql`
      SELECT cs.id, cs.user_id, cs.url, cs.url_key, cs.frequency, u.status AS user_status
      FROM capture_schedules cs JOIN users u ON u.id = cs.user_id
      WHERE cs.paused_at IS NULL AND cs.next_run_at <= now()
      ORDER BY cs.next_run_at
      FOR UPDATE OF cs SKIP LOCKED
      LIMIT ${limit}`);
    let count = 0;
    for (const r of rows) {
      const id = Number(r.id);
      const interval = sql.raw(`'${INTERVAL[r.frequency]}'::interval`);
      const pause = (reason: string) => tx.update(captureSchedules)
        .set({ pausedAt: new Date(), pausedReason: reason }).where(eq(captureSchedules.id, id));
      if (r.user_status !== 'active') {
        await pause('Paused because the account is not active.');
        continue;
      }
      const host = normalizeUrl(r.url)?.host;
      if (!host || (await isExcluded(host))) {
        await pause('Paused because the site owner asked us not to archive it.');
        continue;
      }
      // Someone is already capturing this page right now: count that as this run
      const [busy] = await tx.select({ id: captures.id }).from(captures)
        .where(and(eq(captures.urlKey, r.url_key), sql`${captures.status} IN ('queued', 'processing')`)).limit(1);
      if (!busy) {
        await tx.insert(captures).values({ userId: Number(r.user_id), url: r.url, urlKey: r.url_key, scheduleId: id });
        count += 1;
      }
      await tx.update(captureSchedules)
        .set({ lastRunAt: new Date(), nextRunAt: sql`now() + ${interval}` })
        .where(eq(captureSchedules.id, id));
    }
    return count;
  });
  if (queued > 0) {
    await db.execute(sql`SELECT pg_notify('capture_jobs', 'scheduled')`);
    logger.info({ queued }, 'scheduled recaptures queued');
  }
  return queued;
}

/** For the admin page: how many schedules there are and what runs in the next day. */
export async function scheduleOverview() {
  const [row] = await db.select({
    active: sql<number>`count(*) FILTER (WHERE paused_at IS NULL)::int`,
    paused: sql<number>`count(*) FILTER (WHERE paused_at IS NOT NULL)::int`,
    pages: sql<number>`count(DISTINCT url_key)::int`,
    dueToday: sql<number>`count(*) FILTER (WHERE paused_at IS NULL AND next_run_at < now() + interval '1 day')::int`,
  }).from(captureSchedules);
  return row;
}

/**
 * Pages many different people archived in the last 90 days that nobody keeps on a schedule
 * yet: good candidates for an administrator to schedule (FR-23 "popular URLs").
 */
export async function popularUnscheduled(limit = 10) {
  const { rows } = await db.execute<{ url: string; url_key: string; people: number; copies: number; last: string }>(sql`
    SELECT (array_agg(c.url ORDER BY c.id DESC))[1] AS url, c.url_key,
           count(DISTINCT c.user_id)::int AS people, count(*)::int AS copies, max(c.created_at) AS last
    FROM captures c
    WHERE c.status = 'done' AND c.created_at > now() - interval '90 days' AND c.schedule_id IS NULL
      AND NOT EXISTS (SELECT 1 FROM capture_schedules cs WHERE cs.url_key = c.url_key AND cs.paused_at IS NULL)
    GROUP BY c.url_key
    HAVING count(*) >= 2
    ORDER BY people DESC, copies DESC, last DESC
    LIMIT ${limit}`);
  return rows.map((r) => ({ url: r.url, urlKey: r.url_key, people: Number(r.people), copies: Number(r.copies), last: new Date(r.last) }));
}

/** Every active schedule, soonest first, for the admin page. */
export async function listAllSchedules(limit = 100) {
  return db.select({ schedule: captureSchedules, owner: users.username })
    .from(captureSchedules).innerJoin(users, eq(users.id, captureSchedules.userId))
    .where(isNull(captureSchedules.pausedAt))
    .orderBy(captureSchedules.nextRunAt).limit(limit);
}

