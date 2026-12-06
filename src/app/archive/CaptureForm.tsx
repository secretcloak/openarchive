'use client';

import { useActionState } from 'react';
import Icon from '@/components/Icon';
import SubmitButton from '@/components/SubmitButton';
import type { FormState } from '@/app/(auth)/actions';
import { submitCaptureAction } from './actions';

/** "Archive a page" form: one address in, a live status page out (FR-18). */
export default function CaptureForm({ initialUrl = '', signedIn }: { initialUrl?: string; signedIn: boolean }) {
  const [state, action] = useActionState<FormState, FormData>(submitCaptureAction, {});
  const error = state.errors?.url;
  return (
    <form action={action} className="capture-form" noValidate>
      <label htmlFor="capture-url" className="visually-hidden">Web address to archive</label>
      <div className="hero-search">
        <input id="capture-url" name="url" type="url" inputMode="url" required placeholder="https://example.com/page-to-save"
          defaultValue={state.values?.url ?? initialUrl} autoComplete="url"
          aria-invalid={error ? true : undefined} aria-describedby={error ? 'capture-error' : 'capture-hint'} />
        <SubmitButton className="btn btn-accent" pendingText="Queuing…"><Icon name="archive" /> Archive now</SubmitButton>
      </div>
      {error ? (
        <p className="field-error" id="capture-error" role="alert">{error}</p>
      ) : (
        <p className="field-hint" id="capture-hint">
          {signedIn ? 'We respect robots.txt and “noarchive”. Capturing usually takes under a minute.' : 'You will be asked to log in first. Archiving is free.'}
        </p>
      )}
    </form>
  );
}
