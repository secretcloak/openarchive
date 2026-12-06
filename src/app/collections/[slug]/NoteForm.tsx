'use client';

import { useActionState, useId } from 'react';
import SubmitButton from '@/components/SubmitButton';
import type { FormState } from '@/app/(auth)/actions';
import { setNoteAction } from '../actions';

/** A short note on why an item is in the collection, shown to visitors. */
export default function NoteForm({ slug, itemId, note, title }: { slug: string; itemId: number; note: string; title: string }) {
  const [state, action] = useActionState<FormState, FormData>(setNoteAction.bind(null, slug, itemId), {});
  const id = useId();
  return (
    <form action={action}>
      <label htmlFor={id} className="visually-hidden">Note about {title}</label>
      <input id={id} name="note" maxLength={300} placeholder="Add a note" defaultValue={state.values?.note ?? note} />
      <SubmitButton className="btn btn-sm btn-secondary" pendingText="Saving…">Save<span className="visually-hidden"> note about {title}</span></SubmitButton>
      <span className="visually-hidden" role="status">{state.message ?? ''}</span>
      {state.error && <span className="field-error" role="alert">{state.error}</span>}
    </form>
  );
}
