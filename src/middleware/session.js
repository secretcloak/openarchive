'use strict';
const session = require('express-session');
const PgStore = require('connect-pg-simple')(session);
const config = require('../config');
const { pool } = require('../db');

/**
 * Server-side sessions stored in PostgreSQL. Cookies are HttpOnly, SameSite=Lax and Secure in
 * production (NFR-10). Tests use the in-memory store.
 */
function sessionMiddleware({ store } = {}) {
  return session({
    name: 'oa.sid',
    secret: config.sessionSecret,
    store: store || (config.isTest ? undefined : new PgStore({ pool, tableName: 'user_sessions' })),
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: config.isProd,
      maxAge: 14 * 24 * 60 * 60 * 1000,
    },
  });
}

module.exports = { sessionMiddleware };
