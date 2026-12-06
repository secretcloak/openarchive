import 'server-only';

/** JSON error responses as RFC 9457 problem details (NFR-09). */
export function problem(status: number, title: string, detail?: string, req?: Request, extra: object = {}) {
  return Response.json(
    { type: 'about:blank', title, status, ...(detail ? { detail } : {}), ...(req ? { instance: new URL(req.url).pathname } : {}), ...extra },
    { status, headers: { 'Content-Type': 'application/problem+json', 'Cache-Control': 'no-store' } },
  );
}
