import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

test.describe('Developer API reference (FR-28)', () => {
  test('documents every endpoint and lets visitors try a read-only call', async ({ page }) => {
    await page.goto('/developers');
    await expect(page.getByRole('heading', { level: 1, name: 'OpenArchive API' })).toBeVisible();
    for (const name of ['Search published items', 'Get one item', 'List the copies of a page', 'Compare two copies', 'Archive a page', 'Check links']) {
      await expect(page.getByRole('heading', { level: 3, name })).toBeVisible();
    }
    let results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
    expect(results.violations.map((v) => v.id)).toEqual([]);

    const op = page.locator('#search-items');
    await op.getByText('Try it in your browser').click();
    await op.getByRole('button', { name: 'Send request' }).click();
    await expect(op.locator('.try-result .status-pill')).toHaveText('200');
    await expect(op.locator('.try-result pre')).toContainText('"meta"');
    results = await new AxeBuilder({ page }).withTags(WCAG).include('#search-items').analyze();
    expect(results.violations.map((v) => v.id)).toEqual([]);

    const spec = await page.request.get('/api/v1/openapi.json');
    expect(spec.ok()).toBe(true);
    expect((await spec.json()).openapi).toBe('3.1.0');
  });

  test('the footer links to it', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('contentinfo').getByRole('link', { name: 'Developer API' }).click();
    await expect(page).toHaveURL(/\/developers$/);
  });
});
