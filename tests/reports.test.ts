/**
 * Reports and takedowns (FR-16, FR-17, NFR-16): anyone can report an item or an archived copy,
 * gets a reference number, and administrators take content down or keep it with a note.
 */
import { beforeEach, describe, expect, test } from 'vitest';
import { eq } from 'drizzle-orm';
import { db, schema } from '@/db';
import { createSession } from '@/lib/server/session';
import { outbox } from '@/lib/server/mailer';
import * as reports from '@/lib/server/reports';
import { getItem, updateItem } from '@/lib/server/items';
import { getSnapshot } from '@/lib/server/archive';
import { toPublicUser } from '@/lib/server/auth';
import { reportAction } from '@/app/report/actions';
import { resolveReportAction } from '@/app/admin/report-actions';
import { jar, RedirectError } from './helpers/setup';
import { resetDb } from './helpers/db';

const SHA = 'a'.repeat(64);

async function makeUser(username: string, role: 'user' | 'admin' = 'user') {
  const [u] = await db.insert(schema.users).values({ username, email: `${username}@example.org`, passwordHash: 'x', role, status: 'active', totpEnabledAt: role === 'admin' ? new Date() : null }).returning();
  return u;
}

async function actAs(user: { id: number } | null) {
  jar.clear();
  if (user) await createSession(user.id, 'vitest');
}

function form(values: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(values)) fd.set(k, v);
  return fd;
}

/** Runs the report form and returns the reference it redirects to, or the form state. */
async function submitReport(values: Record<string, string>) {
  try {
    return { state: await reportAction({}, form(values)) };
  } catch (err) {
    if (err instanceof RedirectError) return { reference: new URL(err.url, 'http://x').searchParams.get('ref')! };
    throw err;
  }
}

let owner: Awaited<ReturnType<typeof makeUser>>;
let admin: Awaited<ReturnType<typeof makeUser>>;
let item: typeof schema.items.$inferSelect;
let snapshot: typeof schema.snapshots.$inferSelect;

beforeEach(async () => {
  await resetDb();
  outbox.length = 0;
  owner = await makeUser('maya');
  admin = await makeUser('root', 'admin');
  await db.insert(schema.resources).values({ sha256: SHA, mime: 'text/plain', sizeBytes: 5, storagePath: 'x', refcount: 2 });
  [item] = await db.insert(schema.items).values({
    slug: 'harbour-photo', ownerId: owner.id, title: 'Harbour at noon', type: 'images', license: 'cc-by-4.0',
    status: 'approved', sha256: SHA, sizeBytes: 5, mime: 'image/png', publishedAt: new Date(),
  }).returning();
  [snapshot] = await db.insert(schema.snapshots).values({
    url: 'https://example.org/', urlKey: 'example.org', host: 'example.org', finalUrl: 'https://example.org/',
    httpStatus: 200, title: 'Example', htmlSha256: SHA,
  }).returning();
  await actAs(null);
});

describe('references and privacy', () => {
  test('references are readable and forgiving to type', () => {
    const ref = reports.newReference();
    expect(ref).toMatch(/^OA-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/);
    expect(reports.normalizeReference(ref.toLowerCase().replace(/-/g, ' '))).toBe(ref);
    expect(reports.normalizeReference('OA-0000-1111')).toBeNull(); // 0 and 1 are never used
    expect(reports.normalizeReference('nope')).toBeNull();
  });

  test('only a shortened IP address is kept', () => {
    expect(reports.shortenIp('203.0.113.7')).toBe('203.0.113.0/24');
    expect(reports.shortenIp('2001:db8:85a3:8d3:1319:8a2e:370:7348')).toBe('2001:db8:85a3::/48');
    expect(reports.shortenIp('unknown')).toBeNull();
  });
});

describe('reporting (FR-16)', () => {
  test('a guest reports an item and gets a reference by email', async () => {
    const { reference } = await submitReport({ item: item.slug, reason: 'error', details: 'The creator name is misspelled.', email: 'Visitor@Example.org' });
    expect(reference).toMatch(/^OA-/);
    const [row] = await db.select().from(schema.reports).where(eq(schema.reports.reference, reference!));
    expect(row).toMatchObject({ itemId: item.id, snapshotId: null, status: 'open', reporterEmail: 'visitor@example.org', ipPrefix: '203.0.113.0/24', targetLabel: 'Harbour at noon' });
    expect(outbox.at(-1)).toMatchObject({ to: 'visitor@example.org', subject: `We received your report ${reference}` });
    expect(await reports.reportStatus(reference!.toLowerCase())).toMatchObject({ status: 'open', reason: 'error' });
  });

  test('copyright reports need a name, an email and the good-faith statement', async () => {
    const { state } = await submitReport({ item: item.slug, reason: 'copyright', details: 'This is my photo, published on my site.' });
    expect(state?.errors).toMatchObject({ name: expect.any(String), email: expect.any(String), goodFaith: expect.any(String) });
    const ok = await submitReport({ item: item.slug, reason: 'copyright', details: 'This is my photo, published on my site.', name: 'Ana Lee', email: 'ana@example.org', goodFaith: 'on' });
    expect(ok.reference).toBeDefined();
  });

  test('validates the reason and details, and only public content can be reported', async () => {
    const { state } = await submitReport({ item: item.slug, reason: 'boring', details: 'short' });
    expect(Object.keys(state?.errors ?? {}).sort()).toEqual(['details', 'reason']);
    await db.update(schema.items).set({ status: 'pending' }).where(eq(schema.items.id, item.id));
    expect((await submitReport({ item: item.slug, reason: 'error', details: 'Something is wrong here.' })).state?.error).toMatch(/no longer available/);
  });

  test('a signed-in member is linked to the report and emailed at their address', async () => {
    const member = await makeUser('sam');
    await actAs(member);
    const { reference } = await submitReport({ snapshot: String(snapshot.id), reason: 'privacy', details: 'Shows my home address in the footer.' });
    const [row] = await db.select().from(schema.reports).where(eq(schema.reports.reference, reference!));
    expect(row).toMatchObject({ reporterId: member.id, reporterEmail: 'sam@example.org', snapshotId: snapshot.id });
  });

  test('limits how many reports one network can send per hour', async () => {
    for (let i = 0; i < 10; i++) await submitReport({ item: item.slug, reason: 'other', details: `Report number ${i} about this.` });
    expect((await submitReport({ item: item.slug, reason: 'other', details: 'One report too many.' })).state?.error).toMatch(/last hour/);
  });
});

