import 'server-only';
import { randomBytes } from 'node:crypto';
import { unlink } from 'node:fs/promises';
import { and, asc, desc, eq, gte, lte, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { db, schema } from '@/db';
import { ITEM_STATUSES, ITEM_TYPES } from '@/db/schema';
import { CATEGORIES } from '@/lib/categories';
import { fieldErrors, type FieldErrors } from '@/lib/validation';
import { LANGUAGES, getLicense, parseTags, type SearchParams } from '@/lib/library';
import { audit } from './audit';
import { resolveStored, type StoredFile } from './storage';
import type { PublicUser } from './auth';

/**
 * Library items: upload, browse, view, download, search and moderation
 * (FR-06 to FR-09, FR-11 to FR-15, FR-17, FR-28). All SQL is parameterised (NFR-12).
 */
const { items, users, resources, itemDailyStats } = schema;

export class ItemFormError extends Error {
  constructor(public errors: FieldErrors) {
    super('Validation failed');
  }
}

const currentYear = () => new Date().getUTCFullYear();

const metadataSchema = z.object({
  title: z.string().trim().min(2, 'Enter a title between 2 and 200 characters.').max(200, 'Enter a title between 2 and 200 characters.'),
  creator: z.string().trim().max(200, 'Keep the creator under 200 characters.'),
  description: z.string().trim().max(5000, 'Keep the description under 5,000 characters.'),
  type: z.enum(ITEM_TYPES, { error: 'Choose a category.' }),
  language: z.string().refine((v) => v in LANGUAGES, 'Choose a language.'),
  license: z.string().refine((v) => getLicense(v) !== null, 'Choose an open licence. “All rights reserved” material is not accepted.'),
  year: z
    .string()
    .trim()
    .refine((v) => v === '' || (/^-?\d{1,4}$/.test(v) && Number(v) >= -3000 && Number(v) <= currentYear()), 'Enter a year such as 1923.'),
  tags: z.string().max(1000, 'Use fewer tags.'),
});

export type ItemMetadata = {
  title: string;
  creator: string | null;
  description: string | null;
  type: (typeof ITEM_TYPES)[number];
  language: string;
  license: string;
  year: number | null;
  tags: string[];
};

/** Validates item metadata from a form or API body. Returns clean values or throws ItemFormError. */
export function validateMetadata(input: Record<string, unknown>, opts: { requireDeclaration?: boolean } = {}): ItemMetadata {
  const str = (k: string) => (typeof input[k] === 'string' ? (input[k] as string) : '');
  const parsed = metadataSchema.safeParse({
    title: str('title'), creator: str('creator'), description: str('description'), type: str('type'),
    language: str('language') || 'en', license: str('license'), year: str('year'), tags: str('tags'),
  });
  const errors: FieldErrors = parsed.success ? {} : fieldErrors(parsed.error);
  if ((opts.requireDeclaration ?? true) && !['on', 'true'].includes(str('declaration'))) {
    errors.declaration = 'Confirm that you have the right to share this file under the chosen licence.';
  }
  if (!parsed.success || Object.keys(errors).length) throw new ItemFormError(errors);
  const m = parsed.data;
  return {
    title: m.title,
    creator: m.creator || null,
    description: m.description || null,
    type: m.type,
    language: m.language,
    license: m.license,
    year: m.year ? Number(m.year) : null,
    tags: parseTags(m.tags),
  };
}

export function slugify(title: string) {
  const base =
    title
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60)
      .replace(/-+$/, '') || 'item';
  return `${base}-${randomBytes(3).toString('hex')}`;
}

// Columns shown on cards and lists
export const cardColumns = {
  id: items.id,
  slug: items.slug,
  title: items.title,
  creator: items.creator,
  type: items.type,
  year: items.year,
  license: items.license,
  mime: items.mime,
  status: items.status,
  viewCount: items.viewCount,
  downloadCount: items.downloadCount,
  createdAt: items.createdAt,
  publishedAt: items.publishedAt,
  ownerUsername: users.username,
};
export type ItemCard = {
  id: number; slug: string; title: string; creator: string | null; type: (typeof ITEM_TYPES)[number];
  year: number | null; license: string; mime: string; status: (typeof ITEM_STATUSES)[number];
  viewCount: number; downloadCount: number; createdAt: Date; publishedAt: Date | null; ownerUsername: string | null;
};

