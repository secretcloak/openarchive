import type { Metadata } from 'next';
import SearchView from '@/components/SearchView';
import { parseSearchParams } from '@/lib/library';

export async function generateMetadata({ searchParams }: PageProps<'/search'>): Promise<Metadata> {
  const { q } = parseSearchParams(await searchParams);
  // Result lists are thin, ever-changing pages: let search engines follow them but not index them
  return { title: q ? `“${q}” in the library` : 'Search the library', robots: q ? { index: false, follow: true } : undefined };
}

export default async function SearchPage({ searchParams }: PageProps<'/search'>) {
  const params = parseSearchParams(await searchParams);
  return (
    <div className="container">
      <header className="page-head">
        <h1>{params.q ? <>Results for “{params.q}”</> : 'Search the library'}</h1>
        <p>Books, audio, video, images and software, all under open licences.</p>
      </header>
      <SearchView params={params} basePath="/search" />
    </div>
  );
}
