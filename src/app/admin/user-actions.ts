'use server';

import { revalidatePath } from 'next/cache';
import type { FormState } from '@/app/(auth)/actions';
import { getCurrentUser } from '@/lib/server/dal';
import { restoreUser, setRole, suspendUser, UserAdminError } from '@/lib/server/users-admin';
import { resetTwoStep, TwoStepError } from '@/lib/server/two-step';

/** Suspend, restore or change the role of an account (FR-26). */
export async function manageUserAction(userId: number, _prev: FormState, fd: FormData): Promise<FormState> {
  const admin = await getCurrentUser();
  if (!admin || admin.role !== 'admin') return { error: 'Only administrators can manage accounts.' };
  const op = String(fd.get('op') ?? '');
  try {
    if (op === 'suspend') await suspendUser(userId, admin, String(fd.get('reason') ?? ''));
    else if (op === 'restore') await restoreUser(userId, admin);
    else if (op === 'make-admin') await setRole(userId, admin, 'admin');
    else if (op === 'make-user') await setRole(userId, admin, 'user');
    else if (op === 'reset-two-step') {
      const reason = String(fd.get('reason') ?? '').trim();
      if (reason.length < 5) return { error: 'Give a reason (at least 5 characters). They will see it.' };
      await resetTwoStep(userId, admin, reason.slice(0, 300));
    }
    else return { error: 'Unknown action.' };
  } catch (err) {
    if (err instanceof UserAdminError || err instanceof TwoStepError) return { error: err.message };
    throw err;
  }
  revalidatePath('/admin/users');
  const done = { suspend: 'Suspended and logged out. They have been emailed.', restore: 'Restored. They have been emailed.', 'make-admin': 'Now an administrator.', 'make-user': 'Now a member.', 'reset-two-step': 'Two-step login removed and logged out. They have been emailed.' } as const;
  return { ok: true, message: done[op as keyof typeof done] };
}
