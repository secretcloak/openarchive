'use client';

import { useActionState, useId } from 'react';
import SubmitButton from '@/components/SubmitButton';
import type { FormState } from '@/app/(auth)/actions';
import { manageUserAction } from '@/app/admin/user-actions';

export default function UserActions({ userId, username, status, role, twoStep, self }: {
  userId: number; username: string; status: string; role: string; twoStep: boolean; self: boolean;
}) {
  const [state, action] = useActionState<FormState, FormData>(manageUserAction.bind(null, userId), {});
  const id = useId();
  if (self) return <span className="muted">This is you</span>;
  return (
    <div className="user-actions">
      {state.message && <p className="field-hint" role="status">{state.message}</p>}
      {state.error && <p className="field-error" role="alert">{state.error}</p>}
      {status === 'suspended' ? (
        <form action={action}>
          <input type="hidden" name="op" value="restore" />
          <SubmitButton className="btn btn-sm btn-secondary" pendingText="Restoring…">Restore<span className="visually-hidden"> {username}</span></SubmitButton>
        </form>
      ) : (
        <details className="confirm">
          <summary className="btn btn-sm btn-secondary">Suspend…<span className="visually-hidden"> {username}</span></summary>
          <form action={action}>
            <input type="hidden" name="op" value="suspend" />
            <div className="field">
              <label htmlFor={`${id}-reason`}>Reason, emailed to {username}</label>
              <textarea id={`${id}-reason`} name="reason" rows={2} maxLength={500} required minLength={5} />
            </div>
            <SubmitButton className="btn btn-sm btn-danger" pendingText="Suspending…">Suspend account</SubmitButton>
          </form>
        </details>
      )}
      {twoStep && (
        <details className="confirm">
          <summary className="btn btn-sm btn-secondary">Reset two-step…<span className="visually-hidden"> for {username}</span></summary>
          <form action={action}>
            <input type="hidden" name="op" value="reset-two-step" />
            <p className="small">Only when you are sure it is really {username}, for example after a video call. They will be logged out and must set it up again.</p>
            <div className="field">
              <label htmlFor={`${id}-why`}>Reason, emailed to {username}</label>
              <textarea id={`${id}-why`} name="reason" rows={2} maxLength={300} required minLength={5} />
            </div>
            <SubmitButton className="btn btn-sm btn-danger" pendingText="Resetting…">Reset two-step login</SubmitButton>
          </form>
        </details>
      )}
      {status === 'active' && (
        <form action={action}>
          <input type="hidden" name="op" value={role === 'admin' ? 'make-user' : 'make-admin'} />
          <SubmitButton className="btn btn-sm btn-secondary" pendingText="Saving…">
            {role === 'admin' ? 'Remove admin' : 'Make admin'}<span className="visually-hidden"> for {username}</span>
          </SubmitButton>
        </form>
      )}
    </div>
  );
}
