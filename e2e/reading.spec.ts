import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';

/** Picks an option and waits until the choice is saved. */
async function choose(page: Page, name: string, how: () => Promise<void> = () => page.getByRole('radio', { name, exact: true }).check()) {
  await Promise.all([page.waitForResponse((r) => r.request().method() === 'POST' && new URL(r.url()).pathname === '/reading'), how()]);
}

test.describe('reading preferences and install as an app (FR-31)', () => {
  test('choices apply at once, stay after reload and across pages, and reset', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('link', { name: 'Reading preferences' }).first().click();
    await expect(page.getByRole('heading', { name: 'Reading preferences', level: 1 })).toBeVisible();
    const html = page.locator('html');
    await expect(html).toHaveAttribute('data-theme', 'system');

    await choose(page, 'Dark');
    await expect(html).toHaveAttribute('data-theme', 'dark');
    await expect(page.getByRole('status').filter({ hasText: 'Saved on this device.' })).toBeVisible();
    await choose(page, 'Largest');
    await choose(page, 'OpenDyslexic');
    await expect(html).toHaveAttribute('data-font', 'dyslexic');

    // Saving never moves keyboard focus, so arrow keys keep working in a group.
    // Start on the chosen option: an arrow key then moves to, and picks, its neighbour.
    await page.getByRole('radio', { name: 'OpenDyslexic' }).focus();
    await choose(page, 'Atkinson Hyperlegible', () => page.keyboard.press('ArrowLeft'));
    await expect(page.getByRole('radio', { name: 'Atkinson Hyperlegible' })).toBeFocused();
    await expect(html).toHaveAttribute('data-font', 'hyperlegible');
    await choose(page, 'OpenDyslexic', () => page.keyboard.press('ArrowRight'));
    await expect(page.getByRole('radio', { name: 'OpenDyslexic' })).toBeFocused();
    await expect(html).toHaveAttribute('data-font', 'dyslexic');

    // Applied by the server on the next page, before any script runs
    await page.goto('/about');
    await expect(html).toHaveAttribute('data-theme', 'dark');
    await expect(html).toHaveAttribute('data-text', 'largest');
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(18, 22, 31)');
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize)).toBe('24px');
    expect(await page.evaluate(() => getComputedStyle(document.body).fontFamily)).toContain('OpenDyslexic');
    expect(await page.locator('meta[name="theme-color"]').first().getAttribute('content')).toBe('#12161f');

    await page.goto('/reading');
    await expect(page.getByRole('radio', { name: 'Dark' })).toBeChecked();
    const a11y = await new AxeBuilder({ page }).analyze();
    expect(a11y.violations).toEqual([]);

    await choose(page, 'Back to standard', () => page.getByRole('button', { name: 'Back to standard' }).click());
    await expect(html).toHaveAttribute('data-theme', 'system');
    await expect(page.getByRole('radio', { name: 'Match my device' })).toBeChecked();
    await page.reload();
    await expect(html).toHaveAttribute('data-text', 'normal');
  });

  test('works without JavaScript', async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto('/reading');
    await page.getByRole('radio', { name: 'Light' }).check();
    await page.getByRole('radio', { name: 'Larger' }).check();
    await page.getByRole('button', { name: 'Save preferences' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(page.locator('html')).toHaveAttribute('data-text', 'larger');
    await context.close();
  });

  test('can be installed and has an offline page', async ({ page, request, context, browserName }) => {
    const res = await request.get('/manifest.webmanifest');
    expect(res.ok()).toBe(true);
    const manifest = await res.json();
    expect(manifest.display).toBe('standalone');
    for (const icon of manifest.icons) expect((await request.get(icon.src)).ok(), icon.src).toBe(true);
    expect((await request.get('/sw.js')).headers()['content-type']).toContain('javascript');

    await page.goto('/');
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/manifest.webmanifest');
    // The service worker registers and takes control
    await expect.poll(() => page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration())), { timeout: 10_000 }).toBe(true);

    await page.goto('/offline');
    await expect(page.getByRole('heading', { name: 'You are offline' })).toBeVisible();

    // With the network gone, any page falls back to the cached offline page, styled.
    // Playwright's offline switch does not reach service workers in Firefox, so this part is
    // checked in Chromium and WebKit only; docs/BROWSERS.md lists it as a manual check for Firefox.
    if (browserName === 'firefox') return;
    await page.goto('/');
    await expect.poll(() => page.evaluate(async () => !!navigator.serviceWorker.controller && !!(await caches.match('/offline'))), { timeout: 10_000 }).toBe(true);
    await context.setOffline(true);
    await page.goto('/about');
    await expect(page.getByRole('heading', { name: 'You are offline' })).toBeVisible();
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).not.toBe('rgba(0, 0, 0, 0)');
    await context.setOffline(false);
  });
});
