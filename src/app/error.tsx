'use client';

import Link from 'next/link';
import ErrorSearch from '@/components/ErrorSearch';

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <section className="error-page container" aria-labelledby="error-title">
      <p className="error-code" aria-hidden="true">500</p>
      <h1 id="error-title">Something went wrong</h1>
      <p className="muted">We could not load this page. Please try again in a moment. If it keeps happening, let us know.</p>
      <div className="error-actions">
        <button type="button" className="btn" onClick={reset}>Try again</button>
        <Link className="btn btn-secondary" href="/">Go to the home page</Link>
        <Link className="btn btn-secondary" href={`/contact${error.digest ? `?ref=${encodeURIComponent(error.digest)}` : ''}`}>Report the problem</Link>
      </div>
      <ErrorSearch />
      {error.digest && <p className="muted small">Reference: <code>{error.digest}</code></p>}
    </section>
  );
}
