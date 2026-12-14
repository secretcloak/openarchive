import 'server-only';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { and, asc, eq, gte, ilike, sql } from 'drizzle-orm';
import { db, schema } from '@/db';
import type { StudySession, StudyTask } from '@/db/schema';
import {
  STUDY_ARCHIVE_URL, STUDY_BROKEN_LINK, STUDY_COLLECTION, STUDY_COOKIE, STUDY_TASK_COUNT, deviceLabel, looksLikeApa,
} from '@/lib/study';
import { parsePrefs, READING_COOKIE } from '@/lib/reading';
import { susScore } from '@/lib/sus';
import { audit } from './audit';
import { hashPassword } from './auth';
import { randomToken, sha256 } from './crypto';
import { env } from './env';

const { studySessions, studyTasks, users, collections, collectionItems, captures } = schema;

/** Invite links stop working after this long if nobody used them. */
const INVITE_DAYS = 14;
const DAY = 24 * 60 * 60 * 1000;

export class StudyError extends Error {}

// ── Administrators ────────────────────────────────────────────────────────────

/** Creates a single-use invite link for the next participant (P1, P2, …). The token is shown once. */
export async function createInvite(adminId: number) {
  const token = randomToken();
  // Numbers are never reused, even after a participant's results are deleted
  const [{ n }] = await db.select({ n: sql<number>`coalesce(max(substring(${studySessions.label} from 2)::int), 0)` }).from(studySessions);
  const [row] = await db.insert(studySessions).values({ label: `P${n + 1}`, inviteHash: sha256(token) }).returning();
  await audit('study.invite', { actorId: adminId, target: row.label });
  return { label: row.label, url: `${env.APP_URL.replace(/\/+$/, '')}/usability-test?invite=${token}` };
}

export type StudyRow = StudySession & { tasks: StudyTask[]; susScore: number | null };

/** Every participant with their task results and SUS score, in invite order. */
export async function listStudyResults(): Promise<StudyRow[]> {
  const sessions = await db.select().from(studySessions).orderBy(asc(studySessions.id));
  const tasks = await db.select().from(studyTasks).orderBy(asc(studyTasks.task));
  return sessions.map((s) => ({
    ...s,
    tasks: tasks.filter((t) => t.sessionId === s.id),
    susScore: s.sus?.length === 10 ? susScore(s.sus) : null,
  }));
}

/** Deletes one participant's results (and their test account if it is still there). */
export async function deleteStudySession(id: number, adminId: number) {
  const [row] = await db.delete(studySessions).where(eq(studySessions.id, id)).returning();
  if (!row) return;
  if (row.testUserId) await db.delete(users).where(eq(users.id, row.testUserId));
  await audit('study.delete', { actorId: adminId, target: row.label });
}

/** The answers of everyone who finished, in the format of docs/usability/sus-results.csv. */
export function susCsv(rows: StudyRow[]) {
  const lines = ['participant,q1,q2,q3,q4,q5,q6,q7,q8,q9,q10'];
  for (const r of rows) if (r.sus?.length === 10) lines.push([r.label, ...r.sus].join(','));
  return `${lines.join('\n')}\n`;
}

// ── Participants ──────────────────────────────────────────────────────────────

async function findInvite(invite: string) {
  const [row] = await db.select().from(studySessions).where(eq(studySessions.inviteHash, sha256(invite)));
  if (!row || row.status !== 'invited' || Date.now() - row.createdAt.getTime() > INVITE_DAYS * DAY) return null;
  return row;
}

/** Whether an invite link can still be used, for the welcome page. */
export async function inviteIsValid(invite: unknown) {
  return typeof invite === 'string' && invite.length > 20 && !!(await findInvite(invite));
}

const readablePassword = () => `${randomToken(9).replace(/[-_]/g, 'x')}`;

/**
 * Starts the test: makes a throwaway account for task 6, marks the invite used and gives the
 * browser its own cookie, so the task bar can follow the participant from page to page.
 */
export async function startStudy(invite: unknown, ua: string | null) {
  const row = typeof invite === 'string' ? await findInvite(invite) : null;
  if (!row) throw new StudyError('This invite link has already been used or has expired. Ask for a new one.');
  const suffix = randomToken(4).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5).padEnd(5, '0');
  const username = `test_${row.label.toLowerCase()}_${suffix}`;
  const password = readablePassword();
  const [user] = await db
    .insert(users)
    .values({ username, email: `${username}@study.invalid`, passwordHash: await hashPassword(password), status: 'active', displayName: `Test account ${row.label}` })
    .returning({ id: users.id });
  const token = randomToken();
  const now = new Date();
  const [started] = await db
    .update(studySessions)
    .set({
      status: 'active', tokenHash: sha256(token), device: deviceLabel(ua), startedAt: now, taskStartedAt: now, currentTask: 1,
      testUserId: user.id, testUsername: username, testPassword: password,
    })
    .where(and(eq(studySessions.id, row.id), eq(studySessions.status, 'invited')))
    .returning();
  if (!started) {
    await db.delete(users).where(eq(users.id, user.id));
    throw new StudyError('This invite link has already been used. Ask for a new one.');
  }
  (await cookies()).set(STUDY_COOKIE, token, { httpOnly: true, secure: env.secureCookies, sameSite: 'lax', path: '/', maxAge: 60 * 60 * 6 });
}

