/**
 * Accounts and access (FR-01, FR-02, FR-03, NFR-11), run against a real PostgreSQL database.
 */
import { beforeEach, describe, expect, test } from 'vitest';
import { eq } from 'drizzle-orm';
import { db, schema } from '@/db';
import { outbox } from '@/lib/server/mailer';
import { getCurrentUser } from '@/lib/server/dal';
import * as actions from '@/app/(auth)/actions';
import { jar, RedirectError } from './helpers/setup';
import { resetDb } from './helpers/db';

const PASSWORD = 'correct horse battery';

function form(values: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(values)) fd.set(k, v);
  return fd;
}

/** Runs an action and returns either its state or the URL it redirected to. */
async function run<T>(fn: () => Promise<T>): Promise<{ state?: T; redirect?: string }> {
  try {
    return { state: await fn() };
  } catch (err) {
    if (err instanceof RedirectError) return { redirect: err.url };
    throw err;
  }
}

const tokenFrom = (path: string, i = outbox.length - 1) =>
  outbox[i]?.text.match(new RegExp(`${path}\\?token=([\\w-]+)`))?.[1] ?? '';

const register = (values: Partial<Record<'username' | 'email' | 'password', string>> = {}) =>
  run(() => actions.registerAction({}, form({ username: 'maya', email: 'maya@example.org', password: PASSWORD, ...values })));

const login = (loginName = 'maya', password = PASSWORD, next = '') =>
  run(() => actions.loginAction({}, form({ login: loginName, password, next })));

async function activeUser() {
  await register();
  await run(() => actions.verifyEmailAction({}, form({ token: tokenFrom('/verify-email') })));
}

beforeEach(async () => {
  await resetDb();
  outbox.length = 0;
  jar.clear();
  // React cache() does not apply outside a request, so getCurrentUser reads fresh every time
});

describe('registration and email verification (FR-01)', () => {
  test('creates an unverified user with an Argon2id hash and emails a link', async () => {
    const res = await register();
    expect(res.redirect).toBe('/check-email?email=maya%40example.org');
    const [user] = await db.select().from(schema.users);
    expect(user).toMatchObject({ username: 'maya', email: 'maya@example.org', status: 'unverified', role: 'user' });
    expect(user.passwordHash).toMatch(/^\$argon2id\$/);
    expect(outbox).toHaveLength(1);
    const token = tokenFrom('/verify-email');
    expect(token).toBeTruthy();
    const [stored] = await db.select().from(schema.userTokens);
    expect(stored.tokenHash).not.toBe(token); // only the hash is stored
  });

  test('returns field errors and keeps what was typed (except the password)', async () => {
    const res = await register({ username: 'x', email: 'nope', password: 'short' });
    expect(Object.keys(res.state!.errors!).sort()).toEqual(['email', 'password', 'username']);
    expect(res.state!.values).toEqual({ username: 'x', email: 'nope' });
  });

  test('usernames are unique ignoring case, and emails are unique', async () => {
    await register();
    expect((await register({ username: 'MAYA', email: 'other@example.org' })).state!.errors!.username).toMatch(/taken/);
    expect((await register({ username: 'other' })).state!.errors!.email).toMatch(/already exists/);
  });

  test('the confirmation link works once', async () => {
    await register();
    const token = tokenFrom('/verify-email');
    expect((await run(() => actions.verifyEmailAction({}, form({ token })))).redirect).toBe('/login?verified=1');
    expect((await run(() => actions.verifyEmailAction({}, form({ token })))).state!.error).toMatch(/invalid/);
    const [user] = await db.select().from(schema.users);
    expect(user.status).toBe('active');
  });

  test('an expired confirmation link is refused', async () => {
    await register();
    await db.update(schema.userTokens).set({ expiresAt: new Date(Date.now() - 1000) });
    const res = await run(() => actions.verifyEmailAction({}, form({ token: tokenFrom('/verify-email') })));
    expect(res.state!.error).toMatch(/expired/);
  });

  test('sending a new link makes the old one stop working', async () => {
    await register();
    const first = tokenFrom('/verify-email');
    await run(() => actions.resendVerificationAction({}, form({ email: 'maya@example.org' })));
    const second = tokenFrom('/verify-email');
    expect((await run(() => actions.verifyEmailAction({}, form({ token: first })))).state!.error).toBeDefined();
    expect((await run(() => actions.verifyEmailAction({}, form({ token: second })))).redirect).toBe('/login?verified=1');
  });
});

