'use server';

import { and, eq, isNull } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { db, schema } from '@/db';
import { getCurrentUser } from '@/lib/server/dal';
import * as limiter from '@/lib/server/rate-limit';
import { readSession } from '@/lib/server/session';
import { confirmSetup, disableTwoStep, regenerateRecoveryCodes, startSetup, TwoStepError } from '@/lib/server/two-step';

export type SecurityState = { error?: string; errors?: Record<string, string>; codes?: string[]; done?: string };

const str = (fd: FormData, key: string) => (typeof fd.get(key) === 'string' ? (fd.get(key) as string) : '');
const ATTEMPTS = 10; // wrong codes or passwords per 15 minutes
const WINDOW = 15 * 60 * 1000;

async function guarded(fn: (userId: number) => Promise<SecurityState>): Promise<SecurityState> {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/account/security');
  const key = `security:${user.id}`;
  if (await limiter.isLimited(key, ATTEMPTS)) return { error: 'Too many attempts. Please wait 15 minutes and try again.' };
  try {
    return await fn(user.id);
  } catch (err) {
    if (err instanceof TwoStepError) {
      if (err.field) await limiter.hit(key, ATTEMPTS, WINDOW);
      return err.field ? { errors: { [err.field]: err.message } } : { error: err.message };
    }
    throw err;
  }
}

/** Starts setting up two-step login: makes a secret and shows the QR code (FR-05). */
export async function startSetupAction() {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/account/security');
  try {
    await startSetup(user);
  } catch (err) {
    if (!(err instanceof TwoStepError)) throw err;
  }
  redirect('/account/security?setup=1');
}

export async function cancelSetupAction() {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/account/security');
  await db.update(schema.users).set({ totpSecret: null }).where(and(eq(schema.users.id, user.id), isNull(schema.users.totpEnabledAt)));
  redirect('/account/security');
}

export async function confirmSetupAction(_prev: SecurityState, fd: FormData): Promise<SecurityState> {
  return guarded(async () => {
    const user = (await getCurrentUser())!;
    const codes = await confirmSetup(user, str(fd, 'code'), (await readSession())?.sessionId);
    // No revalidation here: the page would re-render as "on" and hide the codes before they are saved
    return { codes, done: 'Two-step login is on.' };
  });
}

export async function regenerateCodesAction(_prev: SecurityState, fd: FormData): Promise<SecurityState> {
  return guarded(async () => {
    const user = (await getCurrentUser())!;
    return { codes: await regenerateRecoveryCodes(user, str(fd, 'code')), done: 'Here are your new recovery codes. The old ones no longer work.' };
  });
}

export async function disableAction(_prev: SecurityState, fd: FormData): Promise<SecurityState> {
  return guarded(async () => {
    const user = (await getCurrentUser())!;
    await disableTwoStep(user, str(fd, 'password'), str(fd, 'code'));
    revalidatePath('/account/security');
    return { done: 'Two-step login is off.' };
  });
}
