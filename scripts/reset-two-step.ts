/**
 * Removes two-step login from an account, for when an administrator has lost both their phone
 * and their recovery codes and no other administrator can reset it from the Accounts page.
 * Run it on the server, which proves you control the installation:
 *
 *   npm run two-step:reset -- <username> "reason"
 *
 * The production Docker image has no TypeScript tools; docs/DEPLOYMENT.md shows the same reset
 * as two SQL statements to run in the database container.
 */
import 'dotenv/config';
import { sql } from 'drizzle-orm';
import { db, pool, schema } from '@/db';
import { resetTwoStep } from '@/lib/server/two-step';

(async () => {
  const [username, reason = 'reset from the command line'] = process.argv.slice(2);
  if (!username) throw new Error('Usage: npm run two-step:reset -- <username> "reason"');
  const [u] = await db.select({ id: schema.users.id }).from(schema.users).where(sql`lower(${schema.users.username}) = ${username.toLowerCase()}`);
  if (!u) throw new Error(`No account called ${username}.`);
  await resetTwoStep(u.id, null, reason);
  console.log(`Two-step login removed from ${username}. They have been logged out and emailed, and must set it up again.`);
})()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