describe('log in and log out (FR-02, NFR-11)', () => {
  test('unverified users cannot log in', async () => {
    await register();
    const res = await login();
    expect(res.state).toMatchObject({ code: 'unverified' });
    expect(jar.size).toBe(0);
  });

  test('logs in with username or email and creates a hashed server-side session', async () => {
    await activeUser();
    const res = await login('MAYA@example.org', PASSWORD, '/account');
    expect(res.redirect).toBe('/account');
    const [cookieValue] = [...jar.values()];
    const [session] = await db.select().from(schema.sessions);
    expect(session.id).not.toBe(cookieValue); // only the hash is stored
    expect((await getCurrentUser())?.username).toBe('maya');
  });

  test('every log-in issues a new session token', async () => {
    await activeUser();
    await login();
    const first = [...jar.values()][0];
    await login();
    expect([...jar.values()][0]).not.toBe(first);
  });

  test('a wrong password and an unknown user get the same generic error', async () => {
    await activeUser();
    expect((await login('maya', 'wrong password!!')).state!.error).toBe('Incorrect username, email or password.');
    expect((await login('nobody', PASSWORD)).state!.error).toBe('Incorrect username, email or password.');
  });

  test('blocks log-in after 5 failed attempts', async () => {
    await activeUser();
    for (let i = 0; i < 5; i++) await login('maya', 'wrong password!!');
    expect((await login()).state!.error).toMatch(/Too many attempts/);
  });

  test('ignores external redirect targets after log-in', async () => {
    await activeUser();
    expect((await login('maya', PASSWORD, '//evil.example')).redirect).toBe('/');
  });

  test('log out ends the session on the server', async () => {
    await activeUser();
    await login();
    expect((await run(() => actions.logoutAction())).redirect).toBe('/');
    expect(await db.select().from(schema.sessions)).toHaveLength(0);
    expect(await getCurrentUser()).toBeNull();
  });

  test('suspended users lose access immediately', async () => {
    await activeUser();
    await login();
    await db.update(schema.users).set({ status: 'suspended' }).where(eq(schema.users.username, 'maya'));
    expect(await getCurrentUser()).toBeNull();
  });
});

describe('password reset (FR-02)', () => {
  test('the reset link changes the password once and signs out other sessions', async () => {
    await activeUser();
    await login();
    await run(() => actions.forgotPasswordAction({}, form({ email: 'maya@example.org' })));
    const token = tokenFrom('/reset-password');
    const newPassword = 'a brand new passphrase';

    expect((await run(() => actions.resetPasswordAction({}, form({ token, password: newPassword })))).redirect).toBe('/login?reset=1');
    expect(await db.select().from(schema.sessions)).toHaveLength(0);
    expect((await run(() => actions.resetPasswordAction({}, form({ token, password: newPassword })))).state!.error).toMatch(/invalid/);

    jar.clear();
    expect((await login('maya', PASSWORD)).state!.error).toBeDefined();
    expect((await login('maya', newPassword)).redirect).toBe('/');
  });

  test('rejects a short new password without using up the link', async () => {
    await activeUser();
    await run(() => actions.forgotPasswordAction({}, form({ email: 'maya@example.org' })));
    const token = tokenFrom('/reset-password');
    expect((await run(() => actions.resetPasswordAction({}, form({ token, password: 'short' })))).state!.errors!.password).toBeDefined();
    expect((await run(() => actions.resetPasswordAction({}, form({ token, password: 'long enough now' })))).redirect).toBe('/login?reset=1');
  });

  test('does not reveal whether an email is registered', async () => {
    const res = await run(() => actions.forgotPasswordAction({}, form({ email: 'nobody@example.org' })));
    expect(res.state!.ok).toBe(true);
    expect(outbox).toHaveLength(0);
  });
});

describe('audit log (NFR-15)', () => {
  test('records sign-ups and cannot be edited', async () => {
    await activeUser();
    const rows = await db.select().from(schema.auditLog);
    expect(rows.map((r) => r.action)).toEqual(['user.register', 'user.verify_email']);
    await expect(db.update(schema.auditLog).set({ action: 'tampered' })).rejects.toThrow();
  });
});

describe('account deletion keeps the audit trail', () => {
  test('deleting a user anonymises their audit entries instead of failing', async () => {
    await activeUser();
    await db.delete(schema.users).where(eq(schema.users.username, 'maya'));
    const rows = await db.select().from(schema.auditLog);
    expect(rows).toHaveLength(2);
    expect(rows.every((r) => r.actorId === null)).toBe(true);
    await expect(db.update(schema.auditLog).set({ action: 'tampered' })).rejects.toThrow();
  });
});
