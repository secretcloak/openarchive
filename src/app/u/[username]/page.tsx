import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import Avatar from '@/components/Avatar';
import { CollectionGrid } from '@/components/CollectionCard';
import { ItemGrid } from '@/components/ItemCard';
import { avatarUrl } from '@/lib/avatar';
import { formatCount } from '@/lib/library';
import { publicCollectionsByOwner } from '@/lib/server/collections';
import { getCurrentUser } from '@/lib/server/dal';
import { env } from '@/lib/server/env';
import { getPublicProfile } from '@/lib/server/profile';
import Icon from '@/components/Icon';

type Props = PageProps<'/u/[username]'>;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await getPublicProfile((await params).username);
  if (!p) return { title: 'Member not found' };
  const name = p.displayName || p.username;
  const pic = avatarUrl(p);
  return {
    title: `${name} (@${p.username})`,
    description: p.bio?.slice(0, 160) || `${name} shares ${p.totals.count} item${p.totals.count === 1 ? '' : 's'} on OpenArchive.`,
    alternates: { canonical: `/u/${p.username}` },
    // Members with nothing published yet are not worth a search result
    robots: p.totals.count === 0 ? { index: false, follow: true } : undefined,
    openGraph: { type: 'profile', username: p.username, ...(pic ? { images: [{ url: pic, width: 256, height: 256 }] } : {}) },
  };
}

/** A member's public profile (FR-04): name, picture, bio, published uploads and public collections. */
export default async function ProfilePage({ params }: Props) {
  const p = await getPublicProfile((await params).username);
  if (!p) notFound();
  const [collections, viewer] = await Promise.all([publicCollectionsByOwner(p.id), getCurrentUser()]);
  const name = p.displayName || p.username;
  const own = viewer?.id === p.id;
  const since = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric' }).format(p.createdAt);
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'ProfilePage',
    mainEntity: {
      '@type': 'Person', name, alternateName: p.username, description: p.bio ?? undefined,
      image: avatarUrl(p) ? `${env.APP_URL}${avatarUrl(p)}` : undefined, url: `${env.APP_URL}/u/${p.username}`,
    },
  };

  return (
    <div className="container">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
      <header className="profile-head">
        <Avatar user={p} size={112} />
        <div className="profile-id">
          <h1>{name}</h1>
          <p className="profile-handle">
            @{p.username}
            {p.role === 'admin' && <span className="badge badge-neutral">Team</span>}
            <span className="muted">Member since {since}</span>
          </p>
          {p.bio ? <p className="profile-bio">{p.bio}</p> : own && <p className="muted">You have not written a bio yet.</p>}
          {own && <Link className="btn btn-secondary btn-sm" href="/account/profile">Edit profile</Link>}
        </div>
        <ul className="profile-stats" aria-label="Contributions">
          <li><strong>{formatCount(p.totals.count)}</strong><span>{p.totals.count === 1 ? 'upload' : 'uploads'}</span></li>
          <li><strong>{formatCount(p.totals.views)}</strong><span>views</span></li>
          <li><strong>{formatCount(p.totals.downloads)}</strong><span>downloads</span></li>
        </ul>
      </header>

      <section className="section" aria-labelledby="uploads-title">
        <div className="section-head">
          <h2 id="uploads-title">Uploads</h2>
          {p.totals.count > p.uploads.length && <span className="muted">Showing the newest {p.uploads.length}</span>}
        </div>
        {p.uploads.length ? <ItemGrid items={p.uploads} /> : (
          <div className="empty">
            <span className="empty-icon" aria-hidden="true"><Icon name="file" /></span>
            <p>{own ? 'Nothing published yet. Your uploads appear here once they are approved.' : `${name} has not published anything yet.`}</p>
            {own && <Link className="btn" href="/upload">Upload an item</Link>}
          </div>
        )}
      </section>

      {collections.length > 0 && (
        <section className="section" aria-labelledby="collections-title">
          <div className="section-head"><h2 id="collections-title">Collections</h2></div>
          <CollectionGrid collections={collections} />
        </section>
      )}
    </div>
  );
}
