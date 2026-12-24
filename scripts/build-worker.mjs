// Bundles the capture worker and the seed script for the production images
// (see Dockerfile.worker and Dockerfile.render).
import { build } from 'esbuild';
import path from 'node:path';

await build({
  entryPoints: { worker: 'src/worker/index.ts', seed: 'scripts/seed.ts' },
  outdir: 'dist',
  outExtension: { '.js': '.mjs' },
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
console.log('built dist/worker.mjs and dist/seed.mjs');
