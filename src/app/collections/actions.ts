'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import type { FormState } from '@/app/(auth)/actions';
import { getCurrentUser } from '@/lib/server/dal';
import {
  CollectionError, createCollection, deleteCollection, removeFromCollection, setFeatured, setItemCollections, setItemNote,
  toggleFavorite, updateCollection,
} from '@/lib/server/collections';

const str = (fd: FormData, key: string) => (typeof fd.get(key) === 'string' ? (fd.get(key) as string) : '');
const fields = (fd: FormData) => ({ title: str(fd, 'title'), description: str(fd, 'description'), visibility: str(fd, 'visibility') });

function failure(err: unknown, values?: Record<string, string>): FormState {
  if (err instanceof CollectionError) return { error: Object.keys(err.errors).length ? undefined : err.message, errors: err.errors, values };
  throw err;
}

async function signedIn(next: string) {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  return user;
}

/** Save or un-save an item (FR-25). */
export async function toggleFavoriteAction(itemId: number, slug: string): Promise<FormState> {
  const user = await signedIn(`/items/${slug}`);
  try {
    const saved = await toggleFavorite(user, itemId);
    revalidatePath('/account/favorites');
    return { ok: true, message: saved ? 'saved' : 'unsaved' };
  } catch (err) {
    return failure(err);
  }
}

/** Put an item in the chosen collections, optionally a new one (FR-25). */
export async function saveToCollectionsAction(itemId: number, slug: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const user = await signedIn(`/items/${slug}`);
  const ids = fd.getAll('collection').map(Number).filter(Number.isSafeInteger);
  try {
    const n = await setItemCollections(user, itemId, ids, str(fd, 'newTitle'));
    revalidatePath(`/items/${slug}`);
    return { ok: true, message: n === 0 ? 'Not in any collection.' : `In ${n} ${n === 1 ? 'collection' : 'collections'}.` };
  } catch (err) {
    return failure(err, { newTitle: str(fd, 'newTitle') });
  }
}

export async function createCollectionAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await signedIn('/account/collections');
  let slug: string;
  try {
    slug = (await createCollection(user, fields(fd))).slug;
  } catch (err) {
    return failure(err, fields(fd));
  }
  redirect(`/collections/${slug}?created=1`);
}

export async function updateCollectionAction(slug: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const user = await signedIn(`/collections/${slug}/edit`);
  try {
    if (!(await updateCollection(slug, user, fields(fd)))) return { error: 'This collection no longer exists.' };
  } catch (err) {
    return failure(err, fields(fd));
  }
  revalidatePath(`/collections/${slug}`);
  redirect(`/collections/${slug}?updated=1`);
}

export async function deleteCollectionAction(slug: string) {
  const user = await signedIn(`/collections/${slug}`);
  await deleteCollection(slug, user);
  redirect('/account/collections?deleted=1');
}

export async function removeItemAction(slug: string, itemId: number) {
  const user = await signedIn(`/collections/${slug}`);
  await removeFromCollection(slug, user, itemId);
  revalidatePath(`/collections/${slug}`);
}

export async function setNoteAction(slug: string, itemId: number, _prev: FormState, fd: FormData): Promise<FormState> {
  const user = await signedIn(`/collections/${slug}`);
  const ok = await setItemNote(slug, user, itemId, str(fd, 'note'));
  return ok ? { ok: true, message: 'Note saved.', values: { note: str(fd, 'note').trim().slice(0, 300) } } : { error: 'Could not save the note.' };
}

/** Admin: feature a public collection on the home page. */
export async function setFeaturedAction(slug: string, featured: boolean) {
  const user = await getCurrentUser();
  if (!user || user.role !== 'admin') return;
  await setFeatured(slug, user, featured).catch((err) => failure(err));
  revalidatePath(`/collections/${slug}`);
  revalidatePath('/');
}
