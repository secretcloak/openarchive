import { expect, test } from '@playwright/test';

/** Pages must fit a 360 px phone screen with no sideways scrolling (issue #7). */
const PAGES = ['/', '/search?q=the', '/library/texts', '/collections', '/archive', '/link-doctor', '/developers', '/reading', '/login', '/register', '/help', '/privacy', '/contact'];

test.describe('small screens', () => {
  test.use({ viewport: { width: 360, height: 740 } });

  for (const path of PAGES) {
    test(`${path} fits 360 px`, async ({ page }, info) => {
      test.skip(!['mobile', 'iphone'].includes(info.project.name), 'checked in the phone projects');
      await page.goto(path);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow).toBeLessThanOrEqual(0);
    });
  }

  test('an item page fits 360 px', async ({ page }, info) => {
    test.skip(!['mobile', 'iphone'].includes(info.project.name), 'checked in the phone projects');
    await page.goto('/search?q=the');
    const first = page.locator('.item-card h3 a').first();
    test.skip(!(await first.count()), 'needs the demo items');
    await first.click();
    await expect(page.locator('h1.item-title')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  });
});
