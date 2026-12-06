'use client';

import { useActionState, useId } from 'react';
import SubmitButton from '@/components/SubmitButton';
import type { FormState } from '@/app/(auth)/actions';
import { saveScheduleAction } from './actions';

type Option = { id: string; label: string };

/**
 * "Keep this page archived" (FR-23). With a fixed URL it is a frequency picker for one page;
 * without, it also asks for the address.
 */
export default function ScheduleForm({ url, options, current, submitLabel = 'Keep archiving' }: {
  url?: string;
  options: Option[];
  current?: string;
  submitLabel?: string;
}) {
  const [state, action] = useActionState<FormState, FormData>(saveScheduleAction, {});
  const id = useId();
  const error = state.errors?.url;
  return (
    <form action={action} className="schedule-form" noValidate>
      {url ? <input type="hidden" name="url" value={url} /> : (
        <div className="field">
          <label htmlFor={`${id}-url`}>Web address</label>
          <input id={`${id}-url`} name="url" type="url" inputMode="url" required placeholder="https://example.com/page"
            defaultValue={state.values?.url ?? ''} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-err` : undefined} />
        </div>
      )}
      <div className="schedule-row">
        <label htmlFor={`${id}-freq`} className={url ? 'visually-hidden' : undefined}>How often</label>
        <select id={`${id}-freq`} name="frequency" defaultValue={state.values?.frequency ?? current ?? options.at(-1)?.id}>
          {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
        </select>
        <SubmitButton className="btn btn-sm" pendingText="Saving…">{submitLabel}</SubmitButton>
      </div>
      {error && <p className="field-error" id={`${id}-err`} role="alert">{error}</p>}
      {state.ok && <p className="field-hint schedule-ok" role="status">{state.message}</p>}
    </form>
  );
}
