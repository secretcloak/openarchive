import { readFile } from 'node:fs/promises';
import { avatarFile } from '@/lib/server/profile';
import { resolveStored } from '@/lib/server/storage';

/**
 * GET /u/{username}/avatar: a member's profile picture (FR-04). The ?v= version in the address
 * changes with the picture, so a matching request can be cached for a year.
 */
export async function GET(req: Request, ctx: RouteContext<'/u/[username]/avatar'>) {
  const file = await avatarFile((await ctx.params).username);
  if (!file) return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'public, max-age=300' } });
  const etag = `"${file.sha256}"`;
  const v = new URL(req.url).searchParams.get('v');
  const headers = {
    'Content-Type': file.mime,
    ETag: etag,
    'Cache-Control': v && file.sha256.startsWith(v) ? 'public, max-age=31536000, immutable' : 'public, max-age=300',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; sandbox",
    'Cross-Origin-Resource-Policy': 'same-origin',
  };
  if (req.headers.get('if-none-match') === etag) return new Response(null, { status: 304, headers });
  try {
    return new Response(new Uint8Array(await readFile(resolveStored(file.path))), { headers });
  } catch {
    return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
  }
}
