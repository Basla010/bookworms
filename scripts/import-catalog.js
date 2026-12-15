// Replaces ALL books (and orders) with the books in db/catalog.json.
// Users are kept. A backup of the database is saved first.
//
//   npm run import           asks for confirmation
//   npm run import -- --yes  no question
const fs = require('fs');
const path = require('path');
const readline = require('readline');
const db = require('../db/database');
const { insertCatalog } = require('../db/catalog-import');

function ask(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) =>
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim().toLowerCase());
    })
  );
}

async function main() {
  const count = (table) => db.prepare(`SELECT COUNT(*) AS c FROM ${table}`).get().c;
  const books = count('books');
  const orders = count('orders');
  const users = count('users');

  console.log(`This will DELETE ${books} books and ${orders} orders,`);
  console.log('then load the books from db/catalog.json. Your', users, 'user accounts are kept.');

  if (!process.argv.includes('--yes')) {
    const answer = await ask('Type "yes" to continue: ');
    if (answer !== 'yes') {
      console.log('Cancelled. Nothing was changed.');
      return;
    }
  }

  // Backup first (name starts with bookstore.db so .gitignore skips it)
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backup = path.join(__dirname, '..', 'db', `bookstore.db.backup-${stamp}`);
  await db.backup(backup);
  console.log('Backup saved:', path.relative(process.cwd(), backup));

  const added = db.transaction(() => {
    db.exec('DELETE FROM order_items; DELETE FROM orders; DELETE FROM books;');
    db.exec("DELETE FROM sqlite_sequence WHERE name IN ('order_items', 'orders', 'books')");
    return insertCatalog(db);
  })();

  console.log(`Done. ${added} books loaded.`);
}

main().catch((error) => {
  console.error('Import failed. Nothing was changed.\n', error.message);
  process.exit(1);
});
