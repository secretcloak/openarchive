import { API_HEADERS, apiRateLimit } from '@/lib/server/api';
import { env } from '@/lib/server/env';
import { getItem, toApi } from '@/lib/server/items';
import { problem } from '@/lib/server/problem';

/** GET /api/v1/items/{id}: one published item with its licence and SHA-256 fingerprint (FR-28). */
export async function GET(req: Request, ctx: RouteContext<'/api/v1/items/[slug]'>) {
  const limited = await apiRateLimit(req);
  if (limited) return limited;
  const item = await getItem((await ctx.params).slug, null);
  if (!item) return problem(404, 'Not Found', 'No published item with this id.', req);
  return Response.json({ data: toApi(item, env.APP_URL) }, { headers: API_HEADERS });
}
