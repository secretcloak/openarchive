'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import type { FormState } from '@/app/(auth)/actions';
import { getCurrentUser } from '@/lib/server/dal';
import { ArchiveError } from '@/lib/server/archive';
import * as schedules from '@/lib/server/schedules';

const str = (fd: FormData, key: string) => (typeof fd.get(key) === 'string' ? (fd.get(key) as string) : '');

async function signedIn(next: string) {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  return user;
}

/** Starts (or changes) archiving a page on a schedule (FR-23). */
export async function saveScheduleAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const values = { url: str(fd, 'url'), frequency: str(fd, 'frequency') };
  const user = await signedIn(`/web?url=${encodeURIComponent(values.url)}`);
  try {
    const row = await schedules.createSchedule(user, values.url, values.frequency);
    revalidatePath('/account/schedules');
    revalidatePath('/web');
    const every = schedules.FREQUENCY_LABELS[row.frequency].every;
    return { ok: true, message: `Done. We will archive this page every ${every}.`, values: { url: '', frequency: values.frequency } };
  } catch (err) {
    if (err instanceof ArchiveError) return { errors: { url: err.message }, values };
    throw err;
  }
}

/** Pause, resume, remove or change how often; used by the buttons on My scheduled pages. */
export async function scheduleCommandAction(id: number, fd: FormData) {
  const user = await signedIn('/account/schedules');
  const command = str(fd, 'command');
  try {
    if (command === 'pause') await schedules.pauseSchedule(id, user);
    else if (command === 'resume') await schedules.resumeSchedule(id, user);
    else if (command === 'delete') await schedules.deleteSchedule(id, user);
    else if (command === 'frequency') await schedules.setFrequency(id, user, str(fd, 'frequency'));
  } catch (err) {
    if (!(err instanceof ArchiveError)) throw err;
    redirect(`/account/schedules?error=${encodeURIComponent(err.message)}`);
  }
  revalidatePath('/account/schedules');
  revalidatePath('/admin/archive');
}
