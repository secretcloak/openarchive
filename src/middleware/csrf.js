'use strict';
const crypto = require('node:crypto');
const { HttpError } = require('./problem');

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Synchronizer-token CSRF protection for HTML forms (NFR-12). Forms include
 * <input type="hidden" name="_csrf" value="<%= csrfToken %>">. JSON API requests must send
 * the token in the X-CSRF-Token header when they rely on the session cookie.
 */
function csrfToken(req, res, next) {
  if (!req.session.csrfToken) {
    req.session.csrfToken = crypto.randomBytes(24).toString('base64url');
  }
  res.locals.csrfToken = req.session.csrfToken;
  next();
}

function csrfProtection(req, res, next) {
  if (SAFE_METHODS.has(req.method)) return next();

  const sent = (req.body && req.body._csrf) || req.get('x-csrf-token') || '';
  const expected = req.session.csrfToken;
  const ok =
    sent.length === expected.length &&
    crypto.timingSafeEqual(Buffer.from(sent), Buffer.from(expected));
  if (!ok) return next(new HttpError(403, 'Forbidden', 'Invalid or missing CSRF token.'));
  next();
}

module.exports = { csrfToken, csrfProtection };
