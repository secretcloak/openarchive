'use client';

import { useActionState, useId } from 'react';
import SubmitButton from '@/components/SubmitButton';
import { moderateAction } from '@/app/admin/actions';
import type { FormState } from '@/app/(auth)/actions';

export default function ReviewActions({ itemId }: { itemId: number }) {
  const [state, action] = useActionState<FormState, FormData>(moderateAction.bind(null, itemId), {});
  const id = useId();
  if (state.ok) return <p className="notice notice-success" role="status">{state.message}</p>;
  return (
    <div className="review-actions">
      {state.error && <p className="field-error" role="alert">{state.error}</p>}
      <form action={action}>
        <input type="hidden" name="decision" value="approve" />
        <SubmitButton className="btn btn-sm" pendingText="Publishing…">Approve and publish</SubmitButton>
      </form>
      <details className="confirm">
        <summary className="btn btn-sm btn-secondary">Reject…</summary>
        <form action={action}>
          <input type="hidden" name="decision" value="reject" />
          <div className="field">
            <label htmlFor={`${id}-reason`}>Reason shown to the uploader</label>
            <textarea id={`${id}-reason`} name="reason" rows={3} maxLength={500} required minLength={5}
              aria-invalid={state.errors?.reason ? true : undefined} aria-describedby={state.errors?.reason ? `${id}-err` : undefined} />
            {state.errors?.reason && <p className="field-error" id={`${id}-err`}>{state.errors.reason}</p>}
          </div>
          <SubmitButton className="btn btn-sm btn-danger" pendingText="Rejecting…">Reject upload</SubmitButton>
        </form>
      </details>
    </div>
  );
}
