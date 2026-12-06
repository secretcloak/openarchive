import 'server-only';
import { cache } from 'react';
import { notFound, redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { readSession } from './session';
import { findUserById, toPublicUser, type PublicUser } from './auth';

/**
 * Data Access Layer: the one place that decides who the current user is. Every page, server
 * action and API route that needs a user calls these helpers, so access is checked on the
 * server for every request (FR-03). cache() de-duplicates the lookup within one request.
 */
export const getCurrentUser = cache(async (): Promise<PublicUser | null> => {
  const session = await readSession();
  if (!session) return null;
  const user = await findUserById(session.userId);
  if (!user || user.status !== 'active') return null;
  return toPublicUser(user);
});

async function currentPath() {
  const h = await headers();
  return h.get('x-pathname') ?? '/';
}

/** For pages: sends guests to the log-in page and back afterwards. */
export async function requireUser(): Promise<PublicUser> {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(await currentPath())}`);
  return user;
}

/** For admin pages: guests log in, other users get a 404 so admin URLs are not revealed. */
export async function requireAdmin(): Promise<PublicUser> {
  const user = await requireUser();
  if (user.role !== 'admin') notFound();
  return user;
}
