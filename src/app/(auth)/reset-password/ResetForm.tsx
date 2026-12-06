'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import Field from '@/components/Field';
import Notice from '@/components/Notice';
import SubmitButton from '@/components/SubmitButton';
import { PASSWORD_MIN } from '@/lib/validation';
import { resetPasswordAction, type FormState } from '../actions';

export default function ResetForm({ token }: { token: string }) {
  const [state, action] = useActionState<FormState, FormData>(resetPasswordAction, {});
  return (
    <form action={action} noValidate>
      {state.error && (
        <Notice kind="error">
          <p>{state.error}</p>
          <p><Link href="/forgot-password">Request a new link</Link></p>
        </Notice>
      )}
      <input type="hidden" name="token" value={token} />
      <Field label="New password" name="password" type="password" autoComplete="new-password" required
        minLength={PASSWORD_MIN} hint={`At least ${PASSWORD_MIN} characters.`} error={state.errors?.password} />
      <SubmitButton pendingText="Saving…">Change password</SubmitButton>
    </form>
  );
}
