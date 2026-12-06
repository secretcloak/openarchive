import { runMigrations } from '../../src/db/migrate';

/** Applies migrations to the test database once before all tests. */
export default async function setup() {
  const url = process.env.TEST_DATABASE_URL ?? 'postgres://openarchive:openarchive@localhost:5432/openarchive_test';
  process.env.DATABASE_URL = url;
  await runMigrations(url);
}
