import 'server-only';
import argon2 from 'argon2';
import { and, eq, gt, isNull, ne } from 'drizzle-orm';
import QRCode from 'qrcode';
import { db, schema } from '@/db';
import {
  hashRecoveryCode, newRecoveryCodes, newTotpSecret, normalizeRecoveryCode, otpauthUri, seal, unseal, verifyTotp,
} from '@/lib/totp';
import { audit } from './audit';
import type { PublicUser } from './auth';
import { randomToken, sha256 } from './crypto';
import { appSecret, env } from './env';
import { sendMail } from './mailer';

/**
 * Two-step login (FR-05): after the password, a 6-digit code from an authenticator app, or one
 * of ten single-use recovery codes. Required for administrators: until an administrator turns
 * it on, the Data Access Layer treats them as a member (see dal.ts). Members may turn it on too.
 */

const { users, userTokens, sessions } = schema;
export const RECOVERY_CODE_COUNT = 10;
const CHALLENGE_TTL_MS = 10 * 60 * 1000;
const ISSUER = 'OpenArchive';

export class TwoStepError extends Error {
  constructor(message: string, public field?: string, public status = 422) {
    super(message);
  }
}

async function load(userId: number) {
  const [u] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!u) throw new TwoStepError('This account no longer exists.', undefined, 404);
  return u;
}

export async function twoStepStatus(userId: number) {
  const u = await load(userId);
  return { enabled: !!u.totpEnabledAt, enabledAt: u.totpEnabledAt, recoveryCodesLeft: u.recoveryCodes.length, required: u.role === 'admin' };
}

/**
 * Starts setting up: makes a new secret (replacing any unfinished one) and returns what the
 * person needs to add it to their app. Nothing changes for logging in until confirmSetup().
 */
export async function startSetup(user: PublicUser) {
  const u = await load(user.id);
  if (u.totpEnabledAt) throw new TwoStepError('Two-step login is already on.', undefined, 409);
  const secret = newTotpSecret();
  await db.update(users).set({ totpSecret: seal(secret, appSecret()), updatedAt: new Date() }).where(eq(users.id, u.id));
  return setupDetails(u.username, secret);
}

/** The QR code and typed key for an unfinished set-up (to show the page again after a reload). */
export async function pendingSetup(user: PublicUser) {
  const u = await load(user.id);
  if (u.totpEnabledAt || !u.totpSecret) return null;
  return setupDetails(u.username, unseal(u.totpSecret, appSecret()));
}

async function setupDetails(username: string, secret: string) {
  const host = new URL(env.APP_URL).host;
  const uri = otpauthUri(secret, `${username}@${host}`, ISSUER);
  const qrSvg = await QRCode.toString(uri, { type: 'svg', errorCorrectionLevel: 'M', margin: 1, color: { dark: '#18202f', light: '#ffffff' } });
  return { secret, uri, qrSvg, groupedSecret: secret.match(/.{1,4}/g)!.join(' ') };
}

/**
 * Finishes set-up with a code from the app. Turns two-step login on, returns ten recovery codes
 * (shown once, stored only as hashes), logs out every other session and emails the person.
 */
export async function confirmSetup(user: PublicUser, code: string, keepSessionId?: string) {
  const u = await load(user.id);
  if (u.totpEnabledAt) throw new TwoStepError('Two-step login is already on.', undefined, 409);
  if (!u.totpSecret) throw new TwoStepError('Start again: the set-up has expired.', 'code');
  const step = verifyTotp(unseal(u.totpSecret, appSecret()), code);
  if (step === null) throw new TwoStepError('That code is not right. Check the time on your phone and use the newest code.', 'code');
  const codes = newRecoveryCodes(RECOVERY_CODE_COUNT);
  await db.transaction(async (tx) => {
    await tx.update(users).set({
      totpEnabledAt: new Date(), totpLastStep: step, recoveryCodes: codes.map(hashRecoveryCode), updatedAt: new Date(),
    }).where(eq(users.id, u.id));
    await tx.delete(sessions).where(keepSessionId ? and(eq(sessions.userId, u.id), ne(sessions.id, keepSessionId)) : eq(sessions.userId, u.id));
  });
  await audit('two_step.enable', { actorId: u.id, target: `user:${u.id}` });
  await sendMail({
    to: u.email,
    subject: 'Two-step login is on for your OpenArchive account',
    text: `Hello ${u.username},\n\nTwo-step login is now on. When you log in, we will ask for a code from your authenticator app after your password.\n\nKeep your recovery codes somewhere safe. Each one works once if you lose your phone.\n\nIf you did not do this, reset your password at once: ${env.APP_URL}/forgot-password\n\nOpenArchive`,
  });
  return codes;
}

