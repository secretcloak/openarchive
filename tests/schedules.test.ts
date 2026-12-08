/**
 * Scheduled recapture (FR-23): members keep pages archived weekly or monthly, the worker turns
 * due schedules into capture jobs, and failing schedules pause themselves.
 */
import { beforeEach, describe, expect, test } from 'vitest';
import { eq } from 'drizzle-orm';
import { db, schema } from '@/db';
import { normalizeUrl } from '@/lib/archive-url';
import { toPublicUser } from '@/lib/server/auth';
import { failJob } from '@/lib/server/archive';
import { outbox } from '@/lib/server/mailer';
import { createSession } from '@/lib/server/session';
import * as sched from '@/lib/server/schedules';
import { saveScheduleAction } from '@/app/account/schedules/actions';
import { jar, RedirectError } from './helpers/setup';
import { resetDb } from './helpers/db';

const SHA = 'd'.repeat(64);
const PAGE = 'https://news.example.org/story';
const KEY = normalizeUrl(PAGE)!.key;
const DAY = 24 * 3600 * 1000;

async function makeUser(username: string, role: 'user' | 'admin' = 'user', status: 'active' | 'suspended' = 'active') {
  const [u] = await db.insert(schema.users).values({ username, email: `${username}@example.org`, passwordHash: 'x', role, status }).returning();
  return toPublicUser(u);
}

const captures = () => db.select().from(schema.captures).orderBy(schema.captures.id);
const getSchedule = async (id: number) => (await db.select().from(schema.captureSchedules).where(eq(schema.captureSchedules.id, id)))[0];
const makeDue = (id: number) => db.update(schema.captureSchedules).set({ nextRunAt: new Date(Date.now() - 1000) }).where(eq(schema.captureSchedules.id, id));
const closeTo = (d: Date, ms: number) => expect(Math.abs(d.getTime() - (Date.now() + ms))).toBeLessThan(60_000);

let maya: Awaited<ReturnType<typeof makeUser>>;
let admin: Awaited<ReturnType<typeof makeUser>>;

beforeEach(async () => {
  await resetDb();
  outbox.length = 0;
  jar.clear();
  maya = await makeUser('maya');
  admin = await makeUser('root', 'admin');
});

describe('creating schedules', () => {
  test('a member schedules a page weekly; the first copy is due at once', async () => {
    const s = await sched.createSchedule(maya, 'news.example.org/story', 'weekly');
    expect(s).toMatchObject({ userId: maya.id, url: PAGE, urlKey: KEY, frequency: 'weekly', pausedAt: null });
    closeTo(s.nextRunAt, 0);
  });

  test('if the page was archived recently, the first copy waits for the interval', async () => {
    await db.insert(schema.resources).values({ sha256: SHA, mime: 'text/html', sizeBytes: 5, storagePath: 'x', refcount: 1 });
    await db.insert(schema.snapshots).values({
      url: PAGE, urlKey: KEY, host: 'news.example.org', finalUrl: PAGE, httpStatus: 200, title: 'Story', htmlSha256: SHA,
      capturedAt: new Date(Date.now() - 2 * DAY),
    });
    const s = await sched.createSchedule(maya, PAGE, 'weekly');
    closeTo(s.nextRunAt, 5 * DAY);
  });

  test('saving again changes the frequency instead of adding a second schedule', async () => {
    await sched.createSchedule(maya, PAGE, 'weekly');
    await sched.createSchedule(maya, PAGE, 'monthly');
    const rows = await db.select().from(schema.captureSchedules);
    expect(rows).toHaveLength(1);
    expect(rows[0].frequency).toBe('monthly');
  });

  test('daily is for administrators only, and bad or excluded addresses are refused', async () => {
    await expect(sched.createSchedule(maya, PAGE, 'daily')).rejects.toMatchObject({ status: 403 });
    await expect(sched.createSchedule(admin, PAGE, 'daily')).resolves.toMatchObject({ frequency: 'daily' });
    await expect(sched.createSchedule(maya, PAGE, 'hourly')).rejects.toThrow('Choose how often');
    await expect(sched.createSchedule(maya, 'not a url', 'weekly')).rejects.toThrow('full web address');
    await db.insert(schema.archiveExclusions).values({ host: 'example.org', reason: 'owner request' });
    await expect(sched.createSchedule(maya, PAGE, 'weekly')).rejects.toMatchObject({ status: 403 });
  });

  test('members can schedule up to ten pages', async () => {
    for (let i = 0; i < sched.SCHEDULE_LIMIT.user; i++) await sched.createSchedule(maya, `https://example.org/p${i}`, 'monthly');
    await expect(sched.createSchedule(maya, 'https://example.org/one-more', 'monthly')).rejects.toMatchObject({ status: 429 });
    // Changing an existing one is still fine
    await expect(sched.createSchedule(maya, 'https://example.org/p0', 'weekly')).resolves.toMatchObject({ frequency: 'weekly' });
  });

  test('only the owner or an administrator can change a schedule', async () => {
    const sam = await makeUser('sam');
    const s = await sched.createSchedule(maya, PAGE, 'weekly');
    await expect(sched.pauseSchedule(s.id, sam)).rejects.toMatchObject({ status: 404 });
    await expect(sched.deleteSchedule(s.id, sam)).rejects.toMatchObject({ status: 404 });
    expect((await sched.pauseSchedule(s.id, maya)).pausedAt).toBeInstanceOf(Date);
    expect((await sched.resumeSchedule(s.id, admin)).pausedAt).toBeNull();
    expect((await sched.setFrequency(s.id, maya, 'monthly')).frequency).toBe('monthly');
    await sched.deleteSchedule(s.id, maya);
    expect(await db.select().from(schema.captureSchedules)).toEqual([]);
  });

  test('the form action asks visitors to log in and confirms for members', async () => {
    const fd = new FormData();
    fd.set('url', PAGE);
    fd.set('frequency', 'monthly');
    await expect(saveScheduleAction({}, fd)).rejects.toBeInstanceOf(RedirectError);
    await createSession(maya.id, 'vitest');
    expect(await saveScheduleAction({}, fd)).toMatchObject({ ok: true, message: 'Done. We will archive this page every month.' });
    fd.set('frequency', 'daily');
    expect(await saveScheduleAction({}, fd)).toMatchObject({ errors: { url: expect.stringContaining('administrators') } });
  });
});

