'use client';

import { useActionState } from 'react';
import SubmitButton from '@/components/SubmitButton';
import { createInviteAction, type InviteState } from './actions';

export default function InviteForm() {
  const [state, action] = useActionState<InviteState>(createInviteAction, null);
  return (
    <form action={action} className="study-invite">
      {state && 'url' in state && (
        <div className="notice notice-success" role="status">
          <div>
            <p><strong>Invite link for {state.label}</strong> (shown only now, so copy it before leaving this page):</p>
            <p><code>{state.url}</code></p>
          </div>
        </div>
      )}
      {state && 'error' in state && <p className="field-error" role="alert">{state.error}</p>}
      <div><SubmitButton className="btn" pendingText="Creating…">Create an invite link</SubmitButton></div>
    </form>
  );
}
