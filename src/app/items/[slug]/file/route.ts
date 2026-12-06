import { serveItemFile } from '@/lib/server/serve-file';

/** Shows an item's file inline, for the viewer on the item page (FR-08). */
export async function GET(req: Request, ctx: RouteContext<'/items/[slug]/file'>) {
  return serveItemFile(req, (await ctx.params).slug, 'inline');
}

export async function HEAD(req: Request, ctx: RouteContext<'/items/[slug]/file'>) {
  return serveItemFile(req, (await ctx.params).slug, 'inline');
}
