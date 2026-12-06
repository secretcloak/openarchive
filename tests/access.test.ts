import { describe, expect, test } from 'vitest';
import { accessFor, safeNext } from '@/lib/access';
import { registerSchema } from '@/lib/validation';

describe('page access rules deny by default (FR-03)', () => {
  test.each([
    ['/', 'public'],
    ['/login', 'public'],
    ['/search', 'public'],
    ['/library/texts', 'public'],
    ['/items/some-book', 'public'],
    ['/archive', 'public'],
    ['/api/v1/items', 'public'],
    ['/account', 'user'],
    ['/upload', 'user'],
    ['/some/new/page', 'user'],
    ['/admin', 'admin'],
    ['/admin/queue', 'admin'],
  ])('%s is %s', (path, access) => {
    expect(accessFor(path)).toBe(access);
  });

  test('only local paths are allowed as the post-login redirect', () => {
    expect(safeNext('/library/texts?page=2')).toBe('/library/texts?page=2');
    expect(safeNext('//evil.example')).toBe('/');
    expect(safeNext('/\\evil.example')).toBe('/');
    expect(safeNext('https://evil.example')).toBe('/');
    expect(safeNext(undefined)).toBe('/');
  });
});

describe('registration rules', () => {
  test('accepts a valid account', () => {
    expect(registerSchema.safeParse({ username: 'maya_20', email: 'Maya@Example.org', password: 'long enough pw' }).data)
      .toEqual({ username: 'maya_20', email: 'maya@example.org', password: 'long enough pw' });
  });

  test('reports each invalid field', () => {
    const r = registerSchema.safeParse({ username: 'x', email: 'nope', password: 'short' });
    expect(r.success).toBe(false);
    expect(r.error!.issues.map((i) => i.path[0]).sort()).toEqual(['email', 'password', 'username']);
  });
});
