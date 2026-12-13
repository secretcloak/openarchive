import { defineConfig, devices } from '@playwright/test';
import { E2E_APP_SECRET } from './e2e/two-step';

/**
 * End-to-end tests in a real browser against a production build.
 * Locally: `npm run build && npm run build:worker && npm run test:e2e`. CI installs Chromium with `npx playwright install`.
 */
const PORT = 3100;

/**
 * Visual regression tests (e2e/visual.spec.ts) run only with VISUAL=1, through `npm run test:visual`.
 * Screenshots depend on the fonts of the machine, so each environment keeps its own baseline:
 * VISUAL_ENV=local (the default) for developers, VISUAL_ENV=ci inside the Playwright Docker image.
 */
const VISUAL = !!process.env.VISUAL;
const VISUAL_ENV = process.env.VISUAL_ENV ?? 'local';

/**
 * Firefox and WebKit (Safari's engine) run only with BROWSERS=1, through `npm run test:browsers`.
 * They need `npx playwright install firefox webkit` once. See docs/BROWSERS.md.
 */
const BROWSERS = !!process.env.BROWSERS;
/** An installed Chrome instead of Playwright's own Chromium; applies to the Chromium projects only. */
const chrome = process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {};

function projects() {
  if (VISUAL) {
    return [
      { name: 'visual-desktop', testMatch: 'visual.spec.ts', use: { ...devices['Desktop Chrome'], ...chrome, viewport: { width: 1280, height: 800 } } },
      { name: 'visual-360', testMatch: 'visual.spec.ts', use: { ...devices['Pixel 7'], ...chrome, viewport: { width: 360, height: 740 } } },
    ];
  }
  if (BROWSERS) {
    return [
      { name: 'firefox', testIgnore: 'visual.spec.ts', use: { ...devices['Desktop Firefox'] } },
      { name: 'webkit', testIgnore: 'visual.spec.ts', use: { ...devices['Desktop Safari'] } },
      { name: 'iphone', testIgnore: 'visual.spec.ts', use: { ...devices['iPhone 14'] } },
    ];
  }
  return [
    { name: 'desktop', testIgnore: 'visual.spec.ts', use: { ...devices['Desktop Chrome'], ...chrome } },
    { name: 'mobile', testIgnore: 'visual.spec.ts', use: { ...devices['Pixel 7'], ...chrome } },
  ];
}

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: 'retain-on-failure',
  },
  snapshotPathTemplate: `{testDir}/__screenshots__/${VISUAL_ENV}/{projectName}/{arg}{ext}`,
  expect: { toHaveScreenshot: { animations: 'disabled', caret: 'hide', threshold: 0.05, maxDiffPixels: 40 } },
  projects: projects(),
  webServer: [
    {
      command: `node scripts/start-standalone.mjs`,
      url: `http://127.0.0.1:${PORT}/healthz`,
      reuseExistingServer: !process.env.CI,
      env: { PORT: String(PORT), HOSTNAME: '127.0.0.1', APP_URL: `http://127.0.0.1:${PORT}`, APP_SECRET: E2E_APP_SECRET },
    },
    {
      // The web archive capture worker (`npm run build:worker` first). The test-only switch lets it
      // capture the small site the tests serve on 127.0.0.1; it is refused outside NODE_ENV=test.
      command: 'node dist/worker.mjs',
      wait: { stdout: /capture worker started/ },
      env: { NODE_ENV: 'test', ARCHIVE_ALLOW_PRIVATE_FOR_TESTS: '1', STORAGE_DIR: 'storage', LOG_LEVEL: 'info' },
    },
  ],
});
