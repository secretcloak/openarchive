import Link from 'next/link';

export default function NotFound() {
  return (
    <section className="error-page container">
      <p className="error-code" aria-hidden="true">404</p>
      <h1>Page not found</h1>
      <p className="muted">This page does not exist, or it has been moved. Try searching the library instead.</p>
      <p><Link className="btn" href="/search">Search the library</Link></p>
    </section>
  );
}
