'use server';

/**
 * Server actions for library items: upload, edit and delete (FR-14, FR-15). Next.js checks the
 * Origin of every action call and the session cookie is SameSite=Lax, which together block CSRF.
 */
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import type { FormState } from '@/app/(auth)/actions';
import { getCurrentUser } from '@/lib/server/dal';
import * as itemsService from '@/lib/server/items';
import * as limiter from '@/lib/server/rate-limit';
import { storeUpload, UploadError } from '@/lib/server/storage';
import { MAX_UPLOAD_BYTES } from '@/lib/library';

const UPLOAD_LIMIT = 20; // uploads per user per hour
const UPLOAD_WINDOW = 60 * 60 * 1000;
const FIELDS = ['title', 'creator', 'description', 'type', 'language', 'year', 'license', 'tags'] as const;

function formValues(fd: FormData) {
  const values: Record<string, string> = {};
  for (const key of [...FIELDS, 'declaration']) {
    const v = fd.get(key);
    if (typeof v === 'string') values[key] = v;
  }
  return values;
}

export async function uploadAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/upload');
  const values = formValues(fd);

  let metadata: itemsService.ItemMetadata;
  try {
    metadata = itemsService.validateMetadata(values);
  } catch (err) {
    if (err instanceof itemsService.ItemFormError) return { errors: err.errors, values };
    throw err;
  }
  const file = fd.get('file');
  if (!(file instanceof File) || file.size === 0) {
    return { errors: { file: 'Choose a file to upload.' }, values };
  }
  if (file.size > MAX_UPLOAD_BYTES) return { errors: { file: 'The file is larger than 50 MB.' }, values };
  if (!(await limiter.hit(`upload:${user.id}`, UPLOAD_LIMIT, UPLOAD_WINDOW)).allowed) {
    return { error: 'You have uploaded a lot in the last hour. Please try again later.', values };
  }

  let item;
  try {
    const stored = await storeUpload(Buffer.from(await file.arrayBuffer()), file.name, MAX_UPLOAD_BYTES);
    item = await itemsService.createItem(user.id, metadata, { ...stored, originalName: file.name });
  } catch (err) {
    if (err instanceof UploadError) return { errors: { file: err.message }, values };
    throw err;
  }
  revalidatePath('/account/uploads');
  redirect(`/items/${item.slug}?uploaded=1`);
}

export async function updateItemAction(slug: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=/items/${slug}/edit`);
  const values = formValues(fd);
  let row;
  try {
    row = await itemsService.updateItem(slug, user, values);
  } catch (err) {
    if (err instanceof itemsService.ItemFormError) return { errors: err.errors, values };
    throw err;
  }
  if (!row) return { error: 'This item no longer exists or you cannot edit it.' };
  redirect(`/items/${row.slug}?updated=1`);
}

export async function deleteItemAction(slug: string) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  await itemsService.deleteItem(slug, user);
  redirect(user.role === 'admin' ? '/search' : '/account/uploads?deleted=1');
}
