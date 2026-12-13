import Link from 'next/link';
import Avatar from './Avatar';
import { getCurrentUser } from '@/lib/server/dal';
import { logoutAction } from '@/app/(auth)/actions';
import BrandMark from './BrandMark';
import HeaderSearch from './HeaderSearch';
import NavLink from './NavLink';

export default async function Header() {
  const user = await getCurrentUser();
  return (
    <header className="site-header">
      <div className="container header-inner">
        <Link className="brand" href="/" aria-label="OpenArchive home">
          <BrandMark />
          <span>OpenArchive</span>
        </Link>
        <HeaderSearch />
        <nav className="main-nav" aria-label="Main">
          <ul className="nav-list">
            <li><NavLink href="/search" prefixes={['/search', '/library', '/items']}>Library</NavLink></li>
            <li><NavLink href="/collections" prefixes={['/collections']}>Collections</NavLink></li>
            <li><NavLink href="/archive" prefixes={['/archive', '/web']}>Web Archive</NavLink></li>
            <li>
              <NavLink href="/reading" className="header-reading" title="Reading preferences: colours, text size and typeface">
                <span aria-hidden="true">Aa</span><span className="visually-hidden">Reading preferences</span>
              </NavLink>
            </li>
            {user ? (
              <>
                <li><NavLink href="/upload">Upload</NavLink></li>
                <li><NavLink href="/account" prefixes={['/account']}><span className="nav-user"><Avatar user={user} size={28} />{user.displayName || user.username}</span></NavLink></li>
                <li>
                  <form action={logoutAction} className="inline-form">
                    <button type="submit" className="link-button">Log out</button>
                  </form>
                </li>
              </>
            ) : (
              <>
                <li><NavLink href="/login">Log in</NavLink></li>
                <li><Link className="btn btn-sm" href="/register">Join free</Link></li>
              </>
            )}
          </ul>
        </nav>
      </div>
    </header>
  );
}
