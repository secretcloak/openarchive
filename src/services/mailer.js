'use strict';
const nodemailer = require('nodemailer');
const config = require('../config');
const logger = require('../logger');

/** Messages sent while testing, so tests can read verification and reset links. */
const outbox = [];

const transport = config.smtpUrl
  ? nodemailer.createTransport(config.smtpUrl)
  : nodemailer.createTransport({ jsonTransport: true });

async function sendMail({ to, subject, text }) {
  if (config.isTest) {
    outbox.push({ to, subject, text });
    return;
  }
  await transport.sendMail({ from: config.mailFrom, to, subject, text });
  if (!config.smtpUrl) logger.info({ to, subject, text }, 'email (no SMTP_URL set, not sent)');
}

module.exports = { sendMail, outbox };