const detailColumns = {
  ...cardColumns,
  ownerId: items.ownerId,
  description: items.description,
  language: items.language,
  tags: items.tags,
  rejectionReason: items.rejectionReason,
  sha256: items.sha256,
  sizeBytes: items.sizeBytes,
  originalFilename: items.originalFilename,
  updatedAt: items.updatedAt,
  storagePath: resources.storagePath,
};
export type ItemDetail = ItemCard & {
  ownerId: number | null; description: string | null; language: string; tags: string[];
  rejectionReason: string | null; sha256: string; sizeBytes: number; originalFilename: string | null;
  updatedAt: Date; storagePath: string | null;
};

/** Creates a pending item for a stored file (FR-14, FR-15). */
export async function createItem(ownerId: number, metadata: ItemMetadata, file: StoredFile & { originalName?: string }) {
  const item = await db.transaction(async (tx) => {
    await tx
      .insert(resources)
      .values({ sha256: file.sha256, mime: file.mime, sizeBytes: file.size, storagePath: file.path, refcount: 1 })
      .onConflictDoUpdate({ target: resources.sha256, set: { refcount: sql`${resources.refcount} + 1` } });
    const [row] = await tx
      .insert(items)
      .values({
        slug: slugify(metadata.title),
        ownerId,
        ...metadata,
        sha256: file.sha256,
        sizeBytes: file.size,
        mime: file.mime,
        originalFilename: file.originalName ? file.originalName.slice(0, 255) : null,
      })
      .returning({ id: items.id, slug: items.slug, status: items.status });
    return row;
  });
  await audit('item.upload', { actorId: ownerId, target: `item:${item.id}`, details: { slug: item.slug, sha256: file.sha256 } });
  return item;
}

const canManage = (item: { ownerId: number | null }, viewer: PublicUser | null) =>
  !!viewer && (viewer.role === 'admin' || item.ownerId === viewer.id);

/** Finds an item. Pending and rejected items are visible only to their owner and admins. */
export async function getItem(slug: string, viewer: PublicUser | null): Promise<ItemDetail | null> {
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return null;
  const [row] = await db
    .select(detailColumns)
    .from(items)
    .leftJoin(users, eq(users.id, items.ownerId))
    .leftJoin(resources, eq(resources.sha256, items.sha256))
    .where(eq(items.slug, slug))
    .limit(1);
  if (!row) return null;
  if (row.status !== 'approved' && !canManage(row, viewer)) return null;
  return row as ItemDetail;
}

export { canManage };

async function bump(itemId: number, kind: 'views' | 'downloads') {
  const counter = kind === 'views' ? items.viewCount : items.downloadCount;
  await db.transaction(async (tx) => {
    await tx.update(items).set({ [kind === 'views' ? 'viewCount' : 'downloadCount']: sql`${counter} + 1` }).where(eq(items.id, itemId));
    await tx
      .insert(itemDailyStats)
      .values({ itemId, [kind]: 1 })
      .onConflictDoUpdate({
        target: [itemDailyStats.itemId, itemDailyStats.day],
        set: { [kind]: sql`${itemDailyStats[kind]} + 1` },
      });
  });
}
export const recordView = (itemId: number) => bump(itemId, 'views');
export const recordDownload = (itemId: number) => bump(itemId, 'downloads');

/**
 * Ranked keyword search with filters (FR-11, FR-12). websearch_to_tsquery understands
 * "quoted phrases", -excluded words and OR. Trigram matching on the title catches typos (FR-13).
 */
