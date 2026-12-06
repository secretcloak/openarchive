'use client';

import { useActionState } from 'react';
import Field from '@/components/Field';
import Notice from '@/components/Notice';
import SubmitButton from '@/components/SubmitButton';
import type { FormState } from '@/app/(auth)/actions';

type Option = { id: string; label: string; hint: string };

/** Title, description and who can see a collection (FR-25). Used to create and to edit. */
export default function CollectionForm({ action: serverAction, options, initial, submitLabel }: {
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  options: Option[];
  initial?: { title: string; description: string; visibility: string };
  submitLabel: string;
}) {
  const [state, action] = useActionState<FormState, FormData>(serverAction, {});
  const v = state.values ?? initial ?? { title: '', description: '', visibility: 'private' };
  const errors = state.errors ?? {};
  return (
    <form action={action} className="stack collection-form" noValidate>
      {state.error && <Notice kind="error">{state.error}</Notice>}
      <Field label="Title" name="title" required maxLength={100} defaultValue={v.title} error={errors.title} />
      <div className="field">
        <label htmlFor="collection-description">Description <span className="optional">(optional)</span></label>
        <textarea id="collection-description" name="description" rows={3} maxLength={1000} defaultValue={v.description}
          aria-invalid={errors.description ? true : undefined} aria-describedby={errors.description ? 'collection-description-error' : undefined} />
        {errors.description && <p className="field-error" id="collection-description-error">{errors.description}</p>}
      </div>
      <fieldset className="field">
        <legend className="h-small">Who can see it?</legend>
        <div className="choice-list compact">
          {options.map((o) => (
            <label key={o.id} className="choice">
              <input type="radio" name="visibility" value={o.id} defaultChecked={v.visibility === o.id} />
              <span><strong>{o.label}</strong><span className="field-hint">{o.hint}</span></span>
            </label>
          ))}
        </div>
        {errors.visibility && <p className="field-error">{errors.visibility}</p>}
      </fieldset>
      <div><SubmitButton className="btn" pendingText="Saving…">{submitLabel}</SubmitButton></div>
    </form>
  );
}
