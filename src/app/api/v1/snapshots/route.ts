import { normalizeUrl } from '@/lib/archive-url';
import { API_HEADERS, apiRateLimit } from '@/lib/server/api';
import { timeline } from '@/lib/server/archive';
import { problem } from '@/lib/server/problem';
import { snapshotToApi } from '@/lib/server/snapshot-api';

/** GET /api/v1/snapshots?url=…: every visible copy of one page, oldest first (FR-20, FR-28). */
export async function GET(req: Request) {
  const limited = await apiRateLimit(req);
  if (limited) return limited;
  const url = new URL(req.url).searchParams.get('url') ?? '';
  const n = normalizeUrl(url);
  if (!n) return problem(400, 'Bad Request', 'Pass the page address as ?url=…', req);
  const list = await timeline(n.key);
  return Response.json({ url: n.url, data: list.map((s) => snapshotToApi(s)), meta: { total: list.length } }, { headers: API_HEADERS });
}
