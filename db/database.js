const Database = require('better-sqlite3');
const fs = require('fs');
const path = require('path');
const { insertCatalog } = require('./catalog-import');
const { tagBook } = require('../lib/genres');

// Opens (or creates) the database file
const db = new Database(path.join(__dirname, 'bookstore.db'));

// SQLite ignores foreign keys unless you turn them on
db.pragma('foreign_keys = ON');

// Read schema.sql and run it
db.exec(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));

/* ---------- Migrations: bring an older database up to date ---------- */

function columnsOf(table) {
  return db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
}

// Book cover columns
for (const column of ['cover_image', 'cover_alt']) {
  if (!columnsOf('books').includes(column)) {
    db.exec(`ALTER TABLE books ADD COLUMN ${column} TEXT`);
    console.log(`Added books.${column}`);
  }
}

// Genre tags (used by search and by the shop bot)
if (!columnsOf('books').includes('genres')) {
  db.exec('ALTER TABLE books ADD COLUMN genres TEXT');
  console.log('Added books.genres');
}

// Delivery, payment and arrival-time columns on orders
const orderColumns = {
  phone: 'TEXT',
  city: 'TEXT',
  address: 'TEXT',
  notes: 'TEXT',
  payment_method: "TEXT NOT NULL DEFAULT 'cash'",
  payment_status: "TEXT NOT NULL DEFAULT 'unpaid'",
  eta_from: 'TEXT',
  eta_to: 'TEXT',
  handled_by: 'INTEGER REFERENCES users(id)',
  confirmed_at: 'TEXT',
  cancel_reason: 'TEXT',
  payment_ref: 'TEXT',
};
for (const [column, definition] of Object.entries(orderColumns)) {
  if (!columnsOf('orders').includes(column)) {
    db.exec(`ALTER TABLE orders ADD COLUMN ${column} ${definition}`);
    console.log(`Added orders.${column}`);
  }
}

// The users table must accept the 'worker' role. SQLite can't change a CHECK rule
// in place, so an old table is rebuilt (all users are copied over).
const usersSql = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'users'").get().sql;
if (!usersSql.includes("'worker'")) {
  db.pragma('foreign_keys = OFF'); // can't be changed inside a transaction
  try {
    db.transaction(() => {
      db.exec(`
        CREATE TABLE users_new (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          email TEXT NOT NULL UNIQUE,
          password_hash TEXT NOT NULL,
          role TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'worker', 'admin')),
          created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
        INSERT INTO users_new (id, name, email, password_hash, role, created_at)
          SELECT id, name, email, password_hash, role, created_at FROM users;
        DROP TABLE users;
        ALTER TABLE users_new RENAME TO users;
      `);
    })();
  } finally {
    db.pragma('foreign_keys = ON');
  }
  console.log("Updated the users table (new 'worker' role)");
}

/* ---------- First run ---------- */

// A brand-new, empty database starts with the full catalog
const count = db.prepare('SELECT COUNT(*) AS c FROM books').get().c;
if (count === 0) {
  const added = db.transaction(() => insertCatalog(db))();
  console.log(`Loaded ${added} books from catalog.json`);
}

// Every book needs genre tags: give the ones without any their tags
{
  const untagged = db.prepare("SELECT id, title, author, category FROM books WHERE genres IS NULL OR genres = ''").all();
  if (untagged.length) {
    const save = db.prepare('UPDATE books SET genres = ? WHERE id = ?');
    db.transaction(() => untagged.forEach((b) => save.run(tagBook(b).join(', '), b.id)))();
    console.log(`Added genre tags to ${untagged.length} books`);
  }
}

// Share the connection with other files
module.exports = db;
