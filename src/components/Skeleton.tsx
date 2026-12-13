/** Grey placeholder shapes shown while a page loads (loading.tsx files). */
export function SkeletonText({ lines = 3, narrow = false }: { lines?: number; narrow?: boolean }) {
  return (
    <div className={narrow ? 'skeleton-text narrow' : 'skeleton-text'}>
      {Array.from({ length: lines }, (_, i) => <span key={i} className="skeleton skeleton-line" />)}
    </div>
  );
}

export function SkeletonCards({ count = 8 }: { count?: number }) {
  return (
    <ul className="item-grid section" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <li key={i} className="skeleton-card">
          <span className="skeleton skeleton-cover" />
          <span className="skeleton skeleton-line" />
          <span className="skeleton skeleton-line short" />
        </li>
      ))}
    </ul>
  );
}

/** Wraps a skeleton so screen readers hear "Loading" once instead of empty shapes. */
export function Loading({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="container page-skeleton" aria-busy="true">
      <p className="visually-hidden" role="status">{label}</p>
      <div aria-hidden="true">{children}</div>
    </div>
  );
}
