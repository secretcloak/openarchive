import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, 'src'),
      // 'server-only' throws outside the Next.js server; tests run on the server side anyway
      'server-only': path.resolve(import.meta.dirname, 'tests/helpers/empty.ts'),
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    globalSetup: ['tests/helpers/global-setup.ts'],
    setupFiles: ['tests/helpers/setup.ts'],
    fileParallelism: false, // integration tests share one database
    testTimeout: 20_000,
    coverage: { provider: 'v8', include: ['src/lib/**', 'src/app/**/actions.ts'] },
  },
});
