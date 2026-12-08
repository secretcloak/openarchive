'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import Field from '@/components/Field';
import Notice from '@/components/Notice';
import SubmitButton from '@/components/SubmitButton';
import { confirmSetupAction, disableAction, regenerateCodesAction, type SecurityState } from './actions';
import RecoveryCodes from './RecoveryCodes';

export function ConfirmSetupForm({ username, continueTo }: { username: string; continueTo: string }) {
  const [state, action] = useActionState<SecurityState, FormData>(confirmSetupAction, {});
  if (state.codes) {
    return (
      <div>
        <Notice kind="success">{state.done}</Notice>
        <RecoveryCodes codes={state.codes} username={username} />
        <Link className="btn" href={continueTo}>I have saved my codes, continue</Link>
      </div>
    );
  }
  return (
    <form action={action} className="confirm-code" noValidate>
      {state.error && <Notice kind="error">{state.error}</Notice>}
      <Field label="Enter the 6-digit code your app shows" name="code" inputMode="numeric" autoComplete="one-time-code"
        maxLength={7} required className="code-input" error={state.errors?.code} />
      <SubmitButton className="btn" pendingText="Checking…">Turn on two-step login</SubmitButton>
    </form>
  );
}

export function RegenerateForm({ username }: { username: string }) {
  const [state, action] = useActionState<SecurityState, FormData>(regenerateCodesAction, {});
  if (state.codes) {
    return (
      <div>
        <Notice kind="success">{state.done}</Notice>
        <RecoveryCodes codes={state.codes} username={username} />
      </div>
    );
  }
  return (
    <form action={action} className="inline-code-form" noValidate>
      {state.error && <Notice kind="error">{state.error}</Notice>}
      <Field label="Code from your app" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} required
        className="code-input" error={state.errors?.code} hint="Making new codes stops the old ones working." />
      <SubmitButton className="btn btn-secondary" pendingText="Making codes…">Make new recovery codes</SubmitButton>
    </form>
  );
}

export function DisableForm() {
  const [state, action] = useActionState<SecurityState, FormData>(disableAction, {});
  if (state.done) return <Notice kind="success">{state.done}</Notice>;
  return (
    <form action={action} className="inline-code-form" noValidate>
      {state.error && <Notice kind="error">{state.error}</Notice>}
      <Field label="Your password" name="password" type="password" autoComplete="current-password" required error={state.errors?.password} />
      <Field label="Code from your app or a recovery code" name="code" autoComplete="one-time-code" required error={state.errors?.code} />
      <SubmitButton className="btn btn-danger" pendingText="Turning off…">Turn off two-step login</SubmitButton>
    </form>
  );
}
