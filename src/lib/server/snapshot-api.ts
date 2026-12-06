import 'server-only';
import { archiveHref } from '@/lib/archive-url';
import type { Snapshot } from '@/db/schema';
import type { SnapshotSummary } from './archive';
import { env } from './env';

/** Shape of a snapshot in the public API (FR-28). */
export function snapshotToApi(s: SnapshotSummary | Snapshot, full = false) {
  const base = {
    id: s.id,
    url: s.url,
    captured_at: s.capturedAt,
    http_status: s.httpStatus,
    title: s.title,
    size_bytes: s.totalBytes,
    replay_url: `${env.APP_URL}${archiveHref(s.capturedAt, s.url)}`,
    screenshot_url: s.screenshotSha256 ? `${env.APP_URL}/replay/${s.id}/res/${s.screenshotSha256}` : null,
  };
  if (!full || !('manifest' in s)) return base;
  return {
    ...base,
    final_url: s.finalUrl,
    html_sha256: s.htmlSha256,
    files: s.manifest.map((m) => ({ url: m.url, sha256: m.sha256, mime: m.mime, size_bytes: m.size })),
  };
}
