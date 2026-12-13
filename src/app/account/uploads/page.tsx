import type { Metadata } from 'next';
import Link from 'next/link';
import Icon from '@/components/Icon';
import Notice from '@/components/Notice';
import { StatusBadge } from '@/components/Badges';
import { formatCount, formatDate, getCategory } from '@/lib/library';
import { requireUser } from '@/lib/server/dal';
import { listByOwner } from '@/lib/server/items';

export const metadata: Metadata = { title: 'My uploads', robots: { index: false } };

export default async function MyUploadsPage({ searchParams }: PageProps<'/account/uploads'>) {
  const user = await requireUser();
  const [list, sp] = await Promise.all([listByOwner(user.id), searchParams]);
  return (
    <div className="container">
      <header className="page-head section-head">
        <div>
          <h1>My uploads</h1>
          <p>Everything you have shared, with its review status.</p>
        </div>
        <Link className="btn" href="/upload"><Icon name="upload" /> Upload</Link>
      </header>
      {sp.deleted && <Notice kind="success">The item was deleted.</Notice>}
      {list.length === 0 ? (
        <div className="empty">
          <span className="empty-icon" aria-hidden="true"><Icon name="upload" /></span>
          <h2>No uploads yet</h2>
          <p>Share a public-domain book, a recording you made or a photo you took.</p>
          <Link className="btn" href="/upload">Upload your first item</Link>
        </div>
      ) : (
        <div className="table-wrap">
          <table>
            <caption className="visually-hidden">Your uploads</caption>
            <thead>
              <tr><th scope="col">Title</th><th scope="col">Category</th><th scope="col">Status</th><th scope="col">Uploaded</th><th scope="col">Views</th><th scope="col">Downloads</th></tr>
            </thead>
            <tbody>
              {list.map((item) => (
                <tr key={item.id}>
                  <td><Link href={`/items/${item.slug}`}>{item.title}</Link></td>
                  <td>{getCategory(item.type)?.singular}</td>
                  <td><StatusBadge status={item.status} /></td>
                  <td>{formatDate(item.createdAt)}</td>
                  <td>{formatCount(item.viewCount)}</td>
                  <td>{formatCount(item.downloadCount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
