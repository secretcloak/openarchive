'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { userAgent } from '@/lib/server/request';
import { StudyError, endTask, finishStudy, leaveStudy, rateTask, startStudy } from '@/lib/server/study';

export type StudyState = { error: string } | null;

async function attempt(fn: () => Promise<unknown>): Promise<StudyState> {
  try {
    await fn();
    return null;
  } catch (err) {
    if (err instanceof StudyError) return { error: err.message };
    throw err;
  }
}

export async function startStudyAction(_prev: StudyState, form: FormData): Promise<StudyState> {
  if (form.get('consent') !== 'yes') return { error: 'Tick the box to say you agree, then start.' };
  const result = await attempt(async () => startStudy(form.get('invite'), await userAgent()));
  if (result) return result;
  revalidatePath('/', 'layout');
  redirect('/');
}

export async function endTaskAction(_prev: StudyState, form: FormData): Promise<StudyState> {
  const outcome = form.get('outcome') === 'gave_up' ? 'gave_up' : 'done';
  const result = await attempt(() => endTask(outcome, form.get('answer')));
  revalidatePath('/', 'layout');
  return result;
}

export async function rateTaskAction(_prev: StudyState, form: FormData): Promise<StudyState> {
  let last = false;
  const result = await attempt(async () => { last = await rateTask(form.get('ease')); });
  if (result) return result;
  revalidatePath('/', 'layout');
  if (last) redirect('/usability-test/questions');
  return null;
}

export async function finishStudyAction(_prev: StudyState, form: FormData): Promise<StudyState> {
  const result = await attempt(() => finishStudy(form));
  if (result) return result;
  redirect('/usability-test/thanks');
}

export async function leaveStudyAction() {
  await leaveStudy();
  revalidatePath('/', 'layout');
  redirect('/usability-test/thanks?left=1');
}
