/**
 * Library: upload, moderation, visibility, search, files, editing and the public API
 * (FR-06 to FR-09, FR-11 to FR-15, FR-17, FR-28, NFR-13), against a real PostgreSQL database.
 */
import { existsSync } from 'node:fs';
import { beforeEach, describe, expect, test } from 'vitest';
import { eq } from 'drizzle-orm';
import { db, schema } from '@/db';
import { createSession } from '@/lib/server/session';
import { blobPath } from '@/lib/server/storage';
import * as items from '@/lib/server/items';
import { parseSearchParams } from '@/lib/library';
import { uploadAction, updateItemAction, deleteItemAction } from '@/app/items/actions';
import { moderateAction } from '@/app/admin/actions';
import { GET as fileRoute } from '@/app/items/[slug]/file/route';
import { GET as downloadRoute } from '@/app/items/[slug]/download/route';
import { GET as apiItems } from '@/app/api/v1/items/route';
import { GET as apiItem } from '@/app/api/v1/items/[slug]/route';
import { afterTasks, jar, RedirectError } from './helpers/setup';
import { resetDb } from './helpers/db';
import { images, pdf } from '../scripts/sample-files';

async function makeUser(username: string, role: 'user' | 'admin' = 'user') {
  const [u] = await db.insert(schema.users).values({
    username, email: `${username}@example.org`, passwordHash: 'x', role, status: 'active',
    // Administrators have two-step login on, or they act as members (FR-05)
    totpEnabledAt: role === 'admin' ? new Date() : null,
  }).returning();
  return u;
}

async function actAs(user: { id: number } | null) {
  jar.clear();
  if (user) await createSession(user.id, 'vitest');
}

async function run<T>(fn: () => Promise<T>): Promise<{ state?: T; redirect?: string }> {
  try {
    return { state: await fn() };
  } catch (err) {
    if (err instanceof RedirectError) return { redirect: err.url };
    throw err;
  }
}

function uploadForm(file: Blob | null, name: string, values: Record<string, string> = {}) {
  const fd = new FormData();
  const all = { title: 'The Sonnets', creator: 'William Shakespeare', type: 'texts', language: 'en', license: 'public-domain', year: '1609', tags: 'poetry, sonnet', declaration: 'on', description: 'All 154 sonnets.', ...values };
  for (const [k, v] of Object.entries(all)) fd.set(k, v);
  if (file) fd.set('file', file, name);
  return fd;
}

const ctx = (slug: string) => ({ params: Promise.resolve({ slug }) });
const slugFrom = (url = '') => url.match(/^\/items\/([a-z0-9-]+)/)?.[1] ?? '';

let maya: Awaited<ReturnType<typeof makeUser>>;
let admin: Awaited<ReturnType<typeof makeUser>>;

beforeEach(async () => {
  await resetDb();
  maya = await makeUser('maya');
  admin = await makeUser('root', 'admin');
  await actAs(maya);
});

async function uploadAs(file: Buffer, name: string, values: Record<string, string> = {}) {
  const res = await run(() => uploadAction({}, uploadForm(new Blob([new Uint8Array(file)]), name, values)));
  return { ...res, slug: slugFrom(res.redirect) };
}

async function publish(slug: string) {
  const item = await items.getItem(slug, admin);
  await items.moderate(item!.id, admin, 'approve');
}

describe('uploading (FR-14, FR-15, NFR-13)', () => {
  test('a member uploads a file; it is stored by hash and waits for review', async () => {
    const file = pdf('The Sonnets', ['Shall I compare thee to a summer’s day?']);
    const { redirect, slug } = await uploadAs(file, 'sonnets.pdf');
    expect(redirect).toMatch(/^\/items\/the-sonnets-[a-f0-9]{6}\?uploaded=1$/);
    const item = await items.getItem(slug, maya);
    expect(item).toMatchObject({ status: 'pending', mime: 'application/pdf', sizeBytes: file.length, tags: ['poetry', 'sonnet'], originalFilename: 'sonnets.pdf' });
    expect(existsSync(blobPath(item!.sha256))).toBe(true);
    // Pending items are hidden from guests and other members
    expect(await items.getItem(slug, null)).toBeNull();
    expect(await items.getItem(slug, await makeUser('sam') as never)).toBeNull();
    const [log] = await db.select().from(schema.auditLog).where(eq(schema.auditLog.action, 'item.upload'));
    expect(log.actorId).toBe(maya.id);
  });

  test('rejects disallowed file types, missing files and bad metadata, keeping the typed values', async () => {
    const bad = await uploadAs(Buffer.from('<script>alert(1)</script>'), 'page.pdf');
    expect(bad.state?.errors?.file).toMatch(/not supported/);
    expect(bad.state?.values?.title).toBe('The Sonnets');

    const none = await run(() => uploadAction({}, uploadForm(null, '')));
    expect(none.state?.errors?.file).toMatch(/Choose a file/);

    const meta = await uploadAs(images.grid(), 'grid.png', { license: 'all-rights-reserved', declaration: '' });
    expect(meta.state?.errors).toMatchObject({ license: expect.any(String), declaration: expect.any(String) });
    expect(await db.$count(schema.items)).toBe(0);
  });

  test('guests are sent to log in', async () => {
    await actAs(null);
    const res = await uploadAs(images.grid(), 'grid.png');
    expect(res.redirect).toBe('/login?next=/upload');
  });

  test('identical files are stored once and kept until the last item using them is deleted', async () => {
    const file = images.tide();
    const a = await uploadAs(file, 'a.png', { title: 'Tide A', type: 'images' });
    const b = await uploadAs(file, 'b.png', { title: 'Tide B', type: 'images' });
    const [res] = await db.select().from(schema.resources);
    expect(res.refcount).toBe(2);
    const path = blobPath(res.sha256);

    expect((await run(() => deleteItemAction(a.slug))).redirect).toBe('/account/uploads?deleted=1');
    expect(existsSync(path)).toBe(true);
    await run(() => deleteItemAction(b.slug));
    expect(existsSync(path)).toBe(false);
    expect(await db.$count(schema.resources)).toBe(0);
  });
});

