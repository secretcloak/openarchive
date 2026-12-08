import type { Metadata } from 'next';
import Link from 'next/link';
import Avatar from '@/components/Avatar';
import Icon from '@/components/Icon';
import { requireUser } from '@/lib/server/dal';
import { countPending } from '@/lib/server/items';
import { countOpenReports } from '@/lib/server/reports';
import { logoutAction } from '../(auth)/actions';

export const metadata: Metadata = { title: 'My account', robots: { index: false } };

export default async function AccountPage() {
  const user = await requireUser();
  const [pending, openReports] = user.role === 'admin' ? await Promise.all([countPending(), countOpenReports()]) : [0, 0];
  return (
    <div className="container">
      <header className="page-head account-head">
        <Avatar user={user} size={72} />
        <div>
          <h1>Hello, {user.displayName || user.username}</h1>
          <p>Your uploads, favorites, collections and archived pages.</p>
        </div>
      </header>
      <div className="side-card">
        <h2>Library and archive</h2>
        <div className="account-links">
          <Link className="btn" href="/upload"><Icon name="upload" /> Upload an item</Link>
          <Link className="btn btn-secondary" href="/account/uploads">My uploads</Link>
          <Link className="btn btn-secondary" href="/account/favorites">Favorites</Link>
          <Link className="btn btn-secondary" href="/account/collections">My collections</Link>
          <Link className="btn btn-secondary" href="/account/captures">My archived pages</Link>
          <Link className="btn btn-secondary" href="/account/schedules">Scheduled archiving</Link>
          {user.role === 'admin' && (
            <>
              <Link className="btn btn-secondary" href="/admin/stats">Admin dashboard</Link>
              <Link className="btn btn-secondary" href="/admin/review">Review uploads{pending > 0 && ` (${pending})`}</Link>
              <Link className="btn btn-secondary" href="/admin/reports">Reports{openReports > 0 && ` (${openReports})`}</Link>
              <Link className="btn btn-secondary" href="/admin/archive">Web archive settings</Link>
            </>
          )}
        </div>
      </div>
      <div className="side-card">
        <h2>Account details</h2>
        <dl className="meta-list">
          <dt>Username</dt><dd>{user.username}</dd>
          <dt>Display name</dt><dd>{user.displayName || <span className="muted">Not set</span>}</dd>
          <dt>Email</dt><dd>{user.email}</dd>
          <dt>Role</dt><dd>{user.role === 'admin' ? 'Administrator' : 'Member'}</dd>
        </dl>
        <div className="account-links account-actions">
          <Link className="btn btn-secondary" href="/account/profile">Edit profile</Link>
          <Link className="btn btn-secondary" href={`/u/${user.username}`}>View my public profile</Link>
          <a className="btn btn-secondary" href="/account/export" download>Download my data</a>
        </div>
        <form action={logoutAction} className="account-actions">
          <button type="submit" className="btn btn-secondary">Log out</button>
        </form>
      </div>
      <div className="side-card danger-zone">
        <h2>Delete account</h2>
        <p>Remove your account and everything linked to it. You can download your data first.</p>
        <Link className="btn btn-danger" href="/account/delete">Delete my account…</Link>
      </div>
    </div>
  );
}
