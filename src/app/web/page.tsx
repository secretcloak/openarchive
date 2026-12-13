import type { Metadata } from 'next';
import Link from 'next/link';
import Icon from '@/components/Icon';
import { archiveHref, formatCaptureTime, normalizeUrl } from '@/lib/archive-url';
import { formatDate } from '@/lib/library';
import { pagesOnHost, timeline, type SnapshotSummary } from '@/lib/server/archive';
import { getCurrentUser } from '@/lib/server/dal';
import CaptureForm from '../archive/CaptureForm';
import ScheduleForm from '../account/schedules/ScheduleForm';
import { FREQUENCY_LABELS, frequenciesFor, scheduleFor } from '@/lib/server/schedules';

export async function generateMetadata({ searchParams }: PageProps<'/web'>): Promise<Metadata> {
  const url = (await searchParams).url;
  return { title: typeof url === 'string' && url ? `Archived copies of ${url}` : 'Find archived pages', robots: { index: false } };
}

function byYear(list: SnapshotSummary[]) {
  const years = new Map<number, SnapshotSummary[]>();
  for (const s of [...list].reverse()) {
    const y = new Date(s.capturedAt).getUTCFullYear();
    years.set(y, [...(years.get(y) ?? []), s]);
  }
  return [...years.entries()];
}

/** Search the archive by address and browse a page's timeline (FR-20). */
export default async function WebPage({ searchParams }: PageProps<'/web'>) {
  const raw = (await searchParams).url;
  const query = typeof raw === 'string' ? raw.trim() : '';
  const n = query ? normalizeUrl(query) : null;
  const [list, others, user] = n ? await Promise.all([timeline(n.key), pagesOnHost(n.host), getCurrentUser()]) : [[], [], await getCurrentUser()];
  const otherPages = others.filter((p) => p.urlKey !== n?.key);
  const mine = n && user ? await scheduleFor(user.id, n.key) : null;

  return (
    <div className="container">
      <header className="page-head">
        <h1>{n ? 'Archived copies' : 'Find archived pages'}</h1>
        {n && <p className="capture-url">{n.url}</p>}
      </header>

      <form className="url-lookup url-lookup-page" action="/web" method="get" role="search">
        <label htmlFor="lookup">Web address</label>
        <div>
          <input id="lookup" name="url" type="search" defaultValue={query} placeholder="example.com/page" />
          <button type="submit" className="btn"><Icon name="search" /> Find copies</button>
        </div>
      </form>

      {n && (
        <aside className="side-card schedule-box" aria-labelledby="schedule-heading">
          <div>
            <h2 id="schedule-heading" className="h-small"><Icon name="archive" className="inline-icon" /> Keep this page archived</h2>
            <p className="muted small">
              {mine
                ? mine.pausedAt
                  ? <>Your schedule for this page is paused. <Link href="/account/schedules">Manage it</Link>.</>
                  : <>We archive this page for you {FREQUENCY_LABELS[mine.frequency].label.toLowerCase()}. Next copy {formatDate(mine.nextRunAt)}. <Link href="/account/schedules">Manage</Link></>
                : user
                  ? 'We will save a new copy automatically, so its history keeps growing.'
                  : <><Link href={`/login?next=${encodeURIComponent(`/web?url=${n.url}`)}`}>Log in</Link> to have us save a new copy automatically every week or month.</>}
            </p>
          </div>
          {user && (
            <ScheduleForm url={n.url} current={mine?.frequency}
              options={frequenciesFor(user).map((id) => ({ id, label: FREQUENCY_LABELS[id].label }))}
              submitLabel={mine ? (mine.pausedAt ? 'Resume' : 'Change') : 'Keep archiving'} />
          )}
        </aside>
      )}

      {query && !n && <p className="field-error" role="alert">That does not look like a web address. Try something like example.com/page.</p>}

      {n && list.length === 0 && (
        <div className="empty">
          <span className="empty-icon" aria-hidden="true"><Icon name="archive" /></span>
          <h2>No copies of this page yet</h2>
          <p>Be the first to save it.</p>
          <div className="empty-form"><CaptureForm initialUrl={n.url} signedIn={!!user} /></div>
        </div>
      )}

      {n && list.length > 0 && (
        <section aria-labelledby="timeline-heading" className="timeline-section">
          <div className="section-head">
            <h2 id="timeline-heading">
              {list.length} {list.length === 1 ? 'copy' : 'copies'} between {formatDate(list[0].capturedAt)} and {formatDate(list[list.length - 1].capturedAt)}
            </h2>
            <Link className="btn btn-sm" href={`/archive?url=${encodeURIComponent(n.url)}`}><Icon name="archive" /> Archive again</Link>
          </div>
          {byYear(list).map(([year, snaps]) => (
            <div key={year} className="timeline-year">
              <h3>{year}</h3>
              <ol className="timeline">
                {snaps.map((s, i) => {
                  const older = snaps[i + 1] ?? null;
                  return (
                    <li key={s.id}>
                      {s.screenshotSha256 && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={`/replay/${s.id}/res/${s.screenshotSha256}`} alt="" loading="lazy" width={160} height={112} />
                      )}
                      <div>
                        <Link href={archiveHref(s.capturedAt, s.url)}><strong>{formatCaptureTime(s.capturedAt)}</strong></Link>
                        <span className="muted">{s.title || 'Untitled'}{s.httpStatus !== 200 && ` · HTTP ${s.httpStatus}`}</span>
                      </div>
                      {older && <Link className="btn btn-sm btn-secondary" href={`/web/compare?a=${older.id}&b=${s.id}`}>Compare with previous</Link>}
                    </li>
                  );
                })}
              </ol>
            </div>
          ))}
        </section>
      )}

      {otherPages.length > 0 && (
        <section aria-labelledby="site-heading" className="section">
          <h2 id="site-heading">Other archived pages on {n?.host}</h2>
          <div className="table-wrap">
            <table>
              <thead><tr><th scope="col">Page</th><th scope="col">Copies</th><th scope="col">Latest</th></tr></thead>
              <tbody>
                {otherPages.map((p) => (
                  <tr key={p.urlKey}>
                    <td><Link href={`/web?url=${encodeURIComponent(p.url)}`}>{p.url}</Link></td>
                    <td>{p.count}</td>
                    <td>{formatDate(p.last)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
