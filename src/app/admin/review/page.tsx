import type { Metadata } from 'next';
import Link from 'next/link';
import { LicenseBadge } from '@/components/Badges';
import { formatBytes, formatDate, getCategory } from '@/lib/library';
import { requireAdmin } from '@/lib/server/dal';
import { pendingQueue } from '@/lib/server/items';
import ReviewActions from './ReviewActions';

export const metadata: Metadata = { title: 'Review uploads', robots: { index: false } };

/** Moderation queue (FR-17): every upload is checked before it becomes public. */
export default async function ReviewPage() {
  await requireAdmin();
  const queue = await pendingQueue();
  return (
    <div className="container">
      <header className="page-head">
        <h1>Review uploads</h1>
        <p>{queue.length === 0 ? 'Nothing is waiting. Well done.' : `${queue.length} ${queue.length === 1 ? 'upload is' : 'uploads are'} waiting, oldest first.`}</p>
      </header>
      {queue.length > 0 && (
        <ul className="review-list">
          {queue.map((item) => (
            <li key={item.id} className="side-card review-card">
              <div>
                <span className="item-type">{getCategory(item.type)?.singular} · {formatBytes(item.sizeBytes)}</span>
                <h2><Link href={`/items/${item.slug}`}>{item.title}</Link></h2>
                <p className="item-meta">
                  {item.creator ?? 'Creator unknown'}{item.year !== null && ` · ${item.year}`} · uploaded by {item.ownerUsername ?? 'a deleted account'} on {formatDate(item.createdAt)}
                </p>
                <LicenseBadge id={item.license} />
                {item.description && <p className="review-desc">{item.description.slice(0, 400)}{item.description.length > 400 && '…'}</p>}
              </div>
              <ReviewActions itemId={item.id} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
