import type { Metadata } from 'next';
import Link from 'next/link';
import { ItemGrid } from '@/components/ItemCard';
import { requireUser } from '@/lib/server/dal';
import { listFavorites } from '@/lib/server/collections';
import Icon from '@/components/Icon';

export const metadata: Metadata = { title: 'Favorites', robots: { index: false } };

export default async function FavoritesPage() {
  const user = await requireUser();
  const list = await listFavorites(user.id);
  return (
    <div className="container">
      <header className="page-head">
        <h1>Favorites</h1>
        <p>Items you saved, newest first. Only you can see this list.</p>
      </header>
      {list.length === 0 ? (
        <div className="empty">
          <span className="empty-icon" aria-hidden="true"><Icon name="heart" /></span>
          <h2>Nothing saved yet</h2>
          <p>Press “Save to favorites” on any item to find it here later.</p>
          <Link className="btn" href="/search">Explore the library</Link>
        </div>
      ) : <ItemGrid items={list} />}
    </div>
  );
}
