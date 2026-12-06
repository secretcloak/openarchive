import Link from 'next/link';
import Icon from './Icon';
import type { CollectionSummary } from '@/lib/server/collections';

const VIS_ICON = { private: 'lock', unlisted: 'link', public: 'globe' } as const;
const VIS_TEXT = { private: 'Private', unlisted: 'Link only', public: 'Public' } as const;

export function CollectionCard({ c, showVisibility = false }: { c: CollectionSummary; showVisibility?: boolean }) {
  const covers = c.coverTypes.length ? c.coverTypes : ['texts'];
  return (
    <article className="collection-card">
      <div className={`collection-cover covers-${Math.min(covers.length, 4)}`} aria-hidden="true">
        {covers.slice(0, 4).map((t, i) => <span key={i} className={`cat-${t}`}><Icon name={t} /></span>)}
      </div>
      <div className="item-body">
        <span className="item-type">
          {c.itemCount} {c.itemCount === 1 ? 'item' : 'items'}
          {c.featuredAt && c.visibility === 'public' && <> · <span className="badge badge-approved">Featured</span></>}
        </span>
        <h3><Link href={`/collections/${c.slug}`}>{c.title}</Link></h3>
        <p className="item-meta">
          {showVisibility ? <><Icon name={VIS_ICON[c.visibility]} className="inline-icon" /> {VIS_TEXT[c.visibility]}</> : <>by {c.ownerUsername}</>}
        </p>
      </div>
    </article>
  );
}

export function CollectionGrid({ collections, showVisibility }: { collections: CollectionSummary[]; showVisibility?: boolean }) {
  return (
    <ul className="item-grid">
      {collections.map((c) => <li key={c.id}><CollectionCard c={c} showVisibility={showVisibility} /></li>)}
    </ul>
  );
}
