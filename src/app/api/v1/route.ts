import pkg from '../../../../package.json';

/** Public REST API root (FR-28). Endpoints for items, search and snapshots are added per feature. */
export function GET() {
  return Response.json({
    name: 'OpenArchive API',
    version: 'v1',
    build: pkg.version,
    endpoints: {},
  });
}
