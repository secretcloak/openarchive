'use strict';
jest.mock('../src/db', () => ({ query: jest.fn(), pool: {} }));

const request = require('supertest');
const db = require('../src/db');
const { createApp } = require('../src/app');

const app = createApp();

describe('skeleton', () => {
  test('home page renders the five categories', async () => {
    const res = await request(app).get('/');
    expect(res.status).toBe(200);
    expect(res.text).toContain('OpenArchive');
    for (const name of ['Texts', 'Audio', 'Video', 'Images', 'Software']) {
      expect(res.text).toContain(name);
    }
  });

  test('sends security headers', async () => {
    const res = await request(app).get('/');
    expect(res.headers['content-security-policy']).toBeDefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  test('/healthz reports ok when the database answers', async () => {
    db.query.mockResolvedValueOnce({ rows: [{ '?column?': 1 }] });
    const res = await request(app).get('/healthz');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', db: 'ok' });
  });

  test('/healthz reports 503 when the database is down', async () => {
    db.query.mockRejectedValueOnce(new Error('down'));
    const res = await request(app).get('/healthz');
    expect(res.status).toBe(503);
  });

  test('API 404s are RFC 9457 problem details', async () => {
    const res = await request(app).get('/api/v1/nope');
    expect(res.status).toBe(404);
    expect(res.headers['content-type']).toMatch(/application\/problem\+json/);
    expect(res.body).toMatchObject({ status: 404, title: 'Not Found' });
  });

  test('page 404s render an HTML error page', async () => {
    const res = await request(app).get('/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.headers['content-type']).toMatch(/text\/html/);
  });
});
