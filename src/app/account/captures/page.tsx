import type { Metadata } from 'next';
import Link from 'next/link';
import Icon from '@/components/Icon';
import { archiveHref } from '@/lib/archive-url';
import { formatDate } from '@/lib/library';
import { requireUser } from '@/lib/server/dal';
import { DAILY_QUOTA, listUserCaptures } from '@/lib/server/archive';

export const metadata: Metadata = { title: 'My archived pages', robots: { index: false } };

const STATUS = { queued: 'badge-neutral', processing: 'badge-pending', done: 'badge-approved', failed: 'badge-rejected' } as const;
const LABEL = { queued: 'Queued', processing: 'Capturing', done: 'Saved', failed: 'Failed' } as const;

export default async function MyCapturesPage() {
  const user = await requireUser();
  const list = await listUserCaptures(user.id);
  return (
    <div className="container">
      <header className="page-head section-head">
        <div>
          <h1>My archived pages</h1>
          <p>Pages you asked us to save. You can archive {user.role === 'admin' ? DAILY_QUOTA.admin : DAILY_QUOTA.user} pages a day.</p>
        </div>
        <p className="actions-row">
          <Link className="btn btn-secondary" href="/account/schedules">Scheduled archiving</Link>
          <Link className="btn" href="/archive"><Icon name="archive" /> Archive a page</Link>
        </p>
      </header>
      {list.length === 0 ? (
        <div className="empty">
          <span className="empty-icon" aria-hidden="true"><Icon name="archive" /></span>
          <h2>Nothing archived yet</h2>
          <p>Save a page you want to cite, or one that might change.</p>
          <Link className="btn" href="/archive">Archive a page</Link>
        </div>
      ) : (
        <div className="table-wrap">
          <table>
            <caption className="visually-hidden">Your capture requests</caption>
            <thead><tr><th scope="col">Address</th><th scope="col">Status</th><th scope="col">Requested</th><th scope="col"><span className="visually-hidden">Open</span></th></tr></thead>
            <tbody>
              {list.map(({ capture: c, snapshot: s }) => (
                <tr key={c.id}>
                  <td className="url-cell">{c.url}{c.status === 'failed' && c.error && <span className="field-error">{c.error}</span>}</td>
                  <td><span className={`badge ${STATUS[c.status]}`}>{LABEL[c.status]}</span></td>
                  <td>{formatDate(c.createdAt)}</td>
                  <td>
                    {s ? <Link href={archiveHref(s.capturedAt, c.url)}>View copy</Link> : <Link href={`/archive/captures/${c.id}`}>Details</Link>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
