import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { headers } from 'next/headers';
import { after } from 'next/server';
import { cache } from 'react';
import CitePanel from '@/components/CitePanel';
import CopyField from '@/components/CopyField';
import Icon from '@/components/Icon';
import ImageViewer from '@/components/ImageViewer';
import Notice from '@/components/Notice';
import { LicenseBadge, StatusBadge } from '@/components/Badges';
import { ACCEPTED_TYPES, LANGUAGES, formatBytes, formatCount, formatDate, getCategory, getLicense, viewerKind } from '@/lib/library';
import { getCurrentUser } from '@/lib/server/dal';
import { canManage, getItem, recordView } from '@/lib/server/items';
import { env } from '@/lib/server/env';
import { citeAll, familyGiven, parseNames } from '@/lib/citation';
import { itemSource } from '@/lib/server/citations';
import { deleteItemAction } from '../actions';
import { favoriteCount, isFavorite, listOwnCollections, publicCollectionsWithItem } from '@/lib/server/collections';
import SaveControls from './SaveControls';

const loadItem = cache(async (slug: string) => getItem(slug, await getCurrentUser()));

export async function generateMetadata({ params }: PageProps<'/items/[slug]'>): Promise<Metadata> {
  const item = await loadItem((await params).slug);
  if (!item) return { title: 'Item not found' };
  return {
    title: item.title,
    description: item.description?.slice(0, 200) ?? `${item.title}${item.creator ? ` by ${item.creator}` : ''} on OpenArchive`,
    alternates: { canonical: `/items/${item.slug}` },
    robots: item.status === 'approved' ? undefined : { index: false },
    openGraph: { title: item.title, type: 'article', url: `${env.APP_URL}/items/${item.slug}` },
    // Highwire Press tags: Zotero, Mendeley and Google Scholar read these to save a reference (FR-10)
    other: item.status === 'approved' ? highwire(item) : undefined,
  };
}

function highwire(item: NonNullable<Awaited<ReturnType<typeof loadItem>>>): Record<string, string | string[]> {
  const src = itemSource(item);
  const authors = parseNames(item.creator).map(familyGiven);
  return {
    citation_title: item.title,
    ...(authors.length ? { citation_author: authors } : {}),
    ...(src.year ? { citation_publication_date: String(src.year) } : {}),
    citation_publisher: 'OpenArchive',
    citation_language: item.language,
    citation_public_url: src.url,
    ...(item.mime === 'application/pdf' ? { citation_pdf_url: `${src.url}/file` } : {}),
  };
}

