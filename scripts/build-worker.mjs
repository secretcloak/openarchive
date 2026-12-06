// Bundles the capture worker into one file for the production image (see Dockerfile.worker).
import { build } from 'esbuild';
import path from 'node:path';

await build({
  entryPoints: ['src/worker/index.ts'],
  outfile: 'dist/worker.mjs',
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'esm',
  sourcemap: true,
  // Native or heavy packages stay in node_modules
  external: ['playwright-core', 'pg', 'pg-native', 'pino', 'argon2', 'nodemailer'],
  alias: { '@': path.resolve('src'), 'server-only': path.resolve('tests/helpers/empty.ts') },
  banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
  logLevel: 'warning',
});
console.log('built dist/worker.mjs');
