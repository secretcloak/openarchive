import 'server-only';
import { and, asc, desc, eq, inArray, or, sql } from 'drizzle-orm';
import { diffWords } from 'diff';
import { db, pool, schema } from '@/db';
import type { ManifestEntry } from '@/db/schema';
import { normalizeUrl } from '@/lib/archive-url';
import { audit } from './audit';
import type { CaptureResult } from './capture';
import type { PublicUser } from './auth';
import { env } from './env';
import { logger } from './logger';
import { sendMail } from './mailer';
import * as limiter from './rate-limit';
import { storeBlob } from './storage';

/**
 * Web archive: capture queue, snapshots, timelines, compare and exclusions (FR-18 to FR-22).
 * The queue lives in PostgreSQL: workers claim jobs with FOR UPDATE SKIP LOCKED, so several
 * workers can run side by side without taking the same job twice.
 */
const { captures, snapshots, resources, archiveExclusions, users, captureSchedules } = schema;

export const DAILY_QUOTA = { user: 10, admin: 200 } as const; // captures per day (FR-18)
export const MAX_ATTEMPTS = 3; // first try plus two retries (proposal §9.3.1)
const DUPLICATE_WINDOW_MIN = 10;
const STALE_JOB_MIN = 5;
/** A recapture schedule pauses itself after this many failed runs in a row (FR-23). */
export const MAX_SCHEDULE_FAILURES = 3;

export class ArchiveError extends Error {
  constructor(message: string, public status = 422) {
    super(message);
  }
}

/** True if the host or any parent domain is on the exclusion list (FR-22). */
export async function isExcluded(host: string) {
  const parts = host.toLowerCase().replace(/^www\./, '').split('.');
  const candidates = parts.map((_, i) => parts.slice(i).join('.')).filter((h) => h.includes('.') || h === 'localhost');
  if (candidates.length === 0) return false;
  const rows = await db.select({ id: archiveExclusions.id }).from(archiveExclusions).where(inArray(archiveExclusions.host, candidates)).limit(1);
  return rows.length > 0;
}

/** Queues a capture for a signed-in user (FR-18). Returns the job; an identical recent job is reused. */
export async function submitCapture(user: PublicUser, rawUrl: string) {
  const n = normalizeUrl(rawUrl);
  if (!n) throw new ArchiveError('Enter a full web address, such as https://example.com/page.');
  if (await isExcluded(n.host)) throw new ArchiveError('The owner of this site asked us not to archive it.', 403);

  // Reuse a job for the same page that is waiting, running, or finished in the last few minutes
  const [recent] = await db
    .select()
    .from(captures)
    .where(and(
      eq(captures.urlKey, n.key),
      or(
        inArray(captures.status, ['queued', 'processing']),
        and(eq(captures.status, 'done'), sql`${captures.finishedAt} > now() - make_interval(mins => ${DUPLICATE_WINDOW_MIN})`),
      ),
    ))
    .orderBy(desc(captures.id))
    .limit(1);
  if (recent) return { capture: recent, reused: true };

  const quota = user.role === 'admin' ? DAILY_QUOTA.admin : DAILY_QUOTA.user;
  const { allowed } = await limiter.hit(`capture:${user.id}`, quota, 24 * 60 * 60 * 1000);
  if (!allowed) throw new ArchiveError(`You can archive ${quota} pages a day. Please try again tomorrow.`, 429);

  const [capture] = await db.insert(captures).values({ userId: user.id, url: n.url, urlKey: n.key }).returning();
  await db.execute(sql`SELECT pg_notify('capture_jobs', ${String(capture.id)})`);
  await audit('capture.submit', { actorId: user.id, target: `capture:${capture.id}`, details: { url: n.url } });
  return { capture, reused: false };
}

export async function getCapture(id: number) {
  const [row] = await db.select().from(captures).where(eq(captures.id, id)).limit(1);
  return row ?? null;
}

export async function listUserCaptures(userId: number, limit = 50) {
  return db
    .select({ capture: captures, snapshot: { id: snapshots.id, capturedAt: snapshots.capturedAt, title: snapshots.title } })
    .from(captures)
    .leftJoin(snapshots, eq(snapshots.id, captures.snapshotId))
    .where(eq(captures.userId, userId))
    .orderBy(desc(captures.id))
    .limit(limit);
}

