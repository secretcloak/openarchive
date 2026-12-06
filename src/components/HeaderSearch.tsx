'use client';

import { usePathname } from 'next/navigation';
import Icon from './Icon';

/** Compact search box in the header. A plain GET form, so it works without JavaScript. */
export default function HeaderSearch() {
  const pathname = usePathname();
  if (pathname === '/') return null; // the home page has its own large search box
  return (
    <form className="header-search" action="/search" method="get" role="search">
      <label htmlFor="header-q" className="visually-hidden">Search the library</label>
      <Icon name="search" className="search-icon" />
      <input id="header-q" name="q" type="search" placeholder="Search the library" autoComplete="off" />
      <button type="submit" className="btn-sm">Search</button>
    </form>
  );
}
