'use server';

import { DEFAULT_PREFS, parsePrefs } from '@/lib/reading';
import { saveReadingPrefs } from '@/lib/server/reading';

export type ReadingState = { saved: number } | null;

/** Saves the reader's choices in a cookie (FR-31). No account is needed. */
export async function saveReadingAction(_prev: ReadingState, form: FormData): Promise<ReadingState> {
  if (form.get('reset')) {
    await saveReadingPrefs(DEFAULT_PREFS);
  } else {
    const params = new URLSearchParams();
    for (const key of ['theme', 'text', 'font', 'spacing']) {
      const v = form.get(key);
      if (typeof v === 'string') params.set(key, v);
    }
    await saveReadingPrefs(parsePrefs(params.toString()));
  }
  return { saved: Date.now() };
}