/** The participant's running test, or null. Looked up once per request. */
export const currentStudy = cache(async (): Promise<StudySession | null> => {
  const token = (await cookies()).get(STUDY_COOKIE)?.value;
  if (!token) return null;
  const [row] = await db.select().from(studySessions).where(eq(studySessions.tokenHash, sha256(token)));
  return row?.status === 'active' ? row : null;
});

async function requireStudy() {
  const s = await currentStudy();
  if (!s) throw new StudyError('The test has ended or was not started on this browser.');
  return s;
}

/** What the site can check on its own when a task is reported done. null means it can't tell. */
async function confirm(s: StudySession, task: number, answer: string | null): Promise<boolean | null> {
  const since = s.taskStartedAt ?? s.startedAt ?? new Date(0);
  switch (task) {
    case 2:
      return looksLikeApa(answer ?? '', env.APP_URL);
    case 3: {
      const [hit] = await db.select({ id: captures.id }).from(captures)
        .where(and(ilike(captures.url, `${STUDY_ARCHIVE_URL.replace(/\/$/, '')}%`), gte(captures.createdAt, since))).limit(1);
      // A recent copy may be reused instead of a new capture, so "not found" proves nothing
      return hit ? true : null;
    }
    case 4:
      return answer === STUDY_BROKEN_LINK;
    case 5: {
      const prefs = parsePrefs((await cookies()).get(READING_COOKIE)?.value);
      return prefs.theme === 'dark' && prefs.text !== 'normal';
    }
    case 6: {
      if (!s.testUserId) return null;
      const [hit] = await db.select({ id: collections.id }).from(collections)
        .innerJoin(collectionItems, eq(collectionItems.collectionId, collections.id))
        .where(and(eq(collections.ownerId, s.testUserId), sql`lower(trim(${collections.title})) = ${STUDY_COLLECTION.toLowerCase()}`))
        .limit(1);
      return !!hit;
    }
    default:
      return null;
  }
}

/** The participant says they finished the current task, or gave up. Then they rate it. */
export async function endTask(outcome: 'done' | 'gave_up', rawAnswer: unknown) {
  const s = await requireStudy();
  if (!s.taskStartedAt) return; // already waiting for the rating (a double click)
  const answer = typeof rawAnswer === 'string' && rawAnswer.trim() ? rawAnswer.trim().slice(0, 1000) : null;
  const seconds = Math.max(0, Math.round((Date.now() - s.taskStartedAt.getTime()) / 1000));
  const confirmed = await confirm(s, s.currentTask, answer);
  await db.insert(studyTasks).values({ sessionId: s.id, task: s.currentTask, outcome, seconds, answer, confirmed })
    .onConflictDoNothing();
  await db.update(studySessions).set({ taskStartedAt: null }).where(eq(studySessions.id, s.id));
}

/** Saves how easy the task was (1–5) and shows the next task, or the questionnaire after the last. */
export async function rateTask(rawEase: unknown) {
  const s = await requireStudy();
  const ease = Number(rawEase);
  if (!Number.isInteger(ease) || ease < 1 || ease > 5) throw new StudyError('Choose a number from 1 to 5.');
  await db.update(studyTasks).set({ ease }).where(and(eq(studyTasks.sessionId, s.id), eq(studyTasks.task, s.currentTask)));
  const next = s.currentTask + 1;
  await db.update(studySessions)
    .set({ currentTask: next, taskStartedAt: next <= STUDY_TASK_COUNT ? new Date() : null })
    .where(eq(studySessions.id, s.id));
  return next > STUDY_TASK_COUNT;
}

/** Saves the SUS answers and comments, ends the test and deletes the test account. */
export async function finishStudy(form: FormData) {
  const s = await requireStudy();
  if (s.currentTask <= STUDY_TASK_COUNT) throw new StudyError('Please finish the tasks first.');
  const sus = Array.from({ length: 10 }, (_, i) => Number(form.get(`q${i + 1}`)));
  const missing = sus.map((a, i) => (Number.isInteger(a) && a >= 1 && a <= 5 ? 0 : i + 1)).filter(Boolean);
  if (missing.length) throw new StudyError(`Please answer statement${missing.length > 1 ? 's' : ''} ${missing.join(', ')}.`);
  const text = (k: string) => {
    const v = form.get(k);
    return typeof v === 'string' && v.trim() ? v.trim().slice(0, 2000) : null;
  };
  await endStudy(s, { sus, liked: text('liked'), confusing: text('confusing') });
}

/** Leaves the test early. What was done so far is kept, without a SUS score. */
export async function leaveStudy() {
  const s = await currentStudy();
  if (s) await endStudy(s, {});
  else (await cookies()).delete(STUDY_COOKIE);
}

async function endStudy(s: StudySession, values: Partial<StudySession>) {
  await db.update(studySessions)
    .set({ ...values, status: 'finished', finishedAt: new Date(), taskStartedAt: null, tokenHash: null, testUserId: null, testPassword: null })
    .where(eq(studySessions.id, s.id));
  // The test account and everything it saved go; its log-in session goes with it
  if (s.testUserId) await db.delete(users).where(eq(users.id, s.testUserId));
  (await cookies()).delete(STUDY_COOKIE);
}