describe('moderation (FR-17)', () => {
  test('admins approve uploads, which publishes them', async () => {
    const { slug } = await uploadAs(images.grid(), 'grid.png', { title: 'Colour grid', type: 'images' });
    const item = await items.getItem(slug, maya);

    // A member cannot moderate, even by calling the action directly
    expect((await moderateAction(item!.id, {}, new FormData())).error).toMatch(/Only administrators/);

    await actAs(admin);
    const fd = new FormData();
    fd.set('decision', 'approve');
    expect(await moderateAction(item!.id, {}, fd)).toMatchObject({ ok: true });
    const published = await items.getItem(slug, null);
    expect(published?.status).toBe('approved');
    expect(published?.publishedAt).toBeInstanceOf(Date);
  });

  test('a rejection needs a reason, which the uploader sees', async () => {
    const { slug } = await uploadAs(images.grid(), 'grid.png', { type: 'images' });
    const item = await items.getItem(slug, maya);
    await actAs(admin);
    const fd = new FormData();
    fd.set('decision', 'reject');
    expect((await moderateAction(item!.id, {}, fd)).errors?.reason).toBeTruthy();
    fd.set('reason', 'This image has no licence information.');
    await moderateAction(item!.id, {}, fd);
    expect(await items.getItem(slug, maya)).toMatchObject({ status: 'rejected', rejectionReason: 'This image has no licence information.' });
    expect(await items.getItem(slug, null)).toBeNull();
  });
});

describe('editing (FR-15)', () => {
  test('owners can edit; an edit sends a published item back to review', async () => {
    const { slug } = await uploadAs(images.grid(), 'grid.png', { type: 'images' });
    await publish(slug);
    const fd = uploadForm(null, '', { title: 'The Complete Sonnets', type: 'texts' });
    const res = await run(() => updateItemAction(slug, {}, fd));
    expect(res.redirect).toBe(`/items/${slug}?updated=1`);
    expect(await items.getItem(slug, maya)).toMatchObject({ title: 'The Complete Sonnets', status: 'pending' });
  });

  test('other members cannot edit or delete', async () => {
    const { slug } = await uploadAs(images.grid(), 'grid.png', { type: 'images' });
    await publish(slug);
    await actAs(await makeUser('mallory'));
    expect((await run(() => updateItemAction(slug, {}, uploadForm(null, '', { title: 'Hacked' })))).state?.error).toBeTruthy();
    await run(() => deleteItemAction(slug));
    expect(await items.getItem(slug, null)).toMatchObject({ title: 'The Sonnets' });
  });
});

