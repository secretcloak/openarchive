import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

// Uses the seeded sample items ("The Gettysburg Address", "Pride and Prejudice, Chapter 1").
test.describe('header search suggestions', () => {
  test('suggests matching titles and opens one with the keyboard', async ({ page }) => {
    await page.goto('/library');
    const box = page.getByRole('combobox', { name: 'Search the library' });
    await box.fill('gettys');
    const list = page.getByRole('listbox', { name: 'Search suggestions' });
    await expect(list).toBeVisible();
    await expect(box).toHaveAttribute('aria-expanded', 'true');
    const option = list.getByRole('option', { name: /Gettysburg Address/ });
    await expect(option).toBeVisible();
    await expect(option.locator('mark')).toHaveText(/gettys/i);

    await box.press('ArrowDown');
    await expect(list.getByRole('option').first()).toHaveAttribute('aria-selected', 'true');
    const activeId = await list.getByRole('option').first().getAttribute('id');
    await expect(box).toHaveAttribute('aria-activedescendant', activeId!);

    await box.press('Enter');
    await expect(page).toHaveURL(/\/items\/the-gettysburg-address/);
  });

  test('Escape closes the list, Enter without a choice runs a full search', async ({ page }) => {
    await page.goto('/library');
    const box = page.getByRole('combobox', { name: 'Search the library' });
    await box.fill('pride');
    await expect(page.getByRole('listbox', { name: 'Search suggestions' })).toBeVisible();
    await box.press('Escape');
    await expect(page.getByRole('listbox', { name: 'Search suggestions' })).toBeHidden();
    await expect(box).toHaveAttribute('aria-expanded', 'false');
    await expect(box).toHaveValue('pride');
    await box.press('Enter');
    await expect(page).toHaveURL(/\/search\?q=pride/);
  });

  test('a click on a suggestion opens the item', async ({ page }) => {
    await page.goto('/web');
    const box = page.getByRole('combobox', { name: 'Search the library' });
    await box.fill('pride and');
    await page.getByRole('option', { name: /Pride and Prejudice/ }).click();
    await expect(page).toHaveURL(/\/items\/pride-and-prejudice/);
  });

  test('says so when nothing matches, and passes axe while open', async ({ page }) => {
    await page.goto('/library');
    const box = page.getByRole('combobox', { name: 'Search the library' });
    await box.fill('zzqxq');
    await expect(page.locator('.suggest-empty')).toBeVisible();
    await expect(box).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByRole('status').filter({ hasText: 'No matching titles.' })).toBeAttached();

    await box.fill('the');
    await expect(page.getByRole('listbox', { name: 'Search suggestions' })).toBeVisible();
    for (const colorScheme of ['light', 'dark'] as const) {
      // Reduced motion turns off colour transitions, so axe never measures a colour half-way through one
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
      const a11y = await new AxeBuilder({ page }).include('.header-search').analyze();
      expect(a11y.violations, colorScheme).toEqual([]);
    }
  });

  test('only asks the server after a pause in typing', async ({ page }) => {
    await page.goto('/library');
    let calls = 0;
    page.on('request', (r) => {
      if (r.url().includes('/api/v1/items?q=')) calls += 1;
    });
    const box = page.getByRole('combobox', { name: 'Search the library' });
    await box.pressSequentially('gettysburg', { delay: 40 });
    await expect(page.getByRole('listbox', { name: 'Search suggestions' })).toBeVisible();
    expect(calls).toBeLessThanOrEqual(2);
  });
});