/** Claims the next due job, first putting back jobs whose worker died mid-capture. */
export async function claimJob() {
  await db.execute(sql`
    UPDATE captures SET status = 'queued', run_after = now()
    WHERE status = 'processing' AND started_at < now() - make_interval(mins => ${STALE_JOB_MIN})`);
  const { rows } = await db.execute<{ id: string }>(sql`
    UPDATE captures SET status = 'processing', started_at = now(), attempts = attempts + 1
    WHERE id = (
      SELECT id FROM captures WHERE status = 'queued' AND run_after <= now()
      ORDER BY run_after, id FOR UPDATE SKIP LOCKED LIMIT 1
    )
    RETURNING id`);
  return rows[0] ? getCapture(Number(rows[0].id)) : null;
}

/** Stores a finished capture: files first (content-addressed), then the snapshot row (FR-19). */
export async function completeJob(job: schema.Capture, result: CaptureResult) {
  const n = normalizeUrl(job.url)!;
  const html = await storeBlob(result.html);
  const shot = result.screenshot ? await storeBlob(result.screenshot) : null;
  const manifest: ManifestEntry[] = [];
  const files = new Map<string, { mime: string; size: number; path: string }>();
  files.set(html.sha256, { mime: 'text/html', size: html.size, path: html.path });
  if (shot) files.set(shot.sha256, { mime: 'image/jpeg', size: shot.size, path: shot.path });
  for (const r of result.resources) {
    const stored = await storeBlob(r.body);
    manifest.push({ url: r.url, sha256: stored.sha256, mime: r.mime, size: stored.size });
    if (!files.has(stored.sha256)) files.set(stored.sha256, { mime: r.mime, size: stored.size, path: stored.path });
  }
  const totalBytes = [...files.values()].reduce((s, f) => s + f.size, 0);

  return db.transaction(async (tx) => {
    for (const [hash, f] of files) {
      await tx
        .insert(resources)
        .values({ sha256: hash, mime: f.mime.slice(0, 100), sizeBytes: f.size, storagePath: f.path, refcount: 1 })
        .onConflictDoUpdate({ target: resources.sha256, set: { refcount: sql`${resources.refcount} + 1` } });
    }
    const [snap] = await tx
      .insert(snapshots)
      .values({
        url: n.url, urlKey: n.key, host: n.host, finalUrl: result.finalUrl, httpStatus: result.httpStatus,
        title: result.title, htmlSha256: html.sha256, screenshotSha256: shot?.sha256 ?? null, text: result.text,
        manifest, totalBytes, capturedBy: job.userId,
      })
      .returning();
    await tx.update(captures).set({ status: 'done', finishedAt: new Date(), error: null, snapshotId: snap.id }).where(eq(captures.id, job.id));
    if (job.scheduleId) await tx.update(captureSchedules).set({ failures: 0 }).where(eq(captureSchedules.id, job.scheduleId));
    return snap;
  });
}

/** Records a failure. Temporary problems are retried with a growing delay; permanent ones are not. */
export async function failJob(job: schema.Capture, message: string, permanent: boolean) {
  const final = permanent || job.attempts >= MAX_ATTEMPTS;
  await db
    .update(captures)
    .set(final
      ? { status: 'failed', error: message.slice(0, 500), finishedAt: new Date() }
      : { status: 'queued', error: message.slice(0, 500), runAfter: sql`now() + make_interval(secs => ${30 * job.attempts})` })
    .where(eq(captures.id, job.id));
  if (final && job.scheduleId) await scheduleRunFailed(job.scheduleId, message);
  return final;
}

/** Counts a failed scheduled run; after several in a row the schedule pauses and its owner is told. */
async function scheduleRunFailed(scheduleId: number, message: string) {
  const [row] = await db.update(captureSchedules)
    .set({ failures: sql`${captureSchedules.failures} + 1` })
    .where(eq(captureSchedules.id, scheduleId))
    .returning({ failures: captureSchedules.failures, url: captureSchedules.url, userId: captureSchedules.userId, pausedAt: captureSchedules.pausedAt });
  if (!row || row.pausedAt || row.failures < MAX_SCHEDULE_FAILURES) return;
  await db.update(captureSchedules)
    .set({ pausedAt: new Date(), pausedReason: `Paused after ${row.failures} failed attempts in a row. Last error: ${message}`.slice(0, 300) })
    .where(eq(captureSchedules.id, scheduleId));
  const [owner] = await db.select({ email: users.email, username: users.username }).from(users).where(eq(users.id, row.userId));
  if (!owner) return;
  await sendMail({
    to: owner.email,
    subject: 'A scheduled archive has been paused',
    text: `Hello ${owner.username},\n\nWe could not archive ${row.url} the last ${row.failures} times it was due, so we have paused its schedule.\n\nLast error: ${message}\n\nYou can check the page and resume the schedule here: ${env.APP_URL}/account/schedules\n\nOpenArchive`,
  }).catch((err) => logger.error({ err, scheduleId }, 'could not send schedule-paused email'));
}

