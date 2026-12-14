'use server';

import { revalidatePath } from 'next/cache';
import { getCurrentUser } from '@/lib/server/dal';
import { createInvite, deleteStudySession } from '@/lib/server/study';

export type InviteState = { label: string; url: string } | { error: string } | null;

async function admin() {
  const user = await getCurrentUser();
  return user && user.role === 'admin' ? user : null;
}

/** Makes a single-use invite link for the next participant (issue #10). */
export async function createInviteAction(): Promise<InviteState> {
  const user = await admin();
  if (!user) return { error: 'Only administrators can do this.' };
  const invite = await createInvite(user.id);
  revalidatePath('/admin/usability');
  return invite;
}

export async function deleteParticipantAction(id: number) {
  const user = await admin();
  if (!user) return;
  await deleteStudySession(id, user.id);
  revalidatePath('/admin/usability');
}
