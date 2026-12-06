/**
 * Favorites and collections (FR-25): save items, group them into private, link-only or public
 * collections, share them, and feature one on the home page.
 */
import { beforeEach, describe, expect, test } from 'vitest';
import { eq } from 'drizzle-orm';
import { db, schema } from '@/db';
import { createSession } from '@/lib/server/session';
import { toPublicUser } from '@/lib/server/auth';
import * as col from '@/lib/server/collections';
import { createCollectionAction, saveToCollectionsAction, toggleFavoriteAction, updateCollectionAction } from '@/app/collections/actions';
import { jar, RedirectError } from './helpers/setup';
import { resetDb } from './helpers/db';

const SHA = 'b'.repeat(64);

async function makeUser(username: string, role: 'user' | 'admin' = 'user') {
  const [u] = await db.insert(schema.users).values({ username, email: `${username}@example.org`, passwordHash: 'x', role, status: 'active' }).returning();
  return toPublicUser(u);
}

async function makeItem(slug: string, status: 'approved' | 'pending' = 'approved') {
  const [i] = await db.insert(schema.items).values({
    slug, title: `Item ${slug}`, type: 'texts', license: 'public-domain', status, sha256: SHA, sizeBytes: 5, mime: 'text/plain',
  }).returning();
  return i;
}

async function actAs(user: { id: number } | null) {
  jar.clear();
  if (user) await createSession(user.id, 'vitest');
}

function form(values: Record<string, string | string[]>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(values)) for (const x of [v].flat()) fd.append(k, x);
  return fd;
}

async function redirectOf(fn: () => Promise<unknown>) {
  try {
    await fn();
  } catch (err) {
    if (err instanceof RedirectError) return err.url;
    throw err;
  }
  return null;
}

let maya: Awaited<ReturnType<typeof makeUser>>;
let sam: Awaited<ReturnType<typeof makeUser>>;
let admin: Awaited<ReturnType<typeof makeUser>>;
let a: typeof schema.items.$inferSelect;
let b: typeof schema.items.$inferSelect;

beforeEach(async () => {
  await resetDb();
  maya = await makeUser('maya');
  sam = await makeUser('sam');
  admin = await makeUser('root', 'admin');
  await db.insert(schema.resources).values({ sha256: SHA, mime: 'text/plain', sizeBytes: 5, storagePath: 'x', refcount: 3 });
  a = await makeItem('sonnets');
  b = await makeItem('odes');
  await actAs(maya);
});

describe('favorites', () => {
  test('toggle a favorite and list it; taken-down items drop out', async () => {
    expect(await toggleFavoriteAction(a.id, a.slug)).toMatchObject({ ok: true, message: 'saved' });
    await col.toggleFavorite(maya, b.id);
    expect((await col.listFavorites(maya.id)).map((i) => i.slug)).toEqual(['odes', 'sonnets']);
    expect(await col.favoriteCount(a.id)).toBe(1);
    expect(await toggleFavoriteAction(a.id, a.slug)).toMatchObject({ message: 'unsaved' });
    expect(await col.isFavorite(maya.id, a.id)).toBe(false);

    await db.update(schema.items).set({ status: 'removed' }).where(eq(schema.items.id, b.id));
    expect(await col.listFavorites(maya.id)).toEqual([]);
  });

  test('guests are sent to log in; unpublished items cannot be saved', async () => {
    await actAs(null);
    expect(await redirectOf(() => toggleFavoriteAction(a.id, a.slug))).toBe('/login?next=%2Fitems%2Fsonnets');
    const pending = await makeItem('draft', 'pending');
    await expect(col.toggleFavorite(maya, pending.id)).rejects.toThrow(/not available/);
  });
});

