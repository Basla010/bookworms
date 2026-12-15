const express = require('express');
const db = require('../db/database');

const router = express.Router();

// (search also looks in the genres, so "fantasy" or "thriller" finds books of any category)
// GET /api/books?search=clean&category=Fantasy&page=2&limit=24
router.get('/', (req, res) => {
  const { search = '', category = '' } = req.query;
  const page = Math.max(parseInt(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit) || 24, 1), 100);

  const conditions = [];
  const params = [];

  if (search) {
    conditions.push('(title LIKE ? OR author LIKE ? OR genres LIKE ?)');
    params.push(`%${search}%`, `%${search}%`, `%${search}%`);
  }

  if (category) {
    conditions.push('category = ?');
    params.push(category);
  }

  const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';

  const total = db.prepare(`SELECT COUNT(*) AS c FROM books ${where}`).get(...params).c;
  const books = db
    .prepare(`SELECT * FROM books ${where} ORDER BY id LIMIT ? OFFSET ?`)
    .all(...params, limit, (page - 1) * limit);

  res.json({ books, total, page, pages: Math.max(Math.ceil(total / limit), 1) });
});

// GET /api/books/categories  -> ["Cybersecurity", "Fiction", ...]
// IMPORTANT: this must come BEFORE '/:id', or "categories" would be treated as an id
router.get('/categories', (req, res) => {
  const rows = db.prepare('SELECT DISTINCT category FROM books ORDER BY category').all();
  res.json(rows.map((row) => row.category));
});

// GET /api/books/3
router.get('/:id', (req, res) => {
  const book = db.prepare('SELECT * FROM books WHERE id = ?').get(req.params.id);

  if (!book) {
    return res.status(404).json({ error: 'Book not found' });
  }

  res.json(book);
});

module.exports = router;