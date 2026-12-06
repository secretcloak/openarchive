'use strict';
const config = require('./config');
const logger = require('./logger');
const { createApp } = require('./app');

const app = createApp();
app.listen(config.port, () => {
  logger.info(`OpenArchive listening on ${config.baseUrl} (port ${config.port})`);
});
