import type { Metadata } from 'next';
import { formatDate } from '@/lib/library';
import { requireAdmin } from '@/lib/server/dal';
import { listExclusions } from '@/lib/server/archive';
import { removeExclusionAction } from '../archive-actions';
import { ExcludeForm, HideForm } from './ArchiveAdminForms';

export const metadata: Metadata = { title: 'Archive settings', robots: { index: false } };

/** Site exclusions and takedowns for the web archive (FR-22). */
export default async function ArchiveAdminPage() {
  await requireAdmin();
  const exclusions = await listExclusions();
  return (
    <div className="container">
      <header className="page-head">
        <h1>Web archive settings</h1>
        <p>Handle requests from site owners. Every change is written to the audit log.</p>
      </header>
      <div className="admin-grid">
        <section className="side-card" aria-labelledby="exclude-heading">
          <h2 id="exclude-heading">Exclude a site</h2>
          <ExcludeForm />
        </section>
        <section className="side-card" aria-labelledby="hide-heading">
          <h2 id="hide-heading">Hide one copy</h2>
          <HideForm />
        </section>
      </div>
      <section className="section" aria-labelledby="excluded-heading">
        <h2 id="excluded-heading">Excluded sites</h2>
        {exclusions.length === 0 ? <p className="muted">No sites are excluded.</p> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th scope="col">Domain</th><th scope="col">Reason</th><th scope="col">Added</th><th scope="col"><span className="visually-hidden">Actions</span></th></tr></thead>
              <tbody>
                {exclusions.map((e) => (
                  <tr key={e.id}>
                    <td>{e.host}</td>
                    <td>{e.reason}</td>
                    <td>{formatDate(e.createdAt)}{e.by && ` by ${e.by}`}</td>
                    <td>
                      <form action={removeExclusionAction.bind(null, e.id)}>
                        <button type="submit" className="btn btn-sm btn-secondary">Remove</button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