export default async function ItemPage({ params, searchParams }: PageProps<'/items/[slug]'>) {
  const { slug } = await params;
  const sp = await searchParams;
  const [item, viewer] = await Promise.all([loadItem(slug), getCurrentUser()]);
  if (!item) notFound();

  const manage = canManage(item, viewer);
  const isPrefetch = (await headers()).has('next-router-prefetch');
  // Count real views of published items, not the owner's own visits (FR-27)
  if (item.status === 'approved' && !isPrefetch && viewer?.id !== item.ownerId) after(() => recordView(item.id));

  const published = item.status === 'approved';
  const [saved, ownCollections, saves, inCollections] = published
    ? await Promise.all([
      viewer ? isFavorite(viewer.id, item.id) : false,
      viewer ? listOwnCollections(viewer.id, item.id) : [],
      favoriteCount(item.id),
      publicCollectionsWithItem(item.id),
    ])
    : [false, [], 0, []];

  const cat = getCategory(item.type);
  const license = getLicense(item.license);
  const url = `${env.APP_URL}/items/${item.slug}`;
  const fileUrl = `/items/${item.slug}/file`;
  const kind = viewerKind(item.mime);
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'CreativeWork',
    name: item.title,
    ...(item.creator ? { creator: { '@type': 'Person', name: item.creator } } : {}),
    ...(item.description ? { description: item.description } : {}),
    ...(license ? { license: license.url } : {}),
    url,
    inLanguage: item.language,
    keywords: item.tags.join(', '),
    ...(item.publishedAt ? { datePublished: new Date(item.publishedAt).toISOString() } : {}),
  };

  return (
    <div className="container">
      {item.status === 'approved' && (
        <script type="application/ld+json" nonce={nonce}
          // JSON-LD for search engines; < is escaped so text cannot close the script tag
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
      )}
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <ol>
          <li><Link href="/">Home</Link></li>
          <li><Link href={`/library/${item.type}`}>{cat?.name ?? 'Library'}</Link></li>
          <li aria-current="page">{item.title}</li>
        </ol>
      </nav>

      {sp.uploaded && (
        <Notice kind="success">
          <strong>Thanks, your upload was received.</strong> A moderator will review it, usually within a day. Until then only you can see it.
        </Notice>
      )}
      {sp.updated && (
        <Notice kind="success">
          Your changes are saved.{item.status === 'pending' && ' The item is back in the review queue and will be public again once approved.'}
        </Notice>
      )}
      {manage && item.status === 'removed' && (
        <Notice kind="error">
          <strong>This item was taken down after a report.</strong> {item.rejectionReason} Only you and administrators can see it. Contact us if you think this was a mistake.
        </Notice>
      )}
      {manage && item.status === 'rejected' && (
        <Notice kind="error">
          <strong>This upload was not accepted.</strong> {item.rejectionReason} You can edit the details and send it for review again.
        </Notice>
      )}

      <div className="item-layout">
        <article className={`cat-${item.type}`}>
          <h1 className="item-title">{item.title}</h1>
          <p className="item-byline">
            {item.creator ? <>by {item.creator}</> : 'Creator unknown'}
            {item.year !== null && <> · {item.year}</>}
          </p>
          <div className="item-badges">
            <span className="badge badge-neutral"><Icon name={item.type} /> {cat?.singular}</span>
            <LicenseBadge id={item.license} link />
            {item.language !== 'en' && <span className="badge badge-neutral">{LANGUAGES[item.language] ?? item.language}</span>}
            {item.status !== 'approved' && <StatusBadge status={item.status} />}
          </div>

          <div className="viewer">
            {kind === 'pdf' || kind === 'text' ? (
              <iframe src={fileUrl} title={`Preview of ${item.title}`} loading="lazy" />
            ) : kind === 'image' ? (
              <ImageViewer src={fileUrl} alt={item.description?.slice(0, 250) || item.title} title={item.title} />
            ) : kind === 'video' ? (
              <video src={fileUrl} controls preload="metadata">
                <a href={`/items/${item.slug}/download`}>Download the video</a>
              </video>
            ) : kind === 'audio' ? (
              <div className="viewer-audio">
                <span className="cover"><Icon name="audio" /></span>
                <audio src={fileUrl} controls preload="metadata">
                  <a href={`/items/${item.slug}/download`}>Download the audio</a>
                </audio>
              </div>
            ) : (
              <div className="viewer-placeholder">
                <Icon name={item.type} />
                <p>{ACCEPTED_TYPES[item.mime]?.label ?? 'This file'} cannot be previewed in the browser. Download it to open it.</p>
              </div>
            )}
          </div>

          <section aria-labelledby="about-heading" className="item-section">
            <h2 id="about-heading">About this item</h2>
            {item.description ? (
              <div className="prose description">{item.description}</div>
            ) : (
              <p className="muted">No description was given.</p>
            )}
          </section>

          {item.tags.length > 0 && (
            <section aria-labelledby="tags-heading" className="item-section">
              <h2 id="tags-heading">Tags</h2>
              <ul className="tag-list">
                {item.tags.map((t) => <li key={t}><Link href={`/search?tag=${encodeURIComponent(t)}`}>#{t}</Link></li>)}
              </ul>
            </section>
          )}
        </article>

        <aside aria-label="Item details">
          <div className="side-card">
            <div className="side-actions">
              <a className="btn btn-block" href={`/items/${item.slug}/download`} download>
                <Icon name="download" /> Download {ACCEPTED_TYPES[item.mime]?.ext.toUpperCase()} · {formatBytes(item.sizeBytes)}
              </a>
            </div>
            {published && (
              <SaveControls itemId={item.id} slug={item.slug} saved={saved} signedIn={!!viewer}
                collections={ownCollections.map((c) => ({ id: c.id, title: c.title, hasItem: c.hasItem }))} />
            )}
            <div className="stats-row">
              <div><strong>{formatCount(item.viewCount)}</strong><span>views</span></div>
              <div><strong>{formatCount(item.downloadCount)}</strong><span>downloads</span></div>
              {published && <div><strong>{formatCount(saves)}</strong><span>saves</span></div>}
            </div>
          </div>

          <div className="side-card">
            <h2>File details</h2>
            <dl className="meta-list">
              <dt>Format</dt><dd>{ACCEPTED_TYPES[item.mime]?.label ?? item.mime}</dd>
              <dt>Size</dt><dd>{formatBytes(item.sizeBytes)}</dd>
              <dt>Language</dt><dd>{LANGUAGES[item.language] ?? item.language}</dd>
              <dt>Licence</dt>
              <dd>{license ? <a href={license.url} rel="license noopener noreferrer" target="_blank">{license.name}</a> : item.license}</dd>
              {item.publishedAt && <><dt>Published</dt><dd>{formatDate(item.publishedAt)}</dd></>}
              {item.ownerUsername && <><dt>Uploaded by</dt><dd><Link href={`/u/${item.ownerUsername}`}>{item.ownerUsername}</Link></dd></>}
            </dl>
            <h3 className="h-small">SHA-256 fingerprint</h3>
            <p className="fingerprint" aria-describedby="fp-hint">{item.sha256}</p>
            <p className="field-hint" id="fp-hint">Compare this with your download to check the file is unchanged.</p>
          </div>

          <div className="side-card">
            <h2>Cite and share</h2>
            <div className="stack">
              <CopyField label="Permanent link" value={url} />
              <CitePanel citations={citeAll(itemSource(item))} downloadBase={published ? `/api/v1/items/${item.slug}/citation` : undefined} />
            </div>
          </div>

          {inCollections.length > 0 && (
            <div className="side-card">
              <h2>In collections</h2>
              <ul className="link-list">
                {inCollections.map((c) => (
                  <li key={c.id}><Link href={`/collections/${c.slug}`}>{c.title}</Link> <span className="muted">by {c.ownerUsername}</span></li>
                ))}
              </ul>
            </div>
          )}

          {item.status === 'approved' && (
            <p className="report-link">
              <Link href={`/report?item=${encodeURIComponent(item.slug)}`}><Icon name="flag" /> Report a problem with this item</Link>
            </p>
          )}

          {manage && (
            <div className="side-card">
              <h2>{viewer?.id === item.ownerId ? 'Your upload' : 'Manage item'}</h2>
              <div className="side-actions">
                {(item.status !== 'removed' || viewer?.role === 'admin') && (
                  <Link className="btn btn-secondary btn-block" href={`/items/${item.slug}/edit`}>Edit details</Link>
                )}
                <details className="confirm">
                  <summary className="btn btn-danger btn-block">Delete…</summary>
                  <form action={deleteItemAction.bind(null, item.slug)}>
                    <p>This removes the item and its file for everyone. It cannot be undone.</p>
                    <button type="submit" className="btn btn-danger btn-block">Yes, delete it</button>
                  </form>
                </details>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
