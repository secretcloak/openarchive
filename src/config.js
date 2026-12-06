'use strict';
require('dotenv').config({ quiet: true });

const env = process.env.NODE_ENV || 'development';

const config = {
  env,
  isProd: env === 'production',
  isTest: env === 'test',
  port: Number(process.env.PORT) || 3000,
  baseUrl: process.env.BASE_URL || 'http://localhost:3000',
  databaseUrl: process.env.DATABASE_URL || 'postgres://openarchive:openarchive@localhost:5432/openarchive',
  sessionSecret: process.env.SESSION_SECRET || 'change-me-in-production',
  storageDir: process.env.STORAGE_DIR || './storage',
  smtpUrl: process.env.SMTP_URL || '',
  mailFrom: process.env.MAIL_FROM || 'OpenArchive <no-reply@openarchive.local>',
  logLevel: process.env.LOG_LEVEL || (env === 'test' ? 'silent' : 'info'),
};

// Refuse to start in production with unsafe defaults
if (config.isProd && (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32)) {
  throw new Error('SESSION_SECRET must be set to at least 32 random characters in production');
}

module.exports = config;
