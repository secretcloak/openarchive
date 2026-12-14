/** FR-05: two-step login with an authenticator app, required for administrators. */
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { db, schema } from '@/db';
import {
  base32Decode, base32Encode, hashRecoveryCode, newRecoveryCodes, otpauthUri, seal, stepAt, totpCode, unseal, verifyTotp,
} from '@/lib/totp';
import { hashPassword, toPublicUser } from '@/lib/server/auth';
import { getCurrentUser } from '@/lib/server/dal';
import { outbox } from '@/lib/server/mailer';
import { readSession, createSession } from '@/lib/server/session';
import * as twoStep from '@/lib/server/two-step';
import { loginAction, twoStepAction } from '@/app/(auth)/actions';
import { accessFor } from '@/lib/access';
import { jar, RedirectError } from './helpers/setup';
import { resetDb } from './helpers/db';

const PASSWORD = 'correct horse battery';
let hash = '';

async function makeUser(username: string, role: 'user' | 'admin' = 'user') {
  hash ||= await hashPassword(PASSWORD);
  const [u] = await db.insert(schema.users).values({ username, email: `${username}@example.org`, passwordHash: hash, role, status: 'active' }).returning();
  return toPublicUser(u);
}
const reload = async (id: number) => (await db.select().from(schema.users).where(eq(schema.users.id, id)))[0];

/** Sets up two-step login the way the Security page does and returns the secret and recovery codes. */
async function enroll(user: Awaited<ReturnType<typeof makeUser>>) {
  const { secret } = await twoStep.startSetup(user);
  const codes = await twoStep.confirmSetup(user, totpCode(secret), (await readSession())?.sessionId);
  await db.update(schema.users).set({ totpLastStep: null }).where(eq(schema.users.id, user.id));
  return { secret, codes };
}

const form = (values: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(values)) fd.set(k, v);
  return fd;
};
async function run(fn: () => Promise<unknown>) {
  try {
    return { state: await fn() as Record<string, unknown> };
  } catch (err) {
    if (err instanceof RedirectError) return { redirect: err.url };
    throw err;
  }
}

beforeEach(async () => {
  await resetDb();
  jar.clear();
  outbox.length = 0;
});

describe('TOTP codes (RFC 6238)', () => {
  test('matches the RFC test vectors for SHA-1', () => {
    // RFC 6238 appendix B, secret "12345678901234567890", 8 digits there; the last 6 digits match here
    const secret = base32Encode(Buffer.from('12345678901234567890'));
    expect(totpCode(secret, Math.floor(59 / 30))).toBe('287082');
    expect(totpCode(secret, Math.floor(1111111109 / 30))).toBe('081804');
    expect(totpCode(secret, Math.floor(1234567890 / 30))).toBe('005924');
    expect(totpCode(secret, Math.floor(2000000000 / 30))).toBe('279037');
  });

  test('base32 round-trips and tolerates spaces and lower case', () => {
    const bytes = Buffer.from('any bytes ÿ\u0000');
    const text = base32Encode(bytes);
    expect(base32Decode(text.toLowerCase().replace(/(.{4})/g, '$1 '))).toEqual(bytes);
  });

  test('accepts one step of clock drift, never a replay', () => {
    const secret = base32Encode(Buffer.alloc(20, 7));
    const now = Date.now();
    const step = stepAt(now);
    expect(verifyTotp(secret, totpCode(secret, step), { now })).toBe(step);
    expect(verifyTotp(secret, totpCode(secret, step - 1), { now })).toBe(step - 1);
    expect(verifyTotp(secret, totpCode(secret, step + 1), { now })).toBe(step + 1);
    expect(verifyTotp(secret, totpCode(secret, step - 2), { now })).toBeNull();
    expect(verifyTotp(secret, totpCode(secret, step), { now, lastStep: step })).toBeNull();
    expect(verifyTotp(secret, 'abcdef', { now })).toBeNull();
  });

  test('secrets are sealed with the app secret and cannot be read or changed without it', () => {
    const box = seal('JBSWY3DPEHPK3PXP', 'k'.repeat(40));
    expect(box).not.toContain('JBSWY3DPEHPK3PXP');
    expect(unseal(box, 'k'.repeat(40))).toBe('JBSWY3DPEHPK3PXP');
    expect(() => unseal(box, 'x'.repeat(40))).toThrow();
    const parts = box.split('.');
    // Change the first character: the last one of a base64url string can hold unused bits,
    // so changing it does not always change the bytes (this made the test fail about 1 run in 64)
    parts[3] = (parts[3][0] === 'A' ? 'B' : 'A') + parts[3].slice(1);
    expect(() => unseal(parts.join('.'), 'k'.repeat(40))).toThrow();
  });

  test('otpauth address and recovery codes', () => {
    expect(otpauthUri('ABC', 'maya@example.org', 'OpenArchive')).toBe('otpauth://totp/OpenArchive%3Amaya%40example.org?secret=ABC&issuer=OpenArchive&algorithm=SHA1&digits=6&period=30');
    const codes = newRecoveryCodes();
    expect(codes).toHaveLength(10);
    expect(new Set(codes).size).toBe(10);
    for (const c of codes) expect(c).toMatch(/^[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}$/);
    expect(hashRecoveryCode(codes[0].toUpperCase().replace(/-/g, ' '))).toBe(hashRecoveryCode(codes[0]));
  });
});

