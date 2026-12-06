'use server';

/**
 * Server actions for the account forms. Next.js checks that each action call comes from this
 * site (Origin header), and the session cookie is SameSite=Lax, which together block CSRF.
 * The forms work without JavaScript too (NFR-06).
 */
import { redirect } from 'next/navigation';
import * as auth from '@/lib/server/auth';
import { createSession, destroySession } from '@/lib/server/session';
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
  try {
    const user = await auth.register({ ...values, password: get(fd, 'password') });
    await audit('user.register', { actorId: user.id });
  } catch (err) {
    if (err instanceof auth.FormError) return { errors: err.errors, values };
    throw err;
  }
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
  await createSession(result.user.id, await userAgent()); // fresh session ID at log-in (NFR-11)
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
