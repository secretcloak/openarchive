import { serveSnapshotFile } from '@/lib/server/replay';

/** A stylesheet, image, font or media file of an archived page (FR-19, FR-20). */
export async function GET(req: Request, ctx: RouteContext<'/replay/[id]/res/[hash]'>) {
  const { id, hash } = await ctx.params;
  return serveSnapshotFile(req, id, hash);
}
