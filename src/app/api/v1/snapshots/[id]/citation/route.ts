import { API_HEADERS, apiRateLimit } from '@/lib/server/api';
import { getSnapshot } from '@/lib/server/archive';
import { citationResponse, snapshotSource } from '@/lib/server/citations';
import { problem } from '@/lib/server/problem';

/** GET /api/v1/snapshots/{id}/citation: ready-made citations for an archived copy (FR-10). */
export async function GET(req: Request, ctx: RouteContext<'/api/v1/snapshots/[id]/citation'>) {
  const limited = await apiRateLimit(req);
  if (limited) return limited;
  const snap = await getSnapshot(Number((await ctx.params).id));
  if (!snap) return problem(404, 'Not Found', 'No archived copy with this id.', req);
  return citationResponse(req, snapshotSource(snap), API_HEADERS);
}
