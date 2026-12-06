'use client';

import { useActionState } from 'react';
import Link from 'next/link';
import Notice from '@/components/Notice';
import SubmitButton from '@/components/SubmitButton';
import { DetailFields, LicenseFields } from '@/components/ItemFields';
import { updateItemAction } from '@/app/items/actions';
import type { FormState } from '@/app/(auth)/actions';

export default function EditForm({ slug, initial, needsReview }: { slug: string; initial: Record<string, string>; needsReview: boolean }) {
  const [state, action] = useActionState<FormState, FormData>(updateItemAction.bind(null, slug), {});
  const values = state.values ?? initial;
  return (
    <form action={action} className="wizard edit-form">
      {state.error && <Notice kind="error">{state.error}</Notice>}
      {needsReview && (
        <Notice kind="warning">Saving changes sends this item back to the review queue. It stays hidden until a moderator approves it again.</Notice>
      )}
      <fieldset>
        <legend>Details</legend>
        <DetailFields values={values} errors={state.errors} />
      </fieldset>
      <fieldset>
        <legend>Licence</legend>
        <LicenseFields values={values} errors={state.errors} />
      </fieldset>
      <div className="wizard-nav">
        <Link className="btn btn-secondary" href={`/items/${slug}`}>Cancel</Link>
        <SubmitButton className="btn" pendingText="Saving…">Save changes</SubmitButton>
      </div>
    </form>
  );
}
