import Link from 'next/link';
import ErrorSearch from '@/components/ErrorSearch';

export default function NotFound() {
  return (
    <section className="error-page container" aria-labelledby="error-title">
      <p className="error-code" aria-hidden="true">404</p>
      <h1 id="error-title">Page not found</h1>
      <p className="muted">This page does not exist, or it has been moved. Search the library, or check the address for typos.</p>
      <ErrorSearch />
      <div className="error-actions">
        <Link className="btn btn-secondary" href="/">Go to the home page</Link>
        <Link className="btn btn-secondary" href="/archive">Look for an archived copy</Link>
      </div>
    </section>
  );
}
