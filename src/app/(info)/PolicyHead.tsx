import { formatDate } from '@/lib/library';
import { POLICIES_UPDATED } from '@/lib/info-pages';

/** Title, summary and "last updated" line shared by the policy pages. */
export default function PolicyHead({ title, summary }: { title: string; summary: string }) {
  return (
    <header className="info-head">
      <h1>{title}</h1>
      <p className="lead">{summary}</p>
      <p className="muted small">Last updated <time dateTime={POLICIES_UPDATED}>{formatDate(new Date(POLICIES_UPDATED))}</time></p>
    </header>
  );
}
