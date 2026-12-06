'use client';

export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <section className="error-page container">
      <p className="error-code" aria-hidden="true">500</p>
      <h1>Something went wrong</h1>
      <p className="muted">We could not load this page. Please try again in a moment.</p>
      <p><button type="button" onClick={reset}>Try again</button></p>
    </section>
  );
}
