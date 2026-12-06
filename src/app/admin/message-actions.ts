'use server';

import type { FormState } from '@/app/(auth)/actions';
import { getCurrentUser } from '@/lib/server/dal';
import { markMessageHandled } from '@/lib/server/contact';

/** Marks a contact message as answered (FR-29). */
export async function markHandledAction(id: number): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user || user.role !== 'admin') return { error: 'Only administrators can do this.' };
  const done = await markMessageHandled(id, user);
  if (!done) return { error: 'This message was already handled or no longer exists.' };
  return { ok: true, message: 'Marked as handled.' };
}
