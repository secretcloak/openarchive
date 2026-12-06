/**
 * Web archive addresses: normalising submitted URLs, lookup keys, and the permanent replay
 * address /archive/{14-digit UTC time}/{url}. Pure functions, safe on client and server.
 */

export type NormalizedUrl = { url: string; key: string; host: string };

/** Cleans a typed address. Adds https:// when no scheme is given. Returns null if it is not a web URL. */
export function normalizeUrl(input: string): NormalizedUrl | null {
  let raw = input.trim();
  if (!raw || raw.length > 2000) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(raw)) raw = `https://${raw}`;
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  if (u.username || u.password) return null; // no credentials in archived URLs
  const host = u.hostname.toLowerCase().replace(/\.$/, '');
  if (!host || (!host.includes('.') && !host.includes(':') && host !== 'localhost')) return null;
  u.hash = '';
  u.hostname = host;
  return { url: u.toString(), key: urlKey(u), host };
}

/**
 * Key that groups copies of the same page: no scheme, no "www.", no default port, no trailing
 * slash on the root, query kept as is. http://www.Example.com/ and https://example.com share one.
 */
export function urlKey(u: URL): string {
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  const port = u.port && !['80', '443'].includes(u.port) ? `:${u.port}` : '';
  const path = u.pathname === '/' ? '' : u.pathname;
  return `${host}${port}${path}${u.search}`;
}

const pad = (n: number, w = 2) => String(n).padStart(w, '0');

/** 14-digit UTC timestamp, as in /archive/20261206094500/https://example.com/ */
export function toTimestamp(d: Date): string {
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}`;
}

/** Parses 4 to 14 digits (missing parts default to the start of the period). */
export function fromTimestamp(ts: string): Date | null {
  if (!/^\d{4,14}$/.test(ts)) return null;
  const p = ts.padEnd(14, '0');
  const month = Math.max(1, Number(p.slice(4, 6)));
  const day = Math.max(1, Number(p.slice(6, 8)));
  const d = new Date(Date.UTC(Number(p.slice(0, 4)), month - 1, day, Number(p.slice(8, 10)), Number(p.slice(10, 12)), Number(p.slice(12, 14))));
  // Reject impossible dates such as 31 February instead of rolling them over
  if (Number.isNaN(d.getTime()) || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return null;
  return d;
}

export function archiveHref(capturedAt: Date | string, url: string): string {
  return `/archive/${toTimestamp(new Date(capturedAt))}/${url}`;
}

export function formatCaptureTime(d: Date | string): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'UTC', timeZoneName: 'short',
  }).format(new Date(d));
}
