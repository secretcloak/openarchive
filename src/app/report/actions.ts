'use server';

import { redirect } from 'next/navigation';
import type { FormState } from '@/app/(auth)/actions';
import { getCurrentUser } from '@/lib/server/dal';
import { clientIp } from '@/lib/server/request';
import { createReport, findTarget, ReportError } from '@/lib/server/reports';

const str = (fd: FormData, key: string) => (typeof fd.get(key) === 'string' ? (fd.get(key) as string) : '');

/** Saves a report about an item or an archived copy and shows its reference number (FR-16). */
export async function reportAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const values = { reason: str(fd, 'reason'), details: str(fd, 'details'), name: str(fd, 'name'), email: str(fd, 'email') };
  const target = await findTarget({ item: str(fd, 'item') || undefined, snapshot: str(fd, 'snapshot') || undefined });
  if (!target) return { error: 'This item or copy is no longer available, so there is nothing to report.', values };
  let reference: string;
  try {
    const report = await createReport(target, { ...values, goodFaith: fd.get('goodFaith') === 'on' }, { user: await getCurrentUser(), ip: await clientIp() });
    reference = report.reference;
  } catch (err) {
    if (err instanceof ReportError) return { error: Object.keys(err.errors).length ? undefined : err.message, errors: err.errors, values };
    throw err;
  }
  redirect(`/report/thanks?ref=${reference}`);
}
