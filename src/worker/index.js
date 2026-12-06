'use strict';
/**
 * Background worker: web captures, scheduled re-captures and nightly checks.
 * The job queue (pg-boss) and the Playwright capture pipeline are added in the web archive milestone.
 */
const logger = require('../logger');

logger.info('OpenArchive worker started (no jobs registered yet)');
setInterval(() => {}, 60 * 60 * 1000);
