'use strict';
require('dotenv').config({ quiet: true });

const env = process.env.NODE_ENV || 'development';

module.exports = {
  env,
  isProd: env === 'production',
  isTest: env === 'test',
  port: Number(process.env.PORT) || 3000,
  baseUrl: process.env.BASE_URL || 'http://localhost:3000',
  databaseUrl: process.env.DATABASE_URL || 'postgres://openarchive:openarchive@localhost:5432/openarchive',
  sessionSecret: process.env.SESSION_SECRET || 'change-me-in-production',
  storageDir: process.env.STORAGE_DIR || './storage',
  logLevel: process.env.LOG_LEVEL || (env === 'test' ? 'silent' : 'info'),
};
