import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test.describe('style guide', () => {
  test('shows the design system from the live CSS and passes axe in both modes', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop', 'one run is enough');
    await page.goto('/styleguide');
    await expect(page.getByRole('heading', { level: 1, name: 'Style guide' })).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);

    // Every contrast pair passes, read from the real CSS
    const ratios = page.getByRole('table').first().locator('tbody tr td:nth-child(5)');
    await expect(ratios.first()).toHaveText(/✓/);
    expect(await ratios.filter({ hasText: '✗' }).count()).toBe(0);

    for (const mode of ['Light', 'Dark'] as const) {
      await page.getByRole('button', { name: mode, exact: true }).click();
      await expect(page.locator('html')).toHaveAttribute('data-theme', mode.toLowerCase());
      await expect(ratios.first()).toHaveText(/✓/);
      expect(await ratios.filter({ hasText: '✗' }).count(), mode).toBe(0);
      const a11y = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
      expect(a11y.violations.map((v) => `${v.id}: ${v.nodes[0]?.target}`), mode).toEqual([]);
    }

    // Leaving the page puts the reader's own colours back
    await page.goto('/about');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'system');
  });

  test('is left out of the sitemap', async ({ request }) => {
    const sitemap = await (await request.get('/sitemap.xml')).text();
    expect(sitemap).not.toContain('/styleguide');
  });
});
