import type { Metadata } from 'next';
import Link from 'next/link';
import { and, eq, sql } from 'drizzle-orm';
import { db, schema } from '@/db';
import { requireUser } from '@/lib/server/dal';
import DeleteForm from './DeleteForm';

export const metadata: Metadata = { title: 'Delete account', robots: { index: false } };

/** Self-service account deletion (FR-04). */
export default async function DeleteAccountPage() {
  const user = await requireUser();
  const counts = await db.select({ status: schema.items.status, n: sql<number>`count(*)::int` }).from(schema.items)
    .where(eq(schema.items.ownerId, user.id)).groupBy(schema.items.status);
  const published = counts.find((c) => c.status === 'approved')?.n ?? 0;
  const other = counts.filter((c) => c.status !== 'approved').reduce((s, c) => s + c.n, 0);
  const [{ n: collections }] = await db.select({ n: sql<number>`count(*)::int` }).from(schema.collections)
    .where(and(eq(schema.collections.ownerId, user.id)));
  return (
    <div className="container narrow-page">
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <ol><li><Link href="/account">My account</Link></li><li aria-current="page">Delete account</li></ol>
      </nav>
      <header className="page-head">
        <h1>Delete your account</h1>
        <p>
          Before you go, you may want to <a href="/account/export" download>download your data</a>. It has your profile,
          uploads, collections and everything else we keep about you.
        </p>
      </header>
      <div className="side-card">
        <h2>What happens</h2>
        <ul className="info-list">
          <li>Your profile, picture, favorites, {collections} collection{collections === 1 ? '' : 's'} and archive schedules are deleted.</li>
          {other > 0 && <li>Your {other} upload{other === 1 ? '' : 's'} waiting for review or not approved {other === 1 ? 'is' : 'are'} deleted.</li>}
          {published > 0 && <li>You choose below what happens to your {published} published upload{published === 1 ? '' : 's'}.</li>}
          <li>Web pages you archived stay in the public archive, but are no longer linked to you.</li>
          <li>You are logged out everywhere, and your username becomes free for others.</li>
        </ul>
      </div>
      <DeleteForm username={user.username} published={published} />
    </div>
  );
}
