import { expect, test } from '@playwright/test';
import { Client } from 'pg';
import AxeBuilder from '@axe-core/playwright';
import { images } from '../scripts/sample-files';
import { enableTwoStep, enterTwoStepCode } from './two-step';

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

test.describe('library', () => {
  const username = `lib_${Date.now().toString(36)}_${Math.floor(Math.random() * 1e4)}`;
  const password = 'correct horse battery';
  const title = `Harbour at noon ${username}`;

  test.afterAll(async () => {
    await sql('DELETE FROM items WHERE owner_id = (SELECT id FROM users WHERE username = $1)', [username]);
    await sql('DELETE FROM users WHERE username = $1', [username]);
  });

  test('upload through the wizard, approve as admin, then find it as a guest', async ({ page, browser }, info) => {
    test.skip(info.project.name !== 'desktop', 'one full run is enough');

    await page.goto('/register');
    await page.getByLabel('Username').fill(username);
    await page.getByLabel('Email').fill(`${username}@example.org`);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
    // Activate directly and make this user an admin so it can also review
    await sql(`UPDATE users SET status = 'active', role = 'admin' WHERE username = $1`, [username]);
    await enableTwoStep(sql, username);

    await page.goto('/upload');
    await page.getByLabel('Username or email').fill(username);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Log in' }).click();
    await enterTwoStepCode(page, sql, username);
    await expect(page.getByRole('heading', { name: 'Upload to the library' })).toBeVisible();

    // Step 1: the wizard will not move on without a file
    await page.getByRole('button', { name: 'Next →' }).click();
    await expect(page.getByText('Choose a file to upload.')).toBeVisible();
    await page.locator('input[type=file]').setInputFiles({ name: 'harbour.png', mimeType: 'image/png', buffer: images.tide() });
    await expect(page.getByText('harbour.png')).toBeVisible();
    await page.getByRole('button', { name: 'Next →' }).click();

    // Step 2: details
    await page.getByLabel('Title').fill(title);
    await page.getByLabel('Creator (optional)').fill('E2E Studio');
    await page.getByLabel('Category').selectOption('images');
    await page.getByLabel('Tags (optional)').fill('harbour, sea');
    await page.getByRole('button', { name: 'Next →' }).click();

    // Step 3: licence and declaration
    await page.getByRole('radio', { name: /CC0 1\.0 Universal/ }).check();
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: 'Upload for review' }).click();

    await expect(page.getByText('Thanks, your upload was received.')).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
    await expect(page.getByText('Waiting for review')).toBeVisible();
    const itemUrl = page.url().replace(/\?.*$/, '');

    // Guests cannot see it yet
    const guest = await browser.newPage();
    expect((await guest.goto(itemUrl))?.status()).toBe(404);

    // Approve from the review queue
    await page.goto('/admin/review');
    const card = page.locator('.review-card', { hasText: title });
    await card.getByRole('button', { name: 'Approve and publish' }).click();
    await expect(card.getByText('Published.')).toBeVisible();

    // Now a guest finds it by search, even with a typo, and can open it
    await guest.goto(`/search?q=${encodeURIComponent('harbor noon')}&type=images`);
    await guest.getByRole('link', { name: title }).click();
    await expect(guest.getByRole('heading', { level: 1, name: title })).toBeVisible();
    await expect(guest.getByRole('link', { name: /CC0 1\.0 Universal/ }).first()).toBeVisible();
    const download = await guest.request.get(`${itemUrl}/download`);
    expect(download.headers()['content-disposition']).toContain('attachment');
    await guest.close();
  });

  for (const path of ['/search?q=poetry', '/library/images', '/upload']) {
    test(`${path} has no detectable accessibility problems`, async ({ page }) => {
      await page.goto(path);
      const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
      expect(results.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
    });
  }

  test('an item page has no detectable accessibility problems', async ({ page }) => {
    const { rows } = await sql(`SELECT slug FROM items WHERE status = 'approved' ORDER BY id LIMIT 1`);
    test.skip(rows.length === 0, 'needs at least one published item (npm run db:seed)');
    await page.goto(`/items/${rows[0].slug}`);
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
  });
});
