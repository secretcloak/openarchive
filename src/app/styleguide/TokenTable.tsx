'use client';

import { useEffect, useState } from 'react';
import { COLOUR_GROUPS, contrast, TEXT_PAIRS } from '@/lib/design-tokens';

type Mode = 'light' | 'dark';

/** Reads the colour tokens from the live CSS, so the table can never drift from globals.css. */
function readTokens() {
  const cs = getComputedStyle(document.documentElement);
  const out: Record<string, string> = {};
  for (const t of COLOUR_GROUPS.flatMap((g) => g.tokens)) out[t] = cs.getPropertyValue(t).trim();
  return out;
}

/**
 * Colour swatches and the contrast of every text pair, read from the real CSS. The Light and
 * Dark buttons switch the page for a moment without saving anything; leaving the page puts the
 * reader's own choice back.
 */
export default function TokenTable() {
  const [mode, setMode] = useState<Mode | null>(null);
  const [tokens, setTokens] = useState<Record<string, string> | null>(null);

  useEffect(() => {
    const html = document.documentElement;
    const original = html.getAttribute('data-theme');
    if (mode) html.setAttribute('data-theme', mode);
    // Read on the next frame, after the new theme's styles apply
    const frame = requestAnimationFrame(() => setTokens(readTokens()));
    return () => {
      cancelAnimationFrame(frame);
      if (original === null) html.removeAttribute('data-theme');
      else html.setAttribute('data-theme', original);
    };
  }, [mode]);

  return (
    <div className="token-table">
      <div className="token-modes" role="group" aria-label="Show colours for">
        {(['light', 'dark'] as const).map((m) => (
          <button key={m} type="button" className="btn btn-sm btn-secondary" aria-pressed={mode === m} onClick={() => setMode(m)}>
            {m === 'light' ? 'Light' : 'Dark'}
          </button>
        ))}
        <span className="muted small">{mode ? `Showing ${mode} mode (not saved).` : 'Showing your current colours.'}</span>
      </div>

      {COLOUR_GROUPS.map((g) => (
        <section key={g.title} aria-labelledby={`tok-${g.title}`}>
          <h3 id={`tok-${g.title}`}>{g.title}</h3>
          <ul className="swatches">
            {g.tokens.map((t) => (
              <li key={t}>
                <span className={`swatch sw-${t.slice(2)}`} aria-hidden="true" />
                <code>{t}</code>
                <span className="muted small">{tokens?.[t] ?? '…'}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}

      <h3>Text contrast (WCAG AA)</h3>
      <div className="table-wrap">
        <table>
          <caption className="visually-hidden">Contrast ratio of each text colour on its background</caption>
          <thead>
            <tr><th scope="col">Sample</th><th scope="col">Text on background</th><th scope="col">Used for</th><th scope="col">Ratio</th><th scope="col">Needs</th></tr>
          </thead>
          <tbody>
            {TEXT_PAIRS.map((p) => {
              const ratio = tokens && tokens[p.fg] && tokens[p.bg] ? contrast(tokens[p.fg], tokens[p.bg]) : null;
              return (
                <tr key={p.fg + p.bg}>
                  <td>
                    {p.min === 3 ? (
                      // Non-text pair: show the colour as a line, the way a border appears
                      <span className={`pair-sample bg-${p.bg.slice(2)}`} aria-hidden="true"><span className={`pair-line sw-${p.fg.slice(2)}`} /></span>
                    ) : (
                      <span className={`pair-sample fg-${p.fg.slice(2)} bg-${p.bg.slice(2)}`}>Aa</span>
                    )}
                  </td>
                  <td><code>{p.fg}</code> on <code>{p.bg}</code></td>
                  <td>{p.use}</td>
                  <td>{ratio ? `${ratio.toFixed(2)}:1` : '…'}</td>
                  <td>{ratio === null ? '' : ratio >= p.min ? `✓ ${p.min}:1` : `✗ ${p.min}:1`}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
