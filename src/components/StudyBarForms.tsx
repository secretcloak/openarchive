'use client';

import { useActionState, useState } from 'react';
import { endTaskAction, leaveStudyAction, rateTaskAction, type StudyState } from '@/app/usability-test/actions';
import SubmitButton from './SubmitButton';

const EASE = ['Very hard', 'Hard', 'OK', 'Easy', 'Very easy'];

export default function StudyBarForms({ task, count, rating, text, material, input, account }: {
  task: number;
  count: number;
  rating: boolean;
  text: string;
  material: string | null;
  input: 'paste' | 'broken-link' | null;
  account: { username: string; password: string } | null;
}) {
  const [endState, endAction] = useActionState<StudyState, FormData>(endTaskAction, null);
  const [rateState, rateAction] = useActionState<StudyState, FormData>(rateTaskAction, null);
  const [open, setOpen] = useState(true);
  const heading = `Task ${task} of ${count}`;

  return (
    <div className="study-inner container">
      <div className="study-head">
        <h2 id="study-heading">{rating ? `${heading}: how did it go?` : heading}</h2>
        <button type="button" className="btn btn-secondary btn-sm" aria-expanded={open} aria-controls="study-body" onClick={() => setOpen(!open)}>
          {open ? 'Hide' : 'Show task'}
        </button>
      </div>
      <div id="study-body" hidden={!open}>
        {rating ? (
          <form action={rateAction} className="study-form" key={`rate-${task}`}>
            <fieldset>
              <legend>How easy or hard was that?</legend>
              <div className="option-row study-ease">
                {EASE.map((label, i) => (
                  <label key={label}>
                    <input type="radio" name="ease" value={i + 1} required />
                    <span>{i + 1} {label}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            {rateState?.error && <p className="field-error" role="alert">{rateState.error}</p>}
            <SubmitButton className="btn" pendingText="Saving…">{task === count ? 'Next: a short questionnaire' : 'Next task'}</SubmitButton>
          </form>
        ) : (
          <form action={endAction} className="study-form" key={`task-${task}`}>
            <p className="study-text">{text}</p>
            {account && (
              <dl className="study-account">
                <div><dt>Username</dt><dd><code>{account.username}</code></dd></div>
                <div><dt>Password</dt><dd><code>{account.password}</code></dd></div>
              </dl>
            )}
            {material && <pre className="study-material" tabIndex={0}>{material}</pre>}
            {input === 'paste' && (
              <div className="field">
                <label htmlFor="study-answer">Paste the reference here</label>
                <textarea id="study-answer" name="answer" rows={3} maxLength={1000} />
              </div>
            )}
            {input === 'broken-link' && (
              <div className="field">
                <label htmlFor="study-answer">Which link is broken?</label>
                <select id="study-answer" name="answer" defaultValue="">
                  <option value="">Choose…</option>
                  <option value="1">Link 1</option>
                  <option value="2">Link 2</option>
                  <option value="3">Link 3</option>
                  <option value="none">None of them</option>
                </select>
              </div>
            )}
            {endState?.error && <p className="field-error" role="alert">{endState.error}</p>}
            <div className="study-actions">
              <button type="submit" name="outcome" value="done" className="btn">I&apos;ve done it</button>
              <button type="submit" name="outcome" value="gave_up" className="btn btn-secondary">I&apos;d give up here</button>
            </div>
          </form>
        )}
        <form action={leaveStudyAction} className="study-leave">
          <button type="submit" className="link-button">Stop the test</button>
        </form>
      </div>
    </div>
  );
}
