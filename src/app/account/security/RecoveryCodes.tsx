'use client';

import { useState } from 'react';

/** Shows freshly made recovery codes once, with copy and download (FR-05). */
export default function RecoveryCodes({ codes, username }: { codes: string[]; username: string }) {
  const [copied, setCopied] = useState(false);
  const text = [`OpenArchive recovery codes for ${username}`, `Made ${new Date().toISOString().slice(0, 10)}. Each code works once.`, '', ...codes].join('\n');
  return (
    <div className="recovery-codes">
      <p><strong>Save these recovery codes now.</strong> If you lose your phone, each one lets you log in once. This is the only time we show them.</p>
      <ol className="code-list">
        {codes.map((c) => <li key={c}><code>{c}</code></li>)}
      </ol>
      <div className="account-links">
        <button type="button" className="btn btn-secondary btn-sm" onClick={async () => {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        }}>{copied ? 'Copied' : 'Copy codes'}</button>
        <a className="btn btn-secondary btn-sm" download={`openarchive-recovery-codes-${username}.txt`}
          href={`data:text/plain;charset=utf-8,${encodeURIComponent(text)}`}>Download as a text file</a>
      </div>
      <span className="visually-hidden" role="status">{copied ? 'Recovery codes copied' : ''}</span>
    </div>
  );
}
