'use client';

import { useActionState } from 'react';
import Notice from '@/components/Notice';
import SubmitButton from '@/components/SubmitButton';
import { SUS_STATEMENTS } from '@/lib/sus';
import { finishStudyAction, type StudyState } from '../actions';

const SCALE = ['Strongly disagree', 'Disagree', 'Neutral', 'Agree', 'Strongly agree'];

export default function QuestionsForm() {
  const [state, action] = useActionState<StudyState, FormData>(finishStudyAction, null);
  return (
    <form action={action} className="sus-form">
      {state?.error && <Notice kind="error"><p>{state.error}</p></Notice>}
      <ol className="sus-list">
        {SUS_STATEMENTS.map((statement, i) => (
          <li key={statement}>
            <fieldset>
              <legend>{statement}</legend>
              <div className="sus-scale">
                {SCALE.map((label, v) => (
                  <label key={label}>
                    <input type="radio" name={`q${i + 1}`} value={v + 1} required />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          </li>
        ))}
      </ol>
      <div className="field">
        <label htmlFor="confusing">What was the most confusing moment? <span className="muted">(optional)</span></label>
        <textarea id="confusing" name="confusing" rows={3} maxLength={2000} />
      </div>
      <div className="field">
        <label htmlFor="liked">What did you like? <span className="muted">(optional)</span></label>
        <textarea id="liked" name="liked" rows={3} maxLength={2000} />
      </div>
      <SubmitButton className="btn" pendingText="Sending…">Send my answers</SubmitButton>
    </form>
  );
}
