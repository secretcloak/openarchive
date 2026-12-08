'use client';

import { useActionState, useId, useState } from 'react';
import Field from '@/components/Field';
import Notice from '@/components/Notice';
import SubmitButton from '@/components/SubmitButton';
import type { FormState } from '@/app/(auth)/actions';
import { saveProfileAction } from './actions';

export default function ProfileForm({ displayName, bio, username, bioMax, nameMax }: {
  displayName: string; bio: string; username: string; bioMax: number; nameMax: number;
}) {
  const [state, action] = useActionState<FormState, FormData>(saveProfileAction, {});
  const id = useId();
  const errors = state.errors ?? {};
  const v = state.values ?? {};
  const [length, setLength] = useState((v.bio ?? bio).length);
  return (
    <form action={action} className="form-card profile-form" noValidate>
      <h2>About you</h2>
      {state.ok && <Notice kind="success">{state.message}</Notice>}
      {state.error && <Notice kind="error">{state.error}</Notice>}
      <Field label="Display name" name="displayName" optional maxLength={nameMax} autoComplete="name"
        defaultValue={v.displayName ?? displayName} error={errors.displayName}
        hint={`Shown on your profile and next to your uploads. Leave it empty to use your username, ${username}.`} />
      <div className="field">
        <label htmlFor={`${id}-bio`}>Bio <span className="optional">(optional)</span></label>
        <textarea id={`${id}-bio`} name="bio" rows={5} maxLength={bioMax} defaultValue={v.bio ?? bio}
          onChange={(e) => setLength(e.target.value.length)}
          aria-invalid={errors.bio ? true : undefined} aria-describedby={`${id}-bio-hint${errors.bio ? ` ${id}-bio-err` : ''}`} />
        <p className="field-hint" id={`${id}-bio-hint`}>
          A few words about you or what you collect. Anyone can read it. <span className="char-count">{length} / {bioMax}</span>
        </p>
        {errors.bio && <p className="field-error" id={`${id}-bio-err`}>{errors.bio}</p>}
      </div>
      <SubmitButton className="btn" pendingText="Saving…">Save profile</SubmitButton>
    </form>
  );
}
