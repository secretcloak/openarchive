'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Icon from './Icon';

/** Opens the shortcuts dialog from anywhere, such as the footer hint. */
export const OPEN_SHORTCUTS_EVENT = 'oa:shortcuts';

const GO_TO: Record<string, { href: string; label: string }> = {
  h: { href: '/', label: 'Home' },
  l: { href: '/library', label: 'Library' },
  a: { href: '/archive', label: 'Web Archive' },
  r: { href: '/reading', label: 'Reading preferences' },
};

export const SHORTCUTS: { keys: string[]; what: string }[] = [
  { keys: ['/'], what: 'Jump to the search box' },
  { keys: ['?'], what: 'Show these shortcuts' },
  ...Object.entries(GO_TO).map(([k, { label }]) => ({ keys: ['g', k], what: `Go to ${label}` })),
  { keys: ['['], what: 'Older copy, on an archived page' },
  { keys: [']'], what: 'Newer copy, on an archived page' },
];

/** True when a key press belongs to a field the user is typing in. */
function isTyping(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  if (target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true;
  if (target instanceof HTMLInputElement) {
    return !['checkbox', 'radio', 'button', 'submit', 'reset', 'range', 'color', 'file'].includes(target.type);
  }
  return false;
}

/**
 * Site-wide keyboard shortcuts (issue #15). They never fire while the user types in a field or
 * holds Ctrl, Alt or Meta, so browser and screen reader shortcuts keep working.
 */
export default function KeyboardShortcuts() {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const opener = useRef<Element | null>(null);
  const [pendingG, setPendingG] = useState(false);
  const gTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const pendingGRef = { current: false };
    function open() {
      const d = dialogRef.current;
      if (!d || d.open) return;
      opener.current = document.activeElement;
      d.showModal();
    }
    function clearG() {
      setPendingG(false);
      if (gTimer.current) clearTimeout(gTimer.current);
    }
    function onKey(e: KeyboardEvent) {
      if (e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey || isTyping(e.target)) return;
      if (dialogRef.current?.open) return; // the dialog handles its own keys (Escape closes it)
      if (pendingGRef.current) {
        clearG();
        pendingGRef.current = false;
        const dest = GO_TO[e.key.toLowerCase()];
        if (dest) {
          e.preventDefault();
          router.push(dest.href);
        }
        return;
      }
      if (e.key === '/') {
        const box = document.querySelector<HTMLInputElement>('#header-q, main input[type="search"]');
        if (box) {
          e.preventDefault();
          box.focus();
          box.select();
        }
      } else if (e.key === '?') {
        e.preventDefault();
        open();
      } else if (e.key === 'g' && !e.shiftKey) {
        pendingGRef.current = true;
        setPendingG(true);
        gTimer.current = setTimeout(() => {
          pendingGRef.current = false;
          setPendingG(false);
        }, 1500);
      } else if (e.key === '[' || e.key === ']') {
        const link = document.querySelector<HTMLAnchorElement>(`a[rel="${e.key === '[' ? 'prev' : 'next'}"]`);
        if (link) {
          e.preventDefault();
          router.push(link.getAttribute('href')!);
        }
      }
    }
    document.addEventListener('keydown', onKey);
    window.addEventListener(OPEN_SHORTCUTS_EVENT, open);
    // Lets tests (and curious developers) see that the keys are listened to
    document.documentElement.dataset.shortcuts = 'ready';
    return () => {
      delete document.documentElement.dataset.shortcuts;
      document.removeEventListener('keydown', onKey);
      window.removeEventListener(OPEN_SHORTCUTS_EVENT, open);
      clearG();
    };
  }, [router]);

  return (
    <>
      <p className="visually-hidden" role="status" aria-live="polite">{pendingG ? 'Go to: press h, l, a or r.' : ''}</p>
      <dialog ref={dialogRef} className="shortcuts-dialog" aria-labelledby="shortcuts-title"
        onClose={() => (opener.current instanceof HTMLElement ? opener.current.focus() : undefined)}>
        <div className="shortcuts-head">
          <h2 id="shortcuts-title">Keyboard shortcuts</h2>
          <button type="button" className="icon-btn" aria-label="Close" onClick={() => dialogRef.current?.close()}>
            <Icon name="close" />
          </button>
        </div>
        <table className="shortcuts-table">
          <caption className="visually-hidden">Keys and what they do</caption>
          <thead><tr><th scope="col">Keys</th><th scope="col">What it does</th></tr></thead>
          <tbody>
            {SHORTCUTS.map((s) => (
              <tr key={s.keys.join('')}>
                <td>{s.keys.map((k, i) => <span key={k}>{i > 0 && <span className="muted"> then </span>}<kbd>{k}</kbd></span>)}</td>
                <td>{s.what}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="field-hint">Shortcuts are off while you type in a box, and never use Ctrl, Alt or ⌘, so your browser and screen reader keys keep working.</p>
      </dialog>
    </>
  );
}

/** A footer button that opens the shortcuts dialog. */
export function ShortcutsHint() {
  return (
    <button type="button" className="link-button shortcuts-hint" onClick={() => window.dispatchEvent(new Event(OPEN_SHORTCUTS_EVENT))}>
      Press <kbd>?</kbd> for keyboard shortcuts
    </button>
  );
}
