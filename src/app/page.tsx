import Link from 'next/link';
import { headers } from 'next/headers';
import Icon from '@/components/Icon';
import { ItemGrid } from '@/components/ItemCard';
import { CATEGORIES } from '@/lib/categories';
import { formatCount } from '@/lib/library';
import { homeLists, type ItemCard } from '@/lib/server/items';
import { featuredCollection } from '@/lib/server/collections';
import { env } from '@/lib/server/env';

// Lists change with every upload and view, so render per request
export const dynamic = 'force-dynamic';

function Shelf({ id, title, items, more }: { id: string; title: string; items: ItemCard[]; more: string }) {
  if (items.length === 0) return null;
  return (
    <section className="section container" aria-labelledby={id}>
      <div className="section-head">
        <h2 id={id}>{title}</h2>
        <Link href={more}>See more →</Link>
      </div>
      <ItemGrid items={items.slice(0, 4)} />
    </section>
  );
}

const FEATURES = [
  { icon: 'search', title: 'Discover', text: 'Find any item in seconds with fast, filterable search.' },
  { icon: 'archive', title: 'Preserve', text: 'Capture web pages on demand and keep their dated history.' },
  { icon: 'shield', title: 'Verify', text: 'Licence badges, SHA-256 fingerprints and ready-made citations.' },
  { icon: 'users', title: 'Contribute', text: 'Guided, moderated uploads with a clear open licence.' },
  { icon: 'access', title: 'Include', text: 'Accessible, responsive and friendly to slow connections.' },
];

export default async function HomePage() {
  const [lists, featured, h] = await Promise.all([homeLists(), featuredCollection(), headers()]);
  // Lets search engines show a search box for the site in their results (FR-30)
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'OpenArchive',
    url: `${env.APP_URL}/`,
    potentialAction: {
      '@type': 'SearchAction',
      target: { '@type': 'EntryPoint', urlTemplate: `${env.APP_URL}/search?q={search_term_string}` },
      'query-input': 'required name=search_term_string',
    },
  };
  return (
    <>
      <script type="application/ld+json" nonce={h.get('x-nonce') ?? undefined}
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
      <section className="hero">
        <div className="container">
          <span className="eyebrow"><span className="dot" /> Free · Open licences · No trackers</span>
          <h1>Keep knowledge <em>alive</em>.</h1>
          <p className="hero-lead">
            A free library of openly licensed books, audio, video, images and software, and an archive that keeps
            dated copies of the web. Every link preserved, every source verifiable.
          </p>
          <form className="hero-search" action="/search" method="get" role="search">
            <label htmlFor="hero-q" className="visually-hidden">Search the library</label>
            <input id="hero-q" name="q" type="search" placeholder="Try “Shakespeare”, “jazz 1920s” or “maps”" autoComplete="off" />
            <button type="submit"><Icon name="search" /> Search</button>
          </form>
          <p className="hero-hints">
            Or browse{' '}
            {CATEGORIES.map((c, i) => (
              <span key={c.slug}>
                <Link href={`/library/${c.slug}`}>{c.name.toLowerCase()}</Link>
                {i < CATEGORIES.length - 2 ? ', ' : i === CATEGORIES.length - 2 ? ' and ' : '.'}
              </span>
            ))}
          </p>
          {lists.total > 0 && (
            <div className="hero-stats">
              <div><strong>{formatCount(lists.total)}</strong><span>open items</span></div>
              {CATEGORIES.filter((c) => lists.categoryCounts[c.slug] > 0).slice(0, 3).map((c) => (
                <div key={c.slug}><strong>{formatCount(lists.categoryCounts[c.slug])}</strong><span>{c.name.toLowerCase()}</span></div>
              ))}
            </div>
          )}
        </div>
      </section>

      <Shelf id="trending-heading" title="Trending this week" items={lists.trending} more="/search?sort=views" />
      <Shelf id="recent-heading" title="Recently added" items={lists.recent} more="/search?sort=newest" />

      {featured && (
        <section className="section container" aria-labelledby="featured-heading">
          <div className="section-head">
            <div>
              <span className="eyebrow"><span className="dot" /> Featured collection</span>
              <h2 id="featured-heading">{featured.title}</h2>
              {featured.description && <p className="muted featured-desc">{featured.description.slice(0, 200)}</p>}
            </div>
            <Link href={`/collections/${featured.slug}`}>See all {featured.itemCount} items →</Link>
          </div>
          <ItemGrid items={featured.items} />
        </section>
      )}

      <section className="section container" aria-labelledby="categories-heading">
        <div className="section-head">
          <h2 id="categories-heading">Browse the library</h2>
          <Link href="/search">Search everything →</Link>
        </div>
        <ul className="category-grid">
          {CATEGORIES.map((c) => (
            <li key={c.slug}>
              <Link className={`category-card cat-${c.slug}`} href={`/library/${c.slug}`}>
                <span className="cat-icon"><Icon name={c.slug} /></span>
                <strong>{c.name}</strong>
                <span>{c.description}</span>
                <span className="cat-count">{formatCount(lists.categoryCounts[c.slug])} {lists.categoryCounts[c.slug] === 1 ? 'item' : 'items'}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <Shelf id="popular-heading" title="Most viewed" items={lists.popular} more="/search?sort=views" />

      <section className="section container" aria-labelledby="features-heading">
        <div className="section-head"><h2 id="features-heading">Built on trust</h2></div>
        <ul className="feature-grid">
          {FEATURES.map((f) => (
            <li key={f.title} className="feature">
              <span className="feature-icon"><Icon name={f.icon} /></span>
              <h3>{f.title}</h3>
              <p>{f.text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="section container" aria-labelledby="cta-heading">
        <div className="cta-band">
          <div>
            <h2 id="cta-heading">Share what you know</h2>
            <p>Create a free account to upload openly licensed work, build collections and archive web pages before they disappear.</p>
          </div>
          <Link className="btn" href="/register">Create a free account</Link>
        </div>
      </section>
    </>
  );
}
