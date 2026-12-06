import Link from 'next/link';
import Icon from './Icon';
import { LicenseBadge, StatusBadge } from './Badges';
import { getCategory, formatCount, viewerKind } from '@/lib/library';
import type { ItemCard as Item } from '@/lib/server/items';

export function ItemCard({ item, showStatus = false }: { item: Item; showStatus?: boolean }) {
  const cat = getCategory(item.type);
  const isImage = viewerKind(item.mime) === 'image';
  return (
    <article className={`item-card cat-${item.type}`}>
      <div className="item-thumb">
        {isImage ? (
          // Thumbnails come from the same stored file; lazy so lists stay light on slow connections
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`/items/${item.slug}/file`} alt="" loading="lazy" decoding="async" />
        ) : (
          <Icon name={item.type} />
        )}
      </div>
      <div className="item-body">
        <span className="item-type">{cat?.singular ?? item.type}{item.year !== null && ` · ${item.year}`}</span>
        <h3><Link href={`/items/${item.slug}`}>{item.title}</Link></h3>
        {item.creator && <p className="item-meta">{item.creator}</p>}
        <div className="item-foot">
          {showStatus ? <StatusBadge status={item.status} /> : <LicenseBadge id={item.license} compact />}
          <span title={`${item.viewCount} views`}><Icon name="eye" className="inline-icon" /> {formatCount(item.viewCount)}</span>
        </div>
      </div>
    </article>
  );
}

export function ItemGrid({ items, showStatus }: { items: Item[]; showStatus?: boolean }) {
  return (
    <ul className="item-grid">
      {items.map((item) => (
        <li key={item.id}><ItemCard item={item} showStatus={showStatus} /></li>
      ))}
    </ul>
  );
}