export async function search(p: SearchParams) {
  const conds: SQL[] = [eq(items.status, 'approved')];
  let rank: SQL = sql`0`;
  if (p.q) {
    const tsq = sql`websearch_to_tsquery('english', ${p.q})`;
    // Same expression as the items_title_creator_trgm_idx index, so the index is used
    const names = sql`(${items.title} || ' ' || coalesce(${items.creator}, ''))`;
    conds.push(sql`(${items.searchVector} @@ ${tsq} OR ${names} % ${p.q} OR ${p.q} <% ${names})`);
    rank = sql`ts_rank_cd(${items.searchVector}, ${tsq}, 32) + greatest(similarity(${names}, ${p.q}), word_similarity(${p.q}, ${names})) * 0.5`;
  }
  if (p.type) conds.push(eq(items.type, p.type));
  if (p.language) conds.push(eq(items.language, p.language));
  if (p.license) conds.push(eq(items.license, p.license));
  if (p.tag) conds.push(sql`${items.tags} @> array[${p.tag}]::text[]`);
  if (p.yearFrom !== null) conds.push(gte(items.year, p.yearFrom));
  if (p.yearTo !== null) conds.push(lte(items.year, p.yearTo));
  const where = and(...conds);

  const order: SQL[] = {
    relevance: [sql`rank desc`, desc(items.publishedAt)],
    newest: [desc(items.publishedAt)],
    oldest: [asc(items.publishedAt)],
    views: [desc(items.viewCount), desc(items.publishedAt)],
    title: [asc(sql`lower(${items.title})`)],
  }[p.sort];

  // A slightly looser word-similarity threshold (default 0.6) lets one typo in a
  // multi-word query still match, while keeping the trigram index usable.
  const [rows, [{ total }]] = await db.transaction(async (tx) => {
    if (p.q) await tx.execute(sql`SET LOCAL pg_trgm.word_similarity_threshold = 0.5`);
    return Promise.all([
      tx
        .select({ ...cardColumns, rank: sql<number>`${rank}`.as('rank') })
        .from(items)
        .leftJoin(users, eq(users.id, items.ownerId))
        .where(where)
        .orderBy(...order, desc(items.id))
        .limit(p.limit)
        .offset((p.page - 1) * p.limit),
      tx.select({ total: sql<number>`count(*)::int` }).from(items).where(where),
    ]);
  });
  return { items: rows as (ItemCard & { rank: number })[], total, page: p.page, pages: Math.max(1, Math.ceil(total / p.limit)), limit: p.limit };
}

/** Lists for the home page (FR-06). */
export async function homeLists() {
  const approved = eq(items.status, 'approved');
  const base = () => db.select(cardColumns).from(items).leftJoin(users, eq(users.id, items.ownerId));
  const [recent, popular, trending, counts] = await Promise.all([
    base().where(approved).orderBy(desc(items.publishedAt), desc(items.id)).limit(8),
    base().where(approved).orderBy(desc(items.viewCount), desc(items.publishedAt)).limit(8),
    db
      .select({ ...cardColumns, score: sql<number>`sum(${itemDailyStats.views} + ${itemDailyStats.downloads} * 3)`.as('score') })
      .from(itemDailyStats)
      .innerJoin(items, eq(items.id, itemDailyStats.itemId))
      .leftJoin(users, eq(users.id, items.ownerId))
      .where(and(approved, sql`${itemDailyStats.day} > current_date - 7`))
      .groupBy(items.id, users.username)
      .orderBy(sql`score desc`)
      .limit(8),
    db.select({ type: items.type, n: sql<number>`count(*)::int` }).from(items).where(approved).groupBy(items.type),
  ]);
  const byType = Object.fromEntries(counts.map((r) => [r.type, r.n])) as Record<string, number>;
  return {
    recent: recent as ItemCard[],
    popular: popular as ItemCard[],
    trending: trending as ItemCard[],
    categoryCounts: Object.fromEntries(CATEGORIES.map((c) => [c.slug, byType[c.slug] ?? 0])) as Record<string, number>,
    total: counts.reduce((s, r) => s + r.n, 0),
  };
}

export async function listByOwner(ownerId: number) {
  return (await db
    .select(cardColumns)
    .from(items)
    .leftJoin(users, eq(users.id, items.ownerId))
    .where(eq(items.ownerId, ownerId))
    .orderBy(desc(items.createdAt))) as ItemCard[];
}

