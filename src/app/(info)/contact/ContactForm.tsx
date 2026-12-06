'use client';

import { useActionState, useId } from 'react';
import Field from '@/components/Field';
import Notice from '@/components/Notice';
import SubmitButton from '@/components/SubmitButton';
import type { FormState } from '@/app/(auth)/actions';
import { contactAction } from './actions';

/** Contact form (FR-29). The "website" field is hidden from people and catches bots. */
export default function ContactForm({ topics, defaults }: {
  topics: { id: string; label: string }[];
  defaults: { name?: string; email?: string; topic?: string };
}) {
  const [state, action] = useActionState<FormState, FormData>(contactAction, {});
  const id = useId();
  const errors = state.errors ?? {};
  if (state.ok) {
    return (
      <div className="side-card contact-sent" role="status">
        <h2>Message sent</h2>
        <p>{state.message}</p>
      </div>
    );
  }
  const v = state.values ?? {};
  return (
    <form action={action} className="form-card contact-form" noValidate>
      {state.error && <Notice kind="error">{state.error}</Notice>}
      <div className="field">
        <label htmlFor={`${id}-topic`}>What is it about?</label>
        <select id={`${id}-topic`} name="topic" required defaultValue={v.topic ?? defaults.topic ?? ''}
          aria-invalid={errors.topic ? true : undefined} aria-describedby={errors.topic ? `${id}-topic-err` : undefined}>
          <option value="" disabled>Choose a topic</option>
          {topics.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
        </select>
        {errors.topic && <p className="field-error" id={`${id}-topic-err`}>{errors.topic}</p>}
      </div>
      <div className="form-row">
        <Field label="Your name" name="name" autoComplete="name" maxLength={120} required
          defaultValue={v.name ?? defaults.name} error={errors.name} />
        <Field label="Email" name="email" type="email" autoComplete="email" maxLength={254} required
          defaultValue={v.email ?? defaults.email} error={errors.email} hint="We reply to this address." />
      </div>
      <div className="field">
        <label htmlFor={`${id}-message`}>Message</label>
        <textarea id={`${id}-message`} name="message" rows={7} maxLength={5000} required defaultValue={v.message}
          aria-invalid={errors.message ? true : undefined} aria-describedby={errors.message ? `${id}-message-err` : undefined} />
        {errors.message && <p className="field-error" id={`${id}-message-err`}>{errors.message}</p>}
      </div>
      <div className="hp-field" aria-hidden="true">
        <label htmlFor={`${id}-website`}>Leave this empty</label>
        <input id={`${id}-website`} name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>
      <SubmitButton className="btn" pendingText="Sending…">Send message</SubmitButton>
    </form>
  );
}
