import { serveSnapshotHtml } from '@/lib/server/replay';

/** The archived page itself, shown in the sandboxed frame on /archive/{time}/{url} (FR-20). */
export async function GET(_req: Request, ctx: RouteContext<'/replay/[id]'>) {
  return serveSnapshotHtml((await ctx.params).id);
}
