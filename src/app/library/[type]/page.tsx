import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import SearchView from '@/components/SearchView';
import Icon from '@/components/Icon';
import { CATEGORIES } from '@/lib/categories';
import { getCategory, parseSearchParams } from '@/lib/library';

/** Category browsing (FR-07): the search page with the category fixed. */
export function generateStaticParams() {
  return CATEGORIES.map((c) => ({ type: c.slug }));
}
export const dynamicParams = false;

export async function generateMetadata({ params }: PageProps<'/library/[type]'>): Promise<Metadata> {
  const cat = getCategory((await params).type);
  return cat ? { title: cat.name, description: cat.description } : {};
}

export default async function CategoryPage({ params, searchParams }: PageProps<'/library/[type]'>) {
  const cat = getCategory((await params).type);
  if (!cat) notFound();
  const search = { ...parseSearchParams(await searchParams), type: cat.slug };
  return (
    <div className="container">
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <ol>
          <li><Link href="/">Home</Link></li>
          <li><Link href="/search">Library</Link></li>
          <li aria-current="page">{cat.name}</li>
        </ol>
      </nav>
      <header className={`page-head category-head cat-${cat.slug}`}>
        <span className="cat-icon"><Icon name={cat.slug} /></span>
        <div>
          <h1>{cat.name}</h1>
          <p>{cat.description}</p>
        </div>
      </header>
      <SearchView params={search} basePath={`/library/${cat.slug}`} lockType />
    </div>
  );
}
