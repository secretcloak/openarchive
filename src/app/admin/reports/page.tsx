import type { Metadata } from 'next';
import Link from 'next/link';
import { archiveHref, formatCaptureTime } from '@/lib/archive-url';
import { formatDate } from '@/lib/library';
import { requireAdmin } from '@/lib/server/dal';
import { listReports, REASON_LABELS, RESPONSE_TARGET_HOURS } from '@/lib/server/reports';
import ReportActions from './ReportActions';

export const metadata: Metadata = { title: 'Reports', robots: { index: false } };

function age(d: Date) {
  const hours = Math.floor((Date.now() - d.getTime()) / 3600_000);
  return hours < 1 ? 'less than an hour ago' : hours < 48 ? `${hours} h ago` : `${Math.floor(hours / 24)} days ago`;
}

const isOverdue = (d: Date) => Date.now() - d.getTime() > RESPONSE_TARGET_HOURS * 3600_000;

/** Report queue (FR-16, FR-17): open reports oldest first, with the 48-hour target shown. */
export default async function ReportsPage({ searchParams }: PageProps<'/admin/reports'>) {
  await requireAdmin();
  const view = (await searchParams).view === 'closed' ? 'closed' : 'open';
  const rows = await listReports(view);
  return (
    <div className="container">
      <header className="page-head">
        <h1>Reports</h1>
        <p>
          {view === 'open'
            ? rows.length === 0 ? 'No open reports.' : `${rows.length} open, oldest first. Aim to handle each within ${RESPONSE_TARGET_HOURS} hours.`
            : 'Recently handled reports.'}
          {' '}
          {view === 'open' ? <Link href="/admin/reports?view=closed">Show handled reports</Link> : <Link href="/admin/reports">Show open reports</Link>}
        </p>
      </header>
      {rows.length > 0 && (
        <ul className="review-list">
          {rows.map(({ report: r, itemSlug, itemStatus, snapshotUrl, snapshotCapturedAt, snapshotHidden, handledByName, sameTarget }) => {
            const overdue = r.status === 'open' && isOverdue(r.createdAt);
            const href = itemSlug ? `/items/${itemSlug}` : snapshotUrl && snapshotCapturedAt ? archiveHref(snapshotCapturedAt, snapshotUrl) : null;
            const gone = !href || itemStatus === 'removed' || snapshotHidden === true;
            return (
              <li key={r.id} className="side-card review-card report-card">
                <div>
                  <p className="report-meta">
                    <span className="badge badge-neutral">{REASON_LABELS[r.reason].label}</span>
                    <span>{r.reference}</span>
                    <span>{itemSlug !== null || r.itemId ? 'Library item' : 'Archived copy'}</span>
                    <time dateTime={r.createdAt.toISOString()} title={formatDate(r.createdAt)}>{age(r.createdAt)}</time>
                    {overdue && <span className="badge badge-overdue">Over {RESPONSE_TARGET_HOURS} h</span>}
                    {sameTarget > 0 && <span className="badge badge-pending">{sameTarget} more about this</span>}
                  </p>
                  <h2>{href && !gone ? <Link href={href}>{r.targetLabel}</Link> : r.targetLabel}</h2>
                  {gone && r.status === 'open' && <p className="muted">Already removed, hidden or deleted.</p>}
                  {snapshotCapturedAt && <p className="muted">Saved {formatCaptureTime(snapshotCapturedAt)}</p>}
                  <blockquote>{r.details}</blockquote>
                  <p className="report-meta">
                    From {r.reporterName ?? 'an anonymous visitor'}
                    {r.reporterEmail && <> · <a href={`mailto:${r.reporterEmail}?subject=${encodeURIComponent(`Your report ${r.reference}`)}`}>{r.reporterEmail}</a></>}
                    {r.ipPrefix && <> · network {r.ipPrefix}</>}
                  </p>
                  {r.status !== 'open' && (
                    <p className="report-meta">
                      <span className={`badge ${r.status === 'actioned' ? 'badge-rejected' : 'badge-neutral'}`}>{r.status === 'actioned' ? 'Taken down' : 'Kept online'}</span>
                      {handledByName && <>by {handledByName}</>} {r.handledAt && <>on {formatDate(r.handledAt)}</>}: {r.resolution}
                    </p>
                  )}
                </div>
                {r.status === 'open' && <ReportActions reportId={r.id} targetGone={gone} />}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
