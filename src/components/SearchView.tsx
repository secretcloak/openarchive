import Link from 'next/link';
import AutoSubmitSelect from './AutoSubmitSelect';
import { ItemGrid } from './ItemCard';
import Pagination from './Pagination';
import { CATEGORIES } from '@/lib/categories';
import { LANGUAGES, LICENSES, SORTS, getCategory, getLicense, searchQuery, type SearchParams } from '@/lib/library';
import { after } from 'next/server';
import { search } from '@/lib/server/items';
import { recordMetric } from '@/lib/server/stats';
import Icon from './Icon';

/**
 * Search results with filters (FR-11, FR-12). Every filter is a plain GET form field, so the
 * whole search state lives in the URL: results can be bookmarked, shared and reloaded, and the
 * page works without JavaScript (NFR-06).
 */
export default async function SearchView({ params, basePath, lockType = false }: {
  params: SearchParams; basePath: string; lockType?: boolean;
}) {
  const result = await search(params);
  // Count each new search, not paging through its results (FR-27)
  if (params.q && params.page === 1) after(() => recordMetric('search'));
  const href = (overrides: Partial<SearchParams>) => {
    const qs = searchQuery(lockType ? { ...params, type: '' } : params, { page: 1, ...overrides });
    return `${basePath}${qs}`;
  };

  const chips: { label: string; remove: Partial<SearchParams> }[] = [];
  if (params.q) chips.push({ label: `“${params.q}”`, remove: { q: '', sort: params.sort === 'relevance' ? 'newest' : params.sort } });
  if (params.type && !lockType) chips.push({ label: getCategory(params.type)!.name, remove: { type: '' } });
  if (params.language) chips.push({ label: LANGUAGES[params.language], remove: { language: '' } });
  if (params.license) chips.push({ label: getLicense(params.license)!.short, remove: { license: '' } });
  if (params.tag) chips.push({ label: `#${params.tag}`, remove: { tag: '' } });
  if (params.yearFrom !== null || params.yearTo !== null) {
    chips.push({ label: `${params.yearFrom ?? '…'}–${params.yearTo ?? '…'}`, remove: { yearFrom: null, yearTo: null } });
  }

  const from = (result.page - 1) * result.limit + 1;
  const to = Math.min(result.total, result.page * result.limit);

  return (
    <div className="search-layout">
      <form className="filters" action={basePath} method="get" aria-labelledby="filters-heading">
        <h2 id="filters-heading">Refine results</h2>
        <div className="field">
          <label htmlFor="f-q">Keywords</label>
          <input id="f-q" name="q" type="search" defaultValue={params.q} placeholder="Title, creator, tag…" />
        </div>
        {!lockType && (
          <div className="field">
            <label htmlFor="f-type">Category</label>
            <select id="f-type" name="type" defaultValue={params.type}>
              <option value="">All categories</option>
              {CATEGORIES.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
            </select>
          </div>
        )}
        <div className="field">
          <label htmlFor="f-language">Language</label>
          <select id="f-language" name="language" defaultValue={params.language}>
            <option value="">Any language</option>
            {Object.entries(LANGUAGES).map(([code, name]) => <option key={code} value={code}>{name}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="f-license">Licence</label>
          <select id="f-license" name="license" defaultValue={params.license}>
            <option value="">Any open licence</option>
            {LICENSES.map((l) => <option key={l.id} value={l.id}>{l.short}: {l.name}</option>)}
          </select>
        </div>
        <fieldset>
          <legend>Year</legend>
          <div className="year-range">
            <label className="visually-hidden" htmlFor="f-from">From year</label>
            <input id="f-from" name="year_from" type="number" inputMode="numeric" placeholder="From" defaultValue={params.yearFrom ?? ''} />
            <label className="visually-hidden" htmlFor="f-to">To year</label>
            <input id="f-to" name="year_to" type="number" inputMode="numeric" placeholder="To" defaultValue={params.yearTo ?? ''} />
          </div>
        </fieldset>
        {params.tag && <input type="hidden" name="tag" value={params.tag} />}
        {params.sort !== (params.q ? 'relevance' : 'newest') && <input type="hidden" name="sort" value={params.sort} />}
        <button type="submit" className="btn btn-block">Apply filters</button>
        <p className="search-tips">
          Tips: use <code>&quot;exact phrase&quot;</code>, <code>-word</code> to exclude, or <code>OR</code>. Small typos are forgiven.
        </p>
      </form>

      <section aria-labelledby="results-heading">
        <h2 id="results-heading" className="visually-hidden">Results</h2>
        <div className="results-bar">
          <p role="status">
            {result.total === 0
              ? 'No results'
              : result.pages === 1
              ? `${result.total.toLocaleString('en')} ${result.total === 1 ? 'item' : 'items'}`
              : `Showing ${from.toLocaleString('en')}–${to.toLocaleString('en')} of ${result.total.toLocaleString('en')} ${result.total === 1 ? 'item' : 'items'}`}
          </p>
          <form action={basePath} method="get">
            {params.q && <input type="hidden" name="q" value={params.q} />}
            {params.type && !lockType && <input type="hidden" name="type" value={params.type} />}
            {params.language && <input type="hidden" name="language" value={params.language} />}
            {params.license && <input type="hidden" name="license" value={params.license} />}
            {params.tag && <input type="hidden" name="tag" value={params.tag} />}
            {params.yearFrom !== null && <input type="hidden" name="year_from" value={params.yearFrom} />}
            {params.yearTo !== null && <input type="hidden" name="year_to" value={params.yearTo} />}
            <label htmlFor="sort">Sort by</label>
            <AutoSubmitSelect id="sort" name="sort" defaultValue={params.sort}>
              {Object.entries(SORTS)
                .filter(([key]) => key !== 'relevance' || params.q)
                .map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </AutoSubmitSelect>
            <noscript><button type="submit" className="btn btn-sm btn-secondary">Sort</button></noscript>
          </form>
        </div>

        {chips.length > 0 && (
          <ul className="chips" aria-label="Active filters">
            {chips.map((c) => (
              <li key={c.label}>
                <Link className="chip" href={href(c.remove)} aria-label={`Remove filter ${c.label}`}>
                  {c.label} <span className="x" aria-hidden="true">×</span>
                </Link>
              </li>
            ))}
            <li><Link className="chip" href={basePath}>Clear all</Link></li>
          </ul>
        )}

        {result.items.length > 0 ? (
          <>
            <ItemGrid items={result.items} />
            <Pagination page={result.page} pages={result.pages} href={(page) => href({ page, sort: params.sort })} />
          </>
        ) : (
          <div className="empty">
            <span className="empty-icon" aria-hidden="true"><Icon name="search" /></span>
            <h3>Nothing found</h3>
            <p>
              {params.q ? <>No items match “{params.q}”. </> : null}
              Try fewer words, remove a filter, or <Link href="/search">browse everything</Link>.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
