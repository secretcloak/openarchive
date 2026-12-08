import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { Client } from 'pg';
import argon2 from 'argon2';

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

// A page for the worker to capture on schedule (private addresses are allowed for tests only)
let site: Server;
let siteUrl: string;

test.beforeAll(async () => {
  site = createServer((_req, res) => {
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end('<!doctype html><html lang="en"><head><title>Tide tables</title></head><body><h1>Tide tables</h1><p>High water 06:12.</p></body></html>');
  });
  await new Promise<void>((r) => site.listen(0, '127.0.0.1', r));
  siteUrl = `http://127.0.0.1:${(site.address() as AddressInfo).port}/tides`;
});

test.afterAll(async () => {
  await new Promise((r) => site.close(r));
});

test.describe('scheduled archiving (FR-23)', () => {
  const username = `sch_${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
  const password = 'correct horse battery';

  test.beforeAll(async () => {
    await sql(`INSERT INTO users (username, email, password_hash, role, status) VALUES ($1, $2, $3, 'user', 'active')`,
      [username, `${username}@example.org`, await argon2.hash(password)]);
  });

  test.afterAll(async () => {
    await sql('DELETE FROM captures WHERE user_id = (SELECT id FROM users WHERE username = $1)', [username]);
    await sql('DELETE FROM users WHERE username = $1', [username]);
  });

  test('keep a page archived, see the worker save it, then manage the schedule', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop', 'one full run is enough');
    test.setTimeout(120_000);
    await page.goto(`/login?next=${encodeURIComponent(`/web?url=${siteUrl}`)}`);
    await page.getByLabel('Username or email').fill(username);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Log in' }).click();

    const box = page.getByRole('complementary', { name: 'Keep this page archived' });
    await expect(box).toBeVisible();
    await expect(box.getByRole('combobox')).toHaveValue('monthly');
    await expect(box.getByRole('option')).toHaveText(['Every week', 'Every month']);
    await box.getByRole('combobox').selectOption('weekly');
    await box.getByRole('button', { name: 'Keep archiving' }).click();
    await expect(box.getByText('Done. We will archive this page every week.')).toBeVisible();

    // The worker picks up the due schedule and saves a copy without anyone pressing "Archive now"
    await expect.poll(async () => (await sql(
      `SELECT c.status FROM captures c JOIN users u ON u.id = c.user_id WHERE u.username = $1 AND c.schedule_id IS NOT NULL`, [username],
    )).rows[0]?.status, { timeout: 60_000 }).toBe('done');

    await page.goto('/account/schedules');
    await expect(page.getByRole('heading', { name: 'Scheduled archiving', level: 1 })).toBeVisible();
    const card = page.locator('.schedule-card', { hasText: siteUrl });
    await expect(card.locator('.badge', { hasText: 'Every week' })).toBeVisible();
    await expect(card.getByText('1 copy')).toBeVisible();
    await expect(card.locator('.badge', { hasText: 'Saved' })).toBeVisible();
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    expect(results.violations.map((v) => v.id)).toEqual([]);

    await card.getByLabel(`How often to archive ${siteUrl}`).selectOption('monthly');
    await expect(card.locator('.badge', { hasText: 'Every month' })).toBeVisible();
    await card.getByRole('button', { name: 'Pause' }).click();
    await expect(card.getByText('Paused', { exact: true })).toBeVisible();
    await card.getByRole('button', { name: 'Resume' }).click();
    await expect(card.getByRole('button', { name: 'Pause' })).toBeVisible();
    await card.getByRole('button', { name: `Remove ${siteUrl} from the schedule` }).click();
    await expect(page.getByRole('heading', { name: 'No scheduled pages yet' })).toBeVisible();
  });
});
