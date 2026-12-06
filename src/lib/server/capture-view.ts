import 'server-only';
import { archiveHref } from '@/lib/archive-url';
import { getCapture, getSnapshot } from './archive';
import type { PublicUser } from './auth';

/** A capture job as shown to its owner (page, JSON API and live events). */
export async function captureView(id: number, viewer: PublicUser | null) {
  if (!viewer || !Number.isSafeInteger(id)) return null;
  const job = await getCapture(id);
  if (!job || (job.userId !== viewer.id && viewer.role !== 'admin')) return null;
  const snap = job.snapshotId ? await getSnapshot(job.snapshotId) : null;
  return {
    id: job.id,
    url: job.url,
    status: job.status,
    error: job.status === 'failed' || job.status === 'queued' ? job.error : null,
    attempts: job.attempts,
    created_at: job.createdAt,
    finished_at: job.finishedAt,
    snapshot: snap ? { id: snap.id, captured_at: snap.capturedAt, title: snap.title, http_status: snap.httpStatus, replay_url: archiveHref(snap.capturedAt, snap.url) } : null,
  };
}
export type CaptureView = NonNullable<Awaited<ReturnType<typeof captureView>>>;
