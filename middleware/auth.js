// middleware/auth.js
const jwt = require('jsonwebtoken');
const { db } = require('../db/init');

const JWT_SECRET = process.env.JWT_SECRET || 'dev_secret_change_me';

// Requires a valid token. Rejects the request if missing/invalid.
function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;

  if (!token) {
    return res.status(401).json({ error: 'Authentication required. Please log in.' });
  }

  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.user = payload; // { id, email, name }
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired session. Please log in again.' });
  }
}

// Requires a valid token AND an admin account. Must run after requireAuth (or use standalone).
function requireAdmin(req, res, next) {
  requireAuth(req, res, () => {
    const row = db.prepare('SELECT is_admin FROM users WHERE id = ?').get(req.user.id);
    if (!row || !row.is_admin) {
      return res.status(403).json({ error: 'Admin access required.' });
    }
    next();
  });
}

// Attaches req.user if a valid token is present, but does not block the request.
function optionalAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;

  if (token) {
    try {
      req.user = jwt.verify(token, JWT_SECRET);
    } catch (err) {
      // ignore invalid token for optional auth
    }
  }
  next();
}

module.exports = { requireAuth, requireAdmin, optionalAuth, JWT_SECRET };
