/**
 * Library constants and pure helpers shared by pages, server code and tests. Nothing here
 * touches the database, so it is safe to import from client components too.
 */
import { CATEGORIES, type CategorySlug } from './categories';

/**
 * Accepted licences (proposal §5 licence policy): public domain / CC0, Creative Commons and
 * OSI-approved software licences. "All rights reserved" material is not accepted.
 */
export const LICENSES = [
  { id: 'public-domain', name: 'Public Domain', short: 'PD', url: 'https://creativecommons.org/publicdomain/mark/1.0/', hint: 'No known copyright, free for any use.' },
  { id: 'cc0-1.0', name: 'CC0 1.0 Universal', short: 'CC0', url: 'https://creativecommons.org/publicdomain/zero/1.0/', hint: 'You waive all rights. Anyone can reuse it for anything.' },
  { id: 'cc-by-4.0', name: 'Creative Commons Attribution 4.0', short: 'CC BY', url: 'https://creativecommons.org/licenses/by/4.0/', hint: 'Reuse allowed with credit.' },
  { id: 'cc-by-sa-4.0', name: 'Creative Commons Attribution-ShareAlike 4.0', short: 'CC BY-SA', url: 'https://creativecommons.org/licenses/by-sa/4.0/', hint: 'Reuse with credit; adaptations use the same licence.' },
  { id: 'cc-by-nc-4.0', name: 'Creative Commons Attribution-NonCommercial 4.0', short: 'CC BY-NC', url: 'https://creativecommons.org/licenses/by-nc/4.0/', hint: 'Reuse with credit, not for commercial purposes.' },
  { id: 'cc-by-nc-sa-4.0', name: 'Creative Commons Attribution-NonCommercial-ShareAlike 4.0', short: 'CC BY-NC-SA', url: 'https://creativecommons.org/licenses/by-nc-sa/4.0/', hint: 'Non-commercial reuse with credit, same licence.' },
  { id: 'cc-by-nd-4.0', name: 'Creative Commons Attribution-NoDerivatives 4.0', short: 'CC BY-ND', url: 'https://creativecommons.org/licenses/by-nd/4.0/', hint: 'Share unchanged copies with credit.' },
  { id: 'mit', name: 'MIT License', short: 'MIT', url: 'https://opensource.org/license/mit', hint: 'Permissive software licence.' },
  { id: 'apache-2.0', name: 'Apache License 2.0', short: 'Apache-2.0', url: 'https://opensource.org/license/apache-2-0', hint: 'Permissive software licence with a patent grant.' },
  { id: 'gpl-3.0', name: 'GNU General Public License v3.0', short: 'GPL-3.0', url: 'https://opensource.org/license/gpl-3-0', hint: 'Copyleft software licence.' },
  { id: 'bsd-3-clause', name: 'BSD 3-Clause License', short: 'BSD-3', url: 'https://opensource.org/license/bsd-3-clause', hint: 'Permissive software licence.' },
] as const;

export type License = (typeof LICENSES)[number];
export type LicenseId = License['id'];
const licenseById = new Map<string, License>(LICENSES.map((l) => [l.id, l]));
export const getLicense = (id: string | null | undefined): License | null => (id ? licenseById.get(id) ?? null : null);

export const LANGUAGES: Record<string, string> = {
  en: 'English', ar: 'Arabic', de: 'German', es: 'Spanish', fr: 'French', hi: 'Hindi', it: 'Italian',
  ja: 'Japanese', pt: 'Portuguese', ru: 'Russian', ur: 'Urdu', zh: 'Chinese', other: 'Other',
};

export const SORTS = {
  relevance: 'Best match',
  newest: 'Newest',
  oldest: 'Oldest',
  views: 'Most viewed',
  title: 'Title A–Z',
} as const;
export type SortKey = keyof typeof SORTS;

export const PAGE_SIZE = 24;
export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024; // 50 MB (NFR-13)

/** File types the library accepts, detected from the file's bytes, never from its name. */
export const ACCEPTED_TYPES: Record<string, { label: string; ext: string }> = {
  'application/pdf': { label: 'PDF document', ext: 'pdf' },
  'application/epub+zip': { label: 'EPUB e-book', ext: 'epub' },
  'text/plain': { label: 'Plain text', ext: 'txt' },
  'image/jpeg': { label: 'JPEG image', ext: 'jpg' },
  'image/png': { label: 'PNG image', ext: 'png' },
  'image/gif': { label: 'GIF image', ext: 'gif' },
  'image/webp': { label: 'WebP image', ext: 'webp' },
  'audio/mpeg': { label: 'MP3 audio', ext: 'mp3' },
  'audio/ogg': { label: 'Ogg audio', ext: 'ogg' },
  'audio/wav': { label: 'WAV audio', ext: 'wav' },
  'audio/flac': { label: 'FLAC audio', ext: 'flac' },
  'video/mp4': { label: 'MP4 video', ext: 'mp4' },
  'video/webm': { label: 'WebM video', ext: 'webm' },
  'application/zip': { label: 'ZIP archive', ext: 'zip' },
  'application/gzip': { label: 'Gzip archive', ext: 'gz' },
};
/** Value for the file input's accept attribute (a hint only; the server checks the bytes). */
export const ACCEPT_ATTR = '.pdf,.epub,.txt,.jpg,.jpeg,.png,.gif,.webp,.mp3,.ogg,.oga,.wav,.flac,.mp4,.m4v,.webm,.zip,.gz,.tgz';

