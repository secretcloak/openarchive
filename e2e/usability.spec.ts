import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { Client } from 'pg';
import argon2 from 'argon2';
import { enableTwoStep, enterTwoStepCode } from './two-step';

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

/** The guided usability test (issue #10), from invite link to the results page. */
test.describe('usability test', () => {
  const tag = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
  const adminName = `uadm_${tag}`;
  const password = 'correct horse battery';
  let itemSlug: string;
  let itemTitle: string;
  let invited: string | undefined;

  test.beforeAll(async () => {
    await sql(`INSERT INTO users (username, email, password_hash, role, status) VALUES ($1, $2, $3, 'admin', 'active')`, [adminName, `${adminName}@example.org`, await argon2.hash(password)]);
    await enableTwoStep(sql, adminName);
    const { rows } = await sql(`SELECT slug, title FROM items WHERE status = 'approved' ORDER BY id LIMIT 1`);
    itemSlug = rows[0]?.slug;
    itemTitle = rows[0]?.title;
  });

  test.afterAll(async () => {
    // Left behind only if the test failed half-way
    if (invited) await sql('DELETE FROM study_sessions WHERE label = $1', [invited]);
    await sql('DELETE FROM users WHERE username = $1', [adminName]);
  });

  const bar = (page: Page) => page.getByRole('complementary', { name: 'Usability test' });

  async function finishTask(page: Page, ease: string, outcome = "I've done it") {
    await bar(page).getByRole('button', { name: outcome }).click();
    await expect(bar(page).getByRole('heading', { name: /how did it go/ })).toBeVisible();
    await bar(page).getByRole('radio', { name: ease }).check();
    await bar(page).getByRole('button', { name: /^Next/ }).click();
    await expect(bar(page).getByRole('heading', { name: /how did it go/ })).toHaveCount(0);
  }

  test('an invited participant does the six tasks and the SUS form; the results add up', async ({ page, browser }, info) => {
    test.skip(info.project.name !== 'desktop', 'one full run is enough');
    test.skip(!itemSlug, 'needs the demo data (npm run db:seed)');
    test.setTimeout(90_000);

    await page.goto('/login?next=/admin/usability');
    await page.getByLabel('Username or email').fill(adminName);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Log in' }).click();
    await enterTwoStepCode(page, sql, adminName);
    await expect(page.getByRole('heading', { name: 'Usability test', level: 1 })).toBeVisible();
    await page.getByRole('button', { name: 'Create an invite link' }).click();
    const link = (await page.locator('.study-invite code').textContent())!;
    const label = (await page.locator('.study-invite strong').textContent())!.replace('Invite link for ', '');
    invited = label;
    expect(link).toContain('/usability-test?invite=');

    // The participant, in their own browser
    const ctx = await browser.newContext();
    const p = await ctx.newPage();
    await p.goto(new URL(link).pathname + new URL(link).search);
    await expect(p.getByRole('heading', { name: 'Help us test OpenArchive' })).toBeVisible();
    expect((await new AxeBuilder({ page: p }).analyze()).violations).toEqual([]);
    await p.getByLabel(/I agree to take part/).check();
    await p.getByRole('button', { name: 'Start the test' }).click();

    // The bar follows the participant around the site
    await expect(bar(p).getByRole('heading', { name: 'Task 1 of 6' })).toBeVisible();
    await p.goto('/about');
    await expect(bar(p)).toContainText('public domain');
    expect((await new AxeBuilder({ page: p }).include('.study-bar').analyze()).violations).toEqual([]);
    await finishTask(p, '4 Easy');

    // 2: a pasted APA reference is checked by the site
    await p.goto(`/items/${itemSlug}`);
    const apa = (await p.locator('.cite-out[data-style="apa"]').textContent()) ?? '';
    await bar(p).getByLabel('Paste the reference here').fill(apa);
    await finishTask(p, '5 Very easy');

    // 3: giving up is fine too
    await expect(bar(p).getByRole('heading', { name: 'Task 3 of 6' })).toBeVisible();
    // Archiving needs a log-in, so the test account is shown from this task on
    await expect(bar(p).locator('.study-account')).toBeVisible();
    await finishTask(p, '2 Hard', "I'd give up here");

    // 4: the reading list is shown, and the right answer is recognised
    await expect(bar(p)).toContainText('/pages/seminar-2019');
    await bar(p).getByLabel('Which link is broken?').selectOption('2');
    await finishTask(p, '3 OK');

    // 5: the site reads the chosen reading preferences
    await p.goto('/reading');
    await p.getByRole('radio', { name: 'Dark', exact: true }).check();
    await p.getByRole('radio', { name: 'Larger', exact: true }).check();
    await expect(p.getByRole('status').filter({ hasText: 'Saved on this device.' })).toBeVisible();
    await finishTask(p, '4 Easy');

    // 6: log in with the test account from the bar and make the list
    const username = (await bar(p).locator('.study-account code').first().textContent())!;
    const testPassword = (await bar(p).locator('.study-account code').nth(1).textContent())!;
    await p.goto('/login');
    await p.getByLabel('Username or email').fill(username);
    await p.getByLabel('Password', { exact: true }).fill(testPassword);
    await p.getByRole('button', { name: 'Log in' }).click();
    await expect(p).not.toHaveURL(/\/login/);
    await p.goto(`/items/${itemSlug}`);
    await expect(p.getByRole('heading', { name: itemTitle, level: 1 })).toBeVisible();
    await p.getByText('Add to collection…').click();
    await p.getByLabel('New collection').fill('Essay sources');
    await p.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(p.getByText('In 1 collection.')).toBeVisible();
    await finishTask(p, '4 Easy');

    // The questionnaire
    await expect(p.getByRole('heading', { name: 'Last step: your opinion' })).toBeVisible();
    await expect(bar(p)).toHaveCount(0);
    expect((await new AxeBuilder({ page: p }).analyze()).violations).toEqual([]);
    const answers = [4, 2, 4, 1, 5, 2, 4, 2, 4, 1]; // 82.5, the worked example in docs/USABILITY.md
    const scale = ['Strongly disagree', 'Disagree', 'Neutral', 'Agree', 'Strongly agree'];
    for (const [i, a] of answers.entries()) {
      await p.locator('.sus-list > li').nth(i).getByRole('radio', { name: scale[a - 1], exact: true }).check();
    }
    await p.getByLabel(/most confusing/).fill('Finding the archive button took a while.');
    await p.getByRole('button', { name: 'Send my answers' }).click();
    await expect(p.getByRole('heading', { name: 'Thank you' })).toBeVisible();

    // The test account is gone, and the invite can't be used twice
    expect((await sql('SELECT 1 FROM users WHERE username = $1', [username])).rowCount).toBe(0);
    await p.goto(new URL(link).pathname + new URL(link).search);
    await expect(p.getByRole('heading', { name: "This link doesn't work" })).toBeVisible();
    await ctx.close();

    // The administrator sees the results
    await page.reload();
    const people = page.getByRole('region', { name: 'Participants' });
    const row = people.getByRole('row').filter({ has: page.getByRole('rowheader', { name: label, exact: true }) });
    await expect(row).toContainText('Finished');
    await expect(row).toContainText('82.5');
    await expect(row.getByRole('cell').nth(3)).toContainText('checked'); // task 2, the APA reference
    await expect(row.getByRole('cell').nth(4)).toContainText('gave up');
    await expect(row.getByRole('cell').nth(6)).toContainText('checked'); // task 5, dark and larger text
    await expect(row.getByRole('cell').nth(7)).toContainText('checked'); // task 6, the list exists
    await expect(page.getByRole('region', { name: 'What people said' }).getByRole('row').filter({ hasText: label })).toContainText('Finding the archive button took a while.');
    const csv = await page.request.get('/admin/usability/sus-results.csv');
    expect(await csv.text()).toContain(`${label},4,2,4,1,5,2,4,2,4,1`);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

    await row.getByRole('button', { name: `Delete ${label}` }).click();
    await expect(people.getByRole('rowheader', { name: label, exact: true })).toHaveCount(0);
  });

  test('without an invite there is no test, and the results page is for administrators', async ({ page, request }) => {
    await page.goto('/usability-test');
    await expect(page.getByRole('heading', { name: "This link doesn't work" })).toBeVisible();
    await expect(page.getByRole('complementary', { name: 'Usability test' })).toHaveCount(0);
    expect((await request.get('/admin/usability/sus-results.csv', { maxRedirects: 0 })).status()).not.toBe(200);
  });
});
