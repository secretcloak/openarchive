import 'server-only';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { env } from '@/lib/server/env';
import * as schema from './schema';

// Reuse one pool across hot reloads in development
const globalForDb = globalThis as unknown as { pgPool?: Pool };

export const pool =
  globalForDb.pgPool ?? new Pool({ connectionString: env.DATABASE_URL, max: 10, idleTimeoutMillis: 30_000 });
if (!env.isProd) globalForDb.pgPool = pool;

export const db = drizzle(pool, { schema, casing: 'snake_case' });
export { schema };
