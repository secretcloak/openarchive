import { expect, test } from '@playwright/test';
import { Client } from 'pg';
import AxeBuilder from '@axe-core/playwright';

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

test.describe('accounts', () => {
  const username = `e2e_${Date.now().toString(36)}_${Math.floor(Math.random() * 1e4)}`;
  const email = `${username}@example.org`;
  const password = 'correct horse battery';

  test.afterAll(async () => {
    await sql('DELETE FROM users WHERE username = $1', [username]);
  });

  test('register, confirm, log in, see the account and log out', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop', 'one full run is enough');

    await page.goto('/register');
    await page.getByLabel('Username').fill(username);
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
    await expect(page.getByText(email)).toBeVisible();

    // The confirmation email is not sent in tests; activate the account directly
    await sql(`UPDATE users SET status = 'active' WHERE username = $1`, [username]);

    await page.goto('/account');
    await expect(page).toHaveURL(/\/login\?next=%2Faccount/);
    await page.getByLabel('Username or email').fill(email);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Log in' }).click();

    await expect(page).toHaveURL(/\/account$/);
    await expect(page.getByRole('heading', { name: `Hello, ${username}` })).toBeVisible();

    await page.getByRole('button', { name: 'Log out' }).first().click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('link', { name: 'Log in' })).toBeVisible();
  });

  test('shows a clear error for a wrong password', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('Username or email').fill(`nobody-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
    await page.getByLabel('Password', { exact: true }).fill('wrong password');
    await page.getByRole('button', { name: 'Log in' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'Incorrect' })).toContainText('Incorrect username, email or password.');
  });
});

test.describe('accessibility (WCAG 2.2 AA, NFR-07)', () => {
  for (const path of ['/', '/login', '/register', '/forgot-password']) {
    test(`${path} has no detectable violations`, async ({ page }) => {
      await page.goto(path);
      const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
      expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
    });
  }
});
