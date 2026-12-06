'use strict';
/**
 * Accounts and authentication (FR-01, FR-02, NFR-11).
 */
const crypto = require('node:crypto');
const argon2 = require('argon2');
const db = require('../db');
const config = require('../config');
const { sendMail } = require('./mailer');

const VERIFY_TTL_MS = 24 * 60 * 60 * 1000; // 24 h (FR-01)
const RESET_TTL_MS = 60 * 60 * 1000; // 1 h (FR-02)

// OWASP-recommended Argon2id parameters
const ARGON_OPTIONS = { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 };

const USERNAME_RE = /^[a-zA-Z0-9_-]{3,30}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

class ValidationError extends Error {
  constructor(errors) {
    super('Validation failed');
    this.errors = errors;
  }
}

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function validateRegistration({ username, email, password }) {
  const errors = {};
  if (!USERNAME_RE.test(username || '')) {
    errors.username = 'Use 3 to 30 letters, numbers, dashes or underscores.';
  }
  if (!EMAIL_RE.test(email || '') || email.length > 254) {
    errors.email = 'Enter a valid email address.';
  }
  if (!password || password.length < 10 || password.length > 128) {
    errors.password = 'Use at least 10 characters.';
  }
  return errors;
}

async function createToken(userId, purpose, ttlMs) {
  const token = crypto.randomBytes(32).toString('base64url');
  await db.query(
    `INSERT INTO user_tokens (user_id, purpose, token_hash, expires_at)
     VALUES ($1, $2, $3, now() + ($4 || ' milliseconds')::interval)`,
    [userId, purpose, hashToken(token), String(ttlMs)],
  );
  return token;
}

/** Marks a token used and returns its user id, or null if it is unknown, used or expired. */
async function consumeToken(token, purpose) {
  if (!token) return null;
  const { rows } = await db.query(
    `UPDATE user_tokens SET used_at = now()
     WHERE token_hash = $1 AND purpose = $2 AND used_at IS NULL AND expires_at > now()
     RETURNING user_id`,
    [hashToken(token), purpose],
  );
  return rows[0] ? rows[0].user_id : null;
}

async function register({ username, email, password }) {
  username = (username || '').trim();
  email = (email || '').trim().toLowerCase();
  const errors = validateRegistration({ username, email, password });
  if (Object.keys(errors).length) throw new ValidationError(errors);

  const passwordHash = await argon2.hash(password, ARGON_OPTIONS);
  let user;
  try {
    const { rows } = await db.query(
      `INSERT INTO users (username, email, password_hash) VALUES ($1, $2, $3)
       RETURNING id, username, email`,
      [username, email, passwordHash],
    );
    user = rows[0];
  } catch (err) {
    if (err.code === '23505') {
      throw new ValidationError({ username: 'That username or email is already registered.' });
    }
    throw err;
  }

  const token = await createToken(user.id, 'verify_email', VERIFY_TTL_MS);
  await sendMail({
    to: user.email,
    subject: 'Confirm your OpenArchive account',
    text: `Hi ${user.username},\n\nConfirm your email address within 24 hours:\n${config.baseUrl}/verify-email?token=${token}\n`,
  });
  return user;
}

async function verifyEmail(token) {
  const userId = await consumeToken(token, 'verify_email');
  if (!userId) return false;
  await db.query(`UPDATE users SET status = 'active' WHERE id = $1 AND status = 'unverified'`, [userId]);
  return true;
}

/**
 * Checks a username-or-email and password. Returns the user, or null with no hint about which
 * part was wrong (generic error message, NFR-11).
 */
async function authenticate(login, password) {
  const { rows } = await db.query(
    `SELECT id, username, email, role, status, password_hash FROM users
     WHERE username = $1 OR email = $1`,
    [(login || '').trim()],
  );
  const user = rows[0];
  if (!user || !password) return null;
  const ok = await argon2.verify(user.password_hash, password);
  if (!ok) return null;
  delete user.password_hash;
  return user;
}

/** Always resolves the same way, so the form does not reveal which emails are registered. */
async function requestPasswordReset(email) {
  const { rows } = await db.query(`SELECT id, email FROM users WHERE email = $1`, [
    (email || '').trim().toLowerCase(),
  ]);
  if (!rows[0]) return;
  const token = await createToken(rows[0].id, 'reset_password', RESET_TTL_MS);
  await sendMail({
    to: rows[0].email,
    subject: 'Reset your OpenArchive password',
    text: `Use this link within 1 hour to choose a new password:\n${config.baseUrl}/reset-password?token=${token}\n\nIf you did not ask for this, ignore this email.`,
  });
}

async function resetPassword(token, password) {
  if (!password || password.length < 10 || password.length > 128) {
    throw new ValidationError({ password: 'Use at least 10 characters.' });
  }
  const userId = await consumeToken(token, 'reset_password');
  if (!userId) return false;
  const passwordHash = await argon2.hash(password, ARGON_OPTIONS);
  await db.query(`UPDATE users SET password_hash = $1 WHERE id = $2`, [passwordHash, userId]);
  // Log the user out everywhere else
  await db.query(`DELETE FROM user_sessions WHERE (sess->>'userId')::bigint = $1`, [userId]);
  return true;
}

async function findUserById(id) {
  const { rows } = await db.query(
    `SELECT id, username, email, role, status, display_name FROM users WHERE id = $1`,
    [id],
  );
  return rows[0] || null;
}

module.exports = {
  ValidationError,
  register,
  verifyEmail,
  authenticate,
  requestPasswordReset,
  resetPassword,
  findUserById,
  hashToken,
};
