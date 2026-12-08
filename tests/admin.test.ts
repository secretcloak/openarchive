/**
 * Account management (FR-26) and usage statistics (FR-27).
 */
import { beforeEach, describe, expect, test } from 'vitest';
import { eq } from 'drizzle-orm';
import { db, schema } from '@/db';
import { createSession, readSession } from '@/lib/server/session';
import { authenticate, toPublicUser } from '@/lib/server/auth';
import { outbox } from '@/lib/server/mailer';
import * as admin from '@/lib/server/users-admin';
import { recordMetric, siteTotals, usageTrends, TREND_DAYS } from '@/lib/server/stats';
import { manageUserAction } from '@/app/admin/user-actions';
import { jar } from './helpers/setup';
import { resetDb } from './helpers/db';

async function makeUser(username: string, role: 'user' | 'admin' = 'user', status: 'active' | 'unverified' = 'active') {
  const [u] = await db.insert(schema.users).values({ username, email: `${username}@example.org`, passwordHash: 'x', role, status, totpEnabledAt: role === 'admin' ? new Date() : null }).returning();
  return toPublicUser(u);
}

async function actAs(user: { id: number } | null) {
  jar.clear();
  if (user) await createSession(user.id, 'vitest');
}

const form = (v: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, x] of Object.entries(v)) fd.set(k, x);
  return fd;
};

let root: Awaited<ReturnType<typeof makeUser>>;
let maya: Awaited<ReturnType<typeof makeUser>>;

beforeEach(async () => {
  await resetDb();
  outbox.length = 0;
  root = await makeUser('root', 'admin');
  maya = await makeUser('maya');
});

describe('account management (FR-26)', () => {
  test('suspending logs the person out, blocks log-in and tells them; restoring undoes it', async () => {
    await actAs(maya);
    expect(await readSession()).not.toBeNull();
    const mayaJar = new Map(jar);

    await actAs(root);
    expect(await manageUserAction(maya.id, {}, form({ op: 'suspend', reason: 'no' }))).toMatchObject({ error: /at least 5/ });
    expect(await manageUserAction(maya.id, {}, form({ op: 'suspend', reason: 'Spam uploads.' }))).toMatchObject({ ok: true });

    const [row] = await db.select().from(schema.users).where(eq(schema.users.id, maya.id));
    expect(row).toMatchObject({ status: 'suspended', suspendedReason: 'Spam uploads.' });
    jar.clear();
    for (const [k, v] of mayaJar) jar.set(k, v);
    expect(await readSession()).toBeNull();
    expect(outbox.at(-1)).toMatchObject({ to: 'maya@example.org', text: expect.stringContaining('Spam uploads.') });

    await actAs(root);
    expect(await manageUserAction(maya.id, {}, form({ op: 'restore' }))).toMatchObject({ ok: true });
    const [after] = await db.select().from(schema.users).where(eq(schema.users.id, maya.id));
    expect(after).toMatchObject({ status: 'active', suspendedAt: null, suspendedReason: null });
    const audit = await db.select({ action: schema.auditLog.action }).from(schema.auditLog);
    expect(audit.map((a) => a.action)).toEqual(expect.arrayContaining(['user.suspend', 'user.restore']));
  });

  test('a suspended person cannot log in', async () => {
    const argon2 = await import('argon2');
    await db.update(schema.users).set({ passwordHash: await argon2.hash('correct horse battery') }).where(eq(schema.users.id, maya.id));
    await admin.suspendUser(maya.id, root, 'Breaking the rules.');
    expect(await authenticate('maya', 'correct horse battery')).toMatchObject({ ok: false, code: 'suspended' });
  });

  test('changing roles ends sessions; guards against self-changes and losing the last admin', async () => {
    await admin.setRole(maya.id, root, 'admin');
    expect((await db.select().from(schema.users).where(eq(schema.users.id, maya.id)))[0].role).toBe('admin');
    await admin.setRole(maya.id, root, 'user');

    await expect(admin.suspendUser(root.id, root, 'Testing myself.')).rejects.toThrow(/your own account/);
    await expect(admin.setRole(root.id, root, 'user')).rejects.toThrow(/your own account/);
    const other = await makeUser('other', 'admin');
    await db.update(schema.users).set({ status: 'suspended' }).where(eq(schema.users.id, root.id));
    // With root suspended, `other` is the only active admin left
    await expect(admin.suspendUser(other.id, { ...maya, role: 'admin' }, 'Last one.')).rejects.toThrow(/last active administrator/);

    const pending = await makeUser('newbie', 'user', 'unverified');
    await expect(admin.setRole(pending.id, other, 'admin')).rejects.toThrow(/Only active accounts/);
  });

  test('members cannot manage accounts', async () => {
    await actAs(maya);
    expect(await manageUserAction(root.id, {}, form({ op: 'suspend', reason: 'Takeover attempt.' }))).toMatchObject({ error: /Only administrators/ });
    await expect(admin.setRole(root.id, maya, 'user')).rejects.toThrow(/Only administrators/);
  });

  test('lists and filters accounts, with search that treats % literally', async () => {
    await makeUser('pending_pat', 'user', 'unverified');
    await admin.suspendUser(maya.id, root, 'Spam uploads.');
    expect((await admin.listUsers()).total).toBe(3);
    expect((await admin.listUsers({ filter: 'suspended' })).users.map((u) => u.username)).toEqual(['maya']);
    expect((await admin.listUsers({ filter: 'admin' })).users.map((u) => u.username)).toEqual(['root']);
    expect((await admin.listUsers({ q: 'PAT' })).users.map((u) => u.username)).toEqual(['pending_pat']);
    expect((await admin.listUsers({ q: '%' })).total).toBe(0);
    expect(await admin.userCounts()).toEqual({ all: 3, active: 1, unverified: 1, suspended: 1, admin: 1 });
  });
});

describe('statistics (FR-27)', () => {
  test('30-day trends with the previous period for comparison', async () => {
    await recordMetric('search');
    await recordMetric('search');
    await db.insert(schema.siteDailyStats).values({ day: new Date(Date.now() - 40 * 86400_000).toISOString().slice(0, 10), metric: 'search', count: 5 });
    const trends = await usageTrends();
    const searches = trends.find((s) => s.key === 'searches')!;
    expect(searches.days).toHaveLength(TREND_DAYS);
    expect(searches).toMatchObject({ total: 2, previous: 5 });
    expect(searches.days.at(-1)!.value).toBe(2);
    expect(trends.find((s) => s.key === 'registrations')!.total).toBe(2);
    expect(trends.map((s) => s.key)).toEqual(['uploads', 'downloads', 'searches', 'captures', 'views', 'registrations', 'api']);
  });

  test('site totals', async () => {
    expect(await siteTotals()).toMatchObject({ active_users: 2, suspended_users: 0, published_items: 0, open_reports: 0 });
  });
});
