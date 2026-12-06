import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { Client } from 'pg';

const dbUrl = process.env.DATABASE_URL ?? 'postgres://openarchive:openarchive@localhost:5432/openarchive';

async function sql(text: string, params: unknown[] = []) {
  const client = new Client({ connectionString: dbUrl });
  await client.connect();
  try {
    return await client.query(text, params);
  } finally {
    await client.end();
  }
}

// A tiny "live website" for the worker to capture (the worker runs with the test-only
// private-address bypass, see playwright.config.ts)
let site: Server;
let siteUrl: string;

test.beforeAll(async () => {
  site = createServer((req, res) => {
    if (req.url === '/style.css') {
      res.writeHead(200, { 'content-type': 'text/css' });
      return res.end('body { background: rgb(250, 240, 220); } h1 { color: rgb(120, 40, 20); }');
    }
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end(`<!doctype html><html lang="en"><head><title>Riverside notes</title><link rel="stylesheet" href="/style.css">
      <script>document.addEventListener('DOMContentLoaded', () => document.body.insertAdjacentHTML('beforeend', '<p>Added by script</p>'))</script></head><body><h1>Riverside notes</h1><p>The ferry leaves at noon.</p></body></html>`);
  });
  await new Promise<void>((r) => site.listen(0, '127.0.0.1', r));
  siteUrl = `http://127.0.0.1:${(site.address() as AddressInfo).port}/`;
});

test.afterAll(async () => {
  await new Promise((r) => site.close(r));
});

test.describe('web archive', () => {
  const username = `web_${Date.now().toString(36)}_${Math.floor(Math.random() * 1e4)}`;
  const password = 'correct horse battery';

  test.afterAll(async () => {
    await sql('DELETE FROM captures WHERE user_id = (SELECT id FROM users WHERE username = $1)', [username]);
    await sql('DELETE FROM users WHERE username = $1', [username]);
  });

  test('archive a page, replay it safely, then find it in the timeline', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop', 'one full run is enough');
    test.setTimeout(120_000);

    await page.goto('/register');
    await page.getByLabel('Username').fill(username);
    await page.getByLabel('Email').fill(`${username}@example.org`);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
    await sql(`UPDATE users SET status = 'active' WHERE username = $1`, [username]);

    // A guest who submits an address is sent to log in, then back with the address kept
    await page.goto('/archive');
    await page.getByLabel('Web address to archive').fill(siteUrl);
    await page.getByRole('button', { name: 'Archive now' }).click();
    await page.getByLabel('Username or email').fill(username);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Log in' }).click();
    await expect(page.getByLabel('Web address to archive')).toHaveValue(siteUrl);
    await page.getByRole('button', { name: 'Archive now' }).click();

    // The status page follows the job live and opens the copy when it is ready
    await expect(page.getByRole('heading', { name: 'Archiving a page' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Riverside notes', level: 1 })).toBeVisible({ timeout: 90_000 });
    expect(page.url()).toMatch(/\/archive\/\d{14}\/http:\/\/?127\.0\.0\.1:\d+\/?$/);

    // The copy is the page as a browser showed it, with its styles but without its scripts
    const frame = page.frameLocator('iframe.replay-frame');
    await expect(frame.getByText('The ferry leaves at noon.')).toBeVisible();
    await expect(frame.getByText('Added by script')).toBeVisible();
    await expect(frame.locator('script')).toHaveCount(0);
    await expect(frame.locator('h1')).toHaveCSS('color', 'rgb(120, 40, 20)');
    await expect(page.locator('h1.replay-title')).toHaveText('Riverside notes');

    // Anyone can find it in the timeline for that address
    await page.context().clearCookies();
    await page.goto(`/web?url=${encodeURIComponent(siteUrl)}`);
    await expect(page.getByRole('heading', { name: 'Archived copies' })).toBeVisible();
    await expect(page.locator('.timeline').getByText('Riverside notes').first()).toBeVisible();
  });

  test('web archive pages have no accessibility violations', async ({ page }) => {
    for (const path of ['/archive', `/web?url=${encodeURIComponent('https://example.org/')}`]) {
      await page.goto(path);
      const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
      expect(results.violations, `${path}: ${results.violations.map((v) => v.id).join(', ')}`).toEqual([]);
    }
  });
});
