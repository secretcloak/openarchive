import pkg from '../../../../package.json';

/** Public REST API root (FR-28). Web archive endpoints are added with that feature. */
export function GET() {
  return Response.json({
    name: 'OpenArchive API',
    version: 'v1',
    build: pkg.version,
    endpoints: {
      items: '/api/v1/items{?q,type,language,license,tag,year_from,year_to,sort,page,limit}',
      item: '/api/v1/items/{id}',
    },
    documentation: 'https://github.com/secretcloak/openarchive/blob/main/docs/API.md',
  });
}
