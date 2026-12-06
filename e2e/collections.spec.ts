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

test.describe('favorites and collections', () => {
  const username = `col_${Date.now().toString(36)}_${Math.floor(Math.random() * 1e4)}`;
  const password = 'correct horse battery';
  let slug: string;
  let title: string;

  test.beforeAll(async () => {
    const { rows } = await sql(`SELECT slug, title FROM items WHERE status = 'approved' ORDER BY id LIMIT 1`);
    ({ slug, title } = rows[0]);
  });

  test.afterAll(async () => {
    await sql('DELETE FROM users WHERE username = $1', [username]); // cascades to favorites and collections
  });

  test('save an item, put it in a new collection, share it publicly', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop', 'one full run is enough');

    await page.goto('/register');
    await page.getByLabel('Username').fill(username);
    await page.getByLabel('Email').fill(`${username}@example.org`);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
    await sql(`UPDATE users SET status = 'active' WHERE username = $1`, [username]);

    // A guest is asked to log in first
    await page.goto(`/items/${slug}`);
    await page.getByRole('link', { name: 'Log in to save' }).click();
    await page.getByLabel('Username or email').fill(username);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Log in' }).click();
    await expect(page.getByRole('heading', { name: title, level: 1 })).toBeVisible();

    await page.getByRole('button', { name: 'Save to favorites' }).click();
    await expect(page.getByRole('button', { name: 'Saved to favorites' })).toBeVisible();

    await page.getByText('Add to collection…').click();
    await page.getByLabel('New collection').fill('Rainy day reading');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByText('In 1 collection.')).toBeVisible();

    await page.goto('/account/favorites');
    await expect(page.getByRole('link', { name: title })).toBeVisible();

    await page.goto('/account/collections');
    await page.getByRole('link', { name: 'Rainy day reading' }).click();
    await expect(page.getByRole('link', { name: title })).toBeVisible();
    await page.getByRole('link', { name: 'Edit' }).click();
    await page.getByRole('radio', { name: /Public/ }).check();
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('Your changes are saved.')).toBeVisible();
    const share = await page.getByLabel('Link to share').inputValue();

    // Anyone can open it now, and it is listed
    await page.context().clearCookies();
    await page.goto(new URL(share).pathname);
    await expect(page.getByRole('heading', { name: 'Rainy day reading' })).toBeVisible();
    await page.goto('/collections');
    await expect(page.getByRole('link', { name: 'Rainy day reading' })).toBeVisible();
  });

  test('collection pages have no accessibility violations', async ({ page }) => {
    await page.goto('/collections');
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    expect(results.violations.map((v) => v.id)).toEqual([]);
  });
});
