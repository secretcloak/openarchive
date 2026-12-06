import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/server/dal';
import { canManage, getItem } from '@/lib/server/items';
import EditForm from './EditForm';

export const metadata: Metadata = { title: 'Edit item', robots: { index: false } };

export default async function EditItemPage({ params }: PageProps<'/items/[slug]/edit'>) {
  const user = await requireUser();
  const item = await getItem((await params).slug, user);
  if (!item || !canManage(item, user) || (item.status === 'removed' && user.role !== 'admin')) notFound();
  const initial = {
    title: item.title, creator: item.creator ?? '', description: item.description ?? '', type: item.type,
    language: item.language, year: item.year === null ? '' : String(item.year), license: item.license, tags: item.tags.join(', '),
  };
  return (
    <div className="container">
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <ol>
          <li><Link href="/account/uploads">My uploads</Link></li>
          <li><Link href={`/items/${item.slug}`}>{item.title}</Link></li>
          <li aria-current="page">Edit</li>
        </ol>
      </nav>
      <header className="page-head narrow">
        <h1>Edit “{item.title}”</h1>
      </header>
      <EditForm slug={item.slug} initial={initial} needsReview={user.role !== 'admin' && item.status === 'approved'} />
    </div>
  );
}
