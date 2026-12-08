import { defineConfig, devices } from '@playwright/test';
import { E2E_APP_SECRET } from './e2e/two-step';

/**
 * End-to-end tests in a real browser against a production build.
 * Locally: `npm run build && npm run build:worker && npm run test:e2e`. CI installs Chromium with `npx playwright install`.
 */
const PORT = 3100;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: 'retain-on-failure',
    ...(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {}),
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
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
