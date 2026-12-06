'use client';

import { useActionState } from 'react';
import Field from '@/components/Field';
import Notice from '@/components/Notice';
import SubmitButton from '@/components/SubmitButton';
import { resendVerificationAction, type FormState } from '../actions';

export default function ResendForm({ email }: { email: string }) {
  const [state, action] = useActionState<FormState, FormData>(resendVerificationAction, {});
  return (
    <form action={action}>
      {state.message && <Notice kind="success">{state.message}</Notice>}
      {state.error && <Notice kind="error">{state.error}</Notice>}
      <Field label="Email" name="email" type="email" autoComplete="email" required defaultValue={email} />
      <SubmitButton className="btn btn-secondary btn-block" pendingText="Sending…">Send a new link</SubmitButton>
    </form>
  );
}
