import type { Instrumentation } from 'next';

/**
 * Runs once when the server starts: applies pending database migrations, so a fresh deploy
 * (for example `docker compose up`) is ready without a separate step. Set RUN_MIGRATIONS=false
 * to turn this off when migrations are run separately.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  // Two-step login secrets are encrypted with APP_SECRET: refuse to start without it in production
  if (process.env.NODE_ENV === 'production' && (process.env.APP_SECRET ?? '').length < 32) {
    throw new Error('APP_SECRET must be set to at least 32 random characters. Generate one with: openssl rand -base64 32');
  }
  if (process.env.RUN_MIGRATIONS !== 'false') {
    const { runMigrations } = await import('./db/migrate');
    await runMigrations();
  }
  if (process.env.STORAGE_BACKUP === 'database') {
    const { restoreFiles } = await import('./lib/server/storage');
    const { logger } = await import('./lib/server/logger');
    logger.info({ files: await restoreFiles() }, 'stored files restored from the database');
  }
}

/** Logs server errors as structured JSON with the request path (NFR-20). */
export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { logger } = await import('./lib/server/logger');
  logger.error(
    { err, path: request.path, method: request.method, route: context.routePath, kind: context.routeType },
    'request failed',
  );
};
