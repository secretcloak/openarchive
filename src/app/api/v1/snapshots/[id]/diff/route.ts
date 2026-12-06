import { API_HEADERS, apiRateLimit } from '@/lib/server/api';
import { compareSnapshots } from '@/lib/server/archive';
import { problem } from '@/lib/server/problem';
import { snapshotToApi } from '@/lib/server/snapshot-api';

/** GET /api/v1/snapshots/{id}/diff?to={id}: word-level text comparison of two copies (FR-21). */
export async function GET(req: Request, ctx: RouteContext<'/api/v1/snapshots/[id]/diff'>) {
  const limited = await apiRateLimit(req);
  if (limited) return limited;
  const to = Number(new URL(req.url).searchParams.get('to'));
  const result = await compareSnapshots(Number((await ctx.params).id), to);
  if (!result) return problem(404, 'Not Found', 'Both copies must exist. Pass the second one as ?to={id}.', req);
  return Response.json(
    {
      older: snapshotToApi(result.older),
      newer: snapshotToApi(result.newer),
      summary: { words_added: result.added, words_removed: result.removed, truncated: result.truncated },
      changes: result.parts.filter((p) => p.type !== 'same').map((p) => ({ type: p.type, text: p.value })),
    },
    { headers: API_HEADERS },
  );
}
