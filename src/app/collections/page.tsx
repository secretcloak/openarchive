import type { Metadata } from 'next';
import Link from 'next/link';
import { CollectionGrid } from '@/components/CollectionCard';
import Pagination from '@/components/Pagination';
import { getCurrentUser } from '@/lib/server/dal';
import { listPublicCollections } from '@/lib/server/collections';
import Icon from '@/components/Icon';

export const metadata: Metadata = {
  title: 'Collections',
  description: 'Reading lists, playlists and teaching sets put together by the OpenArchive community.',
};

/** Public collections (FR-25): featured first, then recently updated. */
export default async function CollectionsPage({ searchParams }: PageProps<'/collections'>) {
  const sp = await searchParams;
  const page = Math.max(1, Math.min(1000, Number(sp.page) || 1));
  const [{ collections, total, pages }, user] = await Promise.all([listPublicCollections({ page }), getCurrentUser()]);
  return (
    <div className="container">
      <header className="page-head section-head">
        <div>
          <h1>Collections</h1>
          <p>Reading lists, playlists and teaching sets put together by the community.</p>
        </div>
        <Link className="btn" href={user ? '/account/collections' : '/login?next=/account/collections'}>Start a collection</Link>
      </header>
      {total === 0 ? (
        <div className="empty">
          <span className="empty-icon" aria-hidden="true"><Icon name="folder" /></span>
          <h2>No public collections yet</h2>
          <p>Be the first: group your favourite items and make the collection public.</p>
          <Link className="btn" href={user ? '/account/collections' : '/login?next=/account/collections'}>Create a collection</Link>
        </div>
      ) : (
        <>
          <h2 className="visually-hidden">Public collections</h2>
          <CollectionGrid collections={collections} />
          <Pagination page={page} pages={pages} href={(p) => `/collections${p > 1 ? `?page=${p}` : ''}`} />
        </>
      )}
    </div>
  );
}
