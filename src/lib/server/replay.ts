import 'server-only';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { eq } from 'drizzle-orm';
import { db, schema } from '@/db';
import { getSnapshot, snapshotHasFile } from './archive';
import { resolveStored } from './storage';

/**
 * Serves archived pages and their files for the replay frame (FR-20). Everything runs in a
 * CSP sandbox with no scripts and no network access beyond this snapshot's own files, so an
 * archived page can neither run code nor reach the live web or this site's cookies.
 */
const REPLAY_CSP = [
  "default-src 'none'",
  "img-src 'self' data:",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  "media-src 'self'",
  "base-uri 'self'",
  "form-action 'none'",
  "frame-ancestors 'self'",
  'sandbox allow-top-navigation-by-user-activation',
].join('; ');

const notFound = () => new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });

async function fileFor(hash: string) {
  const [res] = await db.select().from(schema.resources).where(eq(schema.resources.sha256, hash)).limit(1);
  if (!res) return null;
  const abs = resolveStored(res.storagePath);
  const info = await stat(abs).catch(() => null);
  return info ? { abs, size: info.size } : null;
}

function headers(mime: string, size: number, hash: string) {
  return new Headers({
    'Content-Type': mime.startsWith('text/') ? `${mime}; charset=utf-8` : mime,
    'Content-Length': String(size),
    'Content-Security-Policy': REPLAY_CSP,
    'X-Content-Type-Options': 'nosniff',
    // Snapshots never change; hidden ones stop being served at once because the lookup fails
    'Cache-Control': 'public, max-age=86400',
    ETag: `"${hash}"`,
    // The replay frame is sandboxed (opaque origin), so same-origin CORP would block its own files
    'Cross-Origin-Resource-Policy': 'cross-origin',
  });
}

/** The archived HTML, with a <base> so its relative res/… links resolve inside this snapshot. */
export async function serveSnapshotHtml(id: string) {
  const snap = await getSnapshot(Number(id));
  if (!snap) return notFound();
  const file = await fileFor(snap.htmlSha256);
  if (!file) return notFound();
  const { readFile } = await import('node:fs/promises');
  const html = (await readFile(file.abs, 'utf8')).replace(/<head([^>]*)>/i, `<head$1><base href="/replay/${snap.id}/">`);
  const body = Buffer.from(html, 'utf8');
  return new Response(body, { headers: headers('text/html', body.length, snap.htmlSha256) });
}

/** One file of a snapshot. Only hashes listed in that snapshot's manifest are served. */
export async function serveSnapshotFile(req: Request, id: string, hash: string) {
  if (!/^[a-f0-9]{64}$/.test(hash)) return notFound();
  const snap = await getSnapshot(Number(id));
  if (!snap) return notFound();
  const entry = snapshotHasFile(snap, hash);
  if (!entry) return notFound();
  if (req.headers.get('if-none-match') === `"${hash}"`) return new Response(null, { status: 304 });
  const file = await fileFor(hash);
  if (!file) return notFound();
  // Only safe, passive types are served under their own type; anything else as plain bytes
  const safe = /^(image\/(png|jpeg|gif|webp|avif|svg\+xml|x-icon|vnd\.microsoft\.icon)|text\/css|font\/[\w-]+|application\/(font-woff2?|x-font-\w+|vnd\.ms-fontobject)|audio\/[\w.+-]+|video\/[\w.+-]+)$/;
  const mime = safe.test(entry.mime) ? entry.mime : 'application/octet-stream';
  const stream = Readable.toWeb(createReadStream(file.abs)) as ReadableStream<Uint8Array>;
  return new Response(stream, { headers: headers(mime, file.size, hash) });
}
