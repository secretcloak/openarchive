'use client';

import { useActionState, useId } from 'react';
import SubmitButton from '@/components/SubmitButton';
import type { FormState } from '@/app/(auth)/actions';
import { resolveReportAction } from '@/app/admin/report-actions';

/** Take down or dismiss, each with a note that the reporter (and uploader) will read. */
export default function ReportActions({ reportId, targetGone }: { reportId: number; targetGone: boolean }) {
  const [state, action] = useActionState<FormState, FormData>(resolveReportAction.bind(null, reportId), {});
  const id = useId();
  if (state.ok) return <p className="notice notice-success" role="status">{state.message}</p>;
  const noteField = (decision: string, label: string) => (
    <div className="field">
      <label htmlFor={`${id}-${decision}`}>{label}</label>
      <textarea id={`${id}-${decision}`} name="note" rows={3} maxLength={1000} required minLength={5} defaultValue={state.values?.note}
        aria-invalid={state.errors?.note ? true : undefined} aria-describedby={state.errors?.note ? `${id}-${decision}-err` : undefined} />
      {state.errors?.note && <p className="field-error" id={`${id}-${decision}-err`}>{state.errors.note}</p>}
    </div>
  );
  return (
    <div className="review-actions">
      {state.error && <p className="field-error" role="alert">{state.error}</p>}
      {!targetGone && (
        <details className="confirm">
          <summary className="btn btn-sm btn-danger">Take down…</summary>
          <form action={action}>
            <input type="hidden" name="decision" value="takedown" />
            {noteField('takedown', 'Reason, sent to the reporter and the uploader')}
            <SubmitButton className="btn btn-sm btn-danger" pendingText="Taking down…">Take down</SubmitButton>
          </form>
        </details>
      )}
      <details className="confirm" open={targetGone || undefined}>
        <summary className="btn btn-sm btn-secondary">{targetGone ? 'Close report…' : 'Keep online…'}</summary>
        <form action={action}>
          <input type="hidden" name="decision" value="dismiss" />
          {noteField('dismiss', 'Note to the reporter')}
          <SubmitButton className="btn btn-sm btn-secondary" pendingText="Closing…">Close report</SubmitButton>
        </form>
      </details>
    </div>
  );
}
