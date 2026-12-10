import 'server-only';
import { archiveHref } from '@/lib/archive-url';
import { CITATION_STYLES, FILE_STYLES, bibKey, cite, citeAll, isCitationStyle, isoDate, today, type CitationSource, type ItemSource, type SnapshotSource } from '@/lib/citation';
import { getCategory } from '@/lib/library';
import type { Snapshot } from '@/db/schema';
import type { ItemDetail } from './items';
import { env } from './env';
import { problem } from './problem';

/** What a citation needs to know about a library item (FR-10). */
export function itemSource(item: Pick<ItemDetail, 'title' | 'creator' | 'year' | 'type' | 'slug' | 'publishedAt'>, now = new Date()): ItemSource {
  return {
    kind: 'item',
    title: item.title,
    creator: item.creator,
    year: item.year ?? (item.publishedAt ? new Date(item.publishedAt).getUTCFullYear() : null),
    type: item.type,
    typeLabel: getCategory(item.type)?.singular ?? item.type,
    url: `${env.APP_URL}/items/${item.slug}`,
    accessed: today(now),
  };
}

/** What a citation needs to know about an archived copy (FR-10). */
export function snapshotSource(snap: Pick<Snapshot, 'title' | 'url' | 'capturedAt'>, now = new Date()): SnapshotSource {
  return {
    kind: 'snapshot',
    title: snap.title,
    originalUrl: snap.url,
    capturedAt: new Date(snap.capturedAt),
    url: `${env.APP_URL}${archiveHref(snap.capturedAt, snap.url)}`,
    accessed: today(now),
  };
}

/**
 * Answers GET …/citation: every style as JSON, or one style with ?format= as plain text
 * (APA, MLA, Chicago, IEEE) or as a file for reference managers (BibTeX, RIS).
 */
export function citationResponse(req: Request, src: CitationSource, headers: Record<string, string>) {
  const format = new URL(req.url).searchParams.get('format');
  if (format === null) {
    const all = citeAll(src);
    return Response.json({
      data: {
        url: src.url,
        accessed: isoDate(src.accessed),
        ...(src.kind === 'snapshot' ? { captured_at: src.capturedAt.toISOString(), original_url: src.originalUrl } : {}),
        citations: Object.fromEntries(CITATION_STYLES.map((s) => [s, s in FILE_STYLES ? { text: all[s].text } : all[s]])),
      },
    }, { headers });
  }
  if (!isCitationStyle(format)) {
    return problem(400, 'Bad Request', `Unknown format. Use one of: ${CITATION_STYLES.join(', ')}.`, req);
  }
  const { text } = cite(src, format);
  if (format === 'bibtex' || format === 'ris') {
    const { ext, mime } = FILE_STYLES[format];
    return new Response(text, {
      headers: { ...headers, 'Content-Type': `${mime}; charset=utf-8`, 'Content-Disposition': `attachment; filename="${bibKey(src)}.${ext}"` },
    });
  }
  return new Response(`${text}\n`, { headers: { ...headers, 'Content-Type': 'text/plain; charset=utf-8' } });
}
