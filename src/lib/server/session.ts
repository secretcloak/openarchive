import 'server-only';
import { cookies } from 'next/headers';
import { and, eq, gt, lt } from 'drizzle-orm';
import { db, schema } from '@/db';
import { env } from './env';
import { randomToken, sha256 } from './crypto';

export const SESSION_COOKIE = env.secureCookies ? '__Host-oa_session' : 'oa_session';
const SESSION_DAYS = 14;
const RENEW_WHEN_DAYS_LEFT = 7;
const DAY = 24 * 60 * 60 * 1000;

/**
 * Starts a session: a new random token for every log-in (session ID renewal, NFR-11),
 * in an HttpOnly, SameSite=Lax cookie that is Secure on HTTPS (NFR-10).
 */
export async function createSession(userId: number, userAgent?: string | null) {
  const token = randomToken();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * DAY);
  await db.insert(schema.sessions).values({
    id: sha256(token),
    userId,
    expiresAt,
    userAgent: userAgent?.slice(0, 300) ?? null,
  });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: env.secureCookies,
    sameSite: 'lax',
    path: '/',
    expires: expiresAt,
  });
}

/** Returns the session's user id, or null. Extends sessions that are being used (sliding expiry). */
export async function readSession(): Promise<{ userId: number; sessionId: string } | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const id = sha256(token);
  const [row] = await db
    .select()
    .from(schema.sessions)
    .where(and(eq(schema.sessions.id, id), gt(schema.sessions.expiresAt, new Date())))
    .limit(1);
  if (!row) return null;
  if (row.expiresAt.getTime() - Date.now() < RENEW_WHEN_DAYS_LEFT * DAY) {
    await db
      .update(schema.sessions)
      .set({ expiresAt: new Date(Date.now() + SESSION_DAYS * DAY) })
      .where(eq(schema.sessions.id, id));
  }
  return { userId: row.userId, sessionId: id };
}

export async function destroySession() {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) await db.delete(schema.sessions).where(eq(schema.sessions.id, sha256(token)));
  store.delete(SESSION_COOKIE);
}

/** Cookie that carries the code-step ticket between the password and the code (FR-05). */
const CHALLENGE_COOKIE = env.secureCookies ? '__Host-oa_two_step' : 'oa_two_step';

export async function setChallengeCookie(token: string, expires: Date) {
  (await cookies()).set(CHALLENGE_COOKIE, token, { httpOnly: true, secure: env.secureCookies, sameSite: 'lax', path: '/', expires });
}
export async function readChallengeCookie() {
  return (await cookies()).get(CHALLENGE_COOKIE)?.value;
}
export async function clearChallengeCookie() {
  (await cookies()).delete(CHALLENGE_COOKIE);
}

export async function destroyAllSessions(userId: number) {
  await db.delete(schema.sessions).where(eq(schema.sessions.userId, userId));
}

export async function purgeExpiredSessions() {
  await db.delete(schema.sessions).where(lt(schema.sessions.expiresAt, new Date()));
}
