import 'server-only';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { after } from 'next/server';
import { ACCEPTED_TYPES } from '@/lib/library';
import { getCurrentUser } from './dal';
import { getItem, recordDownload } from './items';
import { logger } from './logger';
import { resolveStored } from './storage';

/**
 * Streams an item's file with byte-range support (needed for seeking in audio and video).
 * Files are served from outside the web root with strict headers: the browser may not guess
 * the type, and anything shown inline runs in a sandbox with no scripts (NFR-12, NFR-13).
 */
export async function serveItemFile(req: Request, slug: string, mode: 'inline' | 'attachment') {
  const viewer = await getCurrentUser();
  const item = await getItem(slug, viewer);
  if (!item || !item.storagePath) return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });

  let abs: string;
  let size: number;
  try {
    abs = resolveStored(item.storagePath);
    size = (await stat(abs)).size;
  } catch (err) {
    logger.error({ err, slug }, 'stored file missing');
    return new Response('File unavailable', { status: 410, headers: { 'Cache-Control': 'no-store' } });
  }

  const etag = `"${item.sha256}"`;
  const headers = new Headers({
    'Content-Type': item.mime === 'text/plain' ? 'text/plain; charset=utf-8' : item.mime,
    'Accept-Ranges': 'bytes',
    ETag: etag,
    'X-Content-Type-Options': 'nosniff',
    // Public items can be cached; private ones (pending review) must not be
    'Cache-Control': item.status === 'approved' ? 'public, max-age=3600' : 'private, no-store',
    'Cross-Origin-Resource-Policy': 'same-origin',
  });
  if (mode === 'attachment') {
    const ext = ACCEPTED_TYPES[item.mime]?.ext ?? 'bin';
    const base = (item.originalFilename?.replace(/\.[^.]*$/, '') || item.slug).replace(/[^\w.\- ]+/g, '_').slice(0, 100);
    const name = `${base}.${ext}`;
    headers.set('Content-Disposition', `attachment; filename="${name.replace(/"/g, '')}"; filename*=UTF-8''${encodeURIComponent(name)}`);
    headers.set('Content-Security-Policy', "default-src 'none'; sandbox");
  } else {
    headers.set('Content-Disposition', 'inline');
    // Chrome will not show PDFs in a sandboxed frame, and PDFs cannot run page scripts here
    headers.set(
      'Content-Security-Policy',
      item.mime === 'application/pdf'
        ? "frame-ancestors 'self'"
        : "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'self'; sandbox",
    );
  }

  if (req.headers.get('if-none-match') === etag) return new Response(null, { status: 304, headers });

  let start = 0;
  let end = size - 1;
  let status = 200;
  const range = req.headers.get('range');
  if (range && size > 0) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
    if (!m || (m[1] === '' && m[2] === '')) {
      return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
    }
    if (m[1] === '') {
      start = Math.max(0, size - Number(m[2])); // suffix range: last N bytes
    } else {
      start = Number(m[1]);
      end = m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1);
    }
    if (start > end || start >= size) {
      return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
    }
    status = 206;
    headers.set('Content-Range', `bytes ${start}-${end}/${size}`);
  }
  headers.set('Content-Length', String(size === 0 ? 0 : end - start + 1));

  // Count a download once per request for the whole file or its first byte range
  if (mode === 'attachment' && start === 0 && req.method === 'GET') after(() => recordDownload(item.id));

  if (req.method === 'HEAD' || size === 0) return new Response(null, { status, headers });
  const stream = Readable.toWeb(createReadStream(abs, { start, end })) as ReadableStream<Uint8Array>;
  return new Response(stream, { status, headers });
}
