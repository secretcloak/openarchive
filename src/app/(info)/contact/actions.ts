'use server';

import type { FormState } from '@/app/(auth)/actions';
import { getCurrentUser } from '@/lib/server/dal';
import { ContactError, CONTACT_REPLY_DAYS, createContactMessage } from '@/lib/server/contact';
import { clientIp } from '@/lib/server/request';

const str = (fd: FormData, key: string) => (typeof fd.get(key) === 'string' ? (fd.get(key) as string) : '');

/** Sends a message from the Contact page (FR-29). */
export async function contactAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const values = { topic: str(fd, 'topic'), name: str(fd, 'name'), email: str(fd, 'email'), message: str(fd, 'message') };
  try {
    await createContactMessage(values, { user: await getCurrentUser(), ip: await clientIp(), honeypot: str(fd, 'website') });
  } catch (err) {
    if (err instanceof ContactError) return { error: Object.keys(err.errors).length ? undefined : err.message, errors: err.errors, values };
    throw err;
  }
  return { ok: true, message: `Thank you. We have emailed you a copy of your message and will reply within ${CONTACT_REPLY_DAYS} working days.` };
}
