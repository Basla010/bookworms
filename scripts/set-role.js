// Usage:  npm run make-admin -- you@example.com
//         npm run make-worker -- worker@example.com
//         npm run make-customer -- someone@example.com
const db = require('../db/database');

const role = process.argv[2];
const email = (process.argv[3] || '').trim().toLowerCase();

if (!['admin', 'worker', 'customer'].includes(role) || !email) {
  console.log('Usage: node scripts/set-role.js <admin|worker|customer> someone@example.com');
  process.exit(1);
}

const result = db.prepare('UPDATE users SET role = ? WHERE email = ?').run(role, email);
console.log(result.changes ? `${email} is now ${role === 'admin' ? 'an' : 'a'} ${role}` : 'No user with that email');
