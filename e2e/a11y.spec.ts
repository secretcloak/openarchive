import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

/** WCAG 2.2 AA checks across the public site, in light and dark mode (issue #6). */
const PAGES = ['/', '/search?q=the', '/library/texts', '/collections', '/archive', '/link-doctor', '/developers', '/reading', '/login', '/register', '/forgot-password', '/about', '/help', '/contact', '/privacy', '/terms', '/copyright', '/report'];
const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function axe(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  return violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}

test.describe('accessibility', () => {
  for (const colorScheme of ['light', 'dark'] as const) {
    test(`no WCAG 2.2 AA violations on public pages (${colorScheme})`, async ({ page }, info) => {
      test.skip(info.project.name !== 'desktop' && colorScheme === 'dark', 'dark mode checked on desktop');
      test.setTimeout(120_000);
      // Reduced motion turns off colour transitions, so axe never measures a colour half-way through one
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
      const problems: string[] = [];
      for (const path of PAGES) {
        await page.goto(path);
        for (const v of await axe(page)) problems.push(`${path} ${v}`);
      }
      expect(problems).toEqual([]);
    });
  }

  test('an item page passes, including its viewer and cite panel', async ({ page }) => {
    await page.goto('/search?q=the');
    const first = page.locator('.item-card h3 a').first();
    test.skip(!(await first.count()), 'needs the demo items');
    await first.click();
    await page.locator('h1.item-title').waitFor();
    expect(await axe(page)).toEqual([]);
  });

  test('keyboard users always see where focus is', async ({ page }, info) => {
    test.skip(!['desktop', 'firefox', 'webkit'].includes(info.project.name), 'keyboard checked on desktop browsers');
    for (const path of ['/', '/search?q=the', '/reading', '/login']) {
      await page.goto(path);
      for (let i = 0; i < 25; i++) {
        await page.keyboard.press('Tab');
        const visible = await page.evaluate(() => {
          const el = document.activeElement as HTMLElement | null;
          if (!el || el === document.body) return true;
          const s = getComputedStyle(el);
          const ring = (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2) || s.boxShadow !== 'none';
          // Some controls show focus on a wrapper (pill labels, cards)
          const wrapper = el.closest('label, .item-card, .option-row label, .choice, .hero-search, .dropzone');
          const wrapperRing = wrapper ? getComputedStyle(wrapper).outlineStyle !== 'none' : false;
          return ring || wrapperRing || `${el.tagName}.${el.className}`;
        });
        expect(visible, `${path}, tab ${i + 1}`).toBe(true);
      }
    }
  });

  test('content reflows at 320 px (400 % zoom) without sideways scrolling', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop', 'checked once');
    await page.setViewportSize({ width: 320, height: 640 });
    for (const path of ['/', '/search?q=the', '/reading', '/help', '/link-doctor']) {
      await page.goto(path);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), path).toBeLessThanOrEqual(0);
    }
  });
});
