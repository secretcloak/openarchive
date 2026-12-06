/**
 * Contact form and inbox (FR-29), sitemap and robots.txt (FR-30), and automatic clean-up of old
 * personal data (NFR-16).
 */
import { beforeEach, describe, expect, test } from 'vitest';
import { sql } from 'drizzle-orm';
import { db, schema } from '@/db';
import { toPublicUser } from '@/lib/server/auth';
import { outbox } from '@/lib/server/mailer';
import { createSession } from '@/lib/server/session';
import * as contact from '@/lib/server/contact';
import { robotsRules, sitemapEntries } from '@/lib/server/seo';
import { runRetention } from '@/lib/server/retention';
import { contactAction } from '@/app/(info)/contact/actions';
import { markHandledAction } from '@/app/admin/message-actions';
import { jar } from './helpers/setup';
import { resetDb } from './helpers/db';

const SHA = 'c'.repeat(64);
const good = { topic: 'general', name: 'Ada Visitor', email: 'ada@example.org', message: 'Hello, how do I cite an archived page?' };
const ctx = { user: null, ip: '203.0.113.7' };

async function makeUser(username: string, role: 'user' | 'admin' = 'user') {
  const [u] = await db.insert(schema.users).values({ username, email: `${username}@example.org`, passwordHash: 'x', role, status: 'active' }).returning();
  return toPublicUser(u);
}

function form(values: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(values)) fd.append(k, v);
  return fd;
}

beforeEach(async () => {
  await resetDb();
  outbox.length = 0;
  jar.clear();
});

describe('contact form (FR-29)', () => {
  test('saves the message, records the network only, and emails a receipt', async () => {
    const row = await contact.createContactMessage(good, ctx);
    expect(row).toMatchObject({ topic: 'general', name: 'Ada Visitor', email: 'ada@example.org', status: 'new', ipPrefix: '203.0.113.0/24' });
    expect(outbox).toHaveLength(1);
    expect(outbox[0]).toMatchObject({ to: 'ada@example.org', subject: 'We received your message' });
    expect(outbox[0].text).toContain(good.message);
    const [log] = await db.select().from(schema.auditLog);
    expect(log).toMatchObject({ action: 'contact.create', target: `contact:${row!.id}` });
  });

  test('explains what is wrong with each field', async () => {
    await expect(contact.createContactMessage({ topic: 'nope', name: '', email: 'not-an-email', message: 'short' }, ctx))
      .rejects.toMatchObject({ errors: { topic: expect.any(String), name: expect.any(String), email: expect.any(String), message: expect.any(String) } });
    expect(await db.select().from(schema.contactMessages)).toEqual([]);
  });

  test('silently drops messages from bots that fill the hidden field', async () => {
    expect(await contact.createContactMessage(good, { ...ctx, honeypot: 'https://spam.example' })).toBeNull();
    expect(await db.select().from(schema.contactMessages)).toEqual([]);
    expect(outbox).toEqual([]);
  });

  test('limits each network to five messages an hour', async () => {
    for (let i = 0; i < 5; i++) await contact.createContactMessage(good, { ...ctx, ip: `203.0.113.${i + 1}` });
    await expect(contact.createContactMessage(good, { ...ctx, ip: '203.0.113.99' })).rejects.toMatchObject({ status: 429 });
    // Another network is not affected
    await expect(contact.createContactMessage(good, { ...ctx, ip: '198.51.100.1' })).resolves.toBeTruthy();
  });

  test('the server action returns a confirmation, or the errors with what was typed', async () => {
    expect(await contactAction({}, form(good))).toMatchObject({ ok: true, message: expect.stringContaining('within 3 working days') });
    const bad = await contactAction({}, form({ ...good, email: 'nope' }));
    expect(bad).toMatchObject({ errors: { email: expect.any(String) }, values: { name: 'Ada Visitor', email: 'nope' } });
  });

  test('links the message to a signed-in member', async () => {
    const maya = await makeUser('maya');
    await createSession(maya.id, 'vitest');
    await contactAction({}, form(good));
    const [row] = await db.select().from(schema.contactMessages);
    expect(row.userId).toBe(maya.id);
  });
});

describe('admin inbox (FR-29)', () => {
  test('lists new messages oldest first and moves handled ones to the other list', async () => {
    const admin = await makeUser('root', 'admin');
    const first = await contact.createContactMessage(good, ctx);
    const second = await contact.createContactMessage({ ...good, topic: 'press', name: 'Bo' }, ctx);
    expect((await contact.listContactMessages('new')).map((r) => r.message.id)).toEqual([first!.id, second!.id]);
    expect(await contact.countNewMessages()).toBe(2);

    expect(await contact.markMessageHandled(first!.id, admin)).toBe(true);
    expect(await contact.markMessageHandled(first!.id, admin)).toBe(false); // already handled
    expect(await contact.countNewMessages()).toBe(1);
    const handled = await contact.listContactMessages('handled');
    expect(handled).toHaveLength(1);
    expect(handled[0]).toMatchObject({ message: { id: first!.id, status: 'handled', handledBy: admin.id }, handledByName: 'root' });
  });

  test('only administrators can mark messages as handled', async () => {
    const maya = await makeUser('maya');
    const msg = await contact.createContactMessage(good, ctx);
    await expect(contact.markMessageHandled(msg!.id, maya)).rejects.toMatchObject({ status: 403 });
    await createSession(maya.id, 'vitest');
    expect(await markHandledAction(msg!.id)).toMatchObject({ error: expect.any(String) });
    jar.clear();
    expect(await markHandledAction(msg!.id)).toMatchObject({ error: expect.any(String) });
    expect(await contact.countNewMessages()).toBe(1);
  });
});

