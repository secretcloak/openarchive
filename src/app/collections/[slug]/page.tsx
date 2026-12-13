import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { headers } from 'next/headers';
import { cache } from 'react';
import CopyField from '@/components/CopyField';
import Icon from '@/components/Icon';
import { ItemCard } from '@/components/ItemCard';
import Notice from '@/components/Notice';
import { formatDate } from '@/lib/library';
import { getCurrentUser } from '@/lib/server/dal';
import { env } from '@/lib/server/env';
import { getCollection, VISIBILITY_LABELS } from '@/lib/server/collections';
import { removeItemAction, setFeaturedAction } from '../actions';
import NoteForm from './NoteForm';

const load = cache(async (slug: string) => getCollection(slug, await getCurrentUser()));

export async function generateMetadata({ params }: PageProps<'/collections/[slug]'>): Promise<Metadata> {
  const c = await load((await params).slug);
  if (!c) return { title: 'Collection not found' };
  return {
    title: c.collection.title,
    description: c.collection.description?.slice(0, 200) ?? `A collection by ${c.ownerUsername} on OpenArchive`,
    // Only public collections are meant to be found; link-only ones stay out of search engines
    robots: c.collection.visibility === 'public' ? undefined : { index: false, follow: false },
    alternates: { canonical: `/collections/${c.collection.slug}` },
    openGraph: {
      title: c.collection.title,
      description: c.collection.description?.slice(0, 200) ?? undefined,
      type: 'website',
      url: `${env.APP_URL}/collections/${c.collection.slug}`,
    },
  };
}

/** One collection (FR-25). Owners can edit, remove items and add notes; admins can feature it. */
export default async function CollectionPage({ params, searchParams }: PageProps<'/collections/[slug]'>) {
  const [{ slug }, sp, viewer] = await Promise.all([params, searchParams, getCurrentUser()]);
  const c = await load(slug);
  if (!c) notFound();
  const { collection, editable, items } = c;
  const url = `${env.APP_URL}/collections/${collection.slug}`;
  const vis = VISIBILITY_LABELS[collection.visibility];
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  // schema.org description for search engines (FR-30); only public collections are indexable
  const jsonLd = collection.visibility === 'public' ? {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: collection.title,
    ...(collection.description ? { description: collection.description } : {}),
    url,
    dateModified: collection.updatedAt.toISOString(),
    author: { '@type': 'Person', name: c.ownerDisplayName || c.ownerUsername },
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: items.length,
      itemListElement: items.slice(0, 100).map((it, i) => ({
        '@type': 'ListItem', position: i + 1, url: `${env.APP_URL}/items/${it.slug}`, name: it.title,
      })),
    },
  } : null;
  return (
    <div className="container">
      {jsonLd && (
        <script type="application/ld+json" nonce={nonce}
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
      )}
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <ol>
          <li>{editable ? <Link href="/account/collections">My collections</Link> : <Link href="/collections">Collections</Link>}</li>
          <li aria-current="page">{collection.title}</li>
        </ol>
      </nav>
      {sp.created && <Notice kind="success">Collection created. Add items with “Add to collection” on any item page.</Notice>}
      {sp.updated && <Notice kind="success">Your changes are saved.</Notice>}

      <header className="page-head collection-head">
        <div>
          <span className="eyebrow">
            <Icon name="folder" /> Collection · {items.length} {items.length === 1 ? 'item' : 'items'}
            {collection.featuredAt && collection.visibility === 'public' && <> · Featured</>}
          </span>
          <h1>{collection.title}</h1>
          <p className="item-meta">By <Link href={`/u/${c.ownerUsername}`}>{c.ownerDisplayName || c.ownerUsername}</Link> · updated {formatDate(collection.updatedAt)}</p>
          {collection.description && <p className="collection-desc">{collection.description}</p>}
        </div>
        {editable && (
          <p className="actions-row">
            <Link className="btn btn-secondary" href={`/collections/${collection.slug}/edit`}>Edit</Link>
            {viewer?.role === 'admin' && collection.visibility === 'public' && (
              <form action={setFeaturedAction.bind(null, collection.slug, !collection.featuredAt)}>
                <button type="submit" className="btn btn-secondary">{collection.featuredAt ? 'Stop featuring' : 'Feature on home page'}</button>
              </form>
            )}
          </p>
        )}
        {!editable && viewer?.role === 'admin' && collection.visibility === 'public' && (
          <form action={setFeaturedAction.bind(null, collection.slug, !collection.featuredAt)}>
            <button type="submit" className="btn btn-secondary">{collection.featuredAt ? 'Stop featuring' : 'Feature on home page'}</button>
          </form>
        )}
      </header>

      {editable && (
        <div className="side-card share-box">
          <p className="item-meta">
            <Icon name={collection.visibility === 'private' ? 'lock' : collection.visibility === 'unlisted' ? 'link' : 'globe'} className="inline-icon" />{' '}
            <strong>{vis.label}.</strong> {vis.hint}
          </p>
          {collection.visibility !== 'private' && <CopyField label="Link to share" value={url} />}
        </div>
      )}

      {items.length === 0 ? (
        <div className="empty">
          <span className="empty-icon" aria-hidden="true"><Icon name="folder" /></span>
          <h2>This collection is empty</h2>
          {editable ? <p>Open any item and use “Add to collection”.</p> : <p>Check back later.</p>}
          <Link className="btn" href="/search">Explore the library</Link>
        </div>
      ) : (
        <ul className="item-grid section">
          {items.map((item) => (
            <li key={item.id} className="collection-entry">
              <ItemCard item={item} />
              {item.note && !editable && <p className="entry-note">{item.note}</p>}
              {editable && (
                <div className="entry-tools">
                  <NoteForm slug={collection.slug} itemId={item.id} note={item.note ?? ''} title={item.title} />
                  <form action={removeItemAction.bind(null, collection.slug, item.id)}>
                    <button type="submit" className="btn btn-sm btn-secondary">Remove<span className="visually-hidden"> {item.title}</span></button>
                  </form>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
