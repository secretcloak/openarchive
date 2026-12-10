import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import argon2 from 'argon2';
import { Client } from 'pg';
import { totpCode } from '../src/lib/totp';

const dbUrl = process.env.DATABASE_URL ?? 'postgres://openarchive:openarchive@localhost:5432/openarchive';
const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

async function sql(text: string, params: unknown[] = []) {
  const client = new Client({ connectionString: dbUrl });
  await client.connect();
  try {
    return await client.query(text, params);
  } finally {
    await client.end();
  }
}

test.describe('two-step login (FR-05)', () => {
  const adminName = `tfa_${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
  const password = 'correct horse battery';

  test.beforeAll(async () => {
    await sql(`INSERT INTO users (username, email, password_hash, role, status) VALUES ($1, $2, $3, 'admin', 'active')`,
      [adminName, `${adminName}@example.org`, await argon2.hash(password)]);
  });
  test.afterAll(async () => {
    await sql('DELETE FROM users WHERE username = $1', [adminName]);
  });

  test('an administrator must set it up, then needs a code to log in', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop', 'one full run is enough');
    const checkA11y = async () => expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations.map((v) => v.id)).toEqual([]);
    const logIn = async () => {
      await page.goto('/login?next=/admin');
      await page.getByLabel('Username or email').fill(adminName);
      await page.getByLabel('Password', { exact: true }).fill(password);
      await page.getByRole('button', { name: 'Log in' }).click();
    };

    // Without two-step login the admin pages send them to set it up
    await logIn();
    await expect(page).toHaveURL(/\/account\/security\?required=1/);
    await expect(page.getByText('Administrator tools need two-step login.')).toBeVisible();
    await page.getByRole('button', { name: 'Set up two-step login' }).click();
    await expect(page.getByRole('img', { name: /QR code for setting up two-step login/ })).toBeVisible();
    await checkA11y();

    const secret = (await page.getByLabel('Setup key').inputValue()).replace(/\s/g, '');
    await page.getByLabel('Enter the 6-digit code your app shows').fill('000000');
    await page.getByRole('button', { name: 'Turn on two-step login' }).click();
    await expect(page.getByText(/That code is not right/)).toBeVisible();
    await page.getByLabel('Enter the 6-digit code your app shows').fill(totpCode(secret));
    await page.getByRole('button', { name: 'Turn on two-step login' }).click();
    await expect(page.getByText('Save these recovery codes now.')).toBeVisible();
    const codes = await page.locator('.code-list code').allTextContents();
    expect(codes).toHaveLength(10);
    await checkA11y();
    await page.getByRole('link', { name: 'I have saved my codes, continue' }).click();
    await expect(page.getByRole('heading', { name: 'Statistics' })).toBeVisible();

    // Logging in again asks for a code; a recovery code works too
    await page.getByRole('button', { name: 'Log out' }).first().click();
    await logIn();
    await expect(page.getByRole('heading', { name: 'Enter your code' })).toBeVisible();
    await checkA11y();
    await page.getByLabel('6-digit code').fill('111111');
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByText(/That code is not right/)).toBeVisible();
    await page.getByRole('button', { name: 'Use a recovery code instead' }).click();
    await page.getByLabel('Recovery code').fill(codes[0]);
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByText('You logged in with a recovery code, so it no longer works. You have 9 left.')).toBeVisible();
    await page.goto('/admin');
    await expect(page.getByRole('heading', { name: 'Statistics' })).toBeVisible();
  });
});
