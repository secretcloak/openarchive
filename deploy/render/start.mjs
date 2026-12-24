/**
 * Runs the whole site in one Render free web service: web app, demo content and capture worker.
 *
 * The free plan has no permanent disk: files vanish whenever the service sleeps or restarts. So
 * every stored file is also copied into PostgreSQL (table render_blobs) and put back on start.
 * Files are content-addressed and never change, so copying the ones not seen before is enough.
 */
import { spawn } from 'node:child_process';
import { mkdir, readdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const here = path.dirname(fileURLToPath(import.meta.url));
const blobs = path.join(process.env.STORAGE_DIR, 'blobs');
const port = process.env.PORT || '10000';
// Render tells the service its public address; a custom domain can be set with APP_URL
const childEnv = { ...process.env, PORT: port, APP_URL: process.env.APP_URL || process.env.RENDER_EXTERNAL_URL };
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
pool.on('error', (err) => console.error('database connection lost', err.message));

const SYNC_EVERY_MS = 5_000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const blobFile = (sha) => path.join(blobs, sha.slice(0, 2), sha.slice(2, 4), sha);
const saved = new Set();
const children = new Set();
let stopping = false;

async function restoreFiles() {
  await pool.query('CREATE TABLE IF NOT EXISTS render_blobs (sha256 text PRIMARY KEY, data bytea NOT NULL)');
  const { rows } = await pool.query('SELECT sha256 FROM render_blobs');
  for (const { sha256 } of rows) {
    const { rows: [row] } = await pool.query('SELECT data FROM render_blobs WHERE sha256 = $1', [sha256]);
    const dest = blobFile(sha256);
    await mkdir(path.dirname(dest), { recursive: true });
    await writeFile(`${dest}.tmp`, row.data);
    await rename(`${dest}.tmp`, dest);
    saved.add(sha256);
  }
  console.log(`restored ${rows.length} stored files`);
}

async function saveNewFiles() {
  const names = await readdir(blobs, { recursive: true }).catch(() => []);
  const onDisk = new Set(names.map((n) => path.basename(n)).filter((n) => /^[a-f0-9]{64}$/.test(n)));
  for (const sha of onDisk) {
    if (saved.has(sha)) continue;
    const data = await readFile(blobFile(sha)).catch(() => null);
    if (!data) continue; // deleted in the meantime
    await pool.query('INSERT INTO render_blobs VALUES ($1, $2) ON CONFLICT DO NOTHING', [sha, data]);
    saved.add(sha);
  }
  // Files the site has deleted (removed items, old avatars) must not come back on the next start
  for (const sha of saved) {
    if (onDisk.has(sha) || (await stat(blobFile(sha)).catch(() => null))) continue;
    await pool.query('DELETE FROM render_blobs WHERE sha256 = $1', [sha]);
    saved.delete(sha);
  }
}

function run(file, cwd, env = {}) {
  const child = spawn(process.execPath, [file], { cwd, stdio: 'inherit', env: { ...childEnv, ...env } });
  children.add(child);
  const done = new Promise((resolve) => child.on('exit', (code) => { children.delete(child); resolve(code ?? 1); }));
  return { child, done };
}

async function keepWorkerRunning() {
  while (!stopping) {
    const code = await run(path.join(here, 'worker.mjs'), here, { NODE_OPTIONS: '--max-old-space-size=128' }).done;
    if (stopping) return;
    console.error(`capture worker exited (${code}), restarting in 10 s`);
    await sleep(10_000);
  }
}

async function shutdown(code) {
  if (stopping) return;
  stopping = true;
  await saveNewFiles().catch((err) => console.error('could not save files', err.message));
  for (const c of children) c.kill('SIGTERM');
  process.exit(code);
}
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => shutdown(0));

await restoreFiles();
// The web app applies the database migrations itself when it starts
const web = run(path.join(here, '..', 'server.js'), path.join(here, '..'), { NODE_OPTIONS: '--max-old-space-size=256' });
web.done.then((code) => shutdown(code || 1));
while (!(await fetch(`http://127.0.0.1:${port}/healthz`).then((r) => r.ok, () => false))) await sleep(1000);

// Creates the admin account and demo items on the first start only
if ((await run(path.join(here, 'seed.mjs'), here).done) !== 0) console.error('adding demo content failed');
await saveNewFiles();
if (process.env.RUN_WORKER !== 'false') keepWorkerRunning();

while (!stopping) {
  await sleep(SYNC_EVERY_MS);
  if (!stopping) await saveNewFiles().catch((err) => console.error('could not save files', err.message));
}
