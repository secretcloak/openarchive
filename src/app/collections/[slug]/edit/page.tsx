import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { COLLECTION_VISIBILITY } from '@/db/schema';
import { requireUser } from '@/lib/server/dal';
import { getCollection, VISIBILITY_LABELS } from '@/lib/server/collections';
import CollectionForm from '../../CollectionForm';
import { deleteCollectionAction, updateCollectionAction } from '../../actions';

export const metadata: Metadata = { title: 'Edit collection', robots: { index: false } };

const OPTIONS = COLLECTION_VISIBILITY.map((id) => ({ id, ...VISIBILITY_LABELS[id] }));

export default async function EditCollectionPage({ params }: PageProps<'/collections/[slug]/edit'>) {
  const user = await requireUser();
  const c = await getCollection((await params).slug, user);
  if (!c || !c.editable) notFound();
  const { collection } = c;
  return (
    <div className="container">
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <ol>
          <li><Link href="/account/collections">My collections</Link></li>
          <li><Link href={`/collections/${collection.slug}`}>{collection.title}</Link></li>
          <li aria-current="page">Edit</li>
        </ol>
      </nav>
      <header className="page-head narrow"><h1>Edit collection</h1></header>
      <div className="narrow-page center-block stack">
        <div className="side-card">
          <CollectionForm
            action={updateCollectionAction.bind(null, collection.slug)}
            options={OPTIONS}
            initial={{ title: collection.title, description: collection.description ?? '', visibility: collection.visibility }}
            submitLabel="Save changes"
          />
        </div>
        <details className="confirm">
          <summary className="btn btn-danger">Delete collection…</summary>
          <form action={deleteCollectionAction.bind(null, collection.slug)}>
            <p>This deletes the collection and its notes. The items stay in the library.</p>
            <button type="submit" className="btn btn-danger">Yes, delete it</button>
          </form>
        </details>
      </div>
    </div>
  );
}
