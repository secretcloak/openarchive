import type { Page } from '@playwright/test';
import { seal, totpCode } from '../src/lib/totp';

/** The app secret the end-to-end server runs with (see playwright.config.ts). */
export const E2E_APP_SECRET = 'e2e-app-secret-0123456789abcdefghijklmnop';
/** Authenticator secret given to the test administrators, so the tests can make their codes. */
export const E2E_TOTP_SECRET = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';

/** SQL fragment values for an account with two-step login already on. */
export const sealedTotpSecret = () => seal(E2E_TOTP_SECRET, E2E_APP_SECRET);

type Sql = (text: string, params?: unknown[]) => Promise<unknown>;

/** Turns two-step login on for a test account directly in the database. */
export const enableTwoStep = (sql: Sql, username: string) =>
  sql(`UPDATE users SET totp_secret = $2, totp_enabled_at = now(), totp_last_step = NULL WHERE username = $1`, [username, sealedTotpSecret()]);

/** Answers the code step after the password. Clears the last-used step so repeated logins in one 30 s window work. */
export async function enterTwoStepCode(page: Page, sql: Sql, username: string) {
  await page.getByRole('heading', { name: 'Enter your code' }).waitFor();
  await sql('UPDATE users SET totp_last_step = NULL WHERE username = $1', [username]);
  await page.getByLabel('6-digit code').fill(totpCode(E2E_TOTP_SECRET));
  await page.getByRole('button', { name: 'Continue' }).click();
}
