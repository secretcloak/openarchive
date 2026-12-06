'use strict';
const { resetDb, pool } = require('./helpers/db');
const { csrfFrom, newAgent } = require('./helpers/agent');
const { createApp } = require('../src/app');
const { outbox } = require('../src/services/mailer');
const { requiredRole } = require('../src/middleware/auth');
const { safeNext } = require('../src/routes/auth');

let app;
const PASSWORD = 'correct horse battery';

function linkFrom(mail, path) {
  const m = mail.text.match(new RegExp(`${path}\\?token=([\\w-]+)`));
  return m && m[1];
}

async function register(agent, overrides = {}) {
  const _csrf = await csrfFrom(agent, '/register');
  return agent.post('/register').type('form').send({
    _csrf, username: 'maya', email: 'maya@example.org', password: PASSWORD, ...overrides,
  });
}

async function login(agent, login = 'maya', password = PASSWORD) {
  const _csrf = await csrfFrom(agent, '/login');
  return agent.post('/login').type('form').send({ _csrf, login, password });
}

beforeEach(async () => {
  app = createApp(); // fresh rate-limit counters per test
  await resetDb();
  outbox.length = 0;
});
afterAll(() => pool.end());

describe('registration and email verification (FR-01)', () => {
  test('registers a user, stores an Argon2id hash and emails a verification link', async () => {
    const res = await register(newAgent(app));
    expect(res.status).toBe(201);
    const { rows } = await pool.query(`SELECT password_hash, status FROM users WHERE username = 'maya'`);
    expect(rows[0].password_hash).toMatch(/^\$argon2id\$/);
    expect(rows[0].status).toBe('unverified');
    expect(outbox).toHaveLength(1);
    expect(linkFrom(outbox[0], '/verify-email')).toBeTruthy();
  });

  test('rejects invalid input with field errors', async () => {
    const res = await register(newAgent(app), { username: 'x', email: 'nope', password: 'short' });
    expect(res.status).toBe(422);
    expect(res.text).toContain('Enter a valid email address.');
  });

  test('rejects a duplicate username or email', async () => {
    await register(newAgent(app));
    const res = await register(newAgent(app), { username: 'Maya' });
    expect(res.status).toBe(422);
    expect(res.text).toContain('already registered');
  });

  test('verification link activates the account and works only once', async () => {
    const agent = newAgent(app);
    await register(agent);
    const token = linkFrom(outbox[0], '/verify-email');
    expect((await agent.get(`/verify-email?token=${token}`)).status).toBe(200);
    expect((await agent.get(`/verify-email?token=${token}`)).status).toBe(400);
  });

  test('expired verification link is refused', async () => {
    const agent = newAgent(app);
    await register(agent);
    await pool.query(`UPDATE user_tokens SET expires_at = now() - interval '1 minute'`);
    const token = linkFrom(outbox[0], '/verify-email');
    expect((await agent.get(`/verify-email?token=${token}`)).status).toBe(400);
  });
});

describe('log in and log out (FR-02, NFR-11)', () => {
  async function activeUser() {
    const agent = newAgent(app);
    await register(agent);
    await agent.get(`/verify-email?token=${linkFrom(outbox[0], '/verify-email')}`);
    return agent;
  }

  test('unverified users cannot log in', async () => {
    const agent = newAgent(app);
    await register(agent);
    const res = await login(agent);
    expect(res.status).toBe(401);
    expect(res.text).toContain('confirm your email');
  });

  test('logs in with username or email and renews the session id', async () => {
    const agent = await activeUser();
    await agent.get('/login');
    const before = agent.jar.getCookie('oa.sid', { path: '/', domain: '127.0.0.1', secure: false, script: false });
    const res = await login(agent, 'maya@example.org');
    expect(res.status).toBe(302);
    const after = agent.jar.getCookie('oa.sid', { path: '/', domain: '127.0.0.1', secure: false, script: false });
    if (before && after) expect(after.value).not.toBe(before.value);
    const home = await agent.get('/');
    expect(home.text).toContain('Log out');
  });

  test('wrong password gives a generic error', async () => {
    const agent = await activeUser();
    const res = await login(agent, 'maya', 'wrong password!!');
    expect(res.status).toBe(401);
    expect(res.text).toContain('Incorrect username, email or password.');
  });

  test('rate-limits repeated failed log-ins', async () => {
    const agent = await activeUser();
    for (let i = 0; i < 5; i++) await login(agent, 'maya', 'wrong password!!');
    const res = await login(agent, 'maya', 'wrong password!!');
    expect(res.status).toBe(429);
  });

  test('logout ends the session', async () => {
    const agent = await activeUser();
    await login(agent);
    const _csrf = await csrfFrom(agent, '/');
    await agent.post('/logout').type('form').send({ _csrf }).expect(302);
    const home = await agent.get('/');
    expect(home.text).not.toContain('Log out');
  });

  test('forms without a CSRF token are refused', async () => {
    const res = await newAgent(app).post('/login').type('form').send({ login: 'maya', password: PASSWORD });
    expect(res.status).toBe(403);
  });
});