type CheckResult = { ok: true; method: 'app' | 'recovery'; recoveryCodesLeft: number } | { ok: false };

/** Checks an app code or a recovery code for a user who has two-step login on. Uses it up if right. */
export async function checkCode(userId: number, input: string): Promise<CheckResult> {
  const u = await load(userId);
  if (!u.totpEnabledAt || !u.totpSecret) return { ok: false };
  const digits = input.replace(/\s/g, '');
  if (/^\d{6}$/.test(digits)) {
    const step = verifyTotp(unseal(u.totpSecret, appSecret()), digits, { lastStep: u.totpLastStep });
    if (step === null) return { ok: false };
    // Only one log-in can claim a step, even if two arrive at the same moment
    const [row] = await db.update(users).set({ totpLastStep: step })
      .where(and(eq(users.id, u.id), u.totpLastStep === null ? isNull(users.totpLastStep) : eq(users.totpLastStep, u.totpLastStep)))
      .returning({ id: users.id });
    return row ? { ok: true, method: 'app', recoveryCodesLeft: u.recoveryCodes.length } : { ok: false };
  }
  if (normalizeRecoveryCode(input).length !== 12) return { ok: false };
  const hash = hashRecoveryCode(input);
  if (!u.recoveryCodes.includes(hash)) return { ok: false };
  const left = u.recoveryCodes.filter((h) => h !== hash);
  const [row] = await db.update(users).set({ recoveryCodes: left })
    .where(and(eq(users.id, u.id), eq(users.recoveryCodes, u.recoveryCodes))).returning({ id: users.id });
  if (!row) return { ok: false };
  await audit('two_step.recovery_code_used', { actorId: u.id, target: `user:${u.id}`, details: { left: left.length } });
  await sendMail({
    to: u.email,
    subject: 'A recovery code was used to log in to OpenArchive',
    text: `Hello ${u.username},\n\nSomeone logged in to your account with one of your recovery codes. You have ${left.length} left.\n\nIf this was you, consider setting up your authenticator app again and making new codes under Account › Security. If it was not you, reset your password at once: ${env.APP_URL}/forgot-password\n\nOpenArchive`,
  });
  return { ok: true, method: 'recovery', recoveryCodesLeft: left.length };
}

/** Makes ten new recovery codes (the old ones stop working). Needs a current app code. */
export async function regenerateRecoveryCodes(user: PublicUser, code: string) {
  const u = await load(user.id);
  if (!u.totpEnabledAt || !u.totpSecret) throw new TwoStepError('Two-step login is not on.', undefined, 409);
  const step = verifyTotp(unseal(u.totpSecret, appSecret()), code, { lastStep: u.totpLastStep });
  if (step === null) throw new TwoStepError('That code is not right.', 'code');
  const codes = newRecoveryCodes(RECOVERY_CODE_COUNT);
  await db.update(users).set({ recoveryCodes: codes.map(hashRecoveryCode), totpLastStep: step, updatedAt: new Date() }).where(eq(users.id, u.id));
  await audit('two_step.recovery_codes_renewed', { actorId: u.id, target: `user:${u.id}` });
  return codes;
}

