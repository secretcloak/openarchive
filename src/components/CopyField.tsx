'use client';

import { useId, useState } from 'react';

/** Read-only text with a copy button. Without JavaScript the text can still be selected. */
export default function CopyField({ label, value }: { label: string; value: string }) {
  const id = useId();
  const [copied, setCopied] = useState(false);
  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      <div className="copy-field">
        <input id={id} readOnly value={value} onFocus={(e) => e.currentTarget.select()} />
        <button type="button" className="btn btn-sm btn-secondary"
          onClick={async () => {
            await navigator.clipboard.writeText(value);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }}>
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <span className="visually-hidden" role="status">{copied ? `${label} copied` : ''}</span>
    </div>
  );
}
