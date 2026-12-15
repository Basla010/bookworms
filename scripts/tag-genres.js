// Gives books their genre tags.
//   npm run tag-genres          only books that have no genres yet
//   npm run tag-genres -- --all re-tags EVERY book (replaces tags you typed in the admin panel)
const db = require('../db/database');
const { tagBook } = require('../lib/genres');

const all = process.argv.includes('--all');
const books = db.prepare(`SELECT id, title, author, category FROM books ${all ? '' : "WHERE genres IS NULL OR genres = ''"}`).all();
const save = db.prepare('UPDATE books SET genres = ? WHERE id = ?');
db.transaction(() => books.forEach((b) => save.run(tagBook(b).join(', '), b.id)))();
console.log(`Tagged ${books.length} books.`);
