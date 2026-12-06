import type { Metadata } from 'next';
import Link from 'next/link';
import CopyField from '@/components/CopyField';
import Icon from '@/components/Icon';
import { normalizeReference, RESPONSE_TARGET_HOURS } from '@/lib/server/reports';

export const metadata: Metadata = { title: 'Report received', robots: { index: false } };

export default async function ReportThanksPage({ searchParams }: PageProps<'/report/thanks'>) {
  const ref = normalizeReference(String((await searchParams).ref ?? ''));
  return (
    <div className="container">
      <div className="narrow-page center-block section">
        <div className="form-card stack">
          <span className="success-mark"><Icon name="check" /></span>
          <h1>Thank you, we received your report</h1>
          {ref && <CopyField label="Your reference number" value={ref} />}
          <p>
            We aim to look at it within {RESPONSE_TARGET_HOURS} hours. If you gave an email address, we sent the reference there
            and will write again when it has been handled.
          </p>
          <p className="actions-row">
            {ref && <Link className="btn btn-secondary" href={`/report/status?ref=${ref}`}>Check its status</Link>}
            <Link className="btn btn-secondary" href="/">Back to the home page</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
