/**
 * Citations for library items and archived pages (FR-10).
 *
 * Pure functions, shared by the pages, the API and the tests. Each style returns plain text
 * (for copying into a text box) and HTML (italics kept, for pasting into a word processor).
 * Formats follow APA 7, MLA 9, Chicago 17 (bibliography), IEEE (2021 reference guide),
 * BibTeX and RIS (Zotero, EndNote, Mendeley).
 */

export const CITATION_STYLES = ['apa', 'mla', 'chicago', 'ieee', 'bibtex', 'ris'] as const;
export type CitationStyle = (typeof CITATION_STYLES)[number];

export const STYLE_LABELS: Record<CitationStyle, string> = {
  apa: 'APA', mla: 'MLA', chicago: 'Chicago', ieee: 'IEEE', bibtex: 'BibTeX', ris: 'RIS',
};

/** Styles that are files for reference managers rather than text for a reader. */
export const FILE_STYLES = { bibtex: { ext: 'bib', mime: 'application/x-bibtex' }, ris: { ext: 'ris', mime: 'application/x-research-info-systems' } } as const;

export const PUBLISHER = 'OpenArchive';

export type ItemSource = {
  kind: 'item';
  title: string;
  /** Free text from the upload form. Several people are separated with ";" or "&". */
  creator: string | null;
  year: number | null;
  /** Library category: texts, audio, video, images, software. */
  type: string;
  /** Category name for a reader, such as "Text" or "Video". */
  typeLabel: string;
  url: string;
  accessed: Date;
};

export type SnapshotSource = {
  kind: 'snapshot';
  title: string | null;
  /** The address that was archived. */
  originalUrl: string;
  capturedAt: Date;
  /** Permanent address of the archived copy. */
  url: string;
  accessed: Date;
};

export type CitationSource = ItemSource | SnapshotSource;
export type Citation = { text: string; html: string };

// ---------- names ----------

export type Name = { family: string; given: string; suffix?: string } | { literal: string };

const ORG_WORDS = /\b(organi[sz]ation|university|college|school|society|association|institute|institution|inc|ltd|llc|plc|corp|corporation|company|co|group|team|department|dept|council|foundation|library|archives?|museum|press|agency|committee|project|ministry|government|office|bureau|club|board|network|centre|center|trust|commission|service|services|union|federation|academy|laboratory|lab|studio|studios|records|publishing|publishers|community|contributors|consortium)\b\.?/i;

/** Splits the free-text creator field into people or organisations. */
export function parseNames(raw: string | null | undefined): Name[] {
  if (!raw) return [];
  return raw
    .split(/\s*(?:;|\s&\s)\s*/)
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .map((s): Name => {
      // "Austen, Jane" is already family, given
      const comma = s.match(/^([^,]+),\s*([^,]+)$/);
      if (comma && !ORG_WORDS.test(s)) return { family: comma[1].trim(), given: comma[2].trim() };
      const words = s.split(' ');
      if (words.length < 2 || ORG_WORDS.test(s) || /\d/.test(s)) return { literal: s };
      // Keep particles with the family name: "Ludwig van Beethoven" -> "van Beethoven, Ludwig"
      let i = words.length - 1;
      while (i > 1 && /^(van|von|der|den|de|del|della|di|da|du|la|le|bin|ibn|al|el|dos|das|ter|ten)$/i.test(words[i - 1])) i--;
      if (/^(jr\.?|sr\.?|ii|iii|iv)$/i.test(words[words.length - 1]) && words.length > 2) {
        const rest = parseNames(words.slice(0, -1).join(' '))[0];
        if (rest && !('literal' in rest)) return { ...rest, suffix: words[words.length - 1] };
      }
      return { family: words.slice(i).join(' '), given: words.slice(0, i).join(' ') };
    });
}

const initials = (given: string) =>
  given
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.split('-').map((p) => (/^[A-Z]\.$/i.test(p) ? p.toUpperCase() : `${[...p][0]?.toUpperCase() ?? ''}.`)).join('-'))
    .join(' ');

const sfx = (n: { suffix?: string }, sep: string) => (n.suffix ? `${sep}${n.suffix}` : '');
/** "King, Martin Luther, Jr." */
export const familyGiven = (n: Name) => ('literal' in n ? n.literal : `${n.family}, ${n.given}${sfx(n, ', ')}`);
/** "Martin Luther King Jr." */
const givenFamily = (n: Name) => ('literal' in n ? n.literal : `${n.given} ${n.family}${sfx(n, ' ')}`);

