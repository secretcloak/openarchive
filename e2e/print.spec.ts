import { expect, test } from '@playwright/test';
import { Client } from 'pg';

const dbUrl = process.env.DATABASE_URL ?? 'postgres://openarchive:openarchive@localhost:5432/openarchive';

test.describe('print stylesheet', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'page.pdf only exists in Chromium');
  let slug: string;

  test.beforeAll(async () => {
    const client = new Client({ connectionString: dbUrl });
    await client.connect();
    ({ slug } = (await client.query(`SELECT slug FROM items WHERE status = 'approved' AND mime = 'text/plain' ORDER BY id LIMIT 1`)).rows[0]);
    await client.end();
  });

  test('an item prints its details and the chosen citation, without navigation', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop', 'print layout does not depend on the screen size');
    await page.goto(`/items/${slug}`);
    await page.getByText('MLA', { exact: true }).click();
    await page.emulateMedia({ media: 'print' });

    for (const hidden of ['.site-header', '.site-footer', '.side-actions', '.cite-styles', '.report-link']) {
      await expect(page.locator(hidden).first(), hidden).toBeHidden();
    }
    await expect(page.locator('.item-title')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'SHA-256 fingerprint' })).toBeVisible();
    await expect(page.locator('.cite-out[data-style="mla"]')).toBeVisible();
    await expect(page.locator('.cite-out[data-style="apa"]')).toBeHidden();
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(255, 255, 255)');

    // Dark reading preference still prints black on white
    await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
    expect(await page.locator('.item-title').evaluate((el) => getComputedStyle(el).color)).toBe('rgb(0, 0, 0)');
  });

  test('help and privacy print on A4 with link addresses written out', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop', 'print layout does not depend on the screen size');
    for (const path of ['/help', '/privacy']) {
      await page.goto(path);
      await page.emulateMedia({ media: 'print' });
      await expect(page.locator('.site-header')).toBeHidden();
      const pdf = await page.pdf({ format: 'A4', preferCSSPageSize: true });
      expect(pdf.byteLength, path).toBeGreaterThan(5_000);
      // No page is wider than A4: nothing sticks out sideways
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, path).toBeLessThanOrEqual(0);
    }
    const external = page.locator('main a[href^="http"]').first();
    if (await external.count()) {
      const after = await external.evaluate((a) => getComputedStyle(a, '::after').content);
      expect(after).toContain('(http');
    }
  });
});
