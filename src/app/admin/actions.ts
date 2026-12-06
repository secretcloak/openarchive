'use server';

import { getCurrentUser } from '@/lib/server/dal';
import { ItemFormError, moderate } from '@/lib/server/items';
import type { FormState } from '@/app/(auth)/actions';

/** Approve or reject an upload (FR-17). The role is checked again here, not only on the page. */
export async function moderateAction(itemId: number, _prev: FormState, fd: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user || user.role !== 'admin') return { error: 'Only administrators can review uploads.' };
  const decision = fd.get('decision') === 'approve' ? 'approve' : 'reject';
  const reason = typeof fd.get('reason') === 'string' ? (fd.get('reason') as string) : '';
  try {
    const row = await moderate(itemId, user, decision, reason);
    if (!row) return { error: 'This item no longer exists.' };
  } catch (err) {
    if (err instanceof ItemFormError) return { errors: err.errors };
    throw err;
  }
  // No revalidation: the card stays and shows the outcome; the queue is fresh on the next visit
  return { ok: true, message: decision === 'approve' ? 'Published.' : 'Rejected. The uploader can see your reason.' };
}
