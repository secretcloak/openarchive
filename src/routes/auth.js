'use strict';
const express = require('express');
const { rateLimit } = require('express-rate-limit');
const auth = require('../services/auth');
const config = require('../config');

function createAuthRouter() {
const router = express.Router();

// 5 failed log-ins per 15 minutes per IP and login name (NFR-11)
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: (req) => `${req.ip}|${String(req.body.login || '').toLowerCase()}`,
  handler: (req, res) => {
    res.status(429).render('auth/login', {
      title: 'Log in',
      values: { login: req.body.login },
      error: 'Too many attempts. Please wait 15 minutes and try again.',
      next: safeNext(req.body.next),
    });
  },
});

// Limits for endpoints that send email
const mailLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: config.isTest ? 1000 : 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
});


// ---- Register (FR-01)
router.get('/register', (req, res) => {
  res.render('auth/register', { title: 'Create an account', values: {}, errors: {} });
});

router.post('/register', mailLimiter, async (req, res, next) => {
  const { username, email, password } = req.body;
  try {
    await auth.register({ username, email, password });
    res.status(201).render('auth/message', {
      title: 'Check your email',
      message: `We sent a confirmation link to ${email}. It is valid for 24 hours.`,
    });
  } catch (err) {
    if (err instanceof auth.ValidationError) {
      return res.status(422).render('auth/register', {
        title: 'Create an account',
        values: { username, email },
        errors: err.errors,
      });
    }
    next(err);
  }
});

router.get('/verify-email', async (req, res, next) => {
  try {
    const ok = await auth.verifyEmail(String(req.query.token || ''));
    res.status(ok ? 200 : 400).render('auth/message', {
      title: ok ? 'Email confirmed' : 'Link not valid',
      message: ok
        ? 'Your account is active. You can log in now.'
        : 'This confirmation link is invalid, already used or expired.',
      link: ok ? { href: '/login', text: 'Log in' } : null,
    });
  } catch (err) {
    next(err);
  }
});

// ---- Log in / log out (FR-02)
router.get('/login', (req, res) => {
  if (req.user) return res.redirect('/');
  res.render('auth/login', { title: 'Log in', values: {}, error: null, next: safeNext(req.query.next) });
});

router.post('/login', loginLimiter, async (req, res, next) => {
  const { login, password } = req.body;
  const nextUrl = safeNext(req.body.next);
  try {
    const user = await auth.authenticate(login, password);
    let error = null;
    if (!user) error = 'Incorrect username, email or password.';
    else if (user.status === 'unverified') error = 'Please confirm your email address first. Check your inbox for the link.';
    else if (user.status === 'suspended') error = 'This account is suspended. Contact us if you think this is a mistake.';

    if (error) {
      return res.status(401).render('auth/login', { title: 'Log in', values: { login }, error, next: nextUrl });
    }
    await regenerate(req); // new session ID at log-in (NFR-11)
    req.session.userId = user.id;
    res.redirect(nextUrl);
  } catch (err) {
    next(err);
  }
});

router.post('/logout', (req, res, next) => {
  req.session.destroy((err) => {
    if (err) return next(err);
    res.clearCookie('oa.sid');
    res.redirect('/');
  });
});

// ---- Password reset (FR-02)
router.get('/forgot-password', (req, res) => {
  res.render('auth/forgot', { title: 'Reset your password' });
});

router.post('/forgot-password', mailLimiter, async (req, res, next) => {
  try {
    await auth.requestPasswordReset(req.body.email);
    res.render('auth/message', {
      title: 'Check your email',
      message: 'If an account uses that address, we sent a link to reset the password. It is valid for 1 hour.',
    });
  } catch (err) {
    next(err);
  }
});

router.get('/reset-password', (req, res) => {
  res.render('auth/reset', { title: 'Choose a new password', token: String(req.query.token || ''), error: null });
});

router.post('/reset-password', async (req, res, next) => {
  const token = String(req.body.token || '');
  try {
    const ok = await auth.resetPassword(token, req.body.password);
    res.status(ok ? 200 : 400).render('auth/message', {
      title: ok ? 'Password changed' : 'Link not valid',
      message: ok
        ? 'Your password has been changed. You can log in with it now.'
        : 'This reset link is invalid, already used or expired. Request a new one.',
      link: ok ? { href: '/login', text: 'Log in' } : { href: '/forgot-password', text: 'Request a new link' },
    });
  } catch (err) {
    if (err instanceof auth.ValidationError) {
      return res.status(422).render('auth/reset', { title: 'Choose a new password', token, error: err.errors.password });
    }
    next(err);
  }
});

return router;
}

/** Only allow redirects to paths on this site. */
function safeNext(next) {
  return typeof next === 'string' && next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/\\') ? next : '/';
}

function regenerate(req) {
  return new Promise((resolve, reject) => req.session.regenerate((e) => (e ? reject(e) : resolve())));
}

module.exports = { createAuthRouter, safeNext };