/** "A", "A and B", "A, B, and C" */
const joinList = (parts: string[], and: string, serialComma = true) =>
  parts.length <= 1 ? parts.join('')
    : parts.length === 2 ? `${parts[0]} ${and} ${parts[1]}`
      : `${parts.slice(0, -1).join(', ')}${serialComma ? ',' : ''} ${and} ${parts[parts.length - 1]}`;

function apaAuthors(names: Name[]) {
  const one = (n: Name) => ('literal' in n ? n.literal : `${n.family}, ${initials(n.given)}${sfx(n, ', ')}`);
  if (names.length > 20) return `${names.slice(0, 19).map(one).join(', ')}, . . . ${one(names[names.length - 1])}`;
  if (names.length === 2) return `${one(names[0])}, & ${one(names[1])}`;
  return joinList(names.map(one), '&');
}

function mlaAuthors(names: Name[]) {
  if (names.length >= 3) return `${familyGiven(names[0])}, et al`;
  if (names.length === 2) return `${familyGiven(names[0])}, and ${givenFamily(names[1])}`;
  return names.map(familyGiven).join('');
}

function chicagoAuthors(names: Name[]) {
  if (names.length > 10) return `${[familyGiven(names[0]), ...names.slice(1, 7).map(givenFamily)].join(', ')}, et al`;
  return joinList([familyGiven(names[0]), ...names.slice(1).map(givenFamily)], 'and');
}

function ieeeAuthors(names: Name[]) {
  const one = (n: Name) => ('literal' in n ? n.literal : `${initials(n.given)} ${n.family}${sfx(n, ' ')}`);
  if (names.length > 6) return `${one(names[0])} et al.`;
  return joinList(names.map(one), 'and');
}

// ---------- dates ----------

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MLA_MONTHS = ['Jan.', 'Feb.', 'Mar.', 'Apr.', 'May', 'June', 'July', 'Aug.', 'Sept.', 'Oct.', 'Nov.', 'Dec.'];
const IEEE_MONTHS = ['Jan.', 'Feb.', 'Mar.', 'Apr.', 'May', 'Jun.', 'Jul.', 'Aug.', 'Sep.', 'Oct.', 'Nov.', 'Dec.'];

const parts = (d: Date) => ({ y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate() });
/** December 8, 2026 */
const longDate = (date: Date) => { const { y, m, d } = parts(date); return `${MONTHS[m]} ${d}, ${y}`; };
/** 8 Dec. 2026 */
const mlaDate = (date: Date) => { const { y, m, d } = parts(date); return `${d} ${MLA_MONTHS[m]} ${y}`; };
/** Dec. 8, 2026 */
const ieeeDate = (date: Date) => { const { y, m, d } = parts(date); return `${IEEE_MONTHS[m]} ${d}, ${y}`; };
/** 2026-12-08 */
export const isoDate = (date: Date) => date.toISOString().slice(0, 10);
/** 2026/12/08 for RIS */
const risDate = (date: Date) => isoDate(date).replaceAll('-', '/');

// ---------- text building ----------

/** A piece of a citation: plain text, or a title in italics. */
type Part = string | { i: string };

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function render(pieces: Part[]): Citation {
  const text = pieces.map((p) => (typeof p === 'string' ? p : p.i)).join('').replace(/\s+/g, ' ').trim();
  const html = pieces.map((p) => (typeof p === 'string' ? escapeHtml(p) : `<i>${escapeHtml(p.i)}</i>`)).join('').replace(/\s+/g, ' ').trim();
  return { text, html };
}

/** Adds a full stop unless the text already ends a sentence. */
const stop = (s: string) => (/[.!?]$/.test(s) ? s : `${s}.`);
/** What follows a title: ". " or just a space after "?" and "!" */
const after = (title: string) => (/[.!?]$/.test(title) ? ' ' : '. ');
/** Ends a title inside quotes: "Title." or "Title?" */
const quoted = (title: string, mark: '.' | ',') => (/[.!?]$/.test(title) ? `“${title}”` : `“${title}${mark}”`);
const noScheme = (url: string) => url.replace(/^https?:\/\//, '');
const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

export function siteName(url: string) {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; }
}

