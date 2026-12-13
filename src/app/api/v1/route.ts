import pkg from '../../../../package.json';
import { env } from '@/lib/server/env';

/** Public REST API root (FR-28). The full description is at /api/v1/openapi.json. */
export function GET() {
  return Response.json(
    {
      name: 'OpenArchive API',
      version: 'v1',
      build: pkg.version,
      endpoints: {
        items: '/api/v1/items{?q,type,language,license,tag,year_from,year_to,sort,page,limit}',
        item: '/api/v1/items/{id}',
        item_citation: '/api/v1/items/{id}/citation{?format}',
        snapshots: '/api/v1/snapshots?url={url}',
        snapshot: '/api/v1/snapshots/{id}',
        snapshot_citation: '/api/v1/snapshots/{id}/citation{?format}',
        snapshot_diff: '/api/v1/snapshots/{id}/diff?to={id}',
        captures: 'POST /api/v1/captures (signed in)',
        capture: '/api/v1/captures/{id}',
        capture_events: '/api/v1/captures/{id}/events (Server-Sent Events)',
        link_check: 'POST /api/v1/link-check {urls|text, at?}',
      },
      documentation: `${env.APP_URL}/developers`,
      openapi: `${env.APP_URL}/api/v1/openapi.json`,
    },
    { headers: { 'Access-Control-Allow-Origin': '*' } },
  );
}
