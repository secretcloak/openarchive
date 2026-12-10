import 'server-only';
import { and, desc, eq, ilike, or, sql, type SQL } from 'drizzle-orm';
import { db, schema } from '@/db';
import { audit } from './audit';
import type { PublicUser } from './auth';
import { env } from './env';
import { sendMail } from './mailer';

const { users, sessions } = schema;

export class UserAdminError extends Error {
  constructor(message: string, public status = 422) {
    super(message);
  }
}

export const USER_FILTERS = ['all', 'active', 'unverified', 'suspended', 'admin'] as const;
export type UserFilter = (typeof USER_FILTERS)[number];
const PAGE_SIZE = 50;

/** Admin list of accounts with search by name or email (FR-26). */
export async function listUsers({ q = '', filter = 'all' as UserFilter, page = 1 } = {}) {
  const conds: SQL[] = [];
  const term = q.trim().slice(0, 100);
  if (term) {
    const like = `%${term.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    conds.push(or(ilike(users.username, like), ilike(users.email, like), ilike(users.displayName, like))!);
  }
  if (filter === 'admin') conds.push(eq(users.role, 'admin'));
  else if (filter !== 'all') conds.push(eq(users.status, filter));
  const where = conds.length ? and(...conds) : undefined;
  const [rows, [{ total }]] = await Promise.all([
    db.select({
      id: users.id, username: users.username, email: users.email, displayName: users.displayName, role: users.role,
      status: users.status, createdAt: users.createdAt, suspendedAt: users.suspendedAt, suspendedReason: users.suspendedReason,
      twoStep: sql<boolean>`${users.totpEnabledAt} IS NOT NULL`,
      uploads: sql<number>`(SELECT count(*)::int FROM items i WHERE i.owner_id = users.id)`,
      lastSeen: sql<Date | null>`(SELECT max(s.created_at) FROM sessions s WHERE s.user_id = users.id)`,
    }).from(users).where(where).orderBy(desc(users.createdAt), desc(users.id)).limit(PAGE_SIZE).offset((page - 1) * PAGE_SIZE),
    db.select({ total: sql<number>`count(*)::int` }).from(users).where(where),
  ]);
  return { users: rows, total, page, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}

async function target(id: number, admin: PublicUser) {
  if (admin.role !== 'admin') throw new UserAdminError('Only administrators can manage accounts.', 403);
  const [u] = await db.select().from(users).where(eq(users.id, id)).limit(1);
  if (!u) throw new UserAdminError('This account no longer exists.', 404);
  if (u.id === admin.id) throw new UserAdminError('You cannot change your own account here. Ask another administrator.', 403);
  return u;
}

async function otherActiveAdmins(exceptId: number) {
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(users)
    .where(and(eq(users.role, 'admin'), eq(users.status, 'active'), sql`${users.id} <> ${exceptId}`));
  return n;
}

/**
 * Suspends an account: it can no longer log in, every session ends at once, and its uploads
 * stay as they are (an admin can take them down separately). The person is told by email.
 */
export async function suspendUser(id: number, admin: PublicUser, rawReason: string) {
  const reason = rawReason.trim();
  if (reason.length < 5) throw new UserAdminError('Give a reason (at least 5 characters). The person will see it.');
  const u = await target(id, admin);
  if (u.status === 'suspended') throw new UserAdminError('This account is already suspended.', 409);
  if (u.role === 'admin' && (await otherActiveAdmins(u.id)) === 0) throw new UserAdminError('The last active administrator cannot be suspended.', 409);
  await db.transaction(async (tx) => {
    await tx.update(users).set({ status: 'suspended', suspendedAt: new Date(), suspendedReason: reason.slice(0, 500), updatedAt: new Date() }).where(eq(users.id, u.id));
    await tx.delete(sessions).where(eq(sessions.userId, u.id));
  });
  await audit('user.suspend', { actorId: admin.id, target: `user:${u.id}`, details: { reason, previousStatus: u.status } });
  await sendMail({
    to: u.email,
    subject: 'Your OpenArchive account has been suspended',
    text: `Hello ${u.username},\n\nYour OpenArchive account has been suspended, so you cannot log in for now.\n\nReason: ${reason}\n\nIf you think this is a mistake, reply to this email.\n\nOpenArchive`,
  });
}

/** Restores a suspended account. It becomes active, as an administrator has reviewed it. */
export async function restoreUser(id: number, admin: PublicUser) {
  const u = await target(id, admin);
  if (u.status !== 'suspended') throw new UserAdminError('This account is not suspended.', 409);
  await db.update(users).set({ status: 'active', suspendedAt: null, suspendedReason: null, updatedAt: new Date() }).where(eq(users.id, u.id));
  await audit('user.restore', { actorId: admin.id, target: `user:${u.id}` });
  await sendMail({
    to: u.email,
    subject: 'Your OpenArchive account is active again',
    text: `Hello ${u.username},\n\nYour OpenArchive account has been restored. You can log in again.\n\nOpenArchive`,
  });
}

/** Makes a member an administrator or the reverse. Their sessions end so the new role applies at once. */
export async function setRole(id: number, admin: PublicUser, role: 'user' | 'admin') {
  const u = await target(id, admin);
  if (u.role === role) return;
  if (role === 'admin' && u.status !== 'active') throw new UserAdminError('Only active accounts can become administrators.', 409);
  await db.transaction(async (tx) => {
    await tx.update(users).set({ role, updatedAt: new Date() }).where(eq(users.id, u.id));
    await tx.delete(sessions).where(eq(sessions.userId, u.id));
  });
  await audit('user.role', { actorId: admin.id, target: `user:${u.id}`, details: { from: u.role, to: role } });
  if (role === 'admin') {
    await sendMail({
      to: u.email,
      subject: 'You are now an OpenArchive administrator',
      text: `Hello ${u.username},\n\n${admin.username} made you an administrator.${u.totpEnabledAt ? '' : ' Before you can use the administrator tools, set up two-step login under My account › Security.'}\n\n${env.APP_URL}/account/security\n\nOpenArchive`,
    });
  }
}

/** Counts for the user list's filter tabs. */
export async function userCounts() {
  const [r] = await db.select({
    all: sql<number>`count(*)::int`,
    active: sql<number>`count(*) FILTER (WHERE ${users.status} = 'active')::int`,
    unverified: sql<number>`count(*) FILTER (WHERE ${users.status} = 'unverified')::int`,
    suspended: sql<number>`count(*) FILTER (WHERE ${users.status} = 'suspended')::int`,
    admin: sql<number>`count(*) FILTER (WHERE ${users.role} = 'admin')::int`,
  }).from(users);
  return r as Record<UserFilter, number>;
}

