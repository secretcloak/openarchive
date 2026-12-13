import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

/** Opens the seeded "Dunes at Dusk" image item. */
async function openImageItem(page: Page) {
  const res = await page.request.get('/api/v1/items?q=Dunes+at+Dusk&limit=1');
  const { data } = (await res.json()) as { data: { id: string }[] };
  await page.goto(`/items/${data[0].id}`);
}

function scaleOf(page: Page) {
  return page.locator('.image-stage img').evaluate((img) => new DOMMatrix(getComputedStyle(img).transform).a);
}

test.describe('zoomable image viewer', () => {
  test('opens from the Zoom button, zooms with keys and buttons, and returns focus', async ({ page }) => {
    await openImageItem(page);
    const opener = page.getByRole('button', { name: 'Zoom', exact: true });
    await opener.click();
    const dialog = page.getByRole('dialog', { name: 'Dunes at Dusk' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Close viewer' })).toBeFocused();
    const level = dialog.getByRole('status', { name: 'Zoom level' });
    await expect(level).toHaveText('100%');

    await dialog.getByRole('button', { name: 'Zoom in' }).click();
    await expect(level).toHaveText('125%');
    await page.keyboard.press('+');
    await expect(level).toHaveText('156%');
    await expect.poll(() => scaleOf(page)).toBeCloseTo(1.5625, 2);
    await page.keyboard.press('-');
    await expect(level).toHaveText('125%');
    await page.keyboard.press('0');
    await expect(level).toHaveText('100%');
    await expect(dialog.getByRole('button', { name: 'Zoom out' })).toHaveAttribute('aria-disabled', 'true');

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();
  });

  test('arrow keys move a zoomed image but never past its edges', async ({ page }) => {
    await openImageItem(page);
    await page.getByRole('button', { name: 'Zoom', exact: true }).click();
    const img = page.locator('.image-stage img');
    // At 100% the image fits, so it cannot move.
    await page.keyboard.press('ArrowLeft');
    expect(await img.evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).e)).toBe(0);
    for (let i = 0; i < 6; i++) await page.keyboard.press('+');
    await page.keyboard.press('ArrowLeft');
    await expect.poll(() => img.evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).e)).toBeGreaterThan(0);
    for (let i = 0; i < 60; i++) await page.keyboard.press('ArrowLeft');
    const box = await img.boundingBox();
    const stage = await page.locator('.image-stage').boundingBox();
    expect(box!.x).toBeLessThanOrEqual(stage!.x + 1); // the left edge stays at or past the stage edge
  });

  test('a click on the image opens it, a double click zooms in, a drag pans', async ({ page, isMobile }) => {
    test.skip(isMobile, 'mouse gestures');
    await openImageItem(page);
    await page.locator('.image-frame img').click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    const stage = page.locator('.image-stage');
    await stage.dblclick();
    await expect(dialog.getByRole('status', { name: 'Zoom level' })).toHaveText('250%');
    const b = (await stage.boundingBox())!;
    const before = await page.locator('.image-stage img').evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).e);
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width / 2 + 80, b.y + b.height / 2, { steps: 5 });
    await page.mouse.up();
    await expect
      .poll(() => page.locator('.image-stage img').evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).e))
      .toBeGreaterThan(before);
    await page.mouse.wheel(0, 400);
    await expect(dialog.getByRole('status', { name: 'Zoom level' })).toHaveText('200%');
    await dialog.getByRole('button', { name: 'Close viewer' }).click();
    await expect(dialog).toBeHidden();
  });

  test('the open viewer passes axe', async ({ page }) => {
    await openImageItem(page);
    await page.getByRole('button', { name: 'Zoom', exact: true }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    const a11y = await new AxeBuilder({ page }).include('.image-dialog').analyze();
    expect(a11y.violations).toEqual([]);
  });
});
