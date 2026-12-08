'use server';

import { redirect } from 'next/navigation';
import type { FormState } from '@/app/(auth)/actions';
import { getCurrentUser } from '@/lib/server/dal';
import { deleteAccount, ProfileError } from '@/lib/server/profile';
import * as limiter from '@/lib/server/rate-limit';
import { destroySession } from '@/lib/server/session';

const str = (fd: FormData, key: string) => (typeof fd.get(key) === 'string' ? (fd.get(key) as string) : '');

/** Deletes the signed-in account after the password and username check (FR-04). */
export async function deleteAccountAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/account/delete');
  const keep = str(fd, 'uploads') === 'keep';
  const values = { confirm: str(fd, 'confirm'), uploads: keep ? 'keep' : 'delete' };
  // Same limit as logging in, so this form cannot be used to guess the password
  if (!(await limiter.hit(`delete-account:${user.id}`, 5, 15 * 60 * 1000)).allowed) {
    return { error: 'Too many attempts. Please wait 15 minutes and try again.', values };
  }
  try {
    await deleteAccount(user, { password: str(fd, 'password'), confirm: values.confirm, keepPublished: keep });
  } catch (err) {
    if (err instanceof ProfileError) return { error: Object.keys(err.errors).length ? undefined : err.message, errors: err.errors, values };
    throw err;
  }
  await destroySession();
  redirect('/account-deleted');
}
