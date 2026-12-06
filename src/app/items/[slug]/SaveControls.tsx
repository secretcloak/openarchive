'use client';

import Link from 'next/link';
import { useActionState, useId } from 'react';
import Icon from '@/components/Icon';
import SubmitButton from '@/components/SubmitButton';
import type { FormState } from '@/app/(auth)/actions';
import { saveToCollectionsAction, toggleFavoriteAction } from '@/app/collections/actions';

type Own = { id: number; title: string; hasItem: boolean };

/** "Save" (favorite) and "Add to collection" on an item page (FR-25). */
export default function SaveControls({ itemId, slug, saved, collections, signedIn }: {
  itemId: number; slug: string; saved: boolean; collections: Own[]; signedIn: boolean;
}) {
  const [fav, favAction] = useActionState<FormState, FormData>(toggleFavoriteAction.bind(null, itemId, slug), {});
  const [col, colAction] = useActionState<FormState, FormData>(saveToCollectionsAction.bind(null, itemId, slug), {});
  const id = useId();
  if (!signedIn) {
    return (
      <div className="save-controls">
        <Link className="btn btn-secondary btn-block" href={`/login?next=${encodeURIComponent(`/items/${slug}`)}`}>
          <Icon name="heart" /> Log in to save
        </Link>
      </div>
    );
  }
  const isSaved = fav.message ? fav.message === 'saved' : saved;
  return (
    <div className="save-controls">
      <form action={favAction}>
        <SubmitButton className={`btn btn-secondary btn-block${isSaved ? ' is-saved' : ''}`} pendingText={isSaved ? 'Removing…' : 'Saving…'}>
          <span aria-hidden="true"><Icon name="heart" /></span>
          <span>{isSaved ? 'Saved to favorites' : 'Save to favorites'}</span>
        </SubmitButton>
        <span className="visually-hidden" role="status">{fav.message === 'saved' ? 'Saved to your favorites.' : fav.message === 'unsaved' ? 'Removed from your favorites.' : ''}</span>
        {fav.error && <p className="field-error" role="alert">{fav.error}</p>}
      </form>
      <details className="confirm add-to-collection">
        <summary className="btn btn-secondary btn-block"><Icon name="folder" /> Add to collection…</summary>
        <form action={colAction}>
          {collections.length > 0 && (
            <fieldset>
              <legend className="h-small">Your collections</legend>
              <ul className="check-list">
                {collections.map((c) => (
                  <li key={c.id}>
                    <label className="checkbox">
                      <input type="checkbox" name="collection" value={c.id} defaultChecked={c.hasItem} />
                      <span>{c.title}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </fieldset>
          )}
          <div className="field">
            <label htmlFor={`${id}-new`}>{collections.length ? 'Or a new collection' : 'New collection'} <span className="optional">(optional)</span></label>
            <input id={`${id}-new`} name="newTitle" maxLength={100} placeholder="For example: Sea poems" defaultValue={col.values?.newTitle}
              aria-invalid={col.errors?.title ? true : undefined} aria-describedby={col.errors?.title ? `${id}-err` : undefined} />
            {col.errors?.title && <p className="field-error" id={`${id}-err`}>{col.errors.title}</p>}
          </div>
          {col.error && <p className="field-error" role="alert">{col.error}</p>}
          {col.ok && <p className="field-hint" role="status">{col.message} <Link href="/account/collections">Manage collections</Link></p>}
          <SubmitButton className="btn btn-sm btn-block" pendingText="Saving…">Save</SubmitButton>
        </form>
      </details>
    </div>
  );
}
