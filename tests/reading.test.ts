/**
 * FR-31: reading preferences are read from and written to a short, validated cookie.
 */
import { describe, expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { DEFAULT_PREFS, htmlAttributes, parsePrefs, serializePrefs } from '@/lib/reading';
import { accessFor } from '@/lib/access';
import manifest from '@/app/manifest';

describe('reading preferences', () => {
  test('defaults when there is no cookie', () => {
    expect(parsePrefs(undefined)).toEqual(DEFAULT_PREFS);
    expect(parsePrefs('')).toEqual(DEFAULT_PREFS);
  });

  test('reads known values and ignores anything else', () => {
    expect(parsePrefs('theme=dark&text=larger&font=dyslexic&spacing=wide')).toEqual({ theme: 'dark', text: 'larger', font: 'dyslexic', spacing: 'wide' });
    expect(parsePrefs('theme=purple&text=huge&font=comic&evil=1')).toEqual(DEFAULT_PREFS);
    expect(parsePrefs('theme=constructor&text=__proto__')).toEqual(DEFAULT_PREFS);
    expect(parsePrefs('theme="><script>')).toEqual(DEFAULT_PREFS);
  });

  test('stores only what differs from the defaults, and round-trips', () => {
    expect(serializePrefs(DEFAULT_PREFS)).toBe('');
    const prefs = { ...DEFAULT_PREFS, theme: 'light', font: 'hyperlegible' } as const;
    expect(serializePrefs(prefs)).toBe('theme=light&font=hyperlegible');
    expect(parsePrefs(serializePrefs(prefs))).toEqual(prefs);
  });

  test('become data attributes on <html> that the stylesheet uses', () => {
    const attrs = htmlAttributes({ theme: 'dark', text: 'large', font: 'dyslexic', spacing: 'wide' });
    expect(attrs).toEqual({ 'data-theme': 'dark', 'data-text': 'large', 'data-font': 'dyslexic', 'data-spacing': 'wide' });
    const css = readFileSync(path.join(__dirname, '../src/app/globals.css'), 'utf8');
    for (const sel of [':root[data-theme=dark]', ':root:not([data-theme=light])', ':root[data-text="large"]', ':root[data-font="dyslexic"]', ':root[data-spacing="wide"]']) {
      expect(css).toContain(sel);
    }
    // Every dark rule must also answer to the reader's choice, not only to the device setting
    const deviceOnly = [...css.matchAll(/prefers-color-scheme: dark\)\s*\{\s*([^{]+)\{/g)].map((m) => m[1].trim());
    for (const sel of deviceOnly) expect(sel, sel).toMatch(/data-theme=light/);
  });
});

describe('install as an app', () => {
  test('the manifest has the icons browsers need to offer installation', () => {
    const m = manifest();
    expect(m).toMatchObject({ name: 'OpenArchive', display: 'standalone', start_url: expect.stringMatching(/^\//) });
    const sizes = m.icons!.map((i) => `${i.sizes}:${i.purpose ?? 'any'}`);
    expect(sizes).toEqual(expect.arrayContaining(['192x192:any', '512x512:any', '512x512:maskable']));
    for (const icon of m.icons!.filter((i) => i.src.startsWith('/icons/'))) {
      const png = readFileSync(path.join(__dirname, '../public', icon.src));
      const [w, h] = [png.readUInt32BE(16), png.readUInt32BE(20)];
      expect(`${w}x${h}`).toBe(icon.sizes);
    }
  });

  test('the service worker, offline page and preferences are open to everyone', () => {
    for (const p of ['/sw.js', '/manifest.webmanifest', '/offline', '/reading', '/icons/icon-192.png']) expect(accessFor(p), p).toBe('public');
  });

  test('the service worker never caches pages, only the offline page and hashed build files', () => {
    const sw = readFileSync(path.join(__dirname, '../public/sw.js'), 'utf8');
    expect(sw).toContain("req.mode === 'navigate'");
    expect(sw).toMatch(/fetch\(req\)\.catch/);
    expect(sw).toContain("credentials: 'omit'");
    expect(sw).toContain("req.method !== 'GET'");
  });
});
