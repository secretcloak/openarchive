'use server';

/**
 * Server actions for the account forms. Next.js checks that each action call comes from this
 * site (Origin header), and the session cookie is SameSite=Lax, which together block CSRF.
 * The forms work without JavaScript too (NFR-06).
 */
import { redirect } from 'next/navigation';
import * as auth from '@/lib/server/auth';
import { clearChallengeCookie, createSession, destroySession, readChallengeCookie, setChallengeCookie } from '@/lib/server/session';
import { challengeUser, checkCode, consumeChallenge, createLoginChallenge } from '@/lib/server/two-step';
import * as limiter from '@/lib/server/rate-limit';
import { clientIp, userAgent } from '@/lib/server/request';
import { audit } from '@/lib/server/audit';
import { safeNext } from '@/lib/access';
import type { FieldErrors } from '@/lib/validation';

export type FormState = {
  ok?: boolean;
  error?: string;
  code?: string;
  errors?: FieldErrors;
  values?: Record<string, string>;
  message?: string;
};

const get = (fd: FormData, key: string) => {
  const v = fd.get(key);
  return typeof v === 'string' ? v : '';
};

const LOGIN_LIMIT = 5; // failed attempts per 15 minutes (NFR-11)
const LOGIN_WINDOW = 15 * 60 * 1000;
const MAIL_LIMIT = 10; // emails per hour per IP
const MAIL_WINDOW = 60 * 60 * 1000;

async function mailAllowed() {
  return (await limiter.hit(`mail:${await clientIp()}`, MAIL_LIMIT, MAIL_WINDOW)).allowed;
}

export async function registerAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const values = { username: get(fd, 'username'), email: get(fd, 'email') };
  if (!(await mailAllowed())) return { error: 'Too many requests from your network. Please try again in an hour.', values };
  let active = false;
  try {
    const user = await auth.register({ ...values, password: get(fd, 'password') });
    active = user.status === 'active';
    await audit('user.register', { actorId: user.id });
  } catch (err) {
    if (err instanceof auth.FormError) return { errors: err.errors, values };
    throw err;
  }
  if (active) redirect('/login?created=1');
  redirect(`/check-email?email=${encodeURIComponent(values.email.trim().toLowerCase())}`);
}

export async function loginAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const login = get(fd, 'login');
  const next = safeNext(get(fd, 'next'));
  const key = `login:${await clientIp()}:${login.trim().toLowerCase()}`;

  if (await limiter.isLimited(key, LOGIN_LIMIT)) {
    return { error: 'Too many attempts. Please wait 15 minutes and try again.', values: { login } };
  }
  const result = await auth.authenticate(login, get(fd, 'password'));
  if (!result.ok) {
    if (!result.code) await limiter.hit(key, LOGIN_LIMIT, LOGIN_WINDOW);
    return { error: result.error, code: result.code, values: { login } };
  }
  await limiter.reset(key);
  if (result.user.totpEnabledAt) {
    // Two-step login (FR-05): no session yet, only a ticket for the code step
    const { token, expiresAt } = await createLoginChallenge(result.user.id);
    await setChallengeCookie(token, expiresAt);
    redirect(`/login/two-step?next=${encodeURIComponent(next)}`);
  }
  await createSession(result.user.id, await userAgent()); // fresh session ID at log-in (NFR-11)
  redirect(next);
}

const CODE_LIMIT = 5; // wrong codes per 15 minutes per account
const CODE_WINDOW = 15 * 60 * 1000;

/** The code step of a two-step log-in (FR-05): an app code or a recovery code. */
export async function twoStepAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const next = safeNext(get(fd, 'next'));
  const ticket = await challengeUser(await readChallengeCookie());
  if (!ticket) return { error: 'Your log-in has expired. Please enter your password again.', code: 'expired' };
  const key = `two-step:${ticket.userId}`;
  if (await limiter.isLimited(key, CODE_LIMIT)) {
    return { error: 'Too many wrong codes. Please wait 15 minutes and try again.' };
  }
  const result = await checkCode(ticket.userId, get(fd, 'code'));
  if (!result.ok) {
    await limiter.hit(key, CODE_LIMIT, CODE_WINDOW);
    return { errors: { code: 'That code is not right. Use the newest code from your app, or one of your recovery codes.' } };
  }
  if (!(await consumeChallenge(ticket.id))) return { error: 'Your log-in has expired. Please enter your password again.', code: 'expired' };
  await limiter.reset(key);
  await clearChallengeCookie();
  await createSession(ticket.userId, await userAgent());
  await audit('user.login_two_step', { actorId: ticket.userId, details: { method: result.method } });
  if (result.method === 'recovery') redirect(`/account/security?recovery=${result.recoveryCodesLeft}`);
  redirect(next);
}

export async function logoutAction() {
  await destroySession();
  redirect('/');
}

export async function resendVerificationAction(_prev: FormState, fd: FormData): Promise<FormState> {
  if (!(await mailAllowed())) return { error: 'Too many requests. Please try again in an hour.' };
  await auth.resendVerification(get(fd, 'email'));
  return { ok: true, message: 'If that account is waiting for confirmation, we sent a new link. Check your inbox and spam folder.' };
}

export async function forgotPasswordAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const email = get(fd, 'email');
  if (!(await mailAllowed())) return { error: 'Too many requests. Please try again in an hour.', values: { email } };
  await auth.requestPasswordReset(email);
  return { ok: true, message: 'If an account uses that address, we sent a link to reset the password. It is valid for 1 hour.' };
}

export async function resetPasswordAction(_prev: FormState, fd: FormData): Promise<FormState> {
  try {
    const ok = await auth.resetPassword(get(fd, 'token'), get(fd, 'password'));
    if (!ok) return { error: 'This reset link is invalid, already used or expired. Request a new one.', code: 'invalid' };
  } catch (err) {
    if (err instanceof auth.FormError) return { errors: err.errors };
    throw err;
  }
  redirect('/login?reset=1');
}

export async function verifyEmailAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await auth.verifyEmail(get(fd, 'token'));
  if (!user) return { error: 'This confirmation link is invalid, already used or expired.' };
  await audit('user.verify_email', { actorId: user.id });
  redirect('/login?verified=1');
}
