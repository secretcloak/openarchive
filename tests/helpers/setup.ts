import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { vi } from 'vitest';

(process.env as Record<string, string>).NODE_ENV = 'test';
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? 'postgres://openarchive:openarchive@localhost:5432/openarchive_test';
process.env.APP_URL = 'http://localhost:3000';
// Uploaded files go to a fresh temporary folder for each test run
process.env.STORAGE_DIR = mkdtempSync(path.join(tmpdir(), 'openarchive-test-'));

/**
 * Stand-ins for Next.js request APIs so server actions can run in tests:
 * a cookie jar shared across calls, fixed request headers, and redirect()/notFound() that throw.
 */
export const jar = new Map<string, string>();
export const requestHeaders = new Map<string, string>([['x-real-ip', '203.0.113.7'], ['user-agent', 'vitest']]);

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined),
    has: (name: string) => jar.has(name),
    set: (name: string, value: string) => void jar.set(name, value),
    delete: (name: string) => void jar.delete(name),
  }),
  headers: async () => ({ get: (name: string) => requestHeaders.get(name.toLowerCase()) ?? null }),
}));

export class RedirectError extends Error {
  constructor(public url: string) {
    super(`redirect to ${url}`);
  }
}

vi.mock('next/navigation', () => ({
  redirect: (url: string) => {
    throw new RedirectError(url);
  },
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND');
  },
}));

// Cache invalidation needs a running Next.js server; in tests it does nothing
vi.mock('next/cache', () => ({ revalidatePath: () => {}, revalidateTag: () => {} }));

/** after() callbacks run once the current work finishes; tests can await afterTasks. */
export const afterTasks: Promise<unknown>[] = [];
vi.mock('next/server', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/server')>()),
  after: (fn: () => unknown) => void afterTasks.push(Promise.resolve().then(fn)),
}));
