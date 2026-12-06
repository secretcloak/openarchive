import { API_HEADERS, apiRateLimit } from '@/lib/server/api';
import { getSnapshot } from '@/lib/server/archive';
import { problem } from '@/lib/server/problem';
import { snapshotToApi } from '@/lib/server/snapshot-api';

/** GET /api/v1/snapshots/{id}: one copy with its file manifest and fingerprints (FR-19, FR-28). */
export async function GET(req: Request, ctx: RouteContext<'/api/v1/snapshots/[id]'>) {
  const limited = await apiRateLimit(req);
  if (limited) return limited;
  const snap = await getSnapshot(Number((await ctx.params).id));
  if (!snap) return problem(404, 'Not Found', 'No archived copy with this id.', req);
  return Response.json({ data: snapshotToApi(snap, true) }, { headers: API_HEADERS });
}
