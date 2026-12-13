import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { Client } from 'pg';
import argon2 from 'argon2';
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

test.describe('admin dashboard', () => {
  const tag = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
  const adminName = `adm_${tag}`;
  const memberName = `mem_${tag}`;
  const password = 'correct horse battery';

  test.beforeAll(async () => {
    // Accounts made directly, so this suite does not use up the sign-up email rate limit
    const hash = await argon2.hash(password);
    for (const [name, role] of [[adminName, 'admin'], [memberName, 'user']]) {
      await sql(`INSERT INTO users (username, email, password_hash, role, status) VALUES ($1, $2, $3, $4, 'active')`, [name, `${name}@example.org`, hash, role]);
    }
    await enableTwoStep(sql, adminName);
  });

  test.afterAll(async () => {
    await sql('DELETE FROM users WHERE username = ANY($1)', [[adminName, memberName]]);
  });

  test('statistics and accounts: suspend and restore a member', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop', 'one full run is enough');
    await page.goto('/login?next=/admin');
    await page.getByLabel('Username or email').fill(adminName);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Log in' }).click();
    await enterTwoStepCode(page, sql, adminName);

    await expect(page.getByRole('heading', { name: 'Statistics' })).toBeVisible();
    // Administrators reach their pages from the header on every page
    const adminLink = page.getByRole('banner').getByRole('link', { name: /^Admin/ });
    await expect(adminLink).toHaveAttribute('aria-current', 'page');
    await page.goto('/about');
    await adminLink.click();
    await expect(page).toHaveURL(/\/admin\/stats$/);
    await expect(page.getByRole('heading', { name: 'Activity, last 30 days' })).toBeVisible();
    await expect(page.getByRole('img', { name: /Daily uploads for the last 30 days/ })).toBeVisible();
    let results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    expect(results.violations.map((v) => v.id)).toEqual([]);

    await page.getByRole('navigation', { name: 'Administration' }).getByRole('link', { name: 'Accounts' }).click();
    await page.getByLabel('Find an account').fill(memberName);
    await page.getByRole('button', { name: 'Search' }).last().click();
    const row = page.getByRole('row', { name: new RegExp(memberName) });
    await row.getByText('Suspend…').click();
    await row.getByLabel(`Reason, emailed to ${memberName}`).fill('E2E: testing suspension.');
    await row.getByRole('button', { name: 'Suspend account' }).click();
    await expect(row.getByText('Suspended', { exact: true })).toBeVisible();
    results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    expect(results.violations.map((v) => v.id)).toEqual([]);

    await row.getByRole('button', { name: `Restore ${memberName}` }).click();
    await expect(row.getByText('Active', { exact: true })).toBeVisible();
  });
});
