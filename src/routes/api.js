'use strict';
const express = require('express');
const pkg = require('../../package.json');

/** Versioned JSON REST API (/api/v1). Feature routers are mounted here. */
const router = express.Router();

router.get('/', (req, res) => {
  res.json({ name: 'OpenArchive API', version: 'v1', build: pkg.version, docs: '/docs/openapi.yaml' });
});

module.exports = router;
