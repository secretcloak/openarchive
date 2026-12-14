import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { Client } from 'pg';

const dbUrl = process.env.DATABASE_URL ?? 'postgres://openarchive:openarchive@localhost:5432/openarchive';

/** Keys pressed before the page's JavaScript has started would be lost, as they would for a person. */
const shortcutsReady = (page: Page) => expect(page.locator('html[data-shortcuts="ready"]')).toBeAttached();

test.describe('keyboard shortcuts', () => {
  test.skip(({ isMobile }) => isMobile, 'phones have no keyboard shortcuts');

  test('/ jumps to search, but never while typing', async ({ page }) => {
    await page.goto('/about');
    await shortcutsReady(page);
    await page.locator('body').press('/');
    const box = page.getByRole('combobox', { name: 'Search the library' });
    await expect(box).toBeFocused();
    await box.pressSequentially('a/b?g');
    await expect(box).toHaveValue('a/b?g');
    await expect(page.getByRole('dialog')).toBeHidden();
  });

  test('? opens the list of shortcuts, which passes axe and gives focus back', async ({ page }) => {
    await page.goto('/about');
    await shortcutsReady(page);
    await page.locator('body').press('?');
    const dialog = page.getByRole('dialog', { name: 'Keyboard shortcuts' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('row', { name: /Jump to the search box/ })).toBeVisible();
    const a11y = await new AxeBuilder({ page }).include('.shortcuts-dialog').analyze();
    expect(a11y.violations).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();

    // The footer hint opens it too
    await page.getByRole('button', { name: /for keyboard shortcuts/ }).click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Close' }).click();
    await expect(page.getByRole('button', { name: /for keyboard shortcuts/ })).toBeFocused();
  });

  test('g then a letter goes to a section; modifier keys are left alone', async ({ page }) => {
    await page.goto('/about');
    await shortcutsReady(page);
    await page.keyboard.press('g');
    await page.keyboard.press('l');
    await expect(page).toHaveURL(/\/library$/);
    await page.keyboard.press('g');
    await page.keyboard.press('r');
    await expect(page).toHaveURL(/\/reading$/);
    await page.keyboard.press('g');
    await page.keyboard.press('h');
    await expect(page).toHaveURL(/\/$/);
    await page.goto('/about');
    await shortcutsReady(page);
    await page.keyboard.press('Control+/');
    await expect(page.getByRole('combobox', { name: 'Search the library' })).not.toBeFocused();
  });

  test('[ and ] step between archived copies', async ({ page }) => {
    const client = new Client({ connectionString: dbUrl });
    await client.connect();
    const { rows } = await client.query(`SELECT url FROM snapshots WHERE NOT hidden GROUP BY url HAVING count(*) >= 2 ORDER BY url LIMIT 1`);
    await client.end();
    test.skip(rows.length === 0, 'needs a page with two archived copies');
    await page.goto(`/web?url=${encodeURIComponent(rows[0].url)}`);
    await shortcutsReady(page);
    await page.getByRole('link', { name: / at \d\d:\d\d UTC/ }).first().click();
    await expect(page).toHaveURL(/\/archive\/\d{14}\//);
    const newest = page.url();
    await expect(page.getByRole('link', { name: '← Older' })).toBeVisible();
    await page.locator('body').press('[');
    await expect(page).not.toHaveURL(newest);
    await page.locator('body').press(']');
    await expect(page).toHaveURL(newest);
  });
});
