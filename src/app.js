'use strict';
const path = require('node:path');
const express = require('express');
const expressLayouts = require('express-ejs-layouts');
const pinoHttp = require('pino-http');
const { randomUUID } = require('node:crypto');

const logger = require('./logger');
const { securityHeaders } = require('./middleware/security');
const { notFound, errorHandler } = require('./middleware/problem');

function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1); // behind Nginx
  app.set('view engine', 'ejs');
  app.set('views', path.join(__dirname, 'views'));
  app.set('layout', 'layouts/main');
  app.use(expressLayouts);

  // Structured logs with request IDs (NFR-20)
  app.use(pinoHttp({ logger, genReqId: (req) => req.headers['x-request-id'] || randomUUID() }));
  app.use(securityHeaders());
  app.use(express.static(path.join(__dirname, 'public'), { maxAge: '7d' }));
  app.use(express.urlencoded({ extended: false, limit: '100kb' }));
  app.use(express.json({ limit: '100kb' }));

  app.use((req, res, next) => {
    res.locals.currentPath = req.path;
    next();
  });

  app.use(require('./routes/health'));
  app.use('/api/v1', require('./routes/api'));
  app.use(require('./routes/pages'));

  app.use(notFound);
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
