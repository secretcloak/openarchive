import { getCurrentUser } from '@/lib/server/dal';
import { captureView } from '@/lib/server/capture-view';
import { problem } from '@/lib/server/problem';

/** GET /api/v1/captures/{id}: status of one of your capture jobs (FR-18). */
export async function GET(req: Request, ctx: RouteContext<'/api/v1/captures/[id]'>) {
  const view = await captureView(Number((await ctx.params).id), await getCurrentUser());
  if (!view) return problem(404, 'Not Found', 'No capture with this id for your account.', req);
  return Response.json(view, { headers: { 'Cache-Control': 'no-store' } });
}
