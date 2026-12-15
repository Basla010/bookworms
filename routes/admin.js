const express = require('express');
const multer = require('multer');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const db = require('../db/database');
const { tagBook, cleanGenres } = require('../lib/genres');
const { requireAdmin } = require('../middleware/auth');

const router = express.Router();

// Every route in this file requires an admin
router.use(requireAdmin);

/* ---------- Cover image upload ---------- */

const uploadDir = path.join(__dirname, '..', 'public', 'uploads');
fs.mkdirSync(uploadDir, { recursive: true });

const EXTENSIONS = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };

const upload = multer({
  storage: multer.diskStorage({
    destination: uploadDir,
    // Random name: we never trust the name the user's computer sent
    filename: (req, file, cb) =>
      cb(null, crypto.randomBytes(16).toString('hex') + EXTENSIONS[file.mimetype]),
  }),
  limits: { fileSize: 3 * 1024 * 1024 }, // 3 MB
  fileFilter: (req, file, cb) => {
    if (!EXTENSIONS[file.mimetype]) {
      return cb(new Error('Only JPG, PNG or WebP images are allowed'));
    }
    cb(null, true);
  },
}).single('cover');

// A file's first bytes show what it really is, whatever its name says
function looksLikeImage(filePath) {
  const buf = Buffer.alloc(12);
  const fd = fs.openSync(filePath, 'r');
  fs.readSync(fd, buf, 0, 12, 0);
  fs.closeSync(fd);

  const jpg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const png = buf.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  const webp = buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP';
  return jpg || png || webp;
}

// POST /api/admin/upload  (multipart form, field name "cover")
router.post('/upload', (req, res) => {
  upload(req, res, (err) => {
    if (err) {
      const message =
        err.code === 'LIMIT_FILE_SIZE' ? 'Image is too large (max 3 MB)' : err.message;
      return res.status(400).json({ error: message });
    }
    if (!req.file) return res.status(400).json({ error: 'No image was sent' });

    if (!looksLikeImage(req.file.path)) {
      fs.unlinkSync(req.file.path);
      return res.status(400).json({ error: 'That file is not a valid image' });
    }

    res.status(201).json({ path: '/uploads/' + req.file.filename });
  });
});

/* ---------- Books ---------- */

// Validates and cleans the book data sent by the admin form
function parseBook(body) {
  const title = String(body.title || '').trim();
  const author = String(body.author || '').trim();
  const category = String(body.category || '').trim();
  const description = String(body.description || '').trim();
  const typedGenres = cleanGenres(body.genres);
  const price = Number(body.price);
  const stock = Number(body.stock);
  const coverColor = String(body.cover_color || '#4f46e5').trim();

  if (!title || !author || !category) {
    return { error: 'Title, author and category are required' };
  }
  if (title.length > 200 || author.length > 200 || category.length > 60 || description.length > 2000) {
    return { error: 'One of the fields is too long' };
  }
  if (!Number.isFinite(price) || price < 0 || price > 100000) {
    return { error: 'Price must be a number between 0 and 100000' };
  }
  if (!Number.isInteger(stock) || stock < 0 || stock > 100000) {
    return { error: 'Stock must be a whole number, 0 or more' };
  }
  if (!/^#[0-9a-fA-F]{6}$/.test(coverColor)) {
    return { error: 'Cover color must look like #4f46e5' };
  }

  // Cover is optional. Only paths inside our own image folders are accepted.
  let coverImage = null;
  if (body.cover_image) {
    const own = /^\/(uploads|covers)\/[\w.-]+\.(jpg|jpeg|png|webp)$/i;
    const remote = /^https:\/\/(covers\.openlibrary\.org|images\.gr-assets\.com)\/[\w\-./%?=&]+$/i;
    if (!own.test(body.cover_image) && !remote.test(body.cover_image)) {
      return { error: 'Invalid cover image' };
    }
    coverImage = body.cover_image;
  }

  return {
    book: {
      title,
      author,
      category,
      description,
      price: Math.round(price * 100) / 100,
      stock,
      cover_color: coverColor,
      cover_image: coverImage,
      // No genres typed? They are added automatically from the category, author and title
      genres: (typedGenres.length ? typedGenres : tagBook({ title, author, category })).join(', '),
    },
  };
}

// POST /api/admin/books
router.post('/books', (req, res) => {
  const { book, error } = parseBook(req.body);
  if (error) return res.status(400).json({ error });

  const result = db
    .prepare(
      `INSERT INTO books (title, author, category, description, price, stock, cover_color, cover_image, genres)
       VALUES (@title, @author, @category, @description, @price, @stock, @cover_color, @cover_image, @genres)`
    )
    .run(book);

  res.status(201).json({ id: Number(result.lastInsertRowid), ...book });
});

// PUT /api/admin/books/:id
router.put('/books/:id', (req, res) => {
  const { book, error } = parseBook(req.body);
  if (error) return res.status(400).json({ error });

  // COALESCE keeps the old cover when no new one was sent
  const result = db
    .prepare(
      `UPDATE books
       SET title = @title, author = @author, category = @category, description = @description,
           price = @price, stock = @stock, cover_color = @cover_color, genres = @genres,
           cover_image = COALESCE(@cover_image, cover_image)
       WHERE id = @id`
    )
    .run({ ...book, id: req.params.id });

  if (result.changes === 0) return res.status(404).json({ error: 'Book not found' });
  res.json({ id: Number(req.params.id), ...book });
});

// DELETE /api/admin/books/:id
router.delete('/books/:id', (req, res) => {
  try {
    const result = db.prepare('DELETE FROM books WHERE id = ?').run(req.params.id);
    if (result.changes === 0) return res.status(404).json({ error: 'Book not found' });
    res.json({ ok: true });
  } catch (error) {
    // A book that appears in old orders can't be deleted (foreign key)
    if (String(error.code).startsWith('SQLITE_CONSTRAINT')) {
      return res.status(409).json({
        error: 'This book is part of existing orders and cannot be deleted. Set its stock to 0 instead.',
      });
    }
    console.error(error);
    res.status(500).json({ error: 'Could not delete the book' });
  }
});

module.exports = router;
