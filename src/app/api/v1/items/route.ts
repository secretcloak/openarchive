import { parseSearchParams, searchQuery } from '@/lib/library';
import { API_HEADERS, apiRateLimit } from '@/lib/server/api';
import { env } from '@/lib/server/env';
import { search, toApi } from '@/lib/server/items';

/**
 * GET /api/v1/items: search and list published items (FR-28). Takes the same parameters as the
 * search page: q, type, language, license, tag, year_from, year_to, sort, page, limit (max 100).
 */
export async function GET(req: Request) {
  const limited = await apiRateLimit(req);
  if (limited) return limited;
  const url = new URL(req.url);
  const params = parseSearchParams(Object.fromEntries(url.searchParams));
  const result = await search(params);
  const link = (page: number) => {
    const qs = searchQuery(params, { page });
    const withLimit = params.limit === 24 ? qs : `${qs}${qs ? '&' : '?'}limit=${params.limit}`;
    return `${env.APP_URL}/api/v1/items${withLimit}`;
  };
  return Response.json(
    {
      data: result.items.map((i) => toApi(i, env.APP_URL)),
      meta: { total: result.total, page: result.page, pages: result.pages, limit: result.limit },
      links: {
        self: link(result.page),
        ...(result.page > 1 ? { prev: link(result.page - 1) } : {}),
        ...(result.page < result.pages ? { next: link(result.page + 1) } : {}),
      },
    },
    { headers: API_HEADERS },
  );
}
