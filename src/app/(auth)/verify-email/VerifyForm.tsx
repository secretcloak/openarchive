'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import Notice from '@/components/Notice';
import SubmitButton from '@/components/SubmitButton';
import { verifyEmailAction, type FormState } from '../actions';

export default function VerifyForm({ token }: { token: string }) {
  const [state, action] = useActionState<FormState, FormData>(verifyEmailAction, {});
  if (!token) {
    return <Notice kind="error">This link is missing its code. Open the link from your email again.</Notice>;
  }
  return (
    <form action={action}>
      {state.error && (
        <Notice kind="error">
          <p>{state.error}</p>
          <p><Link href="/check-email">Send a new confirmation link</Link></p>
        </Notice>
      )}
      <input type="hidden" name="token" value={token} />
      <SubmitButton pendingText="Confirming…">Confirm my email</SubmitButton>
    </form>
  );
}
