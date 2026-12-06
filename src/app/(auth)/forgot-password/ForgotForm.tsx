'use client';

import { useActionState } from 'react';
import Field from '@/components/Field';
import Notice from '@/components/Notice';
import SubmitButton from '@/components/SubmitButton';
import { forgotPasswordAction, type FormState } from '../actions';

export default function ForgotForm() {
  const [state, action] = useActionState<FormState, FormData>(forgotPasswordAction, {});
  if (state.ok) return <Notice kind="success">{state.message}</Notice>;
  return (
    <form action={action}>
      {state.error && <Notice kind="error">{state.error}</Notice>}
      <Field label="Email" name="email" type="email" autoComplete="email" required defaultValue={state.values?.email} />
      <SubmitButton pendingText="Sending…">Send reset link</SubmitButton>
    </form>
  );
}
