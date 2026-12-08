import 'server-only';
import { unlink } from 'node:fs/promises';
import argon2 from 'argon2';
import { and, desc, eq, ne, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db, schema } from '@/db';
import { fieldErrors, type FieldErrors } from '../validation';
import { audit } from './audit';
import type { PublicUser } from './auth';
import { env } from './env';
import { cardColumns, deleteItem, type ItemCard } from './items';
import { sendMail } from './mailer';
import { resolveStored, sniffMime, storeUpload } from './storage';

/**
 * Profiles and self-service account management (FR-04): display name, bio and picture, a public
 * profile page, a download of everything stored about the account, and deleting the account.
 */

const { users, items, resources } = schema;

export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;
export const AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const BIO_MAX = 500;
export const DISPLAY_NAME_MAX = 60;

export class ProfileError extends Error {
  constructor(message: string, public errors: FieldErrors = {}, public status = 422) {
    super(message);
  }
}

// Letters, marks, numbers, punctuation and spaces; no control or invisible formatting characters
const NO_CONTROL = /^[^\p{Cc}\p{Cf}\p{Co}\p{Cn}]*$/u;

const profileSchema = z.object({
  displayName: z.string().trim().max(DISPLAY_NAME_MAX, `Keep your name under ${DISPLAY_NAME_MAX} characters.`)
    .regex(NO_CONTROL, 'Your name contains characters that cannot be shown.')
    .transform((v) => v.replace(/\s+/g, ' ') || null),
  bio: z.string().trim().max(BIO_MAX, `Keep your bio under ${BIO_MAX} characters.`)
    .refine((v) => NO_CONTROL.test(v.replace(/[\n\r\t]/g, '')), 'Your bio contains characters that cannot be shown.')
    .transform((v) => v.replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n') || null),
});

/** Saves the display name and bio. Empty values clear them. */
export async function updateProfile(user: PublicUser, input: { displayName?: unknown; bio?: unknown }) {
  const parsed = profileSchema.safeParse({
    displayName: typeof input.displayName === 'string' ? input.displayName : '',
    bio: typeof input.bio === 'string' ? input.bio : '',
  });
  if (!parsed.success) throw new ProfileError('Please check the form.', fieldErrors(parsed.error));
  await db.update(users).set({ ...parsed.data, updatedAt: new Date() }).where(eq(users.id, user.id));
  await audit('profile.update', { actorId: user.id, target: `user:${user.id}` });
  return parsed.data;
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Drops one reference to a stored file; returns its path when nothing uses it any more. */
async function release(tx: Tx, sha256: string | null) {
  if (!sha256) return null;
  const [res] = await tx.update(resources).set({ refcount: sql`greatest(${resources.refcount} - 1, 0)` })
    .where(eq(resources.sha256, sha256)).returning({ refcount: resources.refcount, storagePath: resources.storagePath });
  if (res && res.refcount === 0) {
    await tx.delete(resources).where(eq(resources.sha256, sha256));
    return res.storagePath;
  }
  return null;
}

const removeFile = async (relPath: string | null) => {
  if (relPath) await unlink(resolveStored(relPath)).catch(() => {});
};

/**
 * Sets a new profile picture: a JPEG, PNG or WebP of at most 2 MB. Location and camera data are
 * removed before it is stored, and the old picture's file is deleted once nothing else uses it.
 */
export async function setAvatar(user: PublicUser, data: Buffer) {
  if (data.length === 0) throw new ProfileError('Choose a picture.', { avatar: 'Choose a picture.' });
  if (data.length > AVATAR_MAX_BYTES) throw new ProfileError('The picture is too large.', { avatar: 'Use a picture under 2 MB.' });
  const mime = sniffMime(data);
  if (!mime || !(AVATAR_TYPES as readonly string[]).includes(mime)) {
    throw new ProfileError('Unsupported picture.', { avatar: 'Use a JPEG, PNG or WebP picture.' });
  }
  const stored = await storeUpload(data, 'avatar', AVATAR_MAX_BYTES);
  const orphan = await db.transaction(async (tx) => {
    await tx.insert(resources)
      .values({ sha256: stored.sha256, mime: stored.mime, sizeBytes: stored.size, storagePath: stored.path, refcount: 1 })
      .onConflictDoUpdate({ target: resources.sha256, set: { refcount: sql`${resources.refcount} + 1` } });
    const [old] = await tx.select({ sha: users.avatarSha256 }).from(users).where(eq(users.id, user.id)).for('update');
    await tx.update(users).set({ avatarSha256: stored.sha256, updatedAt: new Date() }).where(eq(users.id, user.id));
    return release(tx, old?.sha ?? null);
  });
  await removeFile(orphan);
  await audit('profile.avatar', { actorId: user.id, target: `user:${user.id}` });
  return stored.sha256;
}

export async function removeAvatar(user: PublicUser) {
  const orphan = await db.transaction(async (tx) => {
    const [old] = await tx.select({ sha: users.avatarSha256 }).from(users).where(eq(users.id, user.id)).for('update');
    if (!old?.sha) return null;
    await tx.update(users).set({ avatarSha256: null, updatedAt: new Date() }).where(eq(users.id, user.id));
    return release(tx, old.sha);
  });
  await removeFile(orphan);
}

/** The stored picture of an active member, for /u/{username}/avatar. */
export async function avatarFile(username: string) {
  const [row] = await db.select({ sha256: resources.sha256, mime: resources.mime, path: resources.storagePath })
    .from(users).innerJoin(resources, eq(resources.sha256, users.avatarSha256))
    .where(and(sql`lower(${users.username}) = ${username.toLowerCase()}`, eq(users.status, 'active'))).limit(1);
  return row ?? null;
}

/** A member's public profile: only active accounts, only published uploads and public collections. */
export async function getPublicProfile(username: string) {
  const [u] = await db.select({
    id: users.id, username: users.username, displayName: users.displayName, bio: users.bio, role: users.role,
    avatarSha256: users.avatarSha256, createdAt: users.createdAt,
  }).from(users).where(and(sql`lower(${users.username}) = ${username.toLowerCase()}`, eq(users.status, 'active'))).limit(1);
  if (!u) return null;
  const where = and(eq(items.ownerId, u.id), eq(items.status, 'approved'));
  const [uploads, [totals]] = await Promise.all([
    db.select(cardColumns).from(items).leftJoin(users, eq(users.id, items.ownerId)).where(where)
      .orderBy(desc(items.publishedAt)).limit(24) as Promise<ItemCard[]>,
    db.select({ count: sql<number>`count(*)::int`, views: sql<number>`coalesce(sum(${items.viewCount}), 0)::int`, downloads: sql<number>`coalesce(sum(${items.downloadCount}), 0)::int` })
      .from(items).where(where),
  ]);
  return { ...u, uploads, totals };
}

// ---------- Export ----------

/** Everything stored about the account, as one JSON document (right of access and portability). */
export async function exportAccount(user: PublicUser) {
  const id = user.id;
  const [u] = await db.select().from(users).where(eq(users.id, id));
  const [uploads, favorites, collections, captures, schedules, reports, messages, sessions, activity] = await Promise.all([
    db.select({
      id: items.slug, title: items.title, creator: items.creator, description: items.description, type: items.type, language: items.language,
      year: items.year, license: items.license, tags: items.tags, status: items.status, rejection_reason: items.rejectionReason,
      file_name: items.originalFilename, mime: items.mime, size_bytes: items.sizeBytes, sha256: items.sha256,
      views: items.viewCount, downloads: items.downloadCount, created_at: items.createdAt, published_at: items.publishedAt,
    }).from(items).where(eq(items.ownerId, id)).orderBy(items.createdAt),
    db.select({ item: items.slug, title: items.title, saved_at: schema.favorites.createdAt })
      .from(schema.favorites).innerJoin(items, eq(items.id, schema.favorites.itemId)).where(eq(schema.favorites.userId, id)),
    db.select().from(schema.collections).where(eq(schema.collections.ownerId, id)).orderBy(schema.collections.createdAt),
    db.select({ url: schema.captures.url, status: schema.captures.status, snapshot_id: schema.captures.snapshotId, created_at: schema.captures.createdAt })
      .from(schema.captures).where(eq(schema.captures.userId, id)).orderBy(schema.captures.createdAt),
    db.select({ url: schema.captureSchedules.url, frequency: schema.captureSchedules.frequency, next_run_at: schema.captureSchedules.nextRunAt, paused_at: schema.captureSchedules.pausedAt, created_at: schema.captureSchedules.createdAt })
      .from(schema.captureSchedules).where(eq(schema.captureSchedules.userId, id)),
    db.select({ reference: schema.reports.reference, about: schema.reports.targetLabel, reason: schema.reports.reason, details: schema.reports.details, status: schema.reports.status, resolution: schema.reports.resolution, created_at: schema.reports.createdAt })
      .from(schema.reports).where(eq(schema.reports.reporterId, id)),
    db.select({ topic: schema.contactMessages.topic, name: schema.contactMessages.name, email: schema.contactMessages.email, message: schema.contactMessages.message, created_at: schema.contactMessages.createdAt })
      .from(schema.contactMessages).where(eq(schema.contactMessages.userId, id)),
    db.select({ created_at: schema.sessions.createdAt, expires_at: schema.sessions.expiresAt, browser: schema.sessions.userAgent })
      .from(schema.sessions).where(eq(schema.sessions.userId, id)),
    db.select({ action: schema.auditLog.action, target: schema.auditLog.target, at: schema.auditLog.createdAt })
      .from(schema.auditLog).where(eq(schema.auditLog.actorId, id)).orderBy(desc(schema.auditLog.createdAt)).limit(1000),
  ]);
  const entries = collections.length
    ? await db.select({ collection: schema.collectionItems.collectionId, item: items.slug, note: schema.collectionItems.note, added_at: schema.collectionItems.addedAt })
      .from(schema.collectionItems).innerJoin(items, eq(items.id, schema.collectionItems.itemId))
      .where(sql`${schema.collectionItems.collectionId} IN (${sql.join(collections.map((c) => sql`${c.id}`), sql`, `)})`)
    : [];
  await audit('account.export', { actorId: id, target: `user:${id}` });
  return {
    format: 'openarchive-account-export',
    version: 1,
    exported_at: new Date().toISOString(),
    site: env.APP_URL,
    note: 'Everything OpenArchive stores about your account. Uploaded files are not included; download them from the item pages listed under "uploads".',
    account: {
      username: u.username, email: u.email, display_name: u.displayName, bio: u.bio, role: u.role, status: u.status,
      has_profile_picture: !!u.avatarSha256, created_at: u.createdAt, updated_at: u.updatedAt,
    },
    uploads: uploads.map((i) => ({ ...i, url: `${env.APP_URL}/items/${i.id}` })),
    favorites,
    collections: collections.map((c) => ({
      title: c.title, description: c.description, visibility: c.visibility, created_at: c.createdAt, updated_at: c.updatedAt,
      url: `${env.APP_URL}/collections/${c.slug}`,
      items: entries.filter((e) => e.collection === c.id).map(({ item, note, added_at }) => ({ item, note, added_at })),
    })),
    archive_requests: captures,
    archive_schedules: schedules,
    reports_filed: reports,
    contact_messages: messages,
    active_sessions: sessions,
    activity_log: activity,
  };
}

// ---------- Delete ----------

/**
 * Deletes the account after checking the password and the typed username. Pending and rejected
 * uploads always go; published ones go too unless the member chooses to leave them in the library
 * (they stay under their open licence, without the uploader's name). Archived web pages stay in
 * the public archive but are no longer linked to the account.
 */
export async function deleteAccount(user: PublicUser, input: { password?: unknown; confirm?: unknown; keepPublished?: boolean }) {
  const [u] = await db.select().from(users).where(eq(users.id, user.id));
  if (!u) throw new ProfileError('This account no longer exists.', {}, 404);
  const errors: FieldErrors = {};
  if (typeof input.confirm !== 'string' || input.confirm.trim().toLowerCase() !== u.username.toLowerCase()) {
    errors.confirm = `Type your username, ${u.username}, to confirm.`;
  }
  const password = typeof input.password === 'string' ? input.password : '';
  if (!password || !(await argon2.verify(u.passwordHash, password).catch(() => false))) {
    errors.password = 'That password is not right.';
  }
  if (Object.keys(errors).length) throw new ProfileError('Please check the form.', errors);
  if (u.role === 'admin') {
    const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(users)
      .where(and(eq(users.role, 'admin'), eq(users.status, 'active'), ne(users.id, u.id)));
    if (n === 0) throw new ProfileError('You are the only administrator. Make someone else an administrator first, so the site is not left without one.', {}, 409);
  }

  const owned = await db.select({ slug: items.slug, status: items.status }).from(items).where(eq(items.ownerId, u.id));
  const toDelete = owned.filter((i) => !(input.keepPublished && i.status === 'approved'));
  for (const i of toDelete) await deleteItem(i.slug, user);

  const orphan = await db.transaction(async (tx) => {
    const path = await release(tx, u.avatarSha256);
    // Sessions, tokens, favorites, collections and schedules go with the account (ON DELETE CASCADE);
    // kept items, captures, reports and messages lose their link to it (ON DELETE SET NULL).
    await tx.delete(users).where(eq(users.id, u.id));
    return path;
  });
  await removeFile(orphan);
  await audit('account.delete', {
    target: `user:${u.id}`,
    details: { uploadsDeleted: toDelete.length, uploadsKept: owned.length - toDelete.length },
  });
  await sendMail({
    to: u.email,
    subject: 'Your OpenArchive account has been deleted',
    text: [
      `Hello ${u.username},`,
      '',
      'Your OpenArchive account has been deleted, as you asked.',
      toDelete.length ? `We also deleted ${toDelete.length} upload${toDelete.length === 1 ? '' : 's'}.` : '',
      owned.length - toDelete.length ? `${owned.length - toDelete.length} published upload${owned.length - toDelete.length === 1 ? '' : 's'} stay in the library under their open licence, without your name.` : '',
      '',
      'If you did not do this, reply to this email at once.',
      '',
      'OpenArchive',
    ].join('\n').replace(/\n{3,}/g, '\n\n'),
  });
  return { uploadsDeleted: toDelete.length, uploadsKept: owned.length - toDelete.length };
}
