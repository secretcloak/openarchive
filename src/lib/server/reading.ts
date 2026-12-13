import 'server-only';
import { cookies } from 'next/headers';
import { READING_COOKIE, parsePrefs, serializePrefs, type ReadingPrefs } from '@/lib/reading';

export async function readingPrefs(): Promise<ReadingPrefs> {
  return parsePrefs((await cookies()).get(READING_COOKIE)?.value);
}

export async function saveReadingPrefs(prefs: ReadingPrefs) {
  const jar = await cookies();
  const value = serializePrefs(prefs);
  if (!value) {
    jar.delete(READING_COOKIE);
    return;
  }
  jar.set(READING_COOKIE, value, {
    httpOnly: true,
    sameSite: 'lax',
    secure: (process.env.APP_URL ?? '').startsWith('https://'),
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
  });
}
