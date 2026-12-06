'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

/** Link that marks itself as the current page for screen readers and styling. */
export default function NavLink({ href, prefixes, children }: { href: string; prefixes?: string[]; children: ReactNode }) {
  const pathname = usePathname();
  const active = prefixes
    ? prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`))
    : pathname === href;
  return (
    <Link href={href} aria-current={active ? 'page' : undefined}>
      {children}
    </Link>
  );
}
