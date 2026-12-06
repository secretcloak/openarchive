// Starts the production (standalone) build: copies static assets next to the server, then runs it.
import { cpSync, existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import path from 'node:path';

const out = '.next/standalone';
if (!existsSync(`${out}/server.js`)) {
  console.error('No production build found. Run `npm run build` first.');
  process.exit(1);
}
cpSync('.next/static', `${out}/.next/static`, { recursive: true });
if (existsSync('public')) cpSync('public', `${out}/public`, { recursive: true });

// The server runs inside .next/standalone; keep uploads in the project's storage folder
const env = { ...process.env, STORAGE_DIR: path.resolve(process.env.STORAGE_DIR ?? 'storage') };
const child = spawn(process.execPath, ['server.js'], { cwd: out, stdio: 'inherit', env });
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => child.kill(sig));
child.on('exit', (code) => process.exit(code ?? 0));