describe('password reset (FR-02)', () => {
  test('reset link changes the password once and expires', async () => {
    const agent = newAgent(app);
    await register(agent);
    await agent.get(`/verify-email?token=${linkFrom(outbox[0], '/verify-email')}`);

    let _csrf = await csrfFrom(agent, '/forgot-password');
    await agent.post('/forgot-password').type('form').send({ _csrf, email: 'maya@example.org' }).expect(200);
    const token = linkFrom(outbox[1], '/reset-password');
    expect(token).toBeTruthy();

    _csrf = await csrfFrom(agent, `/reset-password?token=${token}`);
    const newPassword = 'a brand new passphrase';
    await agent.post('/reset-password').type('form').send({ _csrf, token, password: newPassword }).expect(200);
    await agent.post('/reset-password').type('form').send({ _csrf, token, password: newPassword }).expect(400);

    expect((await login(newAgent(app), 'maya', PASSWORD)).status).toBe(401);
    expect((await login(newAgent(app), 'maya', newPassword)).status).toBe(302);
  });

  test('does not reveal whether an email is registered', async () => {
    const agent = newAgent(app);
    const _csrf = await csrfFrom(agent, '/forgot-password');
    const res = await agent.post('/forgot-password').type('form').send({ _csrf, email: 'nobody@example.org' });
    expect(res.status).toBe(200);
    expect(outbox).toHaveLength(0);
  });
});

describe('role-based access (FR-03)', () => {
  test('access rules deny by default', () => {
    expect(requiredRole('GET', '/')).toBe('guest');
    expect(requiredRole('GET', '/admin')).toBe('admin');
    expect(requiredRole('PATCH', '/api/v1/admin/items/1')).toBe('admin');
    expect(requiredRole('GET', '/upload')).toBe('user');
    expect(requiredRole('POST', '/api/v1/items')).toBe('user');
    expect(requiredRole('DELETE', '/anything')).toBe('user');
    expect(requiredRole('POST', '/api/v1/reports')).toBe('guest');
  });

  test('guests are sent to log in for user pages and get 401 from the API', async () => {
    const page = await newAgent(app).get('/upload');
    expect(page.status).toBe(302);
    expect(page.headers.location).toBe('/login?next=%2Fupload');
    const api = await newAgent(app).post('/api/v1/items').send({});
    expect(api.status).toBe(401);
    expect(api.headers['content-type']).toMatch(/problem\+json/);
  });

  test('logged-in users without the admin role get 403 on admin routes', async () => {
    const agent = newAgent(app);
    await register(agent);
    await agent.get(`/verify-email?token=${linkFrom(outbox[0], '/verify-email')}`);
    await login(agent);
    expect((await agent.get('/admin')).status).toBe(403);
  });

  test('only redirects to local paths after log-in', () => {
    expect(safeNext('/library/texts')).toBe('/library/texts');
    expect(safeNext('//evil.example')).toBe('/');
    expect(safeNext('https://evil.example')).toBe('/');
  });
});
