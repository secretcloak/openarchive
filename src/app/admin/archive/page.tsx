import type { Metadata } from 'next';
import { formatDate } from '@/lib/library';
import { requireAdmin } from '@/lib/server/dal';
import Link from 'next/link';
import { listExclusions } from '@/lib/server/archive';
import { FREQUENCY_LABELS, listAllSchedules, popularUnscheduled, scheduleOverview } from '@/lib/server/schedules';
import { removeExclusionAction, schedulePopularAction } from '../archive-actions';
import { ExcludeForm, HideForm } from './ArchiveAdminForms';

export const metadata: Metadata = { title: 'Archive settings', robots: { index: false } };

/** Site exclusions and takedowns (FR-22) and scheduled recapture (FR-23) for the web archive. */
export default async function ArchiveAdminPage() {
  await requireAdmin();
  const [exclusions, overview, popular, upcoming] = await Promise.all([listExclusions(), scheduleOverview(), popularUnscheduled(), listAllSchedules(20)]);
  return (
    <div className="container">
      <header className="page-head">
        <h1>Web archive settings</h1>
        <p>Handle requests from site owners. Every change is written to the audit log.</p>
      </header>
      <div className="admin-grid">
        <section className="side-card" aria-labelledby="exclude-heading">
          <h2 id="exclude-heading">Exclude a site</h2>
          <ExcludeForm />
        </section>
        <section className="side-card" aria-labelledby="hide-heading">
          <h2 id="hide-heading">Hide one copy</h2>
          <HideForm />
        </section>
      </div>
      <section className="section" aria-labelledby="sched-heading">
        <h2 id="sched-heading">Scheduled archiving</h2>
        <ul className="info-stats" aria-label="Schedules">
          <li><strong>{overview.active}</strong><span>active schedules</span></li>
          <li><strong>{overview.pages}</strong><span>pages covered</span></li>
          <li><strong>{overview.dueToday}</strong><span>copies due in the next 24 h</span></li>
          <li><strong>{overview.paused}</strong><span>paused</span></li>
        </ul>

        <h3 className="admin-subhead">Popular pages without a schedule</h3>
        <p className="muted">Archived at least twice in the last 90 days, most people first. Scheduling one adds a monthly copy under your account.</p>
        {popular.length === 0 ? <p className="muted">Nothing to suggest yet.</p> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th scope="col">Page</th><th scope="col">People</th><th scope="col">Copies</th><th scope="col">Last</th><th scope="col"><span className="visually-hidden">Actions</span></th></tr></thead>
              <tbody>
                {popular.map((p) => (
                  <tr key={p.urlKey}>
                    <td className="url-cell"><Link href={`/web?url=${encodeURIComponent(p.url)}`}>{p.url}</Link></td>
                    <td>{p.people}</td>
                    <td>{p.copies}</td>
                    <td>{formatDate(p.last)}</td>
                    <td>
                      <form action={schedulePopularAction.bind(null, p.url)}>
                        <button type="submit" className="btn btn-sm btn-secondary">Schedule monthly</button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <h3 className="admin-subhead">Next scheduled copies</h3>
        {upcoming.length === 0 ? <p className="muted">No pages are scheduled.</p> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th scope="col">Page</th><th scope="col">How often</th><th scope="col">Next copy</th><th scope="col">Member</th></tr></thead>
              <tbody>
                {upcoming.map(({ schedule: s, owner }) => (
                  <tr key={s.id}>
                    <td className="url-cell"><Link href={`/web?url=${encodeURIComponent(s.url)}`}>{s.url}</Link></td>
                    <td>{FREQUENCY_LABELS[s.frequency].label}</td>
                    <td>{formatDate(s.nextRunAt)}</td>
                    <td>{owner}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="section" aria-labelledby="excluded-heading">
        <h2 id="excluded-heading">Excluded sites</h2>
        {exclusions.length === 0 ? <p className="muted">No sites are excluded.</p> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th scope="col">Domain</th><th scope="col">Reason</th><th scope="col">Added</th><th scope="col"><span className="visually-hidden">Actions</span></th></tr></thead>
              <tbody>
                {exclusions.map((e) => (
                  <tr key={e.id}>
                    <td>{e.host}</td>
                    <td>{e.reason}</td>
                    <td>{formatDate(e.createdAt)}{e.by && ` by ${e.by}`}</td>
                    <td>
                      <form action={removeExclusionAction.bind(null, e.id)}>
                        <button type="submit" className="btn btn-sm btn-secondary">Remove</button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
