'use client';

import { startTransition, useActionState, useRef } from 'react';
import { DEFAULT_PREFS, READING_OPTIONS, htmlAttributes, parsePrefs, type ReadingPrefs } from '@/lib/reading';
import { saveReadingAction } from './actions';

const HINTS: Record<keyof ReadingPrefs, string> = {
  theme: 'Dark uses light text on a dark background, which some people find easier at night.',
  text: 'Makes all text on OpenArchive bigger, including menus and buttons.',
  font: 'Atkinson Hyperlegible keeps similar letters apart. OpenDyslexic gives letters weighted bottoms so they are harder to flip.',
  spacing: 'More room between letters, words and lines.',
};

const LEGENDS: Record<keyof ReadingPrefs, string> = { theme: 'Colours', text: 'Text size', font: 'Typeface', spacing: 'Spacing' };

/** Applies each choice to the page at once, then saves it. Without JavaScript the Save button does the same. */
export default function ReadingForm({ prefs }: { prefs: ReadingPrefs }) {
  const [state, action, pending] = useActionState(saveReadingAction, null);
  const form = useRef<HTMLFormElement>(null);

  const apply = (p: ReadingPrefs) => {
    for (const [k, v] of Object.entries(htmlAttributes(p))) document.documentElement.setAttribute(k, v);
  };
  const onChange = () => {
    if (!form.current) return;
    const data = new FormData(form.current);
    apply(parsePrefs(new URLSearchParams(data as unknown as Record<string, string>).toString()));
    form.current.requestSubmit();
  };

  return (
    <form ref={form} action={action} className="reading-form" onChange={onChange}
      // With JavaScript, save without React's automatic form reset, which would undo choices made
      // while an earlier save is still on its way. Without JavaScript, `action` posts the form.
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
        startTransition(() => action(data));
      }}>
      {(Object.keys(READING_OPTIONS) as (keyof ReadingPrefs)[]).map((key) => (
        <fieldset key={key} aria-describedby={`${key}-hint`}>
          <legend>{LEGENDS[key]}</legend>
          <p className="field-hint" id={`${key}-hint`}>{HINTS[key]}</p>
          <div className="option-row">
            {Object.entries(READING_OPTIONS[key]).map(([value, label]) => (
              <label key={value}>
                <input type="radio" name={key} value={value} defaultChecked={prefs[key] === value} />
                {key === 'theme' && <span className={`swatch ${value}`} aria-hidden="true" />}
                {key === 'text' && <span className="sample-aa" aria-hidden="true" data-size={value}>A</span>}
                <span className={key === 'font' ? `font-sample-${value}` : undefined}>{label}</span>
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      <div className="reading-actions">
        <button type="submit" className="btn">Save preferences</button>
        <button type="submit" name="reset" value="1" className="btn btn-secondary"
          onClick={() => {
            apply(DEFAULT_PREFS);
            // The inputs are uncontrolled, so that saving never moves keyboard focus: reset them by hand
            for (const input of form.current?.querySelectorAll<HTMLInputElement>('input[type=radio]') ?? []) {
              input.checked = DEFAULT_PREFS[input.name as keyof ReadingPrefs] === input.value;
            }
          }}>Back to standard</button>
        <span role="status" className="muted">{pending ? 'Saving…' : state?.saved ? 'Saved on this device.' : ''}</span>
      </div>
    </form>
  );
}
