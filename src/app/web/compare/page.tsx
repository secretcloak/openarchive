import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { archiveHref, formatCaptureTime } from '@/lib/archive-url';
import { compareSnapshots } from '@/lib/server/archive';

export const metadata: Metadata = { title: 'Compare archived copies', robots: { index: false } };

/** Word-by-word comparison of two copies of a page (FR-21). */
export default async function ComparePage({ searchParams }: PageProps<'/web/compare'>) {
  const sp = await searchParams;
  const result = await compareSnapshots(Number(sp.a), Number(sp.b));
  if (!result) notFound();
  const { older, newer, parts, added, removed, truncated } = result;
  const unchanged = added === 0 && removed === 0;
  return (
    <div className="container">
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <ol>
          <li><Link href="/archive">Web Archive</Link></li>
          <li><Link href={`/web?url=${encodeURIComponent(newer.url)}`}>{newer.host}</Link></li>
          <li aria-current="page">Compare</li>
        </ol>
      </nav>
      <header className="page-head">
        <h1>What changed?</h1>
        <p className="capture-url">{newer.url}</p>
      </header>
      <div className="compare-head">
        <div className="side-card">
          <span className="eyebrow">Older</span>
          <Link href={archiveHref(older.capturedAt, older.url)}><strong>{formatCaptureTime(older.capturedAt)}</strong></Link>
        </div>
        <div className="side-card">
          <span className="eyebrow">Newer</span>
          <Link href={archiveHref(newer.capturedAt, newer.url)}><strong>{formatCaptureTime(newer.capturedAt)}</strong></Link>
        </div>
      </div>
      <p className="compare-summary" role="status">
        {unchanged ? 'The visible text is the same in both copies.' : (
          <><span className="diff-key added">{added.toLocaleString('en')} words added</span> <span className="diff-key removed">{removed.toLocaleString('en')} words removed</span></>
        )}
      </p>
      {truncated && <p className="muted">These pages are long, so only the first 200,000 characters are compared.</p>}
      <div className="diff prose" aria-label="Text of the page with changes marked">
        {parts.map((p, i) =>
          p.type === 'added' ? <ins key={i}>{p.value}</ins> : p.type === 'removed' ? <del key={i}>{p.value}</del> : <span key={i}>{p.value}</span>,
        )}
      </div>
    </div>
  );
}
