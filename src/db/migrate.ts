/**
 * Applies pending SQL migrations. Run with `npm run db:migrate`; the Docker image runs it on start.
 */
import path from 'node:path';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';

export async function runMigrations(
  url = process.env.DATABASE_URL ?? 'postgres://openarchive:openarchive@localhost:5432/openarchive',
) {
  const pool = new Pool({ connectionString: url });
  try {
    await migrate(drizzle(pool), { migrationsFolder: process.env.MIGRATIONS_DIR ?? path.join(process.cwd(), 'src/db/migrations') });
  } finally {
    await pool.end();
  }
}

if (process.argv[1] && process.argv[1].endsWith('migrate.ts')) {
  import('dotenv/config')
    .then(() => runMigrations())
    .then(() => console.log('migrations applied'))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