describe('collections', () => {
  test('create from the form, add items from an item page, and see them in order', async () => {
    const url = await redirectOf(() => createCollectionAction({}, form({ title: 'Sea poems', description: 'Waves and harbours', visibility: 'unlisted' })));
    const slug = url!.match(/^\/collections\/([a-z0-9]{10})\?created=1$/)![1];

    const [own] = await col.listOwnCollections(maya.id, a.id);
    expect(own).toMatchObject({ slug, hasItem: false, itemCount: 0 });
    expect(await saveToCollectionsAction(a.id, a.slug, {}, form({ collection: String(own.id) }))).toMatchObject({ ok: true, message: 'In 1 collection.' });
    // A new collection from the same menu, keeping the first one ticked
    expect(await saveToCollectionsAction(b.id, b.slug, {}, form({ collection: String(own.id), newTitle: 'Odes I like' }))).toMatchObject({ message: 'In 2 collections.' });

    const view = (await col.getCollection(slug, null))!;
    expect(view.collection).toMatchObject({ title: 'Sea poems', visibility: 'unlisted' });
    expect(view.items.map((i) => i.slug)).toEqual(['odes', 'sonnets']);
    expect(view.editable).toBe(false);

    // Unticking removes it again
    await saveToCollectionsAction(a.id, a.slug, {}, form({}));
    expect((await col.getCollection(slug, maya))!.items.map((i) => i.slug)).toEqual(['odes']);
  });

  test('visibility: private for the owner and admins only; unlisted by link; public is listed', async () => {
    const c = await col.createCollection(maya, { title: 'Secret shelf' });
    await col.setItemCollections(maya, a.id, [c.id]);
    expect(await col.getCollection(c.slug, null)).toBeNull();
    expect(await col.getCollection(c.slug, sam)).toBeNull();
    expect((await col.getCollection(c.slug, admin))?.editable).toBe(true);

    await col.updateCollection(c.slug, maya, { title: 'Secret shelf', visibility: 'unlisted' });
    expect(await col.getCollection(c.slug, sam)).not.toBeNull();
    expect((await col.listPublicCollections()).total).toBe(0);

    await col.updateCollection(c.slug, maya, { title: 'Open shelf', visibility: 'public' });
    expect((await col.listPublicCollections()).collections.map((x) => x.title)).toEqual(['Open shelf']);
  });

  test('others cannot edit, and cannot add items to someone else’s collection', async () => {
    const c = await col.createCollection(maya, { title: 'Mine', visibility: 'public' });
    expect(await col.updateCollection(c.slug, sam, { title: 'Hijacked' })).toBeNull();
    expect(await col.deleteCollection(c.slug, sam)).toBe(false);
    expect(await col.removeFromCollection(c.slug, sam, a.id)).toBe(false);
    expect(await col.setItemCollections(sam, a.id, [c.id])).toBe(0);
    expect((await col.getCollection(c.slug, null))!.items).toEqual([]);
    await actAs(sam);
    expect(await updateCollectionAction(c.slug, {}, form({ title: 'Hijacked', visibility: 'public' }))).toMatchObject({ error: /no longer exists/ });
  });

  test('validates input and hides unpublished items from visitors', async () => {
    expect(await createCollectionAction({}, form({ title: 'x', visibility: 'everyone' }))).toMatchObject({
      errors: { title: expect.any(String), visibility: expect.any(String) },
    });
    const c = await col.createCollection(maya, { title: 'Mixed', visibility: 'public' });
    await col.setItemCollections(maya, a.id, [c.id]);
    await col.setItemCollections(maya, b.id, [c.id]);
    await col.setItemNote(c.slug, maya, b.id, '  The best ode.  ');
    await db.update(schema.items).set({ status: 'removed' }).where(eq(schema.items.id, a.id));
    const view = (await col.getCollection(c.slug, null))!;
    expect(view.items.map((i) => [i.slug, i.note])).toEqual([['odes', 'The best ode.']]);
    expect((await col.publicCollectionsWithItem(b.id)).map((x) => x.title)).toEqual(['Mixed']);
  });

  test('featuring: admins only, public collections only, and it ends when made private', async () => {
    const c = await col.createCollection(maya, { title: 'Harbour reading', visibility: 'public' });
    await col.setItemCollections(maya, a.id, [c.id]);
    await expect(col.setFeatured(c.slug, maya, true)).rejects.toThrow(/Only administrators/);
    await col.setFeatured(c.slug, admin, true);
    expect(await col.featuredCollection()).toMatchObject({ title: 'Harbour reading', items: [{ slug: 'sonnets' }] });

    await col.updateCollection(c.slug, maya, { title: 'Harbour reading', visibility: 'private' });
    expect(await col.featuredCollection()).toBeNull();
    await expect(col.setFeatured(c.slug, admin, true)).rejects.toThrow(/Only public/);
  });

  test('deleting a collection keeps its items', async () => {
    const c = await col.createCollection(maya, { title: 'Temporary' });
    await col.setItemCollections(maya, a.id, [c.id]);
    expect(await col.deleteCollection(c.slug, maya)).toBe(true);
    expect(await db.select().from(schema.collectionItems)).toEqual([]);
    expect(await db.select().from(schema.items).where(eq(schema.items.id, a.id))).toHaveLength(1);
  });
});
