// Bundles scripts/seed.ts for the Render image, with the same settings as scripts/build-worker.mjs.
import { build } from 'esbuild';
import path from 'node:path';

await build({
  entryPoints: ['scripts/seed.ts'],
  outfile: 'dist/seed.mjs',
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'esm',
  external: ['pg', 'pg-native', 'pino', 'argon2', 'nodemailer'],
  alias: { '@': path.resolve('src'), 'server-only': path.resolve('tests/helpers/empty.ts') },
  banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
  logLevel: 'warning',
});
console.log('built dist/seed.mjs');
