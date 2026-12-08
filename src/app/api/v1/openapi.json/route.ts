import pkg from '../../../../../package.json';
import { openApiDocument } from '@/lib/openapi';
import { API_HEADERS, apiRateLimit } from '@/lib/server/api';
import { env } from '@/lib/server/env';

/** GET /api/v1/openapi.json: the OpenAPI 3.1 description of this API (FR-28). */
export async function GET(req: Request) {
  const limited = await apiRateLimit(req);
  if (limited) return limited;
  return Response.json(openApiDocument(env.APP_URL, pkg.version), { headers: { ...API_HEADERS, 'Cache-Control': 'public, max-age=300' } });
}
