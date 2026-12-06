'use server';

import type { FormState } from '@/app/(auth)/actions';
import { getCurrentUser } from '@/lib/server/dal';
import { ReportError, resolveReport } from '@/lib/server/reports';

/** Take down the reported content, or close the report without action (FR-17). */
export async function resolveReportAction(reportId: number, _prev: FormState, fd: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user || user.role !== 'admin') return { error: 'Only administrators can handle reports.' };
  const decision = fd.get('decision') === 'takedown' ? 'takedown' : 'dismiss';
  const note = typeof fd.get('note') === 'string' ? (fd.get('note') as string) : '';
  try {
    const result = await resolveReport(reportId, user, decision, note);
    if (!result) return { error: 'This report no longer exists.' };
    return {
      ok: true,
      message: decision === 'takedown'
        ? `Taken down. ${result.closed === 1 ? 'The reporter has' : `${result.closed} reports were closed and their reporters have`} been told.`
        : 'Closed without removal. The reporter has been told.',
    };
  } catch (err) {
    if (err instanceof ReportError) return { error: Object.keys(err.errors).length ? undefined : err.message, errors: err.errors, values: { note } };
    throw err;
  }
}
