'use client';

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import Icon from './Icon';

type Suggestion = { id: string; title: string; creator: string | null; type: string; year: number | null };

const MIN_CHARS = 2;
const DEBOUNCE_MS = 250;
const LIMIT = 6;

/** Wraps each match of the query words in <mark>, so the reader sees why a title was suggested. */
function highlight(text: string, query: string): ReactNode[] {
  const words = query
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0)
    .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (words.length === 0) return [text];
  const parts = text.split(new RegExp(`(${words.join('|')})`, 'gi'));
  return parts.map((part, i) => (i % 2 === 1 ? <mark key={i}>{part}</mark> : part));
}

/**
 * Compact search box in the header. It is a plain GET form, so it works without JavaScript; with
 * JavaScript it also suggests matching titles as you type (a WAI-ARIA combobox with a listbox).
 */
export default function HeaderSearch() {
  const pathname = usePathname();
  const router = useRouter();
  const listId = useId();
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const cache = useRef(new Map<string, Suggestion[]>());
  const boxRef = useRef<HTMLFormElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<AbortController | null>(null);

  // Close the popup when a click lands outside the search box.
  useEffect(() => {
    function onPointer(e: PointerEvent) {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('pointerdown', onPointer);
    return () => document.removeEventListener('pointerdown', onPointer);
  }, []);

  // Moving to a new page finishes the search (state adjusted during render, not in an effect).
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setOpen(false);
    setActive(-1);
  }

  // Abort a pending request when the header unmounts.
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
    pending.current?.abort();
  }, []);

  function show(list: Suggestion[]) {
    setItems(list);
    setActive(-1);
    setOpen(true);
  }

  /** Fetch suggestions once the user pauses typing; a newer request aborts the older one. */
  function onType(value: string) {
    setQuery(value);
    if (timer.current) clearTimeout(timer.current);
    pending.current?.abort();
    const q = value.trim();
    if (q.length < MIN_CHARS) {
      setItems([]);
      setOpen(false);
      return;
    }
    const cached = cache.current.get(q.toLowerCase());
    if (cached) {
      show(cached);
      return;
    }
    const controller = new AbortController();
    pending.current = controller;
    timer.current = setTimeout(async () => {
      try {
        const res = await fetch(`/api/v1/items?q=${encodeURIComponent(q)}&limit=${LIMIT}`, {
          signal: controller.signal,
          headers: { Accept: 'application/json' },
        });
        if (!res.ok) return; // rate limited or offline: the plain form still works
        const body = (await res.json()) as { data: Suggestion[] };
        const list = body.data
          .slice(0, LIMIT)
          .map(({ id, title, creator, type, year }) => ({ id, title, creator, type, year }));
        cache.current.set(q.toLowerCase(), list);
        if (!controller.signal.aborted) show(list);
      } catch {
        // aborted or network error: stay quiet
      }
    }, DEBOUNCE_MS);
  }

  function go(item: Suggestion) {
    setOpen(false);
    router.push(`/items/${item.id}`);
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (items.length === 0) return;
      e.preventDefault();
      setOpen(true);
      const n = items.length;
      setActive((i) => (e.key === 'ArrowDown' ? (i + 1) % n : i <= 0 ? n - 1 : i - 1));
    } else if (e.key === 'Escape') {
      if (open) {
        e.preventDefault();
        setOpen(false);
        setActive(-1);
      } else if (query) {
        e.preventDefault();
        onType('');
      }
    } else if (e.key === 'Enter' && open && active >= 0 && items[active]) {
      e.preventDefault();
      go(items[active]);
    }
  }

  if (pathname === '/') return null; // the home page has its own large search box

  const q = query.trim();
  const expanded = open && q.length >= MIN_CHARS;
  const listboxShown = expanded && items.length > 0;
  const optionId = (i: number) => `${listId}-opt-${i}`;
  const status = !expanded
    ? ''
    : items.length === 0
      ? 'No matching titles.'
      : `${items.length} suggestion${items.length === 1 ? '' : 's'}. Use the up and down arrows to choose.`;

  return (
    <form ref={boxRef} className="header-search" action="/search" method="get" role="search" onSubmit={() => setOpen(false)}>
      <label htmlFor="header-q" className="visually-hidden">Search the library</label>
      <Icon name="search" className="search-icon" />
      <input
        id="header-q"
        name="q"
        type="search"
        placeholder="Search the library"
        autoComplete="off"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={listboxShown}
        aria-controls={listId}
        aria-activedescendant={listboxShown && active >= 0 ? optionId(active) : undefined}
        value={query}
        onChange={(e) => onType(e.target.value)}
        onKeyDown={onKeyDown}
        onFocus={() => items.length > 0 && q.length >= MIN_CHARS && setOpen(true)}
      />
      <button type="submit" className="btn-sm">Search</button>
      <div className="suggest-pop" hidden={!expanded}>
        <ul id={listId} role="listbox" aria-label="Search suggestions" className="suggest-list" hidden={!listboxShown}>
          {items.map((item, i) => (
            <li
              key={item.id}
              id={optionId(i)}
              role="option"
              aria-selected={i === active}
              className="suggest-option"
              onPointerDown={(e) => e.preventDefault()} // keep focus in the input
              onClick={() => go(item)}
              onPointerEnter={() => setActive(i)}
            >
              <span className="suggest-title">{highlight(item.title, q)}</span>
              <span className="suggest-meta">{[item.creator, item.year, item.type].filter(Boolean).join(' · ')}</span>
            </li>
          ))}
        </ul>
        {items.length === 0 && <p className="suggest-empty">No matching titles. Press Enter to search descriptions and tags too.</p>}
        <Link className="suggest-all" href={`/search?q=${encodeURIComponent(q)}`} tabIndex={-1} onClick={() => setOpen(false)}>
          See all results for “{q}”
        </Link>
      </div>
      <p className="visually-hidden" role="status" aria-live="polite">{status}</p>
    </form>
  );
}
