/**
 * Capture worker (FR-18, FR-19, FR-23): queues scheduled recaptures, takes capture jobs from
 * PostgreSQL, renders each page in headless Chromium and stores the snapshot. Run one or more next to the web app:
 *
 *   npm run worker            (development)
 *   node dist/worker.mjs      (production image, see Dockerfile.worker)
 */
import 'dotenv/config';
import { chromium, type Browser } from 'playwright-core';
import { pool } from '@/db';
import { claimJob, completeJob, failJob, waitForJobs } from '@/lib/server/archive';
import { CaptureError, capturePage } from '@/lib/server/capture';
import { logger } from '@/lib/server/logger';
import { runRetention } from '@/lib/server/retention';
import { enqueueDueSchedules } from '@/lib/server/schedules';

const IDLE_WAIT_MS = 15_000;
const RETENTION_EVERY_MS = 60 * 60 * 1000;
let lastRetention = 0;
let stopping = false;
let browser: Browser | null = null;

async function getBrowser() {
  if (browser?.isConnected()) return browser;
  browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROMIUM_PATH || undefined,
    channel: process.env.CHROMIUM_PATH ? undefined : process.env.PW_CHANNEL || undefined,
    // Chromium's own sandbox stays on; the container runs as a non-root user
    args: ['--disable-dev-shm-usage'],
  });
  return browser;
}

/** Runs queued jobs until the queue is empty. Returns how many were processed. */
export async function drainQueue() {
  let processed = 0;
  for (;;) {
    if (stopping) return processed;
    const job = await claimJob();
    if (!job) return processed;
    processed += 1;
    const log = logger.child({ capture: job.id, url: job.url, attempt: job.attempts });
    const started = Date.now();
    try {
      const result = await capturePage(await getBrowser(), job.url);
      const snap = await completeJob(job, result);
      log.info({ snapshot: snap.id, ms: Date.now() - started, files: result.resources.length }, 'capture done');
    } catch (err) {
      const permanent = err instanceof CaptureError && err.permanent;
      const message = err instanceof CaptureError ? err.message : 'Something went wrong while saving this page.';
      const final = await failJob(job, message, permanent);
      log.warn({ err: err instanceof CaptureError ? undefined : err, reason: message, final }, 'capture failed');
    }
  }
}

async function main() {
  logger.info('capture worker started');
  while (!stopping) {
    // Housekeeping (NFR-16) rides along with the worker so no separate scheduler is needed
    if (Date.now() - lastRetention > RETENTION_EVERY_MS) {
      lastRetention = Date.now();
      await runRetention().catch((err) => logger.error({ err }, 'retention run failed'));
    }
    // Scheduled recaptures (FR-23) become ordinary jobs in the same queue
    await enqueueDueSchedules().catch((err) => logger.error({ err }, 'could not queue scheduled captures'));
    const done = await drainQueue();
    // Small servers: free Chromium's memory between batches (it restarts in about a second)
    if (done && process.env.LOW_MEMORY === '1') {
      await browser?.close().catch(() => {});
      browser = null;
    }
    if (!stopping) await waitForJobs(IDLE_WAIT_MS);
  }
  await browser?.close().catch(() => {});
  await pool.end();
  logger.info('capture worker stopped');
}

for (const sig of ['SIGINT', 'SIGTERM'] as const) process.on(sig, () => { stopping = true; });

if (process.env.OPENARCHIVE_WORKER_NO_AUTOSTART !== '1') {
  main().catch((err) => {
    logger.fatal({ err }, 'capture worker crashed');
    process.exit(1);
  });
}