describe('running schedules', () => {
  test('a due schedule becomes a capture job and moves to its next date', async () => {
    const s = await sched.createSchedule(maya, PAGE, 'weekly');
    expect(await sched.enqueueDueSchedules()).toBe(1);
    expect(await captures()).toMatchObject([{ url: PAGE, urlKey: KEY, userId: maya.id, scheduleId: s.id, status: 'queued' }]);
    const after = await getSchedule(s.id);
    closeTo(after.nextRunAt, 7 * DAY);
    expect(after.lastRunAt).toBeInstanceOf(Date);
    // Not due again until next week
    expect(await sched.enqueueDueSchedules()).toBe(0);
  });

  test('paused schedules are skipped', async () => {
    const s = await sched.createSchedule(maya, PAGE, 'weekly');
    await sched.pauseSchedule(s.id, maya);
    expect(await sched.enqueueDueSchedules()).toBe(0);
    expect(await captures()).toEqual([]);
  });

  test('a page already being captured is not queued twice', async () => {
    const s = await sched.createSchedule(maya, PAGE, 'weekly');
    await db.insert(schema.captures).values({ userId: admin.id, url: PAGE, urlKey: KEY });
    expect(await sched.enqueueDueSchedules()).toBe(0);
    expect(await captures()).toHaveLength(1);
    closeTo((await getSchedule(s.id)).nextRunAt, 7 * DAY);
  });

  test('schedules pause when the site is excluded or the account is suspended', async () => {
    const s1 = await sched.createSchedule(maya, PAGE, 'weekly');
    const bo = await makeUser('bo');
    const s2 = await sched.createSchedule(bo, 'https://other.example.net/', 'monthly');
    await db.insert(schema.archiveExclusions).values({ host: 'example.org', reason: 'owner request' });
    await db.update(schema.users).set({ status: 'suspended' }).where(eq(schema.users.id, bo.id));
    expect(await sched.enqueueDueSchedules()).toBe(0);
    expect((await getSchedule(s1.id)).pausedReason).toMatch(/site owner/);
    expect((await getSchedule(s2.id)).pausedReason).toMatch(/account/);
    await expect(sched.resumeSchedule(s1.id, maya)).rejects.toMatchObject({ status: 403 });
  });

  test('after three failed runs in a row the schedule pauses and the owner is emailed', async () => {
    const s = await sched.createSchedule(maya, PAGE, 'weekly');
    for (let run = 1; run <= 3; run++) {
      await makeDue(s.id);
      expect(await sched.enqueueDueSchedules()).toBe(1);
      const job = (await captures()).at(-1)!;
      await failJob({ ...job, attempts: 3 }, 'The site did not respond in time.', false);
      expect((await getSchedule(s.id)).failures).toBe(run);
    }
    const paused = await getSchedule(s.id);
    expect(paused.pausedAt).toBeInstanceOf(Date);
    expect(paused.pausedReason).toContain('3 failed attempts');
    expect(outbox).toHaveLength(1);
    expect(outbox[0]).toMatchObject({ to: 'maya@example.org', subject: 'A scheduled archive has been paused' });
    await makeDue(s.id);
    expect(await sched.enqueueDueSchedules()).toBe(0);
    // Resuming starts the count again
    expect((await sched.resumeSchedule(s.id, maya)).failures).toBe(0);
  });

  test('a retry that will run again does not count as a failed run', async () => {
    const s = await sched.createSchedule(maya, PAGE, 'weekly');
    await sched.enqueueDueSchedules();
    const job = (await captures())[0];
    await failJob({ ...job, attempts: 1 }, 'Timed out', false);
    expect((await getSchedule(s.id)).failures).toBe(0);
  });

  test('the member list shows the last run and how many copies exist', async () => {
    const s = await sched.createSchedule(maya, PAGE, 'weekly');
    await sched.enqueueDueSchedules();
    const [row] = await sched.listSchedules(maya.id);
    expect(row).toMatchObject({ schedule: { id: s.id }, copies: 0, lastCapture: { status: 'queued' }, latest: null });
  });
});

describe('popular pages for administrators', () => {
  test('pages several people archived are suggested until someone schedules them', async () => {
    const sam = await makeUser('sam');
    for (const u of [maya, sam, maya]) {
      await db.insert(schema.captures).values({ userId: u.id, url: PAGE, urlKey: KEY, status: 'done' });
    }
    await db.insert(schema.captures).values({ userId: maya.id, url: 'https://once.example.org/', urlKey: 'once.example.org', status: 'done' });
    const popular = await sched.popularUnscheduled();
    expect(popular).toEqual([expect.objectContaining({ url: PAGE, people: 2, copies: 3 })]);

    await sched.createSchedule(admin, PAGE, 'monthly');
    expect(await sched.popularUnscheduled()).toEqual([]);
    expect(await sched.scheduleOverview()).toMatchObject({ active: 1, paused: 0, pages: 1, dueToday: 1 });
  });
});