// ---------- styles ----------

function apa(src: CitationSource): Part[] {
  if (src.kind === 'item') {
    const names = parseNames(src.creator);
    const year = src.year ?? 'n.d.';
    const title = clean(src.title);
    if (!names.length) return [{ i: title }, ` [${src.typeLabel}]. (${year}). ${PUBLISHER}. ${src.url}`];
    return [`${stop(apaAuthors(names))} (${year}). `, { i: title }, ` [${src.typeLabel}]. ${PUBLISHER}. ${src.url}`];
  }
  const title = clean(src.title || src.originalUrl);
  return [`${siteName(src.originalUrl)}. (n.d.). `, { i: stop(title) }, ` Retrieved ${longDate(src.capturedAt)}, from ${src.url}`];
}

function mla(src: CitationSource): Part[] {
  if (src.kind === 'item') {
    const names = parseNames(src.creator);
    const out: Part[] = [];
    if (names.length) out.push(`${stop(mlaAuthors(names))} `);
    const title = clean(src.title);
    out.push({ i: title }, after(title));
    if (src.year) out.push(`${src.year}. `);
    out.push({ i: PUBLISHER }, `, ${noScheme(src.url)}. Accessed ${mlaDate(src.accessed)}.`);
    return out;
  }
  const title = clean(src.title || src.originalUrl);
  return [`${quoted(title, '.')} `, { i: siteName(src.originalUrl) }, '. ', { i: PUBLISHER }, `, ${mlaDate(src.capturedAt)}, ${noScheme(src.url)}. Accessed ${mlaDate(src.accessed)}.`];
}

function chicago(src: CitationSource): Part[] {
  if (src.kind === 'item') {
    const names = parseNames(src.creator);
    const out: Part[] = [];
    if (names.length) out.push(`${stop(chicagoAuthors(names))} `);
    out.push({ i: stop(clean(src.title)) }, ` ${src.typeLabel}. `);
    out.push(src.year ? `${src.year}. ` : `n.d. Accessed ${longDate(src.accessed)}. `);
    out.push(`${PUBLISHER}. ${src.url}.`);
    return out;
  }
  const title = clean(src.title || src.originalUrl);
  return [`${quoted(title, '.')} ${siteName(src.originalUrl)}. Archived ${longDate(src.capturedAt)}. ${PUBLISHER}. ${src.url}.`];
}

function ieee(src: CitationSource): Part[] {
  if (src.kind === 'item') {
    const names = parseNames(src.creator);
    const out: Part[] = [];
    if (names.length) out.push(`${ieeeAuthors(names)}, `);
    const title = clean(src.title);
    out.push({ i: title }, `${after(title)}[${src.typeLabel}]. ${PUBLISHER}`);
    if (src.year) out.push(`, ${src.year}`);
    out.push(`. Accessed: ${ieeeDate(src.accessed)}. [Online]. Available: ${src.url}`);
    return out;
  }
  const title = clean(src.title || src.originalUrl);
  return [`${quoted(title, ',')} ${siteName(src.originalUrl)}. Archived: ${ieeeDate(src.capturedAt)}. Accessed: ${ieeeDate(src.accessed)}. [Online]. Available: ${src.url}`];
}

/** Escapes text for a BibTeX field. URLs go in as they are. */
export function bibEscape(s: string) {
  return clean(s).replace(/[\\{}&%$#_~^]/g, (c) => ({
    '\\': '\\textbackslash{}', '{': '\\{', '}': '\\}', '&': '\\&', '%': '\\%', '$': '\\$', '#': '\\#', '_': '\\_', '~': '\\textasciitilde{}', '^': '\\textasciicircum{}',
  })[c]!);
}

const asciiWord = (s: string) => s.normalize('NFKD').replace(/[^A-Za-z0-9]/g, '').toLowerCase();
const STOP_WORDS = new Set(['a', 'an', 'the', 'of', 'on', 'in', 'and', 'to', 'for', 'la', 'le', 'el', 'der', 'die', 'das']);