describe('setting up', () => {
  test('a wrong code does not turn it on; the right one does, with recovery codes and an email', async () => {
    const maya = await makeUser('maya');
    const setup = await twoStep.startSetup(maya);
    expect(setup.qrSvg).toContain('<svg');
    expect(setup.uri).toContain(`secret=${setup.secret}`);
    expect((await reload(maya.id)).totpSecret).not.toContain(setup.secret);
    expect((await twoStep.pendingSetup(maya))?.secret).toBe(setup.secret);

    await expect(twoStep.confirmSetup(maya, '000000')).rejects.toMatchObject({ field: 'code' });
    expect((await reload(maya.id)).totpEnabledAt).toBeNull();

    const codes = await twoStep.confirmSetup(maya, totpCode(setup.secret));
    expect(codes).toHaveLength(10);
    const u = await reload(maya.id);
    expect(u.totpEnabledAt).toBeInstanceOf(Date);
    expect(u.recoveryCodes).toEqual(codes.map(hashRecoveryCode));
    expect(outbox.at(-1)?.subject).toBe('Two-step login is on for your OpenArchive account');
    await expect(twoStep.startSetup(maya)).rejects.toMatchObject({ status: 409 });
  });

  test('turning it on logs out every other session but this one', async () => {
    const maya = await makeUser('maya');
    await createSession(maya.id, 'phone');
    const other = jar.get([...jar.keys()][0])!;
    jar.clear();
    await createSession(maya.id, 'laptop');
    const current = (await readSession())!.sessionId;
    const { secret } = await twoStep.startSetup(maya);
    await twoStep.confirmSetup(maya, totpCode(secret), current);
    const left = await db.select().from(schema.sessions);
    expect(left.map((s) => s.id)).toEqual([current]);
    expect(other).toBeTruthy();
  });
});

describe('administrators', () => {
  test('act as members until two-step login is on', async () => {
    const boss = await makeUser('boss', 'admin');
    await createSession(boss.id, 'vitest');
    expect(await getCurrentUser()).toMatchObject({ role: 'user', needsTwoStep: true });
    await enroll(boss);
    // getCurrentUser is cached per request in the app; in tests each call is fresh
    expect(await getCurrentUser()).toMatchObject({ role: 'admin' });
    expect((await getCurrentUser())?.needsTwoStep).toBeUndefined();
  });

  test('cannot turn it off, but another administrator can reset it', async () => {
    const boss = await makeUser('boss', 'admin');
    const other = await makeUser('other', 'admin');
    const { secret } = await enroll(boss);
    await expect(twoStep.disableTwoStep(boss, PASSWORD, totpCode(secret))).rejects.toMatchObject({ status: 403 });
    await expect(twoStep.resetTwoStep(boss.id, boss, 'lost phone')).rejects.toMatchObject({ status: 403 });
    await createSession(boss.id, 'vitest');
    await twoStep.resetTwoStep(boss.id, other, 'lost phone');
    const u = await reload(boss.id);
    expect(u).toMatchObject({ totpSecret: null, totpEnabledAt: null, recoveryCodes: [] });
    expect(await db.select().from(schema.sessions)).toEqual([]);
    expect(outbox.at(-1)).toMatchObject({ to: 'boss@example.org', subject: 'Your OpenArchive two-step login was reset' });
    const [log] = await db.select().from(schema.auditLog).where(eq(schema.auditLog.action, 'two_step.reset'));
    expect(log).toMatchObject({ actorId: other.id, target: `user:${boss.id}` });
  });

  test('admin pages and the code step are routed correctly', () => {
    expect(accessFor('/login/two-step')).toBe('public');
    expect(accessFor('/account/security')).toBe('user');
  });
});

