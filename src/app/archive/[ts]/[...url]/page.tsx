import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { cache } from 'react';
import CitePanel from '@/components/CitePanel';
import CopyField from '@/components/CopyField';
import Icon from '@/components/Icon';
import { archiveHref, formatCaptureTime, fromTimestamp, normalizeUrl, toTimestamp } from '@/lib/archive-url';
import { formatBytes } from '@/lib/library';
import { closestSnapshot, neighbours } from '@/lib/server/archive';
import { getCurrentUser } from '@/lib/server/dal';
import { env } from '@/lib/server/env';
import { citeAll } from '@/lib/citation';
import { snapshotSource } from '@/lib/server/citations';
import CaptureForm from '../../CaptureForm';

type Props = PageProps<'/archive/[ts]/[...url]'>;

/** Rebuilds the archived address from the path: /archive/{ts}/https://example.com/a?b=1 */
async function target({ params, searchParams }: Props) {
  const { ts, url } = await params;
  const sp = await searchParams;
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) for (const val of Array.isArray(v) ? v : [v ?? '']) qs.append(k, val);
  // Proxies and browsers may collapse the double slash after the scheme
  const safeDecode = (s: string) => { try { return decodeURIComponent(s); } catch { return s; } };
  const raw = url.map(safeDecode).join('/').replace(/^(https?):\/+/i, '$1://') + (qs.size ? `?${qs}` : '');
  return { ts, raw, n: normalizeUrl(raw) };
}

const load = cache(async (ts: string, key: string) => closestSnapshot(key, fromTimestamp(ts) ?? new Date()));

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { ts, n } = await target(props);
  const snap = n ? await load(ts, n.key) : null;
  if (!snap) return { title: 'Not archived yet', robots: { index: false } };
  return {
    title: `${snap.title || snap.url} (archived ${formatCaptureTime(snap.capturedAt)})`,
    robots: { index: false }, // archived copies should not compete with the live page in search engines
  };
}

export default async function ReplayPage(props: Props) {
  const { ts, n } = await target(props);
  if (!n) notFound();
  const snap = await load(ts, n.key);

  if (!snap) {
    const user = await getCurrentUser();
    return (
      <div className="container narrow-page">
        <header className="page-head">
          <h1>This page is not archived yet</h1>
          <p className="capture-url">{n.url}</p>
        </header>
        <div className="side-card">
          <p>Nobody has saved a copy of this address. You can take the first one now.</p>
          <CaptureForm initialUrl={n.url} signedIn={!!user} />
        </div>
      </div>
    );
  }

  // One canonical, permanent address per copy (proposal §9.3.2)
  const canonical = toTimestamp(snap.capturedAt);
  if (ts !== canonical || n.url !== snap.url) redirect(archiveHref(snap.capturedAt, snap.url));

  const { prev, next, count } = await neighbours(snap);
  const permalink = `${env.APP_URL}${archiveHref(snap.capturedAt, snap.url)}`;

  return (
    <div className="replay">
      <section className="replay-banner" aria-label="About this archived copy">
        <div className="container replay-bar">
          <div className="replay-what">
            <span className="eyebrow"><Icon name="archive" /> Archived copy</span>
            <h1 className="replay-title">{snap.title || snap.url}</h1>
            <p className="replay-meta">
              Saved <time dateTime={new Date(snap.capturedAt).toISOString()}>{formatCaptureTime(snap.capturedAt)}</time>
              {' · '}
              <a href={snap.url} rel="nofollow noopener noreferrer" target="_blank" className="replay-original">{snap.url}</a>
              {snap.httpStatus !== 200 && <> · <span className="badge badge-pending">HTTP {snap.httpStatus}</span></>}
              {' · '}
              <Link href={`/report?snapshot=${snap.id}`} className="replay-report">Report</Link>
            </p>
          </div>
          <nav className="replay-nav" aria-label="Other copies">
            {prev ? <Link className="btn btn-sm btn-secondary" href={archiveHref(prev.capturedAt, prev.url)} rel="prev">← Older</Link> : <span className="btn btn-sm btn-secondary" aria-disabled="true">← Older</span>}
            <Link className="btn btn-sm btn-secondary" href={`/web?url=${encodeURIComponent(snap.url)}`}>{count} {count === 1 ? 'copy' : 'copies'}</Link>
            {next ? <Link className="btn btn-sm btn-secondary" href={archiveHref(next.capturedAt, next.url)} rel="next">Newer →</Link> : <span className="btn btn-sm btn-secondary" aria-disabled="true">Newer →</span>}
            {prev && <Link className="btn btn-sm" href={`/web/compare?a=${prev.id}&b=${snap.id}`}>Compare with older</Link>}
            <details className="replay-cite">
              <summary className="btn btn-sm btn-secondary">Cite</summary>
              <div className="side-card">
                <div className="stack">
                  <CopyField label="Permanent link" value={permalink} />
                  <CitePanel citations={citeAll(snapshotSource(snap))} downloadBase={`/api/v1/snapshots/${snap.id}/citation`} />
                  <p className="field-hint">
                    {snap.manifest.length + 1} {snap.manifest.length ? 'files' : 'file'} · {formatBytes(snap.totalBytes)} · page fingerprint (SHA-256):
                    <span className="fingerprint">{snap.htmlSha256}</span>
                  </p>
                </div>
              </div>
            </details>
          </nav>
        </div>
      </section>
      <iframe
        className="replay-frame"
        src={`/replay/${snap.id}`}
        title={`Archived copy of ${snap.url}`}
        sandbox="allow-top-navigation-by-user-activation"
        referrerPolicy="no-referrer"
      />
    </div>
  );
}
