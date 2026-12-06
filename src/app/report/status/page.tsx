import type { Metadata } from 'next';
import Notice from '@/components/Notice';
import { formatDate } from '@/lib/library';
import { REASON_LABELS, reportStatus } from '@/lib/server/reports';

export const metadata: Metadata = { title: 'Report status', robots: { index: false } };

const STATUS_TEXT = {
  open: { badge: 'badge-pending', label: 'Waiting for review', text: 'Our team has not handled this report yet.' },
  actioned: { badge: 'badge-approved', label: 'Action taken', text: 'We removed the content from public view.' },
  dismissed: { badge: 'badge-neutral', label: 'Closed without removal', text: 'We looked at the report and kept the content online.' },
} as const;

/** Look up a report by its reference number (FR-16). Shows only the status, never other details. */
export default async function ReportStatusPage({ searchParams }: PageProps<'/report/status'>) {
  const input = String((await searchParams).ref ?? '').slice(0, 40);
  const report = input ? await reportStatus(input) : null;
  const s = report ? STATUS_TEXT[report.status] : null;
  return (
    <div className="container">
      <header className="page-head narrow">
        <h1>Check a report</h1>
        <p>Enter the reference number you received, for example OA-7KQ2-M9XD.</p>
      </header>
      <div className="narrow-page center-block">
        <form className="url-lookup url-lookup-page" action="/report/status" method="get">
          <label htmlFor="ref">Reference number</label>
          <div>
            <input id="ref" name="ref" defaultValue={input} autoComplete="off" spellCheck={false} required maxLength={40} />
            <button type="submit" className="btn">Check</button>
          </div>
        </form>
        {input && !report && <Notice kind="error">We could not find a report with that reference. Check it and try again.</Notice>}
        {report && s && (
          <section className="side-card stack" aria-labelledby="report-heading">
            <h2 id="report-heading">Report {report.reference}</h2>
            <p><span className={`badge ${s.badge}`}>{s.label}</span></p>
            <dl className="meta-list">
              <dt>About</dt><dd>{report.targetLabel}</dd>
              <dt>Problem</dt><dd>{REASON_LABELS[report.reason].label}</dd>
              <dt>Received</dt><dd>{formatDate(report.createdAt)}</dd>
              {report.handledAt && <><dt>Handled</dt><dd>{formatDate(report.handledAt)}</dd></>}
            </dl>
            <p>{s.text}</p>
            {report.resolution && <p><strong>Note from our team:</strong> {report.resolution}</p>}
          </section>
        )}
      </div>
    </div>
  );
}