/** A readable key such as austen1813pride; the same source always gets the same key. */
export function bibKey(src: CitationSource) {
  const first = src.kind === 'item' ? parseNames(src.creator)[0] : null;
  const who = first ? asciiWord('literal' in first ? first.literal.split(' ')[0] : first.family.split(/[ ,]/).pop()!) : src.kind === 'snapshot' ? asciiWord(siteName(src.originalUrl).split('.')[0]) : '';
  const year = src.kind === 'item' ? (src.year ?? '') : src.capturedAt.getUTCFullYear();
  const title = src.kind === 'item' ? src.title : (src.title || '');
  const word = title.split(/\s+/).map(asciiWord).find((w) => w && !STOP_WORDS.has(w)) ?? '';
  return `${who}${year}${word}`.slice(0, 40) || 'openarchive';
}

function bibtex(src: CitationSource): string {
  const f: [string, string][] = [];
  if (src.kind === 'item') {
    const names = parseNames(src.creator);
    if (names.length) f.push(['author', names.map((n) => ('literal' in n ? `{${bibEscape(n.literal)}}` : `${bibEscape(n.family)}${n.suffix ? `, ${bibEscape(n.suffix)}` : ''}, ${bibEscape(n.given)}`)).join(' and ')]);
    f.push(['title', `{${bibEscape(src.title)}}`]);
    if (src.year) f.push(['year', String(src.year)]);
    f.push(['howpublished', PUBLISHER], ['url', src.url], ['urldate', isoDate(src.accessed)], ['note', bibEscape(src.typeLabel)]);
  } else {
    f.push(['title', `{${bibEscape(src.title || src.originalUrl)}}`], ['organization', bibEscape(siteName(src.originalUrl))]);
    f.push(['year', String(src.capturedAt.getUTCFullYear())], ['howpublished', `Archived by ${PUBLISHER}`], ['url', src.url], ['urldate', isoDate(src.accessed)]);
    f.push(['note', `Archived copy of ${bibEscape(src.originalUrl)}, captured ${isoDate(src.capturedAt)}`]);
  }
  return `@misc{${bibKey(src)},\n${f.map(([k, v]) => `  ${k.padEnd(12)} = {${v}}`).join(',\n')}\n}`;
}

const RIS_TYPES: Record<string, string> = { texts: 'BOOK', audio: 'SOUND', video: 'VIDEO', images: 'ART', software: 'COMP' };

function ris(src: CitationSource): string {
  const l: [string, string][] = [];
  if (src.kind === 'item') {
    l.push(['TY', RIS_TYPES[src.type] ?? 'GEN']);
    for (const n of parseNames(src.creator)) l.push(['AU', familyGiven(n)]);
    l.push(['TI', clean(src.title)]);
    if (src.year) l.push(['PY', String(src.year)]);
    l.push(['PB', PUBLISHER], ['M3', src.typeLabel], ['UR', src.url], ['Y2', risDate(src.accessed)]);
  } else {
    l.push(['TY', 'ELEC'], ['TI', clean(src.title || src.originalUrl)], ['T2', siteName(src.originalUrl)]);
    l.push(['DA', risDate(src.capturedAt)], ['PY', String(src.capturedAt.getUTCFullYear())], ['PB', PUBLISHER], ['UR', src.url], ['Y2', risDate(src.accessed)]);
    l.push(['N1', `Archived copy of ${src.originalUrl}, captured ${isoDate(src.capturedAt)}`]);
  }
  l.push(['ER', '']);
  // RIS is line based: a value must not contain a line break
  return l.map(([k, v]) => `${k}  - ${v.replace(/[\r\n]+/g, ' ')}`.trimEnd()).join('\r\n') + '\r\n';
}

export function cite(src: CitationSource, style: CitationStyle): Citation {
  switch (style) {
    case 'apa': return render(apa(src));
    case 'mla': return render(mla(src));
    case 'chicago': return render(chicago(src));
    case 'ieee': return render(ieee(src));
    case 'bibtex': { const t = bibtex(src); return { text: t, html: escapeHtml(t) }; }
    case 'ris': { const t = ris(src); return { text: t, html: escapeHtml(t) }; }
  }
}

export function citeAll(src: CitationSource): Record<CitationStyle, Citation> {
  return Object.fromEntries(CITATION_STYLES.map((s) => [s, cite(src, s)])) as Record<CitationStyle, Citation>;
}

export const isCitationStyle = (s: unknown): s is CitationStyle => typeof s === 'string' && (CITATION_STYLES as readonly string[]).includes(s);

/** Accessed date for a citation: today in UTC, without the time. */
export const today = (now = new Date()) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
