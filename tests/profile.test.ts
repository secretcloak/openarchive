/** FR-04: profiles, profile pictures, data export and deleting your own account. */
import { existsSync } from 'node:fs';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, test } from 'vitest';
import { db, schema } from '@/db';
import { hashPassword, toPublicUser } from '@/lib/server/auth';
import { blobPath } from '@/lib/server/storage';
import { outbox } from '@/lib/server/mailer';
import * as profile from '@/lib/server/profile';
import { GET as avatarRoute } from '@/app/u/[username]/avatar/route';
import { GET as exportRoute } from '@/app/account/export/route';
import { createSession } from '@/lib/server/session';
import { accessFor } from '@/lib/access';
import { initials } from '@/components/Avatar';
import { jar } from './helpers/setup';
import { resetDb } from './helpers/db';
import { png, pdf } from '../scripts/sample-files';

const PASSWORD = 'correct horse battery';
let passwordHash = '';

async function makeUser(username: string, role: 'user' | 'admin' = 'user') {
  passwordHash ||= await hashPassword(PASSWORD);
  const [u] = await db.insert(schema.users).values({ username, email: `${username}@example.org`, passwordHash, role, status: 'active' }).returning();
  return toPublicUser(u);
}

const reload = async (id: number) => (await db.select().from(schema.users).where(eq(schema.users.id, id)))[0];
const square = (r: number) => png(64, 64, () => [r, 120, 200]);

async function addItem(ownerId: number, slug: string, status: 'approved' | 'pending', body = slug) {
  const file = pdf(body, ['x']);
  const { storeUpload } = await import('@/lib/server/storage');
  const stored = await storeUpload(file, `${slug}.pdf`, 10_000_000);
  await db.insert(schema.resources).values({ sha256: stored.sha256, mime: stored.mime, sizeBytes: stored.size, storagePath: stored.path, refcount: 1 })
    .onConflictDoNothing();
  await db.insert(schema.items).values({
    slug, ownerId, title: slug, type: 'texts', license: 'cc0-1.0', status, sha256: stored.sha256, sizeBytes: stored.size, mime: stored.mime,
    publishedAt: status === 'approved' ? new Date() : null,
  });
  return stored;
}

beforeEach(async () => {
  await resetDb();
  jar.clear();
  outbox.length = 0;
});

describe('profile details', () => {
  test('saves a tidy display name and bio, and empty values clear them', async () => {
    const maya = await makeUser('maya');
    await profile.updateProfile(maya, { displayName: '  Maya   López ', bio: 'Collects\r\n\r\n\r\n\r\nfolk songs.' });
    expect(await reload(maya.id)).toMatchObject({ displayName: 'Maya López', bio: 'Collects\n\nfolk songs.' });
    await profile.updateProfile(maya, { displayName: '', bio: '   ' });
    expect(await reload(maya.id)).toMatchObject({ displayName: null, bio: null });
  });

  test('rejects names that are too long or contain invisible characters', async () => {
    const maya = await makeUser('maya');
    await expect(profile.updateProfile(maya, { displayName: 'x'.repeat(61), bio: '' })).rejects.toMatchObject({ errors: { displayName: expect.any(String) } });
    await expect(profile.updateProfile(maya, { displayName: 'Ad‮min', bio: '' })).rejects.toMatchObject({ errors: { displayName: expect.any(String) } });
    await expect(profile.updateProfile(maya, { displayName: 'Maya', bio: 'y'.repeat(501) })).rejects.toMatchObject({ errors: { bio: expect.any(String) } });
  });

  test('the public profile shows only active members, published items and public collections', async () => {
    const maya = await makeUser('maya');
    await addItem(maya.id, 'shown', 'approved');
    await addItem(maya.id, 'hidden', 'pending', 'other');
    await db.insert(schema.collections).values([
      { ownerId: maya.id, slug: 'pubpubpub1', title: 'Songs', visibility: 'public' },
      { ownerId: maya.id, slug: 'privpriv12', title: 'Secret', visibility: 'private' },
    ]);
    const [shown] = await db.select().from(schema.items).where(eq(schema.items.slug, 'shown'));
    const cols = await db.select().from(schema.collections);
    await db.insert(schema.collectionItems).values(cols.map((c) => ({ collectionId: c.id, itemId: shown.id })));

    const p = await profile.getPublicProfile('MAYA');
    expect(p?.uploads.map((i) => i.slug)).toEqual(['shown']);
    expect(p?.totals.count).toBe(1);
    expect(p).not.toHaveProperty('email');
    const { publicCollectionsByOwner } = await import('@/lib/server/collections');
    expect((await publicCollectionsByOwner(maya.id)).map((c) => c.title)).toEqual(['Songs']);

    await db.update(schema.users).set({ status: 'suspended' }).where(eq(schema.users.id, maya.id));
    expect(await profile.getPublicProfile('maya')).toBeNull();
  });

  test('profile pages are public, editing pages are not', () => {
    expect(accessFor('/u/maya')).toBe('public');
    expect(accessFor('/u/maya/avatar')).toBe('public');
    expect(accessFor('/upload')).toBe('user');
    expect(accessFor('/account/profile')).toBe('user');
    expect(accessFor('/account/export')).toBe('user');
    expect(accessFor('/account-deleted')).toBe('public');
  });

  test('initials for the picture placeholder', () => {
    expect(initials('Maya López')).toBe('ML');
    expect(initials('maya_lopez_jr')).toBe('MJ');
    expect(initials('bo')).toBe('BO');
  });
});