/** Members can turn two-step login off with their password and a code; administrators cannot. */
export async function disableTwoStep(user: PublicUser, password: string, code: string) {
  const u = await load(user.id);
  if (u.role === 'admin') throw new TwoStepError('Administrators must keep two-step login on.', undefined, 403);
  if (!u.totpEnabledAt) throw new TwoStepError('Two-step login is not on.', undefined, 409);
  if (!(await argon2.verify(u.passwordHash, password).catch(() => false))) throw new TwoStepError('That password is not right.', 'password');
  if (!(await checkCode(u.id, code)).ok) throw new TwoStepError('That code is not right.', 'code');
  await db.update(users).set({ totpSecret: null, totpEnabledAt: null, totpLastStep: null, recoveryCodes: [], updatedAt: new Date() }).where(eq(users.id, u.id));
  await audit('two_step.disable', { actorId: u.id, target: `user:${u.id}` });
  await sendMail({
    to: u.email,
    subject: 'Two-step login is off for your OpenArchive account',
    text: `Hello ${u.username},\n\nTwo-step login has been turned off. From now on, your password alone logs you in.\n\nIf you did not do this, reset your password at once: ${env.APP_URL}/forgot-password\n\nOpenArchive`,
  });
}

/**
 * For an administrator helping someone who lost their phone and their recovery codes: removes
 * two-step login and ends their sessions. An administrator must set it up again before their
 * administrator tools work again.
 */
export async function resetTwoStep(targetId: number, admin: PublicUser | null, reason: string) {
  const u = await load(targetId);
  if (admin && admin.id === u.id) throw new TwoStepError('You cannot reset your own two-step login here.', undefined, 403);
  if (!u.totpEnabledAt && !u.totpSecret) throw new TwoStepError('This account does not use two-step login.', undefined, 409);
  await db.transaction(async (tx) => {
    await tx.update(users).set({ totpSecret: null, totpEnabledAt: null, totpLastStep: null, recoveryCodes: [], updatedAt: new Date() }).where(eq(users.id, u.id));
    await tx.delete(sessions).where(eq(sessions.userId, u.id));
  });
  await audit('two_step.reset', { actorId: admin?.id ?? null, target: `user:${u.id}`, details: { reason, by: admin ? 'admin' : 'command line' } });
  await sendMail({
    to: u.email,
    subject: 'Your OpenArchive two-step login was reset',
    text: `Hello ${u.username},\n\nAn administrator removed two-step login from your account${reason ? ` (${reason})` : ''}. You have been logged out.\n\n${u.role === 'admin' ? 'Log in and set it up again under Account › Security before using the administrator tools.' : 'You can set it up again under Account › Security.'}\n\nIf you did not ask for this, reply to this email.\n\nOpenArchive`,
  });
}

// ---------- The code step of logging in ----------

/** After a correct password: a short-lived, single-use ticket for the code step. */
export async function createLoginChallenge(userId: number) {
  const token = randomToken();
  await db.delete(userTokens).where(and(eq(userTokens.userId, userId), eq(userTokens.purpose, 'two_step_login')));
  await db.insert(userTokens).values({ userId, purpose: 'two_step_login', tokenHash: sha256(token), expiresAt: new Date(Date.now() + CHALLENGE_TTL_MS) });
  return { token, expiresAt: new Date(Date.now() + CHALLENGE_TTL_MS) };
}

/** The user waiting at the code step, or null if the ticket is unknown, used or expired. */
export async function challengeUser(token: string | undefined) {
  if (!token) return null;
  const [row] = await db.select({ userId: userTokens.userId, id: userTokens.id }).from(userTokens)
    .where(and(eq(userTokens.tokenHash, sha256(token)), eq(userTokens.purpose, 'two_step_login'), isNull(userTokens.usedAt), gt(userTokens.expiresAt, new Date())))
    .limit(1);
  return row ?? null;
}

/** Marks the ticket used; false if another request already used it. */
export async function consumeChallenge(id: number) {
  const [row] = await db.update(userTokens).set({ usedAt: new Date() }).where(and(eq(userTokens.id, id), isNull(userTokens.usedAt))).returning({ id: userTokens.id });
  return !!row;
}
