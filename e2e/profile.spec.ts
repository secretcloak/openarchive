import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { Client } from 'pg';
import { png } from '../scripts/sample-files';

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

test.describe('profiles and account (FR-04)', () => {
  const username = `pro_${Date.now().toString(36)}_${Math.floor(Math.random() * 1e4)}`;
  const password = 'correct horse battery';

  test.afterAll(async () => {
    await sql('DELETE FROM users WHERE username = $1', [username]);
  });

  test('edit the profile, see it in public, download the data, then delete the account', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop', 'one full run is enough');
    const checkA11y = async () => expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations.map((v) => v.id)).toEqual([]);

    await page.goto('/register');
    await page.getByLabel('Username').fill(username);
    await page.getByLabel('Email').fill(`${username}@example.org`);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
    await sql(`UPDATE users SET status = 'active' WHERE username = $1`, [username]);
    await page.goto('/login');
    await page.getByLabel('Username or email').fill(username);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Log in' }).click();
    await expect(page).not.toHaveURL(/\/login/);

    await page.goto('/account');
    // Without a picture the initials sit on a coloured circle (set by class: the CSP blocks style attributes)
    const initials = page.locator('.nav-user .avatar-initials');
    await expect(initials).toBeVisible();
    expect(await initials.evaluate((el) => getComputedStyle(el).backgroundColor)).not.toMatch(/^rgba\(0, 0, 0, 0\)$|^rgb\(242, 238, 230\)$/);
    await page.getByRole('link', { name: 'Edit profile' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Edit your profile' })).toBeVisible();
    await checkA11y();

    await page.getByLabel('Display name').fill('Rosa Park-Lee');
    await page.getByLabel('Bio').fill('I digitise family letters and old maps.');
    await page.getByRole('button', { name: 'Save profile' }).click();
    await expect(page.getByText('Your profile is saved.')).toBeVisible();

    await page.getByLabel('Choose a picture').setInputFiles({ name: 'me.png', mimeType: 'image/png', buffer: png(96, 96, (x, y) => [x * 2, y * 2, 160]) });
    await expect(page.getByRole('img', { name: 'Preview of your new picture' })).toBeVisible();
    await page.getByRole('button', { name: 'Save picture' }).click();
    await expect(page.getByText('Your new picture is saved.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Remove picture' })).toBeVisible();

    // The header shows the new name
    await expect(page.getByRole('banner').getByRole('link', { name: 'Rosa Park-Lee' })).toBeVisible();

    await page.goto(`/u/${username}`);
    await expect(page.getByRole('heading', { level: 1, name: 'Rosa Park-Lee' })).toBeVisible();
    await expect(page.getByText('I digitise family letters and old maps.')).toBeVisible();
    const pic = page.locator('.profile-head img.avatar');
    await expect(pic).toHaveAttribute('src', new RegExp(`/u/${username}/avatar\\?v=`));
    expect((await page.request.get((await pic.getAttribute('src'))!)).headers()['content-type']).toBe('image/png');
    await checkA11y();

    await page.goto('/account');
    const download = page.waitForEvent('download');
    await page.getByRole('link', { name: 'Download my data' }).click();
    const file = await download;
    expect(file.suggestedFilename()).toMatch(new RegExp(`^openarchive-${username}-.*\\.json$`));

    await page.getByRole('link', { name: 'Delete my account…' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Delete your account' })).toBeVisible();
    await checkA11y();
    await page.getByLabel(/Type your username/).fill('not-me');
    await page.getByLabel('Your password').fill(password);
    await page.getByRole('button', { name: 'Delete my account forever' }).click();
    await expect(page.getByText(`Type your username, ${username}, to confirm.`)).toBeVisible();

    await page.getByLabel(/Type your username/).fill(username);
    await page.getByLabel('Your password').fill(password);
    await page.getByRole('button', { name: 'Delete my account forever' }).click();
    await expect(page.getByRole('heading', { name: 'Your account has been deleted' })).toBeVisible();
    await expect(page.getByRole('banner').getByRole('link', { name: 'Log in' })).toBeVisible();
    expect((await page.request.get(`/u/${username}`)).status()).toBe(404);
  });
});
