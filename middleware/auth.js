const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../config');
const db = require('../db/database');

function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;

  if (!token) {
    return res.status(401).json({ error: 'Login required' });
  }

  try {
    req.user = jwt.verify(token, JWT_SECRET); // { id, role, iat, exp }
    next();
  } catch (error) {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
}

// Logged in AND admin. The role is read from the database, not from the token,
// so removing someone's admin role takes effect immediately.
function requireAdmin(req, res, next) {
  requireAuth(req, res, () => {
    const user = db.prepare('SELECT role FROM users WHERE id = ?').get(req.user.id);

    if (!user || user.role !== 'admin') {
      return res.status(403).json({ error: 'Admin access required' });
    }
    next();
  });
}

// Logged in AND a worker or an admin (the people who handle orders)
function requireStaff(req, res, next) {
  requireAuth(req, res, () => {
    const user = db.prepare('SELECT role FROM users WHERE id = ?').get(req.user.id);

    if (!user || !['worker', 'admin'].includes(user.role)) {
      return res.status(403).json({ error: 'Staff access required' });
    }
    next();
  });
}

module.exports = { requireAuth, requireAdmin, requireStaff };