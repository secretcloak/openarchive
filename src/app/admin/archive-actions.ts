'use server';

import { revalidatePath } from 'next/cache';
import type { FormState } from '@/app/(auth)/actions';
import { getCurrentUser } from '@/lib/server/dal';
import { addExclusion, ArchiveError, hideSnapshot, removeExclusion } from '@/lib/server/archive';
import { createSchedule } from '@/lib/server/schedules';

const str = (fd: FormData, k: string) => (typeof fd.get(k) === 'string' ? (fd.get(k) as string).trim() : '');

async function admin() {
  const user = await getCurrentUser();
  return user?.role === 'admin' ? user : null;
}

/** Exclude a site at its owner's request and hide its copies (FR-22). */
export async function excludeSiteAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await admin();
  if (!user) return { error: 'Only administrators can do this.' };
  const reason = str(fd, 'reason');
  if (reason.length < 5) return { errors: { reason: 'Note why, for example “Owner request by email, 6 Dec”.' }, values: { host: str(fd, 'host'), reason } };
  try {
    const { host, hidden } = await addExclusion(str(fd, 'host'), user, reason);
    revalidatePath('/admin/archive');
    return { ok: true, message: `${host} is excluded. ${hidden} saved ${hidden === 1 ? 'copy was' : 'copies were'} hidden.` };
  } catch (err) {
    if (err instanceof ArchiveError) return { errors: { host: err.message }, values: { host: str(fd, 'host'), reason } };
    throw err;
  }
}

export async function removeExclusionAction(id: number) {
  const user = await admin();
  if (!user) return;
  await removeExclusion(id, user);
  revalidatePath('/admin/archive');
}

/** Hide one saved copy, for example after a takedown request (FR-17, FR-22). */
export async function hideSnapshotAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await admin();
  if (!user) return { error: 'Only administrators can do this.' };
  const id = Number(str(fd, 'id').replace(/.*\/replay\/(\d+).*/, '$1'));
  const reason = str(fd, 'reason');
  if (!Number.isSafeInteger(id) || id <= 0) return { errors: { id: 'Enter the copy’s number.' }, values: { id: str(fd, 'id'), reason } };
  if (reason.length < 5) return { errors: { reason: 'Note why this copy is hidden.' }, values: { id: String(id), reason } };
  if (!(await hideSnapshot(id, user, reason))) return { errors: { id: 'No copy with that number.' }, values: { id: String(id), reason } };
  return { ok: true, message: `Copy ${id} is hidden.` };
}

/** Schedule one of the most-archived pages for a monthly copy under the admin's account (FR-23). */
export async function schedulePopularAction(url: string) {
  const user = await admin();
  if (!user) return;
  try {
    await createSchedule(user, url, 'monthly');
  } catch (err) {
    if (!(err instanceof ArchiveError)) throw err;
  }
  revalidatePath('/admin/archive');
}