describe('logging in', () => {
  test('the password alone gives no session; the code step does, once', async () => {
    const maya = await makeUser('maya');
    const { secret } = await enroll(maya);
    const r = await run(() => loginAction({}, form({ login: 'maya', password: PASSWORD, next: '/account' })));
    expect(r.redirect).toBe('/login/two-step?next=%2Faccount');
    expect(await db.select().from(schema.sessions)).toEqual([]);
    expect(await getCurrentUser()).toBeNull();

    const wrong = await run(() => twoStepAction({}, form({ code: '123456', next: '/account' })));
    expect(wrong.state?.errors).toMatchObject({ code: expect.any(String) });

    const ok = await run(() => twoStepAction({}, form({ code: totpCode(secret), next: '/account' })));
    expect(ok.redirect).toBe('/account');
    expect(await getCurrentUser()).toMatchObject({ username: 'maya' });

    // The ticket is single-use, and the same code cannot be used again
    const again = await run(() => twoStepAction({}, form({ code: totpCode(secret), next: '/account' })));
    expect(again.state).toMatchObject({ code: 'expired' });
    expect((await twoStep.checkCode(maya.id, totpCode(secret))).ok).toBe(false);
  });

  test('without a ticket, or after it expires, the code step refuses', async () => {
    const maya = await makeUser('maya');
    const { secret } = await enroll(maya);
    expect((await run(() => twoStepAction({}, form({ code: totpCode(secret) })))).state).toMatchObject({ code: 'expired' });
    await run(() => loginAction({}, form({ login: 'maya', password: PASSWORD })));
    await db.update(schema.userTokens).set({ expiresAt: new Date(Date.now() - 1000) });
    expect((await run(() => twoStepAction({}, form({ code: totpCode(secret) })))).state).toMatchObject({ code: 'expired' });
  });

  test('a recovery code works once, is reported by email, and leads to the Security page', async () => {
    const maya = await makeUser('maya');
    const { codes } = await enroll(maya);
    await run(() => loginAction({}, form({ login: 'maya', password: PASSWORD })));
    const r = await run(() => twoStepAction({}, form({ code: codes[3].toUpperCase() })));
    expect(r.redirect).toBe('/account/security?recovery=9');
    expect(outbox.at(-1)?.subject).toBe('A recovery code was used to log in to OpenArchive');
    expect((await twoStep.checkCode(maya.id, codes[3])).ok).toBe(false);
    expect((await reload(maya.id)).recoveryCodes).toHaveLength(9);
  });

  test('wrong codes are rate limited per account', async () => {
    const maya = await makeUser('maya');
    const { secret } = await enroll(maya);
    await run(() => loginAction({}, form({ login: 'maya', password: PASSWORD })));
    for (let i = 0; i < 5; i++) await run(() => twoStepAction({}, form({ code: '000000' })));
    const r = await run(() => twoStepAction({}, form({ code: totpCode(secret) })));
    expect(r.state?.error).toMatch(/Too many wrong codes/);
  });
});

describe('members', () => {
  test('can make new recovery codes and turn it off with password and code', async () => {
    const maya = await makeUser('maya');
    const { secret, codes } = await enroll(maya);
    const fresh = await twoStep.regenerateRecoveryCodes(maya, totpCode(secret));
    expect(fresh).not.toEqual(codes);
    expect((await twoStep.checkCode(maya.id, codes[0])).ok).toBe(false);
    await db.update(schema.users).set({ totpLastStep: null }).where(eq(schema.users.id, maya.id));

    await expect(twoStep.disableTwoStep(maya, 'wrong password', totpCode(secret))).rejects.toMatchObject({ field: 'password' });
    await twoStep.disableTwoStep(maya, PASSWORD, fresh[0]);
    expect(await reload(maya.id)).toMatchObject({ totpEnabledAt: null, totpSecret: null });
    const r = await run(() => loginAction({}, form({ login: 'maya', password: PASSWORD, next: '/' })));
    expect(r.redirect).toBe('/');
  });
});

vi.setConfig({ testTimeout: 20_000 });
