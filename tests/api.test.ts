import { describe, expect, test } from 'vitest';
import { GET as apiRoot } from '@/app/api/v1/route';
import { GET as unknownApi } from '@/app/api/v1/[...path]/route';
import { GET as healthz } from '@/app/healthz/route';

describe('API basics', () => {
  test('the API root describes itself', async () => {
    const body = await apiRoot().json();
    expect(body).toMatchObject({ name: 'OpenArchive API', version: 'v1' });
  });

  test('unknown API paths return RFC 9457 problem details', async () => {
    const res = await unknownApi(new Request('http://localhost/api/v1/nope'));
    expect(res.status).toBe(404);
    expect(res.headers.get('content-type')).toBe('application/problem+json');
    expect(await res.json()).toMatchObject({ type: 'about:blank', title: 'Not Found', status: 404, instance: '/api/v1/nope' });
  });

  test('/healthz reports the database is reachable', async () => {
    const res = await healthz();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: 'ok', db: 'ok' });
  });
});
