'use server';

import { redirect } from 'next/navigation';
import type { FormState } from '@/app/(auth)/actions';
import { getCurrentUser } from '@/lib/server/dal';
import { ArchiveError, submitCapture } from '@/lib/server/archive';

/** Queues a capture for the signed-in user and opens its live status page (FR-18). */
export async function submitCaptureAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const url = typeof fd.get('url') === 'string' ? (fd.get('url') as string) : '';
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/archive?url=${url}`)}`);
  let id: number;
  try {
    id = (await submitCapture(user, url)).capture.id;
  } catch (err) {
    if (err instanceof ArchiveError) return { errors: { url: err.message }, values: { url } };
    throw err;
  }
  redirect(`/archive/captures/${id}`);
}
