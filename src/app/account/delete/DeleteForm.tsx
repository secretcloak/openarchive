'use client';

import { useActionState, useId } from 'react';
import Field from '@/components/Field';
import Notice from '@/components/Notice';
import SubmitButton from '@/components/SubmitButton';
import type { FormState } from '@/app/(auth)/actions';
import { deleteAccountAction } from './actions';

export default function DeleteForm({ username, published }: { username: string; published: number }) {
  const [state, action] = useActionState<FormState, FormData>(deleteAccountAction, {});
  const id = useId();
  const errors = state.errors ?? {};
  const v = state.values ?? {};
  return (
    <form action={action} className="form-card danger-card" noValidate>
      <h2>Delete my account</h2>
      {state.error && <Notice kind="error">{state.error}</Notice>}
      {published > 0 && (
        <fieldset className="choice-group">
          <legend>
            What should happen to your {published} published upload{published === 1 ? '' : 's'}?
          </legend>
          <label className="choice">
            <input type="radio" name="uploads" value="delete" defaultChecked={v.uploads !== 'keep'} />
            <span><strong>Delete them</strong><span className="muted">They disappear from the library and from other people’s collections.</span></span>
          </label>
          <label className="choice">
            <input type="radio" name="uploads" value="keep" defaultChecked={v.uploads === 'keep'} />
            <span><strong>Leave them in the library</strong><span className="muted">They stay under their open licence, without your name. You cannot remove them later.</span></span>
          </label>
        </fieldset>
      )}
      <Field label={`Type your username, ${username}, to confirm`} name="confirm" autoComplete="off" spellCheck={false}
        defaultValue={v.confirm} error={errors.confirm} />
      <Field label="Your password" name="password" type="password" autoComplete="current-password" error={errors.password} />
      <p className="muted small" id={`${id}-final`}>This cannot be undone. We email you to confirm once it is done.</p>
      <SubmitButton className="btn btn-danger" pendingText="Deleting…">Delete my account forever</SubmitButton>
    </form>
  );
}
