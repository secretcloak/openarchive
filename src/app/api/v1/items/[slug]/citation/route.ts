import { API_HEADERS, apiRateLimit } from '@/lib/server/api';
import { citationResponse, itemSource } from '@/lib/server/citations';
import { getItem } from '@/lib/server/items';
import { problem } from '@/lib/server/problem';

/** GET /api/v1/items/{id}/citation: ready-made citations for a published item (FR-10). */
export async function GET(req: Request, ctx: RouteContext<'/api/v1/items/[slug]/citation'>) {
  const limited = await apiRateLimit(req);
  if (limited) return limited;
  const item = await getItem((await ctx.params).slug, null);
  if (!item) return problem(404, 'Not Found', 'No published item with this id.', req);
  return citationResponse(req, itemSource(item), API_HEADERS);
}
