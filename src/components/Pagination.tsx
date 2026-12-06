import Link from 'next/link';

/** Numbered pagination with links that keep the rest of the query string (FR-12). */
export default function Pagination({ page, pages, href }: { page: number; pages: number; href: (page: number) => string }) {
  if (pages <= 1) return null;
  const nums = new Set([1, pages, page - 1, page, page + 1].filter((n) => n >= 1 && n <= pages));
  const list = [...nums].sort((a, b) => a - b);
  const out: (number | 'gap')[] = [];
  list.forEach((n, i) => {
    if (i > 0 && n - list[i - 1] > 1) out.push('gap');
    out.push(n);
  });
  return (
    <nav className="pagination" aria-label="Pages">
      <ul>
        {page > 1 && <li><Link href={href(page - 1)} rel="prev">← Previous</Link></li>}
        {out.map((n, i) =>
          n === 'gap' ? (
            <li key={`gap-${i}`}><span aria-hidden="true">…</span></li>
          ) : (
            <li key={n}>
              {n === page ? <span aria-current="page">{n}</span> : <Link href={href(n)} aria-label={`Page ${n}`}>{n}</Link>}
            </li>
          ),
        )}
        {page < pages && <li><Link href={href(page + 1)} rel="next">Next →</Link></li>}
      </ul>
    </nav>
  );
}
