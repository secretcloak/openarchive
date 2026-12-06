import type { Instrumentation } from 'next';

/**
 * Runs once when the server starts: applies pending database migrations, so a fresh deploy
 * (for example `docker compose up`) is ready without a separate step. Set RUN_MIGRATIONS=false
 * to turn this off when migrations are run separately.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs' || process.env.RUN_MIGRATIONS === 'false') return;
  const { runMigrations } = await import('./db/migrate');
  await runMigrations();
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
