'use strict';
const express = require('express');
const db = require('../db');

const router = express.Router();

/** Liveness and database check for the uptime monitor (NFR-17). */
router.get('/healthz', async (req, res) => {
  try {
    await db.query('SELECT 1');
    res.json({ status: 'ok', db: 'ok' });
  } catch {
    res.status(503).json({ status: 'degraded', db: 'unreachable' });
  }
});

module.exports = router;
