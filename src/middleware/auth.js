'use strict';
/**
 * Role-based access control (FR-03). Every request is checked against ACCESS_RULES on the
 * server; the first matching rule wins and anything that matches no rule needs a logged-in
 * user (deny by default for guests).
 */
const { HttpError } = require('./problem');
const { findUserById } = require('../services/auth');

const ROLE_RANK = { guest: 0, user: 1, admin: 2 };

const ACCESS_RULES = [
  // Admin area: pages and API
  { path: /^\/(api\/v1\/)?admin(\/|$)/, role: 'admin' },
  // Pages that need an account even to view
  { methods: ['GET', 'HEAD'], path: /^\/(account|upload|archive\/new|link-doctor|favorites)(\/|$)/, role: 'user' },
  // Everything else can be read by anyone
  { methods: ['GET', 'HEAD', 'OPTIONS'], path: /.*/, role: 'guest' },
  // Public form posts and endpoints
  { methods: ['POST'], path: /^\/(login|register|logout|forgot-password|reset-password)$/, role: 'guest' },
  { methods: ['POST'], path: /^\/(api\/v1\/)?reports$/, role: 'guest' },
];

function requiredRole(method, path) {
  const rule = ACCESS_RULES.find(
    (r) => (!r.methods || r.methods.includes(method)) && r.path.test(path),
  );
  return rule ? rule.role : 'user';
}

/** Loads the logged-in user from the session into req.user and res.locals.user. */
async function loadUser(req, res, next) {
  try {
    req.user = null;
    if (req.session && req.session.userId) {
      const user = await findUserById(req.session.userId);
      if (user && user.status === 'active') {
        req.user = user;
      } else {
        delete req.session.userId;
      }
    }
    res.locals.user = req.user;
    next();
  } catch (err) {
    next(err);
  }
}

function enforceAccess(req, res, next) {
  const needed = requiredRole(req.method, req.path);
  const have = req.user ? req.user.role : 'guest';
  if (ROLE_RANK[have] >= ROLE_RANK[needed]) return next();

  if (!req.user) {
    if (req.method === 'GET' && !req.path.startsWith('/api/')) {
      return res.redirect(`/login?next=${encodeURIComponent(req.originalUrl)}`);
    }
    return next(new HttpError(401, 'Unauthorized', 'Please log in first.'));
  }
  return next(new HttpError(403, 'Forbidden', 'You do not have permission to do that.'));
}

module.exports = { loadUser, enforceAccess, requiredRole, ACCESS_RULES };
