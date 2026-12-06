'use client';

import { useActionState } from 'react';
import SubmitButton from '@/components/SubmitButton';
import type { FormState } from '@/app/(auth)/actions';
import { markHandledAction } from '@/app/admin/message-actions';

export default function MessageActions({ id, replyHref }: { id: number; replyHref: string }) {
  const [state, action] = useActionState<FormState, FormData>(markHandledAction.bind(null, id), {});
  if (state.ok) return <p className="notice notice-success" role="status">{state.message}</p>;
  return (
    <div className="review-actions">
      {state.error && <p className="field-error" role="alert">{state.error}</p>}
      <a className="btn btn-sm" href={replyHref}>Reply by email</a>
      <form action={action}>
        <SubmitButton className="btn btn-sm btn-secondary" pendingText="Saving…">Mark as handled</SubmitButton>
      </form>
    </div>
  );
}
