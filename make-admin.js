const db = require('./db/database');

const email = (process.argv[2] || '').trim().toLowerCase();
if (!email) {
  console.log('Usage: node make-admin.js you@example.com');
  process.exit(1);
}

const result = db.prepare("UPDATE users SET role = 'admin' WHERE email = ?").run(email);
console.log(result.changes ? `${email} is now an admin` : 'No user with that email');