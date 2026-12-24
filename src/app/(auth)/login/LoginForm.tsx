'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import Field from '@/components/Field';
import Notice from '@/components/Notice';
import SubmitButton from '@/components/SubmitButton';
import { loginAction, type FormState } from '../actions';

export default function LoginForm({ next, justReset, justVerified, justCreated }: { next: string; justReset?: boolean; justVerified?: boolean; justCreated?: boolean }) {
  const [state, action] = useActionState<FormState, FormData>(loginAction, {});
  return (
    <form action={action} noValidate>
      {justReset && !state.error && <Notice kind="success">Your password has been changed. Log in with your new password.</Notice>}
      {justVerified && !state.error && <Notice kind="success">Your email is confirmed. You can log in now.</Notice>}
      {justCreated && !state.error && <Notice kind="success">Your account is ready. You can log in now.</Notice>}
      {state.error && (
        <Notice kind="error">
          <p>{state.error}</p>
          {state.code === 'unverified' && <p><Link href="/check-email">Send a new confirmation link</Link></p>}
        </Notice>
      )}
      <input type="hidden" name="next" value={next} />
      <Field label="Username or email" name="login" autoComplete="username" required defaultValue={state.values?.login} autoFocus />
      <Field label="Password" name="password" type="password" autoComplete="current-password" required />
      <div className="form-links"><span /><Link href="/forgot-password">Forgot your password?</Link></div>
      <SubmitButton pendingText="Logging in…">Log in</SubmitButton>
    </form>
  );
}