describe('sitemap.xml and robots.txt (FR-30)', () => {
  test('lists fixed pages, published items and public collections that have items, and nothing private', async () => {
    const owner = await makeUser('maya');
    await db.insert(schema.resources).values({ sha256: SHA, mime: 'text/plain', sizeBytes: 1, storagePath: 'x', refcount: 3 });
    const mk = (slug: string, status: 'approved' | 'pending' | 'removed') => db.insert(schema.items).values({
      slug, title: slug, type: 'texts', license: 'public-domain', status, sha256: SHA, sizeBytes: 1, mime: 'text/plain', ownerId: owner.id,
      publishedAt: status === 'approved' ? new Date() : null,
    }).returning().then((r) => r[0]);
    const live = await mk('live-item', 'approved');
    await mk('waiting-item', 'pending');
    await mk('removed-item', 'removed');
    const coll = (slug: string, visibility: 'public' | 'unlisted' | 'private') =>
      db.insert(schema.collections).values({ slug, title: slug, ownerId: owner.id, visibility }).returning().then((r) => r[0]);
    for (const c of [await coll('publicaaaa', 'public'), await coll('unlistedaa', 'unlisted'), await coll('privateaaa', 'private')]) {
      await db.insert(schema.collectionItems).values({ collectionId: c.id, itemId: live.id });
    }
    await coll('emptypubli', 'public');

    const urls = (await sitemapEntries()).map((e) => e.url.replace('http://localhost:3000', ''));
    expect(urls).toEqual(expect.arrayContaining(['/', '/library/texts', '/about', '/help', '/privacy', '/items/live-item', '/collections/publicaaaa']));
    for (const hidden of ['/items/waiting-item', '/items/removed-item', '/collections/unlistedaa', '/collections/privateaaa', '/collections/emptypubli']) {
      expect(urls).not.toContain(hidden);
    }
    expect(new Set(urls).size).toBe(urls.length);
  });

  test('robots.txt points at the sitemap and keeps crawlers out of private and replay pages', () => {
    const r = robotsRules();
    expect(r.sitemap).toBe('http://localhost:3000/sitemap.xml');
    const rule = [r.rules].flat()[0];
    expect(rule.allow).toBe('/');
    expect(rule.disallow).toEqual(expect.arrayContaining(['/admin', '/account', '/api/', '/replay/', '/items/*/download']));
  });
});

describe('data retention (NFR-16)', () => {
  test('removes expired sessions, finished rate limits and correspondence older than two years', async () => {
    const maya = await makeUser('maya');
    const old = sql`now() - interval '800 days'`;
    await db.execute(sql`INSERT INTO sessions (id, user_id, expires_at, created_at) VALUES (${'e'.repeat(64)}, ${maya.id}, now() - interval '1 hour', now() - interval '15 days'), (${'l'.repeat(64)}, ${maya.id}, now() + interval '1 day', now())`);
    await db.execute(sql`INSERT INTO rate_limits (key, count, reset_at) VALUES ('old', 3, now() - interval '1 minute'), ('current', 1, now() + interval '1 hour')`);
    const recent = await contact.createContactMessage(good, ctx);
    const ancient = await contact.createContactMessage(good, ctx);
    await db.execute(sql`UPDATE contact_messages SET created_at = ${old} WHERE id = ${ancient!.id}`);
    await db.execute(sql`INSERT INTO reports (reference, target_label, reason, details, status, created_at) VALUES
      ('OA-AAAA-AAAA', 'x', 'other', 'old closed report', 'dismissed', ${old}),
      ('OA-BBBB-BBBB', 'x', 'other', 'old but still open', 'open', ${old}),
      ('OA-CCCC-CCCC', 'x', 'other', 'recent closed report', 'dismissed', now())`);

    const counts = await runRetention();
    expect(counts).toMatchObject({ sessions: 1, rateLimits: 1, reports: 1, contactMessages: 1 });
    expect((await db.select().from(schema.sessions)).map((s) => s.id)).toEqual(['l'.repeat(64)]);
    expect((await db.select().from(schema.rateLimits)).map((r) => r.key)).not.toContain('old');
    expect((await db.select().from(schema.contactMessages)).map((m) => m.id)).toEqual([recent!.id]);
    expect((await db.select().from(schema.reports)).map((r) => r.reference).sort()).toEqual(['OA-BBBB-BBBB', 'OA-CCCC-CCCC']);
    // Running again finds nothing more to do
    expect(await runRetention()).toMatchObject({ sessions: 0, rateLimits: 0, reports: 0, contactMessages: 0 });
  });
});
