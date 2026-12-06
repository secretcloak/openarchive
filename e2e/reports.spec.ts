import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { Client } from 'pg';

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

test.describe('reports', () => {
  let slug: string;
  let title: string;

  test.beforeAll(async () => {
    // A published demo item (npm run db:seed)
    const { rows } = await sql(`SELECT slug, title FROM items WHERE status = 'approved' ORDER BY id LIMIT 1`);
    ({ slug, title } = rows[0]);
  });

  test.afterAll(async () => {
    await sql(`DELETE FROM reports WHERE details LIKE 'E2E:%'`);
  });

  test('a visitor reports an item and can follow it with the reference', async ({ page }) => {
    await page.goto(`/items/${slug}`);
    await page.getByRole('link', { name: 'Report a problem with this item' }).click();
    await expect(page.getByRole('heading', { name: 'Report a problem' })).toBeVisible();
    await expect(page.getByRole('link', { name: title })).toBeVisible();

    // Copyright asks for more
    await page.getByRole('radio', { name: /Copyright/ }).check();
    await expect(page.getByLabel('Rights holder’s name')).toBeVisible();
    await page.getByRole('radio', { name: /Wrong details/ }).check();
    await page.getByLabel('What is wrong, and where?').fill('E2E: the year on this item looks wrong.');
    await page.getByRole('button', { name: 'Send report' }).click();

    await expect(page.getByRole('heading', { name: 'Thank you, we received your report' })).toBeVisible();
    const reference = await page.getByLabel('Your reference number').inputValue();
    expect(reference).toMatch(/^OA-\w{4}-\w{4}$/);

    await page.getByRole('link', { name: 'Check its status' }).click();
    await expect(page.getByRole('heading', { name: `Report ${reference}` })).toBeVisible();
    await expect(page.getByText('Waiting for review')).toBeVisible();
  });

  test('report pages have no accessibility violations', async ({ page }) => {
    for (const path of [`/report?item=${slug}`, '/report/status?ref=OA-2222-2222']) {
      await page.goto(path);
      const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
      expect(results.violations, `${path}: ${results.violations.map((v) => v.id).join(', ')}`).toEqual([]);
    }
  });
});
