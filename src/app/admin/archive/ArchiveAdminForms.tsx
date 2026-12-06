'use client';

import { useActionState } from 'react';
import Field from '@/components/Field';
import Notice from '@/components/Notice';
import SubmitButton from '@/components/SubmitButton';
import type { FormState } from '@/app/(auth)/actions';
import { excludeSiteAction, hideSnapshotAction } from '../archive-actions';

export function ExcludeForm() {
  const [state, action] = useActionState<FormState, FormData>(excludeSiteAction, {});
  return (
    <form action={action}>
      {state.ok && <Notice kind="success">{state.message}</Notice>}
      {state.error && <Notice kind="error">{state.error}</Notice>}
      <Field label="Domain" name="host" placeholder="example.com" defaultValue={state.ok ? '' : state.values?.host} error={state.errors?.host}
        hint="Covers its subdomains too. Existing copies are hidden and new captures are refused." />
      <Field label="Reason" name="reason" defaultValue={state.ok ? '' : state.values?.reason} error={state.errors?.reason} />
      <SubmitButton className="btn btn-danger" pendingText="Excluding…">Exclude site</SubmitButton>
    </form>
  );
}

export function HideForm() {
  const [state, action] = useActionState<FormState, FormData>(hideSnapshotAction, {});
  return (
    <form action={action}>
      {state.ok && <Notice kind="success">{state.message}</Notice>}
      {state.error && <Notice kind="error">{state.error}</Notice>}
      <Field label="Copy number" name="id" inputMode="numeric" defaultValue={state.ok ? '' : state.values?.id} error={state.errors?.id}
        hint="Shown in the API, or paste the /replay/… address." />
      <Field label="Reason" name="reason" defaultValue={state.ok ? '' : state.values?.reason} error={state.errors?.reason} />
      <SubmitButton className="btn btn-danger" pendingText="Hiding…">Hide copy</SubmitButton>
    </form>
  );
}
