'use client';

import { useActionState, useState } from 'react';
import Field from '@/components/Field';
import Notice from '@/components/Notice';
import SubmitButton from '@/components/SubmitButton';
import type { FormState } from '@/app/(auth)/actions';
import { reportAction } from './actions';

type Reason = { id: string; label: string; hint: string };

/** Report form (FR-16). Copyright reports ask for the details a takedown notice needs. */
export default function ReportForm({ target, reasons, signedInEmail }: {
  target: { item?: string; snapshot?: string };
  reasons: Reason[];
  signedInEmail: string | null;
}) {
  const [state, action] = useActionState<FormState, FormData>(reportAction, {});
  const [reason, setReason] = useState(state.values?.reason ?? '');
  const errors = state.errors ?? {};
  const copyright = reason === 'copyright';
  return (
    <form action={action} className="wizard report-form" noValidate>
      {state.error && <Notice kind="error">{state.error}</Notice>}
      {target.item && <input type="hidden" name="item" value={target.item} />}
      {target.snapshot && <input type="hidden" name="snapshot" value={target.snapshot} />}

      <fieldset aria-describedby={errors.reason ? 'reason-error' : undefined}>
        <legend>What is the problem?</legend>
        <div className="choice-list">
          {reasons.map((r) => (
            <label key={r.id} className="choice">
              <input type="radio" name="reason" value={r.id} required checked={reason === r.id} onChange={() => setReason(r.id)} />
              <span><strong>{r.label}</strong><span className="field-hint">{r.hint}</span></span>
            </label>
          ))}
        </div>
        {errors.reason && <p className="field-error" id="reason-error">{errors.reason}</p>}
      </fieldset>

      <fieldset>
        <legend>Details</legend>
        <div className="field">
          <label htmlFor="report-details">
            {copyright ? 'Describe your work and where the original is published' : 'What is wrong, and where?'}
          </label>
          <textarea id="report-details" name="details" rows={6} maxLength={4000} required defaultValue={state.values?.details}
            aria-invalid={errors.details ? true : undefined} aria-describedby={errors.details ? 'details-error' : 'details-hint'} />
          {errors.details
            ? <p className="field-error" id="details-error">{errors.details}</p>
            : <p className="field-hint" id="details-hint">For a long text or video, tell us the page or time.</p>}
        </div>
        <Field label={copyright ? 'Rights holder’s name' : 'Your name'} name="name" autoComplete="name" maxLength={120}
          optional={!copyright} required={copyright} defaultValue={state.values?.name} error={errors.name} />
        <Field label="Email" name="email" type="email" autoComplete="email" maxLength={254}
          optional={!copyright} required={copyright} defaultValue={state.values?.email ?? signedInEmail ?? ''} error={errors.email}
          hint="We send your reference number here and tell you when the report is handled. We never show it publicly." />
        {copyright && (
          <div className="field">
            <label className="checkbox">
              <input type="checkbox" name="goodFaith" required aria-invalid={errors.goodFaith ? true : undefined}
                aria-describedby={errors.goodFaith ? 'gf-error' : undefined} />
              <span>I believe in good faith that this use is not allowed by the rights holder or the law, and the information in this report is accurate.</span>
            </label>
            {errors.goodFaith && <p className="field-error" id="gf-error">{errors.goodFaith}</p>}
          </div>
        )}
      </fieldset>

      <div className="wizard-nav">
        <span />
        <SubmitButton className="btn" pendingText="Sending…">Send report</SubmitButton>
      </div>
    </form>
  );
}
