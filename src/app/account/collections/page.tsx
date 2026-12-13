import type { Metadata } from 'next';
import { CollectionGrid } from '@/components/CollectionCard';
import Notice from '@/components/Notice';
import { COLLECTION_VISIBILITY } from '@/db/schema';
import { requireUser } from '@/lib/server/dal';
import { listOwnCollections, VISIBILITY_LABELS } from '@/lib/server/collections';
import CollectionForm from '@/app/collections/CollectionForm';
import { createCollectionAction } from '@/app/collections/actions';
import Icon from '@/components/Icon';

export const metadata: Metadata = { title: 'My collections', robots: { index: false } };

const OPTIONS = COLLECTION_VISIBILITY.map((id) => ({ id, ...VISIBILITY_LABELS[id] }));

export default async function MyCollectionsPage({ searchParams }: PageProps<'/account/collections'>) {
  const user = await requireUser();
  const [list, sp] = await Promise.all([listOwnCollections(user.id), searchParams]);
  return (
    <div className="container">
      <header className="page-head">
        <h1>My collections</h1>
        <p>Group items into reading lists, playlists or teaching sets. Keep them private, share them by link, or make them public.</p>
      </header>
      {sp.deleted && <Notice kind="success">The collection was deleted. The items themselves are still in the library.</Notice>}
      <div className="collections-layout">
        <section aria-labelledby="mine-heading">
          <h2 id="mine-heading" className="visually-hidden">Your collections</h2>
          {list.length === 0 ? (
            <div className="empty">
              <span className="empty-icon" aria-hidden="true"><Icon name="folder" /></span>
              <h2>No collections yet</h2>
              <p>Create one here, or use “Add to collection” on any item page.</p>
            </div>
          ) : <CollectionGrid collections={list} showVisibility />}
        </section>
        <section className="side-card" aria-labelledby="new-heading">
          <h2 id="new-heading">New collection</h2>
          <CollectionForm action={createCollectionAction} options={OPTIONS} submitLabel="Create collection" />
        </section>
      </div>
    </div>
  );
}
