import type { Metadata } from 'next';
import { requireUser } from '@/lib/server/dal';
import { logoutAction } from '../(auth)/actions';

export const metadata: Metadata = { title: 'My account', robots: { index: false } };

export default async function AccountPage() {
  const user = await requireUser();
  return (
    <div className="container">
      <header className="page-head">
        <h1>Hello, {user.displayName || user.username}</h1>
        <p>This is your account. Uploads, collections and archive requests will appear here.</p>
      </header>
      <div className="side-card">
        <h2>Account details</h2>
        <dl className="meta-list">
          <dt>Username</dt><dd>{user.username}</dd>
          <dt>Email</dt><dd>{user.email}</dd>
          <dt>Role</dt><dd>{user.role === 'admin' ? 'Administrator' : 'Member'}</dd>
        </dl>
        <form action={logoutAction} className="account-actions">
          <button type="submit" className="btn btn-secondary">Log out</button>
        </form>
      </div>
    </div>
  );
}
