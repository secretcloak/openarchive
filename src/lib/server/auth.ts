import 'server-only';
import argon2 from 'argon2';
import { and, eq, gt, isNull, sql } from 'drizzle-orm';
import { db, schema } from '@/db';
import type { User } from '@/db/schema';
import { env } from './env';
import { sendMail } from './mailer';
import { randomToken, sha256 } from './crypto';
import { destroyAllSessions } from './session';
import { emailSchema, fieldErrors, passwordSchema, registerSchema, type FieldErrors } from '../validation';

/**
 * Accounts and authentication (FR-01, FR-02, NFR-11). These functions do not touch cookies,
 * so they can be tested directly; the server actions add the session handling.
 */

const VERIFY_TTL_MS = 24 * 60 * 60 * 1000; // 24 h (FR-01)
const RESET_TTL_MS = 60 * 60 * 1000; // 1 h (FR-02)
// OWASP-recommended Argon2id settings
const ARGON_OPTIONS = { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;

export const hashPassword = (password: string) => argon2.hash(password, ARGON_OPTIONS);

export type PublicUser = Pick<User, 'id' | 'username' | 'email' | 'role' | 'status' | 'displayName' | 'avatarSha256'> & {
  /** An administrator who has not set up two-step login yet: treated as a member until they do (FR-05). */
  needsTwoStep?: boolean;
};

export class FormError extends Error {
  constructor(public errors: FieldErrors) {
    super('Validation failed');
  }
}

export const toPublicUser = (u: User): PublicUser => ({
  id: u.id, username: u.username, email: u.email, role: u.role, status: u.status, displayName: u.displayName, avatarSha256: u.avatarSha256,
});

const str = (v: unknown) => (typeof v === 'string' ? v : '');

async function createToken(userId: number, purpose: 'verify_email' | 'reset_password', ttlMs: number) {
  const token = randomToken();
  await db.insert(schema.userTokens).values({
    userId, purpose, tokenHash: sha256(token), expiresAt: new Date(Date.now() + ttlMs),
  });
  return token;
}

/** Marks a token used and returns its user id, or null if it is unknown, used or expired. */
async function consumeToken(token: string, purpose: 'verify_email' | 'reset_password') {
  if (!token) return null;
  const [row] = await db
    .update(schema.userTokens)
    .set({ usedAt: new Date() })
    .where(and(
      eq(schema.userTokens.tokenHash, sha256(token)),
      eq(schema.userTokens.purpose, purpose),
      isNull(schema.userTokens.usedAt),
      gt(schema.userTokens.expiresAt, new Date()),
    ))
    .returning({ userId: schema.userTokens.userId });
  return row?.userId ?? null;
}

export async function findUserByLogin(login: string) {
  const value = login.trim().toLowerCase();
  const [user] = await db
    .select()
    .from(schema.users)
    .where(sql`lower(${schema.users.username}) = ${value} OR lower(${schema.users.email}) = ${value}`)
    .limit(1);
  return user ?? null;
}

export async function findUserById(id: number) {
  const [user] = await db.select().from(schema.users).where(eq(schema.users.id, id)).limit(1);
  return user ?? null;
}

async function sendVerificationEmail(user: Pick<User, 'id' | 'username' | 'email'>) {
  // Only the newest link works
  await db.delete(schema.userTokens).where(and(
    eq(schema.userTokens.userId, user.id),
    eq(schema.userTokens.purpose, 'verify_email'),
    isNull(schema.userTokens.usedAt),
  ));
  const token = await createToken(user.id, 'verify_email', VERIFY_TTL_MS);
  await sendMail({
    to: user.email,
    subject: 'Confirm your OpenArchive account',
    text: [
      `Hi ${user.username},`,
      '',
      'Welcome to OpenArchive. Confirm your email address within 24 hours:',
      `${env.APP_URL}/verify-email?token=${token}`,
      '',
      'If you did not create an account, you can ignore this email.',
    ].join('\n'),
  });
}

export async function register(input: { username: unknown; email: unknown; password: unknown }) {
  const parsed = registerSchema.safeParse({ username: str(input.username), email: str(input.email), password: str(input.password) });
  if (!parsed.success) throw new FormError(fieldErrors(parsed.error));
  const { username, email, password } = parsed.data;

  const existing = await db
    .select({ username: schema.users.username, email: schema.users.email })
    .from(schema.users)
    .where(sql`lower(${schema.users.username}) = ${username.toLowerCase()} OR lower(${schema.users.email}) = ${email}`);
  if (existing.some((u) => u.email.toLowerCase() === email)) {
    throw new FormError({ email: 'An account with this email already exists. Try logging in instead.' });
  }
  if (existing.length) throw new FormError({ username: 'That username is taken. Try another.' });

  const passwordHash = await argon2.hash(password, ARGON_OPTIONS);
  let user: User;
  try {
    [user] = await db.insert(schema.users).values({
      username, email, passwordHash, status: env.EMAIL_VERIFICATION === 'off' ? 'active' : 'unverified',
    }).returning();
  } catch (err) {
    if ((err as { cause?: { code?: string } }).cause?.code === '23505') {
      throw new FormError({ username: 'That username or email is already registered.' });
    }
    throw err;
  }
  if (user.status === 'unverified') await sendVerificationEmail(user);
  return user;
}

export async function verifyEmail(token: unknown) {
  const userId = await consumeToken(str(token), 'verify_email');
  if (!userId) return null;
  const [user] = await db
    .update(schema.users)
    .set({ status: 'active', updatedAt: new Date() })
    .where(and(eq(schema.users.id, userId), eq(schema.users.status, 'unverified')))
    .returning();
  return user ?? (await findUserById(userId));
}

/** Always looks the same to the caller, so it does not reveal which emails are registered. */
export async function resendVerification(email: unknown) {
  const parsed = emailSchema.safeParse(str(email));
  if (!parsed.success) return;
  const [user] = await db.select().from(schema.users)
    .where(and(sql`lower(${schema.users.email}) = ${parsed.data}`, eq(schema.users.status, 'unverified'))).limit(1);
  if (user) await sendVerificationEmail(user);
}

let dummyHash: Promise<string> | null = null;

export type AuthResult = { ok: true; user: User } | { ok: false; error: string; code?: 'unverified' | 'suspended' };

/** Checks a username-or-email and password, with a generic error message (NFR-11). */
export async function authenticate(login: unknown, password: unknown): Promise<AuthResult> {
  const user = str(login).trim() ? await findUserByLogin(str(login)) : null;
  // Verify against a dummy hash for unknown users, so timing does not reveal which accounts exist
  dummyHash ??= argon2.hash('not-a-real-password', ARGON_OPTIONS);
  const hash = user ? user.passwordHash : await dummyHash;
  const valid = await argon2.verify(hash, str(password)).catch(() => false);
  if (!user || !valid) return { ok: false, error: 'Incorrect username, email or password.' };
  if (user.status === 'unverified') return { ok: false, error: 'Please confirm your email address first. Check your inbox for the link.', code: 'unverified' };
  if (user.status === 'suspended') return { ok: false, error: 'This account is suspended. Contact us if you think this is a mistake.', code: 'suspended' };
  return { ok: true, user };
}

export async function requestPasswordReset(email: unknown) {
  const parsed = emailSchema.safeParse(str(email));
  if (!parsed.success) return;
  const [user] = await db.select().from(schema.users).where(sql`lower(${schema.users.email}) = ${parsed.data}`).limit(1);
  if (!user) return;
  const token = await createToken(user.id, 'reset_password', RESET_TTL_MS);
  await sendMail({
    to: user.email,
    subject: 'Reset your OpenArchive password',
    text: [
      `Hi ${user.username},`,
      '',
      'Use this link within 1 hour to choose a new password:',
      `${env.APP_URL}/reset-password?token=${token}`,
      '',
      'If you did not ask for this, ignore this email. Your password stays the same.',
    ].join('\n'),
  });
}

/** Sets a new password from a reset link and signs the user out everywhere. */
export async function resetPassword(token: unknown, password: unknown) {
  const parsed = passwordSchema.safeParse(str(password));
  if (!parsed.success) throw new FormError({ password: parsed.error.issues[0].message });
  const userId = await consumeToken(str(token), 'reset_password');
  if (!userId) return false;
  const passwordHash = await argon2.hash(parsed.data, ARGON_OPTIONS);
  await db.update(schema.users).set({ passwordHash, updatedAt: new Date() }).where(eq(schema.users.id, userId));
  await destroyAllSessions(userId);
  return true;
}
