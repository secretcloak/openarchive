import { serveItemFile } from '@/lib/server/serve-file';

/** Downloads an item's file and counts the download (FR-08, FR-27). */
export async function GET(req: Request, ctx: RouteContext<'/items/[slug]/download'>) {
  return serveItemFile(req, (await ctx.params).slug, 'attachment');
}

export async function HEAD(req: Request, ctx: RouteContext<'/items/[slug]/download'>) {
  return serveItemFile(req, (await ctx.params).slug, 'attachment');
}