const listColumns = {
  id: snapshots.id,
  url: snapshots.url,
  urlKey: snapshots.urlKey,
  host: snapshots.host,
  capturedAt: snapshots.capturedAt,
  httpStatus: snapshots.httpStatus,
  title: snapshots.title,
  screenshotSha256: snapshots.screenshotSha256,
  totalBytes: snapshots.totalBytes,
};
export type SnapshotSummary = { id: number; url: string; urlKey: string; host: string; capturedAt: Date; httpStatus: number; title: string | null; screenshotSha256: string | null; totalBytes: number };

const visible = eq(snapshots.hidden, false);

/** All visible copies of one page, oldest first (FR-20). */
export async function timeline(key: string): Promise<SnapshotSummary[]> {
  return db.select(listColumns).from(snapshots).where(and(eq(snapshots.urlKey, key), visible)).orderBy(asc(snapshots.capturedAt));
}

/** Other archived pages on the same site, for URL search. */
export async function pagesOnHost(host: string, limit = 50) {
  const bare = host.replace(/^www\./, '');
  return db
    .select({ urlKey: snapshots.urlKey, url: sql<string>`max(${snapshots.url})`, count: sql<number>`count(*)::int`, last: sql<Date>`max(${snapshots.capturedAt})` })
    .from(snapshots)
    .where(and(or(eq(snapshots.host, bare), eq(snapshots.host, `www.${bare}`)), visible))
    .groupBy(snapshots.urlKey)
    .orderBy(sql`max(${snapshots.capturedAt}) desc`)
    .limit(limit);
}

export async function recentSnapshots(limit = 12): Promise<SnapshotSummary[]> {
  return db.select(listColumns).from(snapshots).where(visible).orderBy(desc(snapshots.capturedAt)).limit(limit);
}

/** The visible copy of a page closest in time to `at` (for /archive/{time}/{url}). */
export async function closestSnapshot(key: string, at: Date) {
  const [row] = await db
    .select()
    .from(snapshots)
    .where(and(eq(snapshots.urlKey, key), visible))
    .orderBy(sql`abs(extract(epoch from ${snapshots.capturedAt} - ${at.toISOString()}::timestamptz))`, desc(snapshots.id))
    .limit(1);
  return row ?? null;
}

export async function getSnapshot(id: number, opts: { includeHidden?: boolean } = {}) {
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  const [row] = await db.select().from(snapshots).where(eq(snapshots.id, id)).limit(1);
  if (!row || (row.hidden && !opts.includeHidden)) return null;
  return row;
}

/** Previous and next copies of the same page, for the replay banner. */
export async function neighbours(snap: { id: number; urlKey: string; capturedAt: Date }) {
  const base = and(eq(snapshots.urlKey, snap.urlKey), visible);
  // Compare with the stored row itself: PostgreSQL keeps microseconds, a JS Date only milliseconds
  const self = sql`(SELECT s.captured_at, s.id FROM snapshots s WHERE s.id = ${snap.id})`;
  const [prev] = await db.select(listColumns).from(snapshots).where(and(base, sql`(${snapshots.capturedAt}, ${snapshots.id}) < ${self}`)).orderBy(desc(snapshots.capturedAt), desc(snapshots.id)).limit(1);
  const [next] = await db.select(listColumns).from(snapshots).where(and(base, sql`(${snapshots.capturedAt}, ${snapshots.id}) > ${self}`)).orderBy(asc(snapshots.capturedAt), asc(snapshots.id)).limit(1);
  const [{ count }] = await db.select({ count: sql<number>`count(*)::int` }).from(snapshots).where(base);
  return { prev: prev ?? null, next: next ?? null, count };
}

const DIFF_CHARS = 200_000;

