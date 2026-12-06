import Link from 'next/link';
import Icon from './Icon';
import { archiveHref, formatCaptureTime } from '@/lib/archive-url';
import type { SnapshotSummary } from '@/lib/server/archive';

/** A captured page with its screenshot, address and capture time. */
export function SnapshotCard({ snap }: { snap: SnapshotSummary }) {
  return (
    <article className="item-card snapshot-card">
      <div className="item-thumb">
        {snap.screenshotSha256 ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`/replay/${snap.id}/res/${snap.screenshotSha256}`} alt="" loading="lazy" decoding="async" />
        ) : <Icon name="archive" />}
      </div>
      <div className="item-body">
        <span className="item-type">{snap.host}</span>
        <h3><Link href={archiveHref(snap.capturedAt, snap.url)}>{snap.title || snap.url}</Link></h3>
        <p className="item-meta">{formatCaptureTime(snap.capturedAt)}</p>
      </div>
    </article>
  );
}

export function SnapshotGrid({ snaps }: { snaps: SnapshotSummary[] }) {
  return (
    <ul className="item-grid">
      {snaps.map((s) => <li key={s.id}><SnapshotCard snap={s} /></li>)}
    </ul>
  );
}
