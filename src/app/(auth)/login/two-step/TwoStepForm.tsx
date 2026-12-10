'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';
import Field from '@/components/Field';
import Notice from '@/components/Notice';
import SubmitButton from '@/components/SubmitButton';
import { twoStepAction, type FormState } from '../../actions';

export default function TwoStepForm({ next }: { next: string }) {
  const [state, action] = useActionState<FormState, FormData>(twoStepAction, {});
  const [recovery, setRecovery] = useState(false);
  return (
    <form action={action} noValidate>
      {state.error && (
        <Notice kind="error">
          <p>{state.error}</p>
          {state.code === 'expired' && <p><Link href={`/login?next=${encodeURIComponent(next)}`}>Log in again</Link></p>}
        </Notice>
      )}
      <input type="hidden" name="next" value={next} />
      {recovery ? (
        <Field key="recovery" label="Recovery code" name="code" autoComplete="off" spellCheck={false} required autoFocus
          placeholder="xxxx-xxxx-xxxx" error={state.errors?.code}
          hint="One of the codes you saved when you set up two-step login. Each works once." />
      ) : (
        <Field key="app" label="6-digit code" name="code" inputMode="numeric" autoComplete="one-time-code" required autoFocus
          maxLength={7} pattern="[0-9 ]*" className="code-input" error={state.errors?.code} />
      )}
      <div className="form-links">
        <span />
        <button type="button" className="link-button" onClick={() => setRecovery((r) => !r)}>
          {recovery ? 'Use a code from my app' : 'Use a recovery code instead'}
        </button>
      </div>
      <SubmitButton pendingText="Checking…">Continue</SubmitButton>
    </form>
  );
}
