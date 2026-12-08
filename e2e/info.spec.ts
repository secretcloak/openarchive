import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { Client } from 'pg';
import argon2 from 'argon2';
import { enableTwoStep, enterTwoStepCode } from './two-step';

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

const PAGES = [
  ['/about', 'A library that keeps its sources.'],
  ['/help', 'Help & FAQ'],
  ['/contact', 'Contact us'],
  ['/terms', 'Terms of use'],
  ['/privacy', 'Privacy'],
  ['/copyright', 'Copyright & takedowns'],
] as const;

test.describe('information pages (FR-29)', () => {
  test('every page is reachable from the footer, has a menu and passes accessibility checks', async ({ page }) => {
    for (const [path, heading] of PAGES) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
      const menu = page.getByRole('navigation', { name: 'About this site' });
      await expect(menu.locator('[aria-current="page"]')).toHaveAttribute('href', path);
      await expect(page.locator(`footer a[href="${path}"]`)).toHaveCount(1);
      const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
      expect(results.violations, `${path}: ${results.violations.map((v) => v.id).join(', ')}`).toEqual([]);
    }
  });

  test('FAQ answers open and can be linked to directly', async ({ page }) => {
    await page.goto('/help#how-archive');
    const faq = page.locator('details#how-archive');
    await faq.locator('summary').click();
    await expect(faq.getByRole('link', { name: 'Archive a page' })).toBeVisible();
  });
});

test.describe('contact form (FR-29)', () => {
  const tag = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
  const adminName = `cadm_${tag}`;
  const password = 'correct horse battery';

  test.beforeAll(async () => {
    await sql(`INSERT INTO users (username, email, password_hash, role, status) VALUES ($1, $2, $3, 'admin', 'active')`,
      [adminName, `${adminName}@example.org`, await argon2.hash(password)]);
    await enableTwoStep(sql, adminName);
  });

  test.afterAll(async () => {
    await sql(`DELETE FROM contact_messages WHERE message LIKE 'E2E ${tag}%'`);
    await sql('DELETE FROM users WHERE username = $1', [adminName]);
  });

  test('a visitor writes in and an administrator handles it', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop', 'one full run is enough');
    await sql(`DELETE FROM rate_limits WHERE key LIKE 'contact:%'`);
    await page.goto('/contact');
    await page.getByRole('button', { name: 'Send message' }).click();
    await expect(page.getByText('Choose what your message is about.')).toBeVisible();
    await expect(page.getByText('Enter your name.')).toBeVisible();

    await page.getByLabel('What is it about?').selectOption({ label: 'Accessibility problem' });
    await page.getByLabel('Your name').fill('Ada Visitor');
    await page.getByLabel('Email').fill('ada@example.org');
    await page.getByLabel('Message').fill(`E2E ${tag}: the search filters are hard to use with a screen reader.`);
    await page.getByRole('button', { name: 'Send message' }).click();
    await expect(page.getByRole('heading', { name: 'Message sent' })).toBeVisible();

    await page.goto('/login?next=/admin/messages');
    await page.getByLabel('Username or email').fill(adminName);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Log in' }).click();
    await enterTwoStepCode(page, sql, adminName);
    await expect(page.getByRole('heading', { name: 'Messages' })).toBeVisible();
    const card = page.locator('li', { hasText: `E2E ${tag}` });
    await expect(card.getByText('Accessibility problem')).toBeVisible();
    await expect(card.getByRole('link', { name: 'Reply by email' })).toHaveAttribute('href', /^mailto:ada@example\.org/);
    const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
    expect(results.violations.map((v) => v.id)).toEqual([]);
    await card.getByRole('button', { name: 'Mark as handled' }).click();
    await expect(card.getByText('Marked as handled.')).toBeVisible();
  });
});

test.describe('search engines (FR-30)', () => {
  test('robots.txt, sitemap.xml and the share preview image are public', async ({ request }) => {
    const robots = await request.get('/robots.txt');
    expect(robots.ok()).toBe(true);
    const body = await robots.text();
    expect(body).toContain('Disallow: /admin');
    expect(body).toMatch(/Sitemap: https?:\/\/[^\s]+\/sitemap\.xml/);

    const sitemap = await request.get('/sitemap.xml');
    expect(sitemap.ok()).toBe(true);
    const xml = await sitemap.text();
    expect(xml).toContain('<urlset');
    expect(xml).toContain('/about</loc>');
    expect(xml).toMatch(/\/items\/[^<]+<\/loc>/);

    const og = await request.get('/opengraph-image');
    expect(og.ok()).toBe(true);
    expect(og.headers()['content-type']).toBe('image/png');
  });

  test('pages carry Open Graph tags and schema.org data', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('meta[property="og:image"]')).toHaveCount(1);
    const site = JSON.parse(await page.locator('script[type="application/ld+json"]').first().textContent() ?? '{}');
    expect(site).toMatchObject({ '@type': 'WebSite', potentialAction: { '@type': 'SearchAction' } });
    await page.goto('/about');
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/about$/);
  });
});
