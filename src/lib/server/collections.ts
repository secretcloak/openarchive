import 'server-only';
import { randomInt } from 'node:crypto';
import { and, desc, eq, inArray, isNotNull, ne, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db, schema } from '@/db';
import { COLLECTION_VISIBILITY, type Collection } from '@/db/schema';
import { fieldErrors, type FieldErrors } from '@/lib/validation';
import { audit } from './audit';
import type { PublicUser } from './auth';
import { cardColumns, type ItemCard } from './items';

const { collections, collectionItems, favorites, items, users } = schema;

export const MAX_COLLECTIONS = 100;
export const MAX_COLLECTION_ITEMS = 500;
export type Visibility = (typeof COLLECTION_VISIBILITY)[number];

export const VISIBILITY_LABELS: Record<Visibility, { label: string; hint: string }> = {
  private: { label: 'Private', hint: 'Only you can see it.' },
  unlisted: { label: 'Anyone with the link', hint: 'Not listed anywhere, but you can share the link.' },
  public: { label: 'Public', hint: 'Listed on the Collections page and in search engines.' },
};

export class CollectionError extends Error {
  constructor(message: string, public errors: FieldErrors = {}, public status = 422) {
    super(message);
  }
}

const ALPHABET = 'abcdefghijkmnpqrstuvwxyz23456789';
/** 10 random characters (50 bits): unlisted collections cannot be guessed. */
const newSlug = () => Array.from({ length: 10 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');

const collectionSchema = z.object({
  title: z.string().trim().min(2, 'Give the collection a title (at least 2 characters).').max(100, 'Keep the title under 100 characters.'),
  description: z.string().trim().max(1000, 'Keep the description under 1,000 characters.').optional().transform((v) => v || null),
  visibility: z.enum(COLLECTION_VISIBILITY, { message: 'Choose who can see it.' }).default('private'),
});

function parseCollection(input: Record<string, unknown>) {
  const parsed = collectionSchema.safeParse(input);
  if (!parsed.success) throw new CollectionError('Please check the form.', fieldErrors(parsed.error));
  return parsed.data;
}

/** Only published items can be saved or collected. */
async function assertPublished(itemId: number) {
  const [row] = await db.select({ id: items.id }).from(items).where(and(eq(items.id, itemId), eq(items.status, 'approved'))).limit(1);
  if (!row) throw new CollectionError('This item is not available.', {}, 404);
}

// ---------- Favorites ----------

/** Saves or un-saves an item. Returns whether it is saved now. */
export async function toggleFavorite(user: PublicUser, itemId: number) {
  const removed = await db.delete(favorites).where(and(eq(favorites.userId, user.id), eq(favorites.itemId, itemId))).returning();
  if (removed.length) return false;
  await assertPublished(itemId);
  await db.insert(favorites).values({ userId: user.id, itemId }).onConflictDoNothing();
  return true;
}

export async function isFavorite(userId: number, itemId: number) {
  const [row] = await db.select({ id: favorites.itemId }).from(favorites).where(and(eq(favorites.userId, userId), eq(favorites.itemId, itemId))).limit(1);
  return !!row;
}

/** A member's saved items, newest first. Items that were taken down drop out. */
export async function listFavorites(userId: number) {
  return (await db
    .select(cardColumns)
    .from(favorites)
    .innerJoin(items, eq(items.id, favorites.itemId))
    .leftJoin(users, eq(users.id, items.ownerId))
    .where(and(eq(favorites.userId, userId), eq(items.status, 'approved')))
    .orderBy(desc(favorites.createdAt))) as ItemCard[];
}

export async function favoriteCount(itemId: number) {
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(favorites).where(eq(favorites.itemId, itemId));
  return n;
}

// ---------- Collections ----------

const itemCount = sql<number>`(SELECT count(*)::int FROM collection_items ci JOIN items i ON i.id = ci.item_id
  WHERE ci.collection_id = ${collections.id} AND i.status = 'approved')`;
// Up to four item types for the card's cover
const coverTypes = sql<string[]>`coalesce((SELECT array_agg(t) FROM (SELECT i.type AS t FROM collection_items ci JOIN items i ON i.id = ci.item_id
  WHERE ci.collection_id = ${collections.id} AND i.status = 'approved' ORDER BY ci.added_at DESC LIMIT 4) s), '{}')`;

const summaryColumns = {
  id: collections.id, slug: collections.slug, title: collections.title, description: collections.description,
  visibility: collections.visibility, featuredAt: collections.featuredAt, updatedAt: collections.updatedAt,
  ownerUsername: users.username, itemCount, coverTypes,
};
export type CollectionSummary = {
  id: number; slug: string; title: string; description: string | null; visibility: Visibility; featuredAt: Date | null;
  updatedAt: Date; ownerUsername: string; itemCount: number; coverTypes: string[];
};

export async function createCollection(user: PublicUser, input: Record<string, unknown>) {
  const data = parseCollection(input);
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(collections).where(eq(collections.ownerId, user.id));
  if (n >= MAX_COLLECTIONS) throw new CollectionError(`You can have up to ${MAX_COLLECTIONS} collections.`, {}, 429);
  let row: Collection | undefined;
  for (let i = 0; !row && i < 5; i++) {
    [row] = await db.insert(collections).values({ ...data, slug: newSlug(), ownerId: user.id }).onConflictDoNothing().returning();
  }
  if (!row) throw new Error('Could not create a unique collection link');
  await audit('collection.create', { actorId: user.id, target: `collection:${row.id}` });
  return row;
}

const canEdit = (c: { ownerId: number }, user: PublicUser | null) => !!user && (user.id === c.ownerId || user.role === 'admin');

export async function updateCollection(slug: string, user: PublicUser, input: Record<string, unknown>) {
  const data = parseCollection(input);
  const [c] = await db.select().from(collections).where(eq(collections.slug, slug)).limit(1);
  if (!c || !canEdit(c, user)) return null;
  const [row] = await db.update(collections)
    // A collection that is no longer public cannot stay featured
    .set({ ...data, updatedAt: new Date(), ...(data.visibility !== 'public' ? { featuredAt: null } : {}) })
    .where(eq(collections.id, c.id)).returning();
  await audit('collection.update', { actorId: user.id, target: `collection:${c.id}`, details: { visibility: data.visibility } });
  return row;
}

export async function deleteCollection(slug: string, user: PublicUser) {
  const [c] = await db.select().from(collections).where(eq(collections.slug, slug)).limit(1);
  if (!c || !canEdit(c, user)) return false;
  await db.delete(collections).where(eq(collections.id, c.id));
  await audit('collection.delete', { actorId: user.id, target: `collection:${c.id}`, details: { title: c.title } });
  return true;
}

/** A member's own collections, with whether each holds a given item (for the "Add to" menu). */
export async function listOwnCollections(userId: number, withItem?: number) {
  const rows = await db
    .select({
      ...summaryColumns,
      hasItem: withItem
        ? sql<boolean>`EXISTS (SELECT 1 FROM collection_items ci WHERE ci.collection_id = ${collections.id} AND ci.item_id = ${withItem})`
        : sql<boolean>`false`,
    })
    .from(collections)
    .innerJoin(users, eq(users.id, collections.ownerId))
    .where(eq(collections.ownerId, userId))
    .orderBy(desc(collections.updatedAt));
  return rows as (CollectionSummary & { hasItem: boolean })[];
}

/**
 * Puts an item in exactly the chosen collections among the member's own, and optionally in a
 * new one. Returns how many collections now hold it.
 */
export async function setItemCollections(user: PublicUser, itemId: number, collectionIds: number[], newTitle?: string) {
  await assertPublished(itemId);
  const own = await db.select({ id: collections.id }).from(collections).where(eq(collections.ownerId, user.id));
  const ownIds = new Set(own.map((c) => c.id));
  const chosen = collectionIds.filter((id) => ownIds.has(id));
  if (newTitle?.trim()) chosen.push((await createCollection(user, { title: newTitle, visibility: 'private' })).id);

  await db.transaction(async (tx) => {
    const notChosen = [...ownIds].filter((id) => !chosen.includes(id));
    if (notChosen.length) {
      await tx.delete(collectionItems).where(and(eq(collectionItems.itemId, itemId), inArray(collectionItems.collectionId, notChosen)));
    }
    if (chosen.length) {
      const full = await tx
        .select({ id: collectionItems.collectionId })
        .from(collectionItems)
        .where(and(inArray(collectionItems.collectionId, chosen), ne(collectionItems.itemId, itemId)))
        .groupBy(collectionItems.collectionId)
        .having(sql`count(*) >= ${MAX_COLLECTION_ITEMS}`);
      if (full.length) throw new CollectionError(`A collection can hold up to ${MAX_COLLECTION_ITEMS} items.`, {}, 429);
      const added = await tx.insert(collectionItems).values(chosen.map((collectionId) => ({ collectionId, itemId }))).onConflictDoNothing().returning();
      if (added.length) {
        await tx.update(collections).set({ updatedAt: new Date() }).where(inArray(collections.id, added.map((a) => a.collectionId)));
      }
    }
  });
  return chosen.length;
}

export async function removeFromCollection(slug: string, user: PublicUser, itemId: number) {
  const [c] = await db.select().from(collections).where(eq(collections.slug, slug)).limit(1);
  if (!c || !canEdit(c, user)) return false;
  const removed = await db.delete(collectionItems).where(and(eq(collectionItems.collectionId, c.id), eq(collectionItems.itemId, itemId))).returning();
  if (removed.length) await db.update(collections).set({ updatedAt: new Date() }).where(eq(collections.id, c.id));
  return removed.length > 0;
}

export async function setItemNote(slug: string, user: PublicUser, itemId: number, note: string) {
  const [c] = await db.select().from(collections).where(eq(collections.slug, slug)).limit(1);
  if (!c || !canEdit(c, user)) return false;
  const clean = note.trim().slice(0, 300) || null;
  const rows = await db.update(collectionItems).set({ note: clean }).where(and(eq(collectionItems.collectionId, c.id), eq(collectionItems.itemId, itemId))).returning();
  return rows.length > 0;
}

/**
 * A collection as the viewer may see it. Private ones only for their owner and admins;
 * unlisted and public ones for anyone with the link. Only published items are shown.
 */
export async function getCollection(slug: string, viewer: PublicUser | null) {
  if (!/^[a-z0-9]{10}$/.test(slug)) return null;
  const [row] = await db.select({ collection: collections, ownerUsername: users.username, ownerDisplayName: users.displayName })
    .from(collections).innerJoin(users, eq(users.id, collections.ownerId)).where(eq(collections.slug, slug)).limit(1);
  if (!row) return null;
  const editable = canEdit(row.collection, viewer);
  if (row.collection.visibility === 'private' && !editable) return null;
  const entries = await db
    .select({ ...cardColumns, note: collectionItems.note, addedAt: collectionItems.addedAt })
    .from(collectionItems)
    .innerJoin(items, eq(items.id, collectionItems.itemId))
    .leftJoin(users, eq(users.id, items.ownerId))
    .where(and(eq(collectionItems.collectionId, row.collection.id), eq(items.status, 'approved')))
    .orderBy(desc(collectionItems.addedAt));
  return { ...row, editable, items: entries as (ItemCard & { note: string | null; addedAt: Date })[] };
}

/** Public collections for /collections: featured first, then recently updated, never empty ones. */
export async function listPublicCollections({ page = 1, limit = 24 } = {}) {
  const where = and(eq(collections.visibility, 'public'), sql`${itemCount} > 0`);
  const [rows, [{ total }]] = await Promise.all([
    db.select(summaryColumns).from(collections).innerJoin(users, eq(users.id, collections.ownerId)).where(where)
      .orderBy(sql`${collections.featuredAt} DESC NULLS LAST`, desc(collections.updatedAt))
      .limit(limit).offset((page - 1) * limit),
    db.select({ total: sql<number>`count(*)::int` }).from(collections).where(where),
  ]);
  return { collections: rows as CollectionSummary[], total, page, pages: Math.max(1, Math.ceil(total / limit)) };
}

/** One member's public, non-empty collections, for their profile page (FR-04). */
export async function publicCollectionsByOwner(ownerId: number, limit = 12) {
  return (await db.select(summaryColumns).from(collections).innerJoin(users, eq(users.id, collections.ownerId))
    .where(and(eq(collections.ownerId, ownerId), eq(collections.visibility, 'public'), sql`${itemCount} > 0`))
    .orderBy(desc(collections.updatedAt)).limit(limit)) as CollectionSummary[];
}

/** The most recently featured public collection, with a few of its items, for the home page. */
export async function featuredCollection() {
  const [c] = await db.select(summaryColumns).from(collections).innerJoin(users, eq(users.id, collections.ownerId))
    .where(and(eq(collections.visibility, 'public'), isNotNull(collections.featuredAt), sql`${itemCount} > 0`))
    .orderBy(desc(collections.featuredAt)).limit(1);
  if (!c) return null;
  const preview = await db.select(cardColumns).from(collectionItems)
    .innerJoin(items, eq(items.id, collectionItems.itemId)).leftJoin(users, eq(users.id, items.ownerId))
    .where(and(eq(collectionItems.collectionId, c.id), eq(items.status, 'approved')))
    .orderBy(desc(collectionItems.addedAt)).limit(4);
  return { ...(c as CollectionSummary), items: preview as ItemCard[] };
}

/** Admin: feature a public collection on the home page, or stop featuring it. */
export async function setFeatured(slug: string, admin: PublicUser, featured: boolean) {
  if (admin.role !== 'admin') throw new CollectionError('Only administrators can feature collections.', {}, 403);
  const [row] = await db.update(collections)
    .set({ featuredAt: featured ? new Date() : null })
    .where(and(eq(collections.slug, slug), featured ? eq(collections.visibility, 'public') : sql`true`))
    .returning({ id: collections.id });
  if (!row) throw new CollectionError('Only public collections can be featured.');
  await audit(featured ? 'collection.feature' : 'collection.unfeature', { actorId: admin.id, target: `collection:${row.id}` });
  return true;
}

/** Collections (public ones) that include an item, for the item page. */
export async function publicCollectionsWithItem(itemId: number, limit = 5) {
  return (await db.select(summaryColumns).from(collectionItems)
    .innerJoin(collections, eq(collections.id, collectionItems.collectionId))
    .innerJoin(users, eq(users.id, collections.ownerId))
    .where(and(eq(collectionItems.itemId, itemId), eq(collections.visibility, 'public')))
    .orderBy(desc(collections.updatedAt)).limit(limit)) as CollectionSummary[];
}
