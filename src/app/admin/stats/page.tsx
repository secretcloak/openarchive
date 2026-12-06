import type { Metadata } from 'next';
import Link from 'next/link';
import { formatBytes } from '@/lib/library';
import { requireAdmin } from '@/lib/server/dal';
import { siteTotals, topItems, usageTrends } from '@/lib/server/stats';
import TrendChart from './TrendChart';

export const metadata: Metadata = { title: 'Statistics', robots: { index: false } };

const fmt = new Intl.NumberFormat('en');

/** Usage statistics with 30-day trends (FR-27). */
export default async function StatsPage() {
  await requireAdmin();
  const [totals, trends, top] = await Promise.all([siteTotals(), usageTrends(), topItems()]);
  const tiles = [
    { label: 'Active members', value: fmt.format(totals.active_users), href: '/admin/users?filter=active' },
    { label: 'Published items', value: fmt.format(totals.published_items), href: '/search' },
    { label: 'Waiting for review', value: fmt.format(totals.pending_items), href: '/admin/review' },
    { label: 'Open reports', value: fmt.format(totals.open_reports), href: '/admin/reports' },
    { label: 'Archived copies', value: fmt.format(totals.snapshots), href: '/archive' },
    { label: 'Public collections', value: fmt.format(totals.public_collections), href: '/collections' },
    { label: 'Storage used', value: formatBytes(totals.storage_bytes) },
    { label: 'Suspended accounts', value: fmt.format(totals.suspended_users), href: '/admin/users?filter=suspended' },
  ];
  return (
    <div className="container">
      <header className="page-head">
        <h1>Statistics</h1>
        <p>The last 30 days, compared with the 30 days before. Counts are totals; no individual visitor is tracked.</p>
      </header>
      <ul className="stat-tiles">
        {tiles.map((t) => (
          <li key={t.label} className="side-card">
            <strong>{t.value}</strong>
            {t.href ? <Link href={t.href}>{t.label}</Link> : <span>{t.label}</span>}
          </li>
        ))}
      </ul>
      <section className="section" aria-labelledby="trends-heading">
        <h2 id="trends-heading">Activity, last 30 days</h2>
        <div className="trend-grid">
          {trends.map((s) => <TrendChart key={s.key} s={s} />)}
        </div>
      </section>
      <section className="section" aria-labelledby="top-heading">
        <h2 id="top-heading">Most downloaded, last 30 days</h2>
        {top.length === 0 ? <p className="muted">No downloads yet.</p> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th scope="col">Item</th><th scope="col">Downloads</th><th scope="col">Views</th></tr></thead>
              <tbody>
                {top.map((i) => (
                  <tr key={i.slug}><td><Link href={`/items/${i.slug}`}>{i.title}</Link></td><td>{fmt.format(i.downloads)}</td><td>{fmt.format(i.views)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
