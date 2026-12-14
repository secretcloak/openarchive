import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test.describe('empty states and error pages', () => {
  test('the 404 page offers a search and ways back', async ({ page }) => {
    const res = await page.goto('/items/no-such-item');
    expect(res?.status()).toBe(404);
    await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Go to the home page' })).toBeVisible();
    await page.getByRole('searchbox', { name: 'Search the library' }).last().fill('raven');
    await page.getByRole('button', { name: 'Search', exact: true }).last().click();
    await expect(page).toHaveURL(/\/search\?q=raven/);
  });

  test('a search with no results explains what to try next', async ({ page }) => {
    await page.goto('/search?q=zzqxqzzunlikelyword');
    const empty = page.locator('.empty');
    await expect(empty.getByRole('heading', { name: 'Nothing found' })).toBeVisible();
    await expect(empty.locator('.empty-icon svg')).toBeVisible();
    await expect(empty.getByRole('link', { name: 'browse everything' })).toBeVisible();
  });

  test('error pages pass axe in light and dark mode', async ({ page }) => {
    for (const colorScheme of ['light', 'dark'] as const) {
      // Reduced motion turns off colour transitions, so axe never measures a colour half-way through one
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
      await page.goto('/items/no-such-item');
      const a11y = await new AxeBuilder({ page }).analyze();
      expect(a11y.violations, colorScheme).toEqual([]);
    }
  });
});