describe('handling reports (FR-17)', () => {
  test('taking down an item closes every open report about it and tells everyone', async () => {
    const a = await submitReport({ item: item.slug, reason: 'copyright', details: 'My photo, used without permission.', name: 'Ana Lee', email: 'ana@example.org', goodFaith: 'on' });
    const b = await submitReport({ item: item.slug, reason: 'other', details: 'I think this is copied from somewhere.', email: 'bo@example.org' });
    const [first] = await db.select().from(schema.reports).where(eq(schema.reports.reference, a.reference!));
    outbox.length = 0;

    await actAs(admin);
    expect(await resolveReportAction(first.id, {}, form({ decision: 'takedown', note: 'x' }))).toMatchObject({ errors: { note: expect.any(String) } });
    const state = await resolveReportAction(first.id, {}, form({ decision: 'takedown', note: 'Removed at the rights holder’s request.' }));
    expect(state).toMatchObject({ ok: true, message: expect.stringMatching(/2 reports were closed/) });

    // The item is gone for the public but the owner still sees it, and cannot quietly resubmit it
    expect(await getItem(item.slug, null)).toBeNull();
    const ownerUser = toPublicUser(owner);
    expect(await getItem(item.slug, ownerUser)).toMatchObject({ status: 'removed', rejectionReason: 'Removed at the rights holder’s request.' });
    expect(await updateItem(item.slug, ownerUser, { title: 'Harbour again', type: 'images', license: 'cc-by-4.0', language: 'en' })).toBeNull();

    expect(await reports.reportStatus(b.reference!)).toMatchObject({ status: 'actioned', resolution: 'Removed at the rights holder’s request.' });
    expect(outbox.map((m) => m.to).sort()).toEqual(['ana@example.org', 'bo@example.org', 'maya@example.org']);
    expect(await reports.countOpenReports()).toBe(0);
    const log = await db.select().from(schema.auditLog).where(eq(schema.auditLog.action, 'report.takedown'));
    expect(log).toHaveLength(1);

    // Handling it twice is refused
    expect(await resolveReportAction(first.id, {}, form({ decision: 'dismiss', note: 'Changed my mind.' }))).toMatchObject({ error: /already handled/ });
  });

  test('taking down an archived copy hides it', async () => {
    const { reference } = await submitReport({ snapshot: String(snapshot.id), reason: 'abuse', details: 'This page contains threats.' });
    const [row] = await db.select().from(schema.reports).where(eq(schema.reports.reference, reference!));
    await reports.resolveReport(row.id, toPublicUser(admin), 'takedown', 'Threatening content.');
    expect(await getSnapshot(snapshot.id)).toBeNull();
  });

  test('dismissing keeps the content online and closes only that report', async () => {
    const a = await submitReport({ item: item.slug, reason: 'error', details: 'The year looks wrong to me.', email: 'cy@example.org' });
    await submitReport({ item: item.slug, reason: 'other', details: 'Another, separate concern.' });
    const [row] = await db.select().from(schema.reports).where(eq(schema.reports.reference, a.reference!));
    await reports.resolveReport(row.id, toPublicUser(admin), 'dismiss', 'The year matches the original source.');
    expect(await getItem(item.slug, null)).not.toBeNull();
    expect(await reports.reportStatus(a.reference!)).toMatchObject({ status: 'dismissed' });
    expect(await reports.countOpenReports()).toBe(1);
    expect(outbox.at(-1)).toMatchObject({ to: 'cy@example.org', text: expect.stringContaining('keep it online') });
  });

  test('members cannot handle reports', async () => {
    const { reference } = await submitReport({ item: item.slug, reason: 'error', details: 'Something is wrong here.' });
    const [row] = await db.select().from(schema.reports).where(eq(schema.reports.reference, reference!));
    await actAs(owner);
    expect(await resolveReportAction(row.id, {}, form({ decision: 'takedown', note: 'Removing my own report.' }))).toMatchObject({ error: /Only administrators/ });
    await expect(reports.resolveReport(row.id, toPublicUser(owner), 'takedown', 'Nope, not allowed.')).rejects.toThrow(/Only administrators/);
  });
});
