import { expect, test, type Page } from '@playwright/test';
import { Client } from 'pg';

/**
 * Visual regression tests (issue #17). Run with `npm run test:visual`; update the baselines on
 * purpose with `npm run test:visual -- --update-snapshots`. Everything that changes with the data
 * (counts, dates, lists of latest items) is masked, so only design changes make a test fail.
 */
const dbUrl = process.env.DATABASE_URL ?? 'postgres://openarchive:openarchive@localhost:5432/openarchive';
/** One account per project, so the desktop and 360 px runs can't trip over each other. */
const userFor = (project: string) => `vis_${project.replace(/\W/g, '_')}`.slice(0, 30);
const password = 'visual tests only 123';

async function sql(text: string, params: unknown[] = []) {
  const client = new Client({ connectionString: dbUrl });
  await client.connect();
  try {
    return await client.query(text, params);
  } finally {
    await client.end();
  }
}

let textItem: string;
let imageItem: string;

test.afterAll(async ({}, info) => {
  await sql('DELETE FROM users WHERE username = $1', [userFor(info.project.name)]);
});

test.beforeAll(async () => {
  textItem = (await sql(`SELECT slug FROM items WHERE status = 'approved' AND title = 'The Gettysburg Address' LIMIT 1`)).rows[0]?.slug;
  imageItem = (await sql(`SELECT slug FROM items WHERE status = 'approved' AND title = 'Dunes at Dusk' LIMIT 1`)).rows[0]?.slug;
});

/** Waits until fonts and images are ready, so the shot is the same every time. */
async function settle(page: Page) {
  await page.waitForLoadState('networkidle');
  await page.evaluate(async () => {
    await document.fonts.ready;
    // Lazy images far below the fold never load, so don't wait for them
    const pending = [...document.images].filter((i) => !i.complete && i.loading !== 'lazy');
    await Promise.all(pending.map((i) => new Promise((r) => { i.onload = i.onerror = r; })));
  });
}

/** Parts of pages that change with the data rather than the design. */
const DYNAMIC = ['.item-grid', '.hero-stats', '.cat-count', '.featured-desc', '.stats-row', 'time', '.results-count'];

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`${colorScheme} mode`, () => {
    test.use({ colorScheme });

    const shoot = async (page: Page, name: string, extraMask: string[] = []) => {
      await settle(page);
      await expect(page).toHaveScreenshot(`${name}-${colorScheme}.png`, {
        mask: [...DYNAMIC, ...extraMask].map((s) => page.locator(s)),
      });
    };

    test('home', async ({ page }) => {
      await page.goto('/');
      await shoot(page, 'home');
    });

    test('search results', async ({ page }) => {
      await page.goto('/search?q=gettysburg');
      await shoot(page, 'search', ['.results-bar']);
    });

    test('item page with text', async ({ page }) => {
      test.skip(!textItem, 'needs the demo data (npm run db:seed)');
      await page.goto(`/items/${textItem}`);
      await shoot(page, 'item-text');
    });

    test('item page with an image', async ({ page }) => {
      test.skip(!imageItem, 'needs the demo data (npm run db:seed)');
      await page.goto(`/items/${imageItem}`);
      await shoot(page, 'item-image');
    });

    test('cite panel', async ({ page }) => {
      test.skip(!textItem, 'needs the demo data (npm run db:seed)');
      await page.goto(`/items/${textItem}`);
      await settle(page);
      const panel = page.locator('.side-card').filter({ has: page.getByRole('heading', { name: 'Cite and share' }) });
      await panel.scrollIntoViewIfNeeded();
      await expect(panel).toHaveScreenshot(`cite-${colorScheme}.png`);
    });

    test('archive timeline with no copies yet', async ({ page }) => {
      await page.goto('/web?url=https%3A%2F%2Fexample.com%2Fvisual-test-never-archived');
      await shoot(page, 'timeline-empty');
    });

    test('Link Doctor', async ({ page }) => {
      await page.goto('/link-doctor');
      await shoot(page, 'link-doctor');
    });

    test('reading preferences', async ({ page }) => {
      await page.goto('/reading');
      await shoot(page, 'reading');
    });

    test('log in', async ({ page }) => {
      await page.goto('/login');
      await shoot(page, 'login');
    });

    test('page not found', async ({ page }) => {
      await page.goto('/items/visual-test-no-such-item');
      await shoot(page, 'not-found');
    });

    test('upload, first step', async ({ page }, info) => {
      const username = userFor(info.project.name);
      // Signs up once, then marks the account active in the database, so this test needs no email
      await page.goto('/register');
      if (!(await sql('SELECT 1 FROM users WHERE username = $1', [username])).rowCount) {
        await sql(`DELETE FROM rate_limits WHERE key LIKE 'mail:%' OR key LIKE 'register:%'`).catch(() => undefined);
        await page.getByLabel('Username').fill(username);
        await page.getByLabel('Email').fill(`${username}@example.org`);
        await page.getByLabel('Password', { exact: true }).fill(password);
        await page.getByRole('button', { name: 'Create account' }).click();
        await page.getByRole('heading', { name: 'Check your email' }).waitFor();
        await sql(`UPDATE users SET status = 'active' WHERE username = $1`, [username]);
      }
      await page.goto('/login?next=/upload');
      await page.getByLabel('Username or email').fill(username);
      await page.getByLabel('Password', { exact: true }).fill(password);
      await page.getByRole('button', { name: 'Log in' }).click();
      await expect(page.getByRole('heading', { name: 'Upload to the library' })).toBeVisible();
      await shoot(page, 'upload', ['.nav-user']);
    });
  });
}
