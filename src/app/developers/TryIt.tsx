'use client';

import { useId, useState } from 'react';

type Param = { name: string; in: string; required?: boolean; enum?: readonly unknown[]; example?: string; placeholder?: string };

/** "Try it" panel for the read-only GET endpoints: fills the path and query, calls the API and shows the answer. */
export default function TryIt({ path, params }: { path: string; params: Param[] }) {
  const id = useId();
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(params.map((p) => [p.name, p.example ?? ''])));
  const [result, setResult] = useState<{ status: number; ms: number; body: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const url = () => {
    let p = path;
    const qs = new URLSearchParams();
    for (const param of params) {
      const v = values[param.name]?.trim() ?? '';
      if (param.in === 'path') p = p.replace(`{${param.name}}`, encodeURIComponent(v || `{${param.name}}`));
      else if (v) qs.set(param.name, v);
    }
    const q = qs.toString();
    return `/api/v1${p === '/' ? '' : p}${q ? `?${q}` : ''}`;
  };

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const started = performance.now();
    try {
      const res = await fetch(url(), { headers: { Accept: 'application/json' } });
      const text = await res.text();
      let body = text;
      try { body = JSON.stringify(JSON.parse(text), null, 2); } catch { /* not JSON */ }
      const lines = body.split('\n');
      if (lines.length > 120) body = `${lines.slice(0, 120).join('\n')}\n… (${lines.length - 120} more lines)`;
      setResult({ status: res.status, ms: Math.round(performance.now() - started), body });
    } catch {
      setResult({ status: 0, ms: 0, body: 'The request failed. Check your connection.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="try-it" onSubmit={send} aria-label={`Try ${path}`}>
      {params.length > 0 && (
        <div className="try-fields">
          {params.map((p) => (
            <div key={p.name} className="try-field">
              <label htmlFor={`${id}-${p.name}`}>
                <code>{p.name}</code>{p.required ? <span className="req" aria-label="required">*</span> : null}
              </label>
              {p.enum ? (
                <select id={`${id}-${p.name}`} value={values[p.name]} onChange={(e) => setValues({ ...values, [p.name]: e.target.value })}>
                  <option value="">(any)</option>
                  {p.enum.map((v) => <option key={String(v)} value={String(v)}>{String(v)}</option>)}
                </select>
              ) : (
                <input id={`${id}-${p.name}`} type="text" value={values[p.name]} placeholder={p.placeholder}
                  required={p.required} spellCheck={false} autoComplete="off"
                  onChange={(e) => setValues({ ...values, [p.name]: e.target.value })} />
              )}
            </div>
          ))}
        </div>
      )}
      <div className="try-bar">
        <code className="try-url">GET {url()}</code>
        <button type="submit" className="btn btn-sm btn-accent" disabled={busy}>{busy ? 'Sending…' : 'Send request'}</button>
      </div>
      <div role="status" aria-live="polite">
        {result && (
          <div className="try-result">
            <p className="try-meta">
              <span className={`status-pill ${result.status >= 200 && result.status < 300 ? 'ok' : 'err'}`}>{result.status || 'Error'}</span>
              {result.ms > 0 && <span className="muted">{result.ms} ms</span>}
            </p>
            <pre className="code-block" tabIndex={0}><code>{result.body}</code></pre>
          </div>
        )}
      </div>
    </form>
  );
}
