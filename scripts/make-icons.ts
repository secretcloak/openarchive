/**
 * Draws the app icons for the web app manifest (FR-31) from the brand mark.
 * Run after changing the logo: npx tsx scripts/make-icons.ts
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const root = path.join(__dirname, '..');
const mark = readFileSync(path.join(root, 'src/app/icon.svg'), 'utf8');

/** `padding` is the share of the canvas left around the mark: maskable icons need a safe zone. */
const icons = [
  { file: 'public/icons/icon-192.png', size: 192, padding: 0, rounded: true },
  { file: 'public/icons/icon-512.png', size: 512, padding: 0, rounded: true },
  { file: 'public/icons/maskable-512.png', size: 512, padding: 0.2, rounded: false },
  { file: 'src/app/apple-icon.png', size: 180, padding: 0.12, rounded: false },
];

(async () => {
  const browser = await chromium.launch({ channel: process.env.PW_CHANNEL });
  for (const icon of icons) {
    const page = await browser.newPage({ viewport: { width: icon.size, height: icon.size } });
    const inner = Math.round(icon.size * (1 - icon.padding * 2));
    // Full-bleed icons drop the rounded corners: the platform applies its own mask
    const svg = icon.rounded ? mark : mark.replace('rx="8"', 'rx="0"');
    await page.setContent(`<html><body style="margin:0;display:grid;place-items:center;width:${icon.size}px;height:${icon.size}px;background:${icon.rounded ? 'transparent' : '#1d3557'}">
      <div style="width:${inner}px;height:${inner}px">${svg.replace('<svg ', '<svg width="100%" height="100%" ')}</div></body></html>`);
    await page.screenshot({ path: path.join(root, icon.file), omitBackground: icon.rounded });
    await page.close();
  }
  await browser.close();
})();
