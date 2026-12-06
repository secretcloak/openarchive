import { getCurrentUser } from '@/lib/server/dal';
import { ArchiveError, submitCapture } from '@/lib/server/archive';
import { captureView } from '@/lib/server/capture-view';
import { env } from '@/lib/server/env';
import { problem } from '@/lib/server/problem';

/**
 * POST /api/v1/captures {"url": "…"}: queue a capture for the signed-in user (FR-18).
 * Answers 202 with the job and where to follow it. Cookie-authenticated, so it only accepts
 * JSON from this site's own origin (CSRF protection).
 */
export async function POST(req: Request) {
  const origin = req.headers.get('origin');
  if (origin && origin !== new URL(env.APP_URL).origin) return problem(403, 'Forbidden', 'Cross-site requests are not allowed.', req);
  if (!(req.headers.get('content-type') ?? '').includes('application/json')) {
    return problem(415, 'Unsupported Media Type', 'Send JSON: {"url": "https://…"}', req);
  }
  const user = await getCurrentUser();
  if (!user) return problem(401, 'Unauthorized', 'Log in to archive pages.', req);
  const body = await req.json().catch(() => null);
  const url = body && typeof body.url === 'string' ? body.url : '';
  try {
    const { capture, reused } = await submitCapture(user, url);
    const view = await captureView(capture.id, user);
    return Response.json(
      { ...view, reused, links: { self: `/api/v1/captures/${capture.id}`, events: `/api/v1/captures/${capture.id}/events`, page: `/archive/captures/${capture.id}` } },
      { status: 202, headers: { Location: `/api/v1/captures/${capture.id}`, 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
    if (err instanceof ArchiveError) return problem(err.status, err.status === 429 ? 'Too Many Requests' : err.status === 403 ? 'Forbidden' : 'Unprocessable Content', err.message, req);
    throw err;
  }
}
