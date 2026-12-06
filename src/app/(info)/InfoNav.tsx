'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { INFO_PAGES } from '@/lib/info-pages';

export default function InfoNav() {
  const path = usePathname();
  return (
    <nav className="info-nav" aria-label="About this site">
      <ul>
        {INFO_PAGES.map((p) => (
          <li key={p.href}>
            <Link href={p.href} aria-current={path === p.href ? 'page' : undefined}>{p.label}</Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