describe('profile pictures', () => {
  test('stores a picture, serves it with safe headers and replaces the old file', async () => {
    const maya = await makeUser('maya');
    const first = await profile.setAvatar(maya, square(10));
    expect(existsSync(blobPath(first))).toBe(true);

    const res = await avatarRoute(new Request(`http://x/u/maya/avatar?v=${first.slice(0, 12)}`), { params: Promise.resolve({ username: 'maya' }) } as never);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/png');
    expect(res.headers.get('cache-control')).toContain('immutable');
    expect(res.headers.get('content-security-policy')).toContain('sandbox');
    const cached = await avatarRoute(new Request('http://x/u/maya/avatar', { headers: { 'if-none-match': `"${first}"` } }), { params: Promise.resolve({ username: 'maya' }) } as never);
    expect(cached.status).toBe(304);

    const second = await profile.setAvatar(maya, square(200));
    expect(second).not.toBe(first);
    expect(existsSync(blobPath(first))).toBe(false);
    expect(await db.select().from(schema.resources).where(eq(schema.resources.sha256, first))).toEqual([]);

    await profile.removeAvatar(maya);
    expect((await reload(maya.id)).avatarSha256).toBeNull();
    expect(existsSync(blobPath(second))).toBe(false);
    const gone = await avatarRoute(new Request('http://x/u/maya/avatar'), { params: Promise.resolve({ username: 'maya' }) } as never);
    expect(gone.status).toBe(404);
  });

  test('a picture shared with an upload is kept while the upload uses it', async () => {
    const maya = await makeUser('maya');
    const pic = square(42);
    const sha = await profile.setAvatar(maya, pic);
    // The same image also uploaded as a library item
    await db.update(schema.resources).set({ refcount: 2 }).where(eq(schema.resources.sha256, sha));
    await profile.removeAvatar(maya);
    expect(existsSync(blobPath(sha))).toBe(true);
    expect((await db.select().from(schema.resources).where(eq(schema.resources.sha256, sha)))[0].refcount).toBe(1);
  });

  test('only JPEG, PNG and WebP pictures under 2 MB', async () => {
    const maya = await makeUser('maya');
    await expect(profile.setAvatar(maya, pdf('x', ['y']))).rejects.toMatchObject({ errors: { avatar: 'Use a JPEG, PNG or WebP picture.' } });
    await expect(profile.setAvatar(maya, Buffer.alloc(profile.AVATAR_MAX_BYTES + 1))).rejects.toMatchObject({ errors: { avatar: 'Use a picture under 2 MB.' } });
    await expect(profile.setAvatar(maya, Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'))).rejects.toThrow();
    expect((await reload(maya.id)).avatarSha256).toBeNull();
  });
});

describe('downloading your data', () => {
  test('includes the account and what belongs to it, never secrets', async () => {
    const maya = await makeUser('maya');
    await profile.updateProfile(maya, { displayName: 'Maya', bio: 'Hi' });
    await addItem(maya.id, 'mine', 'pending');
    const [item] = await db.select().from(schema.items);
    await db.insert(schema.favorites).values({ userId: maya.id, itemId: item.id });
    const [c] = await db.insert(schema.collections).values({ ownerId: maya.id, slug: 'abcabcabc1', title: 'Reading', visibility: 'private' }).returning();
    await db.insert(schema.collectionItems).values({ collectionId: c.id, itemId: item.id, note: 'chapter 2' });
    await db.insert(schema.captures).values({ userId: maya.id, url: 'https://example.org/', urlKey: 'example.org' });
    await createSession(maya.id, 'vitest');

    const res = await exportRoute();
    expect(res.status).toBe(200);
    expect(res.headers.get('content-disposition')).toMatch(/^attachment; filename="openarchive-maya-\d{4}-\d{2}-\d{2}\.json"$/);
    const text = await res.text();
    const data = JSON.parse(text);
    expect(data.account).toMatchObject({ username: 'maya', email: 'maya@example.org', display_name: 'Maya', bio: 'Hi' });
    expect(data.uploads).toEqual([expect.objectContaining({ id: 'mine', status: 'pending', url: 'http://localhost:3000/items/mine' })]);
    expect(data.favorites).toHaveLength(1);
    expect(data.collections[0]).toMatchObject({ title: 'Reading', items: [{ item: 'mine', note: 'chapter 2' }] });
    expect(data.archive_requests).toHaveLength(1);
    expect(data.active_sessions).toHaveLength(1);
    expect(text).not.toContain(passwordHash);
    expect(text).not.toMatch(/password_?hash|token/i);
  });

  test('needs a session and is rate limited', async () => {
    expect((await exportRoute()).status).toBe(401);
    const maya = await makeUser('maya');
    await createSession(maya.id, 'vitest');
    for (let i = 0; i < 5; i++) expect((await exportRoute()).status).toBe(200);
    expect((await exportRoute()).status).toBe(429);
  });
});

describe('deleting your account', () => {
  test('needs the password and the typed username', async () => {
    const maya = await makeUser('maya');
    await expect(profile.deleteAccount(maya, { password: 'wrong', confirm: 'maya' })).rejects.toMatchObject({ errors: { password: expect.any(String) } });
    await expect(profile.deleteAccount(maya, { password: PASSWORD, confirm: 'mia' })).rejects.toMatchObject({ errors: { confirm: expect.any(String) } });
    expect(await reload(maya.id)).toBeDefined();
  });

  test('removes the account, its picture and uploads, and keeps the archive', async () => {
    const maya = await makeUser('maya');
    const bo = await makeUser('bo');
    const pub = await addItem(maya.id, 'published', 'approved');
    await addItem(maya.id, 'waiting', 'pending', 'other');
    const pic = await profile.setAvatar(maya, square(7));
    const [item] = await db.select().from(schema.items).where(eq(schema.items.slug, 'published'));
    await db.insert(schema.favorites).values({ userId: bo.id, itemId: item.id });
    const [cap] = await db.insert(schema.captures).values({ userId: maya.id, url: 'https://example.org/', urlKey: 'example.org' }).returning();
    await createSession(maya.id, 'vitest');

    const result = await profile.deleteAccount(maya, { password: PASSWORD, confirm: 'MAYA' });
    expect(result).toEqual({ uploadsDeleted: 2, uploadsKept: 0 });
    expect(await reload(maya.id)).toBeUndefined();
    expect(await db.select().from(schema.items)).toEqual([]);
    expect(await db.select().from(schema.sessions)).toEqual([]);
    expect(existsSync(blobPath(pic))).toBe(false);
    expect(existsSync(blobPath(pub.sha256))).toBe(false);
    expect((await db.select().from(schema.captures).where(eq(schema.captures.id, cap.id)))[0].userId).toBeNull();
    const [log] = await db.select().from(schema.auditLog).where(eq(schema.auditLog.action, 'account.delete'));
    expect(log).toMatchObject({ actorId: null, target: `user:${maya.id}` });
    expect(outbox.at(-1)).toMatchObject({ to: 'maya@example.org', subject: 'Your OpenArchive account has been deleted' });
  });

  test('can leave published uploads in the library without the name', async () => {
    const maya = await makeUser('maya');
    await addItem(maya.id, 'published', 'approved');
    await addItem(maya.id, 'waiting', 'pending', 'other');
    expect(await profile.deleteAccount(maya, { password: PASSWORD, confirm: 'maya', keepPublished: true })).toEqual({ uploadsDeleted: 1, uploadsKept: 1 });
    const left = await db.select().from(schema.items);
    expect(left).toEqual([expect.objectContaining({ slug: 'published', ownerId: null, status: 'approved' })]);
  });

  test('the last administrator cannot delete their account', async () => {
    const admin = await makeUser('admin', 'admin');
    await expect(profile.deleteAccount(admin, { password: PASSWORD, confirm: 'admin' })).rejects.toMatchObject({ status: 409 });
    await makeUser('second', 'admin');
    await expect(profile.deleteAccount(admin, { password: PASSWORD, confirm: 'admin' })).resolves.toBeTruthy();
  });
});
