'use server';

import { revalidatePath } from 'next/cache';
import type { FormState } from '@/app/(auth)/actions';
import { getCurrentUser } from '@/lib/server/dal';
import { ProfileError, removeAvatar, setAvatar, updateProfile } from '@/lib/server/profile';
import * as limiter from '@/lib/server/rate-limit';

const str = (fd: FormData, key: string) => (typeof fd.get(key) === 'string' ? (fd.get(key) as string) : '');
const AVATAR_LIMIT = 20; // picture changes per hour
const HOUR = 60 * 60 * 1000;

function refresh(username: string) {
  revalidatePath('/account');
  revalidatePath(`/u/${username}`);
}

/** Saves the display name and bio (FR-04). */
export async function saveProfileAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) return { error: 'Your session has ended. Log in again.' };
  const values = { displayName: str(fd, 'displayName'), bio: str(fd, 'bio') };
  try {
    await updateProfile(user, values);
  } catch (err) {
    if (err instanceof ProfileError) return { errors: err.errors, values };
    throw err;
  }
  refresh(user.username);
  return { ok: true, message: 'Your profile is saved.', values };
}

/** Uploads a new profile picture (FR-04). */
export async function avatarAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) return { error: 'Your session has ended. Log in again.' };
  const file = fd.get('avatar');
  if (!(file instanceof File) || file.size === 0) return { errors: { avatar: 'Choose a picture.' } };
  if (!(await limiter.hit(`avatar:${user.id}`, AVATAR_LIMIT, HOUR)).allowed) {
    return { error: 'You have changed your picture many times in the last hour. Please try again later.' };
  }
  try {
    await setAvatar(user, Buffer.from(await file.arrayBuffer()));
  } catch (err) {
    if (err instanceof ProfileError) return { errors: err.errors };
    throw err;
  }
  refresh(user.username);
  return { ok: true, message: 'Your new picture is saved.' };
}

export async function removeAvatarAction(): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) return { error: 'Your session has ended. Log in again.' };
  await removeAvatar(user);
  refresh(user.username);
  return { ok: true, message: 'Your picture was removed.' };
}
