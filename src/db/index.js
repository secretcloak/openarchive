'use strict';
const { Pool } = require('pg');
const config = require('../config');

const pool = new Pool({ connectionString: config.databaseUrl });

/** Run a parameterised query. Never build SQL by string concatenation (NFR-12). */
function query(text, params) {
  return pool.query(text, params);
}

module.exports = { pool, query };