/** Items waiting for review, oldest first (FR-17). */
export async function pendingQueue() {
  return (await db
    .select({ ...cardColumns, description: items.description, sizeBytes: items.sizeBytes, tags: items.tags })
    .from(items)
    .leftJoin(users, eq(users.id, items.ownerId))
    .where(eq(items.status, 'pending'))
    .orderBy(asc(items.createdAt))
    .limit(100)) as (ItemCard & { description: string | null; sizeBytes: number; tags: string[] })[];
}

export async function countPending() {
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(items).where(eq(items.status, 'pending'));
  return n;
}

/** Owners can edit metadata. An edit by a member sends a published item back to review (FR-15). */
export async function updateItem(slug: string, user: PublicUser, input: Record<string, unknown>) {
  const item = await getItem(slug, user);
  if (!item || !canManage(item, user)) return null;
  // A taken-down item stays down: only an administrator can change it (FR-16)
  if (item.status === 'removed' && user.role !== 'admin') return null;
  const m = validateMetadata(input, { requireDeclaration: false });
  const isAdmin = user.role === 'admin';
  const [row] = await db
    .update(items)
    .set({ ...m, updatedAt: new Date(), ...(isAdmin ? {} : { status: 'pending' as const, rejectionReason: null }) })
    .where(eq(items.id, item.id))
    .returning({ slug: items.slug, status: items.status });
  await audit('item.update', { actorId: user.id, target: `item:${item.id}` });
  return row;
}

/** Deletes an item. The stored file is removed once no other item uses it. */
export async function deleteItem(slug: string, user: PublicUser) {
  const item = await getItem(slug, user);
  if (!item || !canManage(item, user)) return false;
  const orphan = await db.transaction(async (tx) => {
    await tx.delete(items).where(eq(items.id, item.id));
    const [res] = await tx
      .update(resources)
      .set({ refcount: sql`greatest(${resources.refcount} - 1, 0)` })
      .where(eq(resources.sha256, item.sha256))
      .returning({ refcount: resources.refcount, storagePath: resources.storagePath });
    if (res && res.refcount === 0) {
      await tx.delete(resources).where(eq(resources.sha256, item.sha256));
      return res.storagePath;
    }
    return null;
  });
  if (orphan) await unlink(resolveStored(orphan)).catch(() => {});
  await audit('item.delete', { actorId: user.id, target: `item:${item.id}`, details: { slug: item.slug, title: item.title } });
  return true;
}

/** Approves or rejects an upload (FR-17). Only admins reach this; the caller checks the role. */
export async function moderate(itemId: number, admin: PublicUser, decision: 'approve' | 'reject', reason = '') {
  const cleanReason = reason.trim().slice(0, 500);
  if (decision === 'reject' && cleanReason.length < 5) {
    throw new ItemFormError({ reason: 'Tell the uploader why, in at least a few words.' });
  }
  const [row] = await db
    .update(items)
    .set(
      decision === 'approve'
        ? { status: 'approved', rejectionReason: null, publishedAt: sql`coalesce(${items.publishedAt}, now())`, updatedAt: new Date() }
        : { status: 'rejected', rejectionReason: cleanReason, updatedAt: new Date() },
    )
    .where(eq(items.id, itemId))
    .returning({ id: items.id, slug: items.slug, status: items.status });
  if (row) {
    await audit(`item.${decision}`, { actorId: admin.id, target: `item:${itemId}`, details: decision === 'reject' ? { reason: cleanReason } : {} });
  }
  return row ?? null;
}

/** Shape used by the public API (FR-28). */
export function toApi(item: ItemCard & Partial<ItemDetail>, baseUrl: string) {
  const license = getLicense(item.license);
  return {
    id: item.slug,
    title: item.title,
    creator: item.creator,
    description: item.description ?? undefined,
    type: item.type,
    language: item.language ?? undefined,
    year: item.year,
    license: license ? { id: license.id, name: license.name, url: license.url } : { id: item.license },
    tags: item.tags ?? undefined,
    sha256: item.sha256 ?? undefined,
    size_bytes: item.sizeBytes ?? undefined,
    mime: item.mime,
    views: item.viewCount,
    downloads: item.downloadCount,
    uploader: item.ownerUsername,
    published_at: item.publishedAt,
    url: `${baseUrl}/items/${item.slug}`,
    download_url: `${baseUrl}/items/${item.slug}/download`,
  };
}
