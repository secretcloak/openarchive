'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import Field from '@/components/Field';
import Notice from '@/components/Notice';
import SubmitButton from '@/components/SubmitButton';
import { PASSWORD_MIN } from '@/lib/validation';
import { registerAction, type FormState } from '../actions';

export default function RegisterForm() {
  const [state, action] = useActionState<FormState, FormData>(registerAction, {});
  const e = state.errors ?? {};
  return (
    <form action={action} noValidate>
      {state.error && <Notice kind="error">{state.error}</Notice>}
      <Field label="Username" name="username" autoComplete="username" required minLength={3} maxLength={30}
        hint="Shown on your uploads. Letters, numbers, dashes and underscores." error={e.username} defaultValue={state.values?.username} />
      <Field label="Email" name="email" type="email" autoComplete="email" required
        hint="We'll send a link to confirm it. We never share it." error={e.email} defaultValue={state.values?.email} />
      <Field label="Password" name="password" type="password" autoComplete="new-password" required minLength={PASSWORD_MIN}
        hint={`At least ${PASSWORD_MIN} characters. A short phrase is easy to remember and hard to guess.`} error={e.password} />
      <p className="field-hint">
        By creating an account you agree to the <Link href="/terms">Terms</Link> and <Link href="/privacy">Privacy policy</Link>.
      </p>
      <hr className="divider" />
      <SubmitButton pendingText="Creating account…">Create account</SubmitButton>
    </form>
  );
}
