'use client';

import { useId, useState, type InputHTMLAttributes } from 'react';
import Icon from './Icon';

type Props = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  hint?: string;
  error?: string;
  optional?: boolean;
};

/** Labelled input with hint and error wired up for screen readers (NFR-07). */
export default function Field({ label, hint, error, optional, type = 'text', ...props }: Props) {
  const id = useId();
  const [show, setShow] = useState(false);
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined;
  const isPassword = type === 'password';
  const input = (
    <input id={id} type={isPassword && show ? 'text' : type} aria-invalid={error ? true : undefined}
      aria-describedby={describedBy} {...props} />
  );
  return (
    <div className="field">
      <label htmlFor={id}>
        {label} {optional && <span className="optional">(optional)</span>}
      </label>
      {isPassword ? (
        <div className="password-wrap">
          {input}
          <button type="button" className="password-toggle" onClick={() => setShow((s) => !s)}
            aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show}>
            <Icon name={show ? 'eyeOff' : 'eye'} />
          </button>
        </div>
      ) : input}
      {hint && <p className="field-hint" id={`${id}-hint`}>{hint}</p>}
      {error && <p className="field-error" id={`${id}-error`}>{error}</p>}
    </div>
  );
}