describe('search (FR-11, FR-12, FR-13)', () => {
  beforeEach(async () => {
    const add = async (title: string, values: Record<string, string>) => publish((await uploadAs(pdf(title, [title]), 'f.pdf', { title, ...values })).slug);
    await add('Sonnets of William Shakespeare', { creator: 'William Shakespeare', year: '1609', tags: 'poetry' });
    await add('Maps of the Ancient World', { creator: 'Ptolemy', type: 'images', year: '150', license: 'cc0-1.0', tags: 'maps, history' });
    await add('Jazz Recordings 1920s', { creator: 'Various', type: 'audio', year: '1925', description: 'Early jazz from New Orleans.', tags: 'music' });
    await uploadAs(pdf('Hidden', ['x']), 'h.pdf', { title: 'Hidden Shakespeare draft' }); // pending: never in results
  });

  const find = (q: Record<string, string>) => items.search(parseSearchParams(q));

  test('ranks keyword matches and ignores unpublished items', async () => {
    const r = await find({ q: 'shakespeare' });
    expect(r.items.map((i) => i.title)).toEqual(['Sonnets of William Shakespeare']);
    expect(r.total).toBe(1);
  });

  test('matches description, tags and phrases', async () => {
    expect((await find({ q: 'new orleans' })).items[0]?.title).toBe('Jazz Recordings 1920s');
    expect((await find({ q: 'history' })).items[0]?.title).toBe('Maps of the Ancient World');
    expect((await find({ q: '"ancient world" -jazz' })).total).toBe(1);
  });

  test('forgives small typos (FR-13)', async () => {
    expect((await find({ q: 'shakespear sonets' })).items[0]?.title).toBe('Sonnets of William Shakespeare');
    expect((await find({ q: 'recordngs' })).items[0]?.title).toBe('Jazz Recordings 1920s');
    expect((await find({ q: 'jaz recordings' })).items[0]?.title).toBe('Jazz Recordings 1920s');
    // A misspelt creator finds their work even when the title does not mention them
    expect((await find({ q: 'ptolemey' })).items[0]?.title).toBe('Maps of the Ancient World');
  });

  test('filters by category, licence, tag and year, and sorts', async () => {
    expect((await find({ type: 'images' })).items.map((i) => i.title)).toEqual(['Maps of the Ancient World']);
    expect((await find({ license: 'public-domain' })).total).toBe(2);
    expect((await find({ tag: 'poetry' })).total).toBe(1);
    expect((await find({ year_from: '1900', year_to: '2000' })).items.map((i) => i.title)).toEqual(['Jazz Recordings 1920s']);
    expect((await find({ sort: 'title' })).items.map((i) => i.title)[0]).toBe('Jazz Recordings 1920s');
    expect((await find({ q: 'zzzzqqq' })).total).toBe(0);
  });

  test('home lists count published items per category (FR-06)', async () => {
    const lists = await items.homeLists();
    expect(lists.total).toBe(3);
    expect(lists.categoryCounts).toMatchObject({ texts: 1, images: 1, audio: 1, video: 0 });
    expect(lists.recent).toHaveLength(3);
  });
});

describe('files and downloads (FR-08, FR-09)', () => {
  test('serves files with safe headers, byte ranges and download counting', async () => {
    const file = images.dunes();
    const { slug } = await uploadAs(file, 'dunes.png', { title: 'Dunes', type: 'images' });

    // Pending: only the owner may fetch it, and it is never cached publicly
    const own = await fileRoute(new Request('http://x/file'), ctx(slug));
    expect(own.status).toBe(200);
    expect(own.headers.get('cache-control')).toContain('no-store');
    await actAs(null);
    expect((await fileRoute(new Request('http://x/file'), ctx(slug))).status).toBe(404);

    await publish(slug);
    const res = await fileRoute(new Request('http://x/file'), ctx(slug));
    expect(res.headers.get('content-type')).toBe('image/png');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('content-security-policy')).toContain('sandbox');
    expect(Buffer.from(await res.arrayBuffer())).toEqual(file);

    const part = await fileRoute(new Request('http://x/file', { headers: { range: 'bytes=0-9' } }), ctx(slug));
    expect(part.status).toBe(206);
    expect(part.headers.get('content-range')).toBe(`bytes 0-9/${file.length}`);
    expect((await part.arrayBuffer()).byteLength).toBe(10);
    expect((await fileRoute(new Request('http://x/file', { headers: { range: `bytes=${file.length}-` } }), ctx(slug))).status).toBe(416);

    const dl = await downloadRoute(new Request('http://x/download'), ctx(slug));
    expect(dl.headers.get('content-disposition')).toMatch(/^attachment; filename="dunes\.png"/);
    await dl.arrayBuffer();
    await Promise.all(afterTasks);
    expect((await items.getItem(slug, null))?.downloadCount).toBe(1);
  });
});

describe('public API (FR-28)', () => {
  test('lists and shows published items only, with licence and fingerprint', async () => {
    const { slug } = await uploadAs(pdf('Open Licences', ['x']), 'guide.pdf', { title: 'Open Licences Guide', license: 'cc-by-4.0' });
    await uploadAs(pdf('Secret', ['x']), 's.pdf', { title: 'Unreviewed' });
    await publish(slug);

    const list = await (await apiItems(new Request('http://x/api/v1/items?q=licences'))).json();
    expect(list.meta).toMatchObject({ total: 1, page: 1 });
    expect(list.data[0]).toMatchObject({
      id: slug, license: { id: 'cc-by-4.0', url: expect.stringContaining('creativecommons.org') },
      url: `http://localhost:3000/items/${slug}`, download_url: `http://localhost:3000/items/${slug}/download`,
    });

    const one = await apiItem(new Request(`http://x/api/v1/items/${slug}`), ctx(slug));
    expect(one.headers.get('access-control-allow-origin')).toBe('*');
    expect((await one.json()).data.sha256).toMatch(/^[a-f0-9]{64}$/);

    const missing = await apiItem(new Request('http://x/api/v1/items/nope'), ctx('nope'));
    expect(missing.status).toBe(404);
    expect(missing.headers.get('content-type')).toBe('application/problem+json');
  });
});
