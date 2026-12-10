import type { Metadata } from 'next';
import Link from 'next/link';
import Pagination from '@/components/Pagination';
import { formatDate } from '@/lib/library';
import { requireAdmin } from '@/lib/server/dal';
import { listUsers, USER_FILTERS, userCounts, type UserFilter } from '@/lib/server/users-admin';
import UserActions from './UserActions';

export const metadata: Metadata = { title: 'Accounts', robots: { index: false } };

const FILTER_LABELS: Record<UserFilter, string> = { all: 'All', active: 'Active', unverified: 'Not confirmed', suspended: 'Suspended', admin: 'Administrators' };
const STATUS_BADGE = { active: 'badge-approved', unverified: 'badge-pending', suspended: 'badge-rejected' } as const;
const STATUS_TEXT = { active: 'Active', unverified: 'Email not confirmed', suspended: 'Suspended' } as const;

/** Account management (FR-26): find people, suspend or restore them, change roles. */
export default async function UsersPage({ searchParams }: PageProps<'/admin/users'>) {
  const admin = await requireAdmin();
  const sp = await searchParams;
  const q = typeof sp.q === 'string' ? sp.q : '';
  const filter = (USER_FILTERS as readonly string[]).includes(String(sp.filter)) ? (sp.filter as UserFilter) : 'all';
  const page = Math.max(1, Math.min(1000, Number(sp.page) || 1));
  const [list, counts] = await Promise.all([listUsers({ q, filter, page }), userCounts()]);
  const href = (o: { filter?: UserFilter; page?: number }) => {
    const p = new URLSearchParams();
    if (q) p.set('q', q);
    const f = o.filter ?? filter;
    if (f !== 'all') p.set('filter', f);
    if (o.page && o.page > 1) p.set('page', String(o.page));
    const s = p.toString();
    return `/admin/users${s ? `?${s}` : ''}`;
  };
  return (
    <div className="container">
      <header className="page-head">
        <h1>Accounts</h1>
        <p>Suspending an account logs it out everywhere and blocks log-in. Uploads stay until you take them down. Every change is in the audit log.</p>
      </header>
      <form className="url-lookup url-lookup-page" action="/admin/users" method="get" role="search">
        <label htmlFor="user-q">Find an account</label>
        <div>
          <input id="user-q" name="q" type="search" defaultValue={q} placeholder="Username, name or email" />
          {filter !== 'all' && <input type="hidden" name="filter" value={filter} />}
          <button type="submit" className="btn">Search</button>
        </div>
      </form>
      <nav className="chip-row" aria-label="Filter accounts">
        {USER_FILTERS.map((f) => (
          <Link key={f} href={href({ filter: f })} className="filter-chip" aria-current={f === filter ? 'page' : undefined}>
            {FILTER_LABELS[f]} ({counts[f]})
          </Link>
        ))}
      </nav>
      {list.users.length === 0 ? <p className="muted section">No accounts match.</p> : (
        <div className="table-wrap users-wrap">
          <table className="users-table">
            <caption className="visually-hidden">Accounts, newest first</caption>
            <thead>
              <tr><th scope="col">Account</th><th scope="col">Status</th><th scope="col">Joined</th><th scope="col">Uploads</th><th scope="col">Last log-in</th><th scope="col"><span className="visually-hidden">Actions</span></th></tr>
            </thead>
            <tbody>
              {list.users.map((u) => (
                <tr key={u.id}>
                  <td>
                    <strong>{u.username}</strong>{u.role === 'admin' && <> <span className="badge badge-neutral">Admin</span></>}
                    {u.twoStep ? <> <span className="badge badge-approved">Two-step on</span></> : u.role === 'admin' && <> <span className="badge badge-pending">Two-step not set up</span></>}
                    <br /><span className="muted">{u.email}</span>
                  </td>
                  <td>
                    <span className={`badge ${STATUS_BADGE[u.status]}`}>{STATUS_TEXT[u.status]}</span>
                    {u.suspendedReason && <><br /><span className="muted small">{u.suspendedReason}</span></>}
                  </td>
                  <td>{formatDate(u.createdAt)}</td>
                  <td>{u.uploads}</td>
                  <td>{u.lastSeen ? formatDate(u.lastSeen) : '–'}</td>
                  <td><UserActions userId={u.id} username={u.username} status={u.status} role={u.role} twoStep={u.twoStep} self={u.id === admin.id} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pagination page={list.page} pages={list.pages} href={(p) => href({ page: p })} />
    </div>
  );
}
