const fs = require('fs');
const { tagBook } = require('../lib/genres');
const path = require('path');

// Reads db/catalog.json and inserts every book. Call it inside a transaction.
function insertCatalog(db) {
  const file = path.join(__dirname, 'catalog.json');
  const catalog = JSON.parse(fs.readFileSync(file, 'utf8'));

  const insert = db.prepare(
    `INSERT INTO books (title, author, category, description, price, stock, cover_color, cover_image, cover_alt, genres)
     VALUES (@title, @author, @category, @description, @price, @stock, @cover_color, @cover_image, @cover_alt, @genres)`
  );

  for (const book of catalog) insert.run({ ...book, genres: book.genres || tagBook(book).join(', ') });
  return catalog.length;
}

module.exports = { insertCatalog };