/** Word-level comparison of two copies' visible text (FR-21). */
export async function compareSnapshots(aId: number, bId: number) {
  const [a, b] = await Promise.all([getSnapshot(aId), getSnapshot(bId)]);
  if (!a || !b) return null;
  const [older, newer] = a.capturedAt <= b.capturedAt ? [a, b] : [b, a];
  const parts = diffWords(older.text.slice(0, DIFF_CHARS), newer.text.slice(0, DIFF_CHARS));
  const count = (kind: 'added' | 'removed') =>
    parts.filter((p) => p[kind]).reduce((s, p) => s + (p.value.match(/\S+/g)?.length ?? 0), 0);
  return {
    older, newer,
    parts: parts.map((p) => ({ value: p.value, type: p.added ? 'added' as const : p.removed ? 'removed' as const : 'same' as const })),
    added: count('added'), removed: count('removed'),
    truncated: older.text.length > DIFF_CHARS || newer.text.length > DIFF_CHARS,
  };
}

/** Admin: hide a snapshot at a site owner's request (FR-22). Kept for the audit trail, never shown. */
export async function hideSnapshot(id: number, admin: PublicUser, reason: string) {
  const [row] = await db.update(snapshots).set({ hidden: true, hiddenReason: reason.slice(0, 500) }).where(eq(snapshots.id, id)).returning({ id: snapshots.id });
  if (row) await audit('snapshot.hide', { actorId: admin.id, target: `snapshot:${id}`, details: { reason } });
  return !!row;
}

/** Admin: exclude a site (and its subdomains) and hide its existing snapshots (FR-22). */
export async function addExclusion(rawHost: string, admin: PublicUser, reason: string) {
  const host = (normalizeUrl(rawHost)?.host ?? '').replace(/^www\./, '');
  if (!host) throw new ArchiveError('Enter a domain such as example.com.');
  await db.insert(archiveExclusions).values({ host, reason: reason.slice(0, 500) || null, createdBy: admin.id }).onConflictDoNothing();
  const hidden = await db
    .update(snapshots)
    .set({ hidden: true, hiddenReason: `Site excluded: ${reason}`.slice(0, 500) })
    .where(and(visible, or(eq(snapshots.host, host), sql`${snapshots.host} LIKE ${`%.${host}`}`)))
    .returning({ id: snapshots.id });
  await audit('archive.exclude', { actorId: admin.id, target: `host:${host}`, details: { reason, hidden: hidden.length } });
  return { host, hidden: hidden.length };
}

export async function removeExclusion(id: number, admin: PublicUser) {
  const [row] = await db.delete(archiveExclusions).where(eq(archiveExclusions.id, id)).returning();
  if (row) await audit('archive.unexclude', { actorId: admin.id, target: `host:${row.host}` });
  return row ?? null;
}

export async function listExclusions() {
  return db
    .select({ id: archiveExclusions.id, host: archiveExclusions.host, reason: archiveExclusions.reason, createdAt: archiveExclusions.createdAt, by: users.username })
    .from(archiveExclusions)
    .leftJoin(users, eq(users.id, archiveExclusions.createdBy))
    .orderBy(asc(archiveExclusions.host));
}

/** Finds a manifest entry by hash; replay only serves files that belong to that snapshot. */
export function snapshotHasFile(snap: { htmlSha256: string; screenshotSha256: string | null; manifest: ManifestEntry[] }, hash: string) {
  if (hash === snap.htmlSha256) return { mime: 'text/html' };
  if (hash === snap.screenshotSha256) return { mime: 'image/jpeg' };
  const entry = snap.manifest.find((m) => m.sha256 === hash);
  return entry ? { mime: entry.mime } : null;
}

export async function counts() {
  const [row] = await db
    .select({ snapshots: sql<number>`count(*)::int`, pages: sql<number>`count(distinct ${snapshots.urlKey})::int`, sites: sql<number>`count(distinct ${snapshots.host})::int` })
    .from(snapshots)
    .where(visible);
  return row;
}

/** Waits for a NOTIFY on capture_jobs (or the timeout), so idle workers react at once. */
export async function waitForJobs(timeoutMs: number) {
  const client = await pool.connect();
  try {
    await client.query('LISTEN capture_jobs');
    await new Promise<void>((resolve) => {
      const t = setTimeout(resolve, timeoutMs);
      client.once('notification', () => {
        clearTimeout(t);
        resolve();
      });
    });
  } finally {
    await client.query('UNLISTEN capture_jobs').catch(() => {});
    client.release();
  }
}


