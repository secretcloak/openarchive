import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getCurrentUser } from '@/lib/server/dal';
import { findTarget, REASON_LABELS, RESPONSE_TARGET_HOURS } from '@/lib/server/reports';
import { REPORT_REASONS } from '@/db/schema';
import ReportForm from './ReportForm';

export const metadata: Metadata = { title: 'Report a problem', robots: { index: false } };

/** Anyone can report a library item or an archived copy (FR-16). */
export default async function ReportPage({ searchParams }: PageProps<'/report'>) {
  const sp = await searchParams;
  const q = {
    item: typeof sp.item === 'string' ? sp.item : undefined,
    snapshot: typeof sp.snapshot === 'string' ? sp.snapshot : undefined,
  };
  const [target, user] = await Promise.all([findTarget(q), getCurrentUser()]);
  if (!target) notFound();
  return (
    <div className="container">
      <header className="page-head narrow">
        <h1>Report a problem</h1>
        <p>
          About <Link href={target.href}>{target.label}</Link>. You get a reference number straight away, and we aim to
          handle every report within {RESPONSE_TARGET_HOURS} hours. You do not need an account.
        </p>
      </header>
      <div className="narrow-page center-block">
        <ReportForm
          target={q}
          reasons={REPORT_REASONS.map((id) => ({ id, ...REASON_LABELS[id] }))}
          signedInEmail={user?.email ?? null}
        />
      </div>
    </div>
  );
}
