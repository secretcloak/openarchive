'use strict';
const { migrate } = require('../../src/db/migrate');
const { pool } = require('../../src/db');

/** Applies migrations and empties every table except schema_migrations. */
async function resetDb() {
  await migrate();
  const { rows } = await pool.query(
    `SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> 'schema_migrations'`,
  );
  if (rows.length) {
    // audit_log is append-only, so TRUNCATE (which bypasses row triggers) is used
    await pool.query(`TRUNCATE ${rows.map((r) => `"${r.tablename}"`).join(', ')} RESTART IDENTITY CASCADE`);
  }
}

module.exports = { resetDb, pool };
