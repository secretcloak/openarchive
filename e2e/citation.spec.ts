import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { Client } from 'pg';
import { normalizeUrl } from '../src/lib/archive-url';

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

test.describe('citations (FR-10)', () => {
  const created: string[] = [];

  test.afterAll(async () => {
    await sql('DELETE FROM snapshots WHERE url = ANY($1)', [created]);
  });

  test('pick a style for an item, copy it, and download BibTeX and RIS', async ({ page, context, browserName }) => {
    const { rows } = await sql(`SELECT slug, title FROM items WHERE status = 'approved' AND creator IS NOT NULL ORDER BY id LIMIT 1`);
    test.skip(!rows.length, 'needs the demo items (npm run db:seed)');
    const { slug, title } = rows[0];
    await page.goto(`/items/${slug}`);

    // Zotero and Google Scholar read these
    await expect(page.locator('meta[name="citation_title"]')).toHaveAttribute('content', title);

    const cite = page.locator('.cite');
    await expect(cite.getByRole('radio', { name: 'APA' })).toBeChecked();
    await expect(cite.locator('.cite-out[data-style="apa"]')).toBeVisible();
    await expect(cite.locator('.cite-out[data-style="mla"]')).toBeHidden();

    await cite.getByText('MLA', { exact: true }).click();
    const mla = cite.locator('.cite-out[data-style="mla"]');
    await expect(mla).toBeVisible();
    await expect(mla).toContainText(/Accessed \d{1,2} \w+\.? \d{4}\./);

    // Only Chromium needs (and knows) these permissions; Firefox and Safari allow copying on a click
    if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await mla.getByRole('button', { name: 'Copy MLA' }).click();
    await expect(mla.getByRole('button', { name: 'Copied' })).toBeVisible();

    // The choice is remembered on the next page
    await page.reload();
    await expect(page.locator('.cite').getByRole('radio', { name: 'MLA' })).toBeChecked();

    await page.locator('.cite').getByText('BibTeX', { exact: true }).click();
    const [bib] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Download .bib' }).click()]);
    expect(bib.suggestedFilename()).toMatch(/\.bib$/);

    const ris = await page.request.get(`/api/v1/items/${slug}/citation?format=ris`);
    expect(ris.headers()['content-type']).toContain('application/x-research-info-systems');
    expect(await ris.text()).toContain(`TI  - ${title}`);

    const a11y = await new AxeBuilder({ page }).include('.cite').analyze();
    expect(a11y.violations).toEqual([]);
  });

  test('an archived copy cites its capture date', async ({ page }, info) => {
    const { rows } = await sql('SELECT sha256 FROM resources LIMIT 1');
    test.skip(!rows.length, 'needs at least one stored file');
    const n = normalizeUrl(`https://cite-${info.project.name}-${Date.now().toString(36)}.example.org/`)!;
    const { url: pageUrl, host } = n;
    created.push(pageUrl);
    await sql(
      `INSERT INTO snapshots (url, url_key, host, final_url, http_status, title, html_sha256, text, captured_at)
       VALUES ($1, $2, $3, $1, 200, 'Citation test page', $4, 'text', '2026-03-04T05:06:07Z')`,
      [pageUrl, n.key, host, rows[0].sha256],
    );
    await page.goto(`/archive/20260304050607/${pageUrl}`);
    await page.getByText('Cite', { exact: true }).click();
    const apa = page.locator('.cite-out[data-style="apa"]');
    await expect(apa).toContainText(`${host}. (n.d.). Citation test page. Retrieved March 4, 2026, from`);
    await page.locator('.cite').getByText('Chicago', { exact: true }).click();
    await expect(page.locator('.cite-out[data-style="chicago"]')).toContainText('Archived March 4, 2026.');
  });
});
