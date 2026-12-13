import type { Metadata } from 'next';
import Link from 'next/link';
import AutoSubmitSelect from '@/components/AutoSubmitSelect';
import Icon from '@/components/Icon';
import Notice from '@/components/Notice';
import { archiveHref, formatCaptureTime } from '@/lib/archive-url';
import { formatDate } from '@/lib/library';
import { requireUser } from '@/lib/server/dal';
import { FREQUENCY_LABELS, MAX_SCHEDULE_FAILURES, SCHEDULE_LIMIT, frequenciesFor, listSchedules } from '@/lib/server/schedules';
import { scheduleCommandAction } from './actions';
import ScheduleForm from './ScheduleForm';

export const metadata: Metadata = { title: 'Scheduled archiving', robots: { index: false } };

const LAST = {
  queued: { cls: 'badge-neutral', label: 'Queued' },
  processing: { cls: 'badge-pending', label: 'Capturing' },
  done: { cls: 'badge-approved', label: 'Saved' },
  failed: { cls: 'badge-rejected', label: 'Failed' },
} as const;

/** A member's recapture schedules (FR-23): add, change how often, pause, resume, remove. */
export default async function SchedulesPage({ searchParams }: PageProps<'/account/schedules'>) {
  const [user, sp] = await Promise.all([requireUser(), searchParams]);
  const rows = await listSchedules(user.id);
  const freqs = frequenciesFor(user).map((id) => ({ id, label: FREQUENCY_LABELS[id].label }));
  const limit = user.role === 'admin' ? SCHEDULE_LIMIT.admin : SCHEDULE_LIMIT.user;
  const error = typeof sp.error === 'string' ? sp.error : null;
  return (
    <div className="container">
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <ol>
          <li><Link href="/account">My account</Link></li>
          <li><Link href="/account/captures">My archived pages</Link></li>
          <li aria-current="page">Scheduled archiving</li>
        </ol>
      </nav>
      <header className="page-head">
        <h1>Scheduled archiving</h1>
        <p>
          Pages we archive again for you automatically, so their history keeps growing without you remembering to.
          You can schedule up to {limit} pages; scheduled copies do not count towards your daily limit.
        </p>
      </header>
      {error && <Notice kind="error">{error}</Notice>}

      <section className="side-card schedule-add" aria-labelledby="add-heading">
        <h2 id="add-heading" className="h-small">Schedule a page</h2>
        <ScheduleForm options={freqs} submitLabel="Add to schedule" />
      </section>

      {rows.length === 0 ? (
        <div className="empty">
          <span className="empty-icon" aria-hidden="true"><Icon name="archive" /></span>
          <h2>No scheduled pages yet</h2>
          <p>Add a page above, or use “Keep archiving” on any page’s list of archived copies.</p>
          <Link className="btn" href="/archive">Archive a page</Link>
        </div>
      ) : (
        <ul className="schedule-list" aria-label="Your scheduled pages">
          {rows.map(({ schedule: s, copies, lastCapture, latest }) => {
            const last = lastCapture ? LAST[lastCapture.status as keyof typeof LAST] : null;
            return (
              <li key={s.id} className="side-card schedule-card">
                <div className="schedule-main">
                  <p className="schedule-url"><Link href={`/web?url=${encodeURIComponent(s.url)}`}>{s.url}</Link></p>
                  <p className="report-meta">
                    {s.pausedAt
                      ? <span className="badge badge-pending">Paused</span>
                      : <span className="badge badge-approved">{FREQUENCY_LABELS[s.frequency].label}</span>}
                    {!s.pausedAt && <span>Next copy {formatDate(s.nextRunAt)}</span>}
                    <span>{copies} {copies === 1 ? 'copy' : 'copies'}</span>
                    {latest && <Link href={archiveHref(latest.capturedAt, s.url)}>Latest: {formatCaptureTime(latest.capturedAt)}</Link>}
                    {last && <span>Last run: <span className={`badge ${last.cls}`}>{last.label}</span></span>}
                  </p>
                  {s.pausedReason && <p className="muted small">{s.pausedReason}</p>}
                  {lastCapture?.status === 'failed' && lastCapture.error && !s.pausedAt && <p className="field-error">{lastCapture.error}</p>}
                </div>
                <div className="schedule-actions">
                  <form action={scheduleCommandAction.bind(null, s.id)} className="inline-form">
                    <input type="hidden" name="command" value="frequency" />
                    <label htmlFor={`freq-${s.id}`} className="visually-hidden">How often to archive {s.url}</label>
                    <AutoSubmitSelect id={`freq-${s.id}`} name="frequency" defaultValue={s.frequency}>
                      {freqs.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
                    </AutoSubmitSelect>
                    <noscript><button type="submit" className="btn btn-sm btn-secondary">Change</button></noscript>
                  </form>
                  <form action={scheduleCommandAction.bind(null, s.id)}>
                    <input type="hidden" name="command" value={s.pausedAt ? 'resume' : 'pause'} />
                    <button type="submit" className="btn btn-sm btn-secondary">{s.pausedAt ? 'Resume' : 'Pause'}</button>
                  </form>
                  <form action={scheduleCommandAction.bind(null, s.id)}>
                    <input type="hidden" name="command" value="delete" />
                    <button type="submit" className="btn btn-sm btn-danger" aria-label={`Remove ${s.url} from the schedule`}>Remove</button>
                  </form>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <p className="muted small schedule-note">
        <Icon name="shield" className="inline-icon" /> Scheduled copies follow the same rules as any other: robots.txt and site owners’ requests are
        respected, and a schedule pauses itself if the page cannot be reached {MAX_SCHEDULE_FAILURES} times in a row. We email you when that happens.
      </p>
    </div>
  );
}
