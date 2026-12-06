import { getCurrentUser } from '@/lib/server/dal';
import { captureView } from '@/lib/server/capture-view';
import { problem } from '@/lib/server/problem';

/**
 * GET /api/v1/captures/{id}/events: live job status as Server-Sent Events (FR-18).
 * Sends a "status" event whenever the job changes and closes once it is done or failed.
 */
export async function GET(req: Request, ctx: RouteContext<'/api/v1/captures/[id]/events'>) {
  const id = Number((await ctx.params).id);
  const viewer = await getCurrentUser();
  const first = await captureView(id, viewer);
  if (!first) return problem(404, 'Not Found', 'No capture with this id for your account.', req);

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let last = '';
      const deadline = Date.now() + 120_000;
      const send = (event: string, data: unknown) => controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
      controller.enqueue(encoder.encode('retry: 3000\n\n'));
      try {
        while (!req.signal.aborted && Date.now() < deadline) {
          const view = await captureView(id, viewer);
          if (!view) break;
          const json = JSON.stringify(view);
          if (json !== last) {
            send('status', view);
            last = json;
          }
          if (view.status === 'done' || view.status === 'failed') break;
          await new Promise((r) => setTimeout(r, 1000));
        }
      } finally {
        controller.close();
      }
    },
  });
  return new Response(stream, {
    headers: { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' },
  });
}
