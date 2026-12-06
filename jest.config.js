'use strict';
module.exports = {
  testEnvironment: 'node',
  setupFiles: ['<rootDir>/tests/setup-env.js'],
  testPathIgnorePatterns: ['/node_modules/', '/tests/helpers/'],
  maxWorkers: 1, // integration tests share one database
  collectCoverageFrom: ['src/**/*.js', '!src/server.js', '!src/worker/**', '!src/db/migrate.js'],
};