export function getCategory(slug: string | null | undefined) {
  return CATEGORIES.find((c) => c.slug === slug) ?? null;
}

export type SearchParams = {
  q: string;
  type: CategorySlug | '';
  language: string;
  license: string;
  yearFrom: number | null;
  yearTo: number | null;
  tag: string;
  sort: SortKey;
  page: number;
  limit: number;
};

type RawParams = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';
const yearOf = (v: string) => (/^-?\d{1,4}$/.test(v.trim()) ? Number(v.trim()) : null);

/** Normalises search parameters from a query string, so the search state lives in the URL (FR-12). */
export function parseSearchParams(raw: RawParams): SearchParams {
  const q = first(raw.q).trim().slice(0, 200);
  const typeRaw = first(raw.type);
  const type = getCategory(typeRaw) ? (typeRaw as CategorySlug) : '';
  const language = LANGUAGES[first(raw.language)] ? first(raw.language) : '';
  const license = getLicense(first(raw.license)) ? first(raw.license) : '';
  const tag = first(raw.tag).trim().toLowerCase().slice(0, 40);
  let yearFrom = yearOf(first(raw.year_from));
  let yearTo = yearOf(first(raw.year_to));
  if (yearFrom !== null && yearTo !== null && yearFrom > yearTo) [yearFrom, yearTo] = [yearTo, yearFrom];
  const sortRaw = first(raw.sort);
  let sort: SortKey = sortRaw in SORTS ? (sortRaw as SortKey) : q ? 'relevance' : 'newest';
  if (sort === 'relevance' && !q) sort = 'newest';
  const page = Math.max(1, Math.min(1000, Number.parseInt(first(raw.page), 10) || 1));
  const limit = Math.max(1, Math.min(100, Number.parseInt(first(raw.limit), 10) || PAGE_SIZE));
  return { q, type, language, license, yearFrom, yearTo, tag, sort, page, limit };
}

/** Builds a query string from search parameters, leaving out defaults so URLs stay short. */
export function searchQuery(p: Partial<SearchParams>, overrides: Partial<SearchParams> = {}): string {
  const s = { ...p, ...overrides };
  const qs = new URLSearchParams();
  if (s.q) qs.set('q', s.q);
  if (s.type) qs.set('type', s.type);
  if (s.language) qs.set('language', s.language);
  if (s.license) qs.set('license', s.license);
  if (s.tag) qs.set('tag', s.tag);
  if (s.yearFrom !== null && s.yearFrom !== undefined) qs.set('year_from', String(s.yearFrom));
  if (s.yearTo !== null && s.yearTo !== undefined) qs.set('year_to', String(s.yearTo));
  const defaultSort = s.q ? 'relevance' : 'newest';
  if (s.sort && s.sort !== defaultSort) qs.set('sort', s.sort);
  if (s.page && s.page > 1) qs.set('page', String(s.page));
  const str = qs.toString();
  return str ? `?${str}` : '';
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB'];
  let n = bytes / 1024;
  let i = 0;
  while (n >= 1024 && i < units.length - 1) {
    n /= 1024;
    i += 1;
  }
  return `${n >= 10 ? Math.round(n) : n.toFixed(1)} ${units[i]}`;
}

export function formatCount(n: number): string {
  return new Intl.NumberFormat('en', { notation: n >= 10_000 ? 'compact' : 'standard' }).format(n);
}

export function formatDate(d: Date | string | null | undefined): string {
  if (!d) return '';
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(d));
}

export function parseTags(input: string | string[] | null | undefined): string[] {
  const list = Array.isArray(input) ? input : String(input ?? '').split(',');
  const clean = list.map((t) => t.trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 40)).filter(Boolean);
  return [...new Set(clean)].slice(0, 15);
}

/** How the item page should preview a file. */
export function viewerKind(mime: string): 'pdf' | 'image' | 'audio' | 'video' | 'text' | 'none' {
  if (mime === 'application/pdf') return 'pdf';
  if (mime.startsWith('image/')) return 'image';
  if (mime.startsWith('audio/')) return 'audio';
  if (mime.startsWith('video/')) return 'video';
  if (mime === 'text/plain') return 'text';
  return 'none';
}
