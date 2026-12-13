'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { CITATION_STYLES, FILE_STYLES, STYLE_LABELS, isCitationStyle, type Citation, type CitationStyle } from '@/lib/citation';

const STORE_KEY = 'oa-cite-style';

/**
 * Citation styles as a row of choices with the selected one shown below (FR-10).
 * The switching is pure CSS (:has), so it works before or without JavaScript; the script only
 * copies, and remembers the reader's style for next time.
 */
export default function CitePanel({ citations, downloadBase }: {
  citations: Record<CitationStyle, Citation>;
  /** API address for the .bib and .ris downloads; left out when the item is not public yet. */
  downloadBase?: string;
}) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let saved: string | null = null;
    try { saved = localStorage.getItem(STORE_KEY); } catch { /* storage blocked */ }
    if (!isCitationStyle(saved)) return;
    const input = root.current?.querySelector<HTMLInputElement>(`input[value="${saved}"]`);
    if (input) input.checked = true;
  }, []);

  return (
    <div className="cite" ref={root}>
      <fieldset className="cite-styles">
        <legend className="label">Citation style</legend>
        {CITATION_STYLES.map((s) => (
          <span key={s}>
            <input type="radio" name={`cite-${id}`} id={`${id}-${s}`} value={s} defaultChecked={s === 'apa'}
              onChange={() => { try { localStorage.setItem(STORE_KEY, s); } catch { /* storage blocked */ } }} />
            <label htmlFor={`${id}-${s}`}>{STYLE_LABELS[s]}</label>
          </span>
        ))}
      </fieldset>
      {CITATION_STYLES.map((s) => (
        <div key={s} className="cite-out" data-style={s}>
          {s in FILE_STYLES ? (
            <pre className="cite-code" tabIndex={0} aria-label={`${STYLE_LABELS[s]} record`}>{citations[s].text}</pre>
          ) : (
            // Built from escaped text with only <i> added, in src/lib/citation.ts
            <p className="cite-text" dangerouslySetInnerHTML={{ __html: citations[s].html }} />
          )}
          <div className="cite-actions">
            <CopyButton label={STYLE_LABELS[s]} citation={citations[s]} rich={!(s in FILE_STYLES)} />
            {downloadBase && s in FILE_STYLES && (
              <a className="btn btn-sm btn-secondary" href={`${downloadBase}?format=${s}`} download>
                Download .{FILE_STYLES[s as keyof typeof FILE_STYLES].ext}
              </a>
            )}
          </div>
          {s === 'ris' && <p className="field-hint">Opens in Zotero, EndNote and Mendeley.</p>}
          {s === 'bibtex' && <p className="field-hint">For LaTeX and most reference managers.</p>}
        </div>
      ))}
    </div>
  );
}

function CopyButton({ label, citation, rich }: { label: string; citation: Citation; rich: boolean }) {
  const [copied, setCopied] = useState(false);
  return (
    <>
      <button type="button" className="btn btn-sm"
        onClick={async () => {
          try {
            // Keep the italics when pasting into a word processor; plain text everywhere else
            if (rich && typeof ClipboardItem !== 'undefined') {
              await navigator.clipboard.write([new ClipboardItem({
                'text/plain': new Blob([citation.text], { type: 'text/plain' }),
                'text/html': new Blob([citation.html], { type: 'text/html' }),
              })]);
            } else {
              await navigator.clipboard.writeText(citation.text);
            }
          } catch {
            await navigator.clipboard.writeText(citation.text);
          }
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        }}>
        {copied ? 'Copied' : `Copy ${label}`}
      </button>
      <span className="visually-hidden" role="status">{copied ? `${label} citation copied` : ''}</span>
    </>
  );
}
