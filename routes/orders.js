const express = require('express');
const db = require('../db/database');
const { requireAuth } = require('../middleware/auth');
const paymob = require('../lib/paymob');

const router = express.Router();

class OrderError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const getBook = db.prepare('SELECT id, title, price, stock FROM books WHERE id = ?');
const decreaseStock = db.prepare(
  'UPDATE books SET stock = stock - ? WHERE id = ? AND stock >= ?'
);
const insertOrder = db.prepare(
  `INSERT INTO orders (user_id, total, phone, city, address, notes, payment_method)
   VALUES (@user_id, @total, @phone, @city, @address, @notes, @payment_method)`
);
const insertItem = db.prepare(
  'INSERT INTO order_items (order_id, book_id, quantity, unit_price) VALUES (?, ?, ?, ?)'
);

// Everything inside runs as ONE transaction: if anything throws, nothing is saved
const createOrder = db.transaction((userId, items, delivery) => {
  let total = 0;
  const lines = [];

  for (const [bookId, quantity] of items) {
    const book = getBook.get(bookId);
    if (!book) throw new OrderError(404, `Book ${bookId} no longer exists`);

    const result = decreaseStock.run(quantity, bookId, quantity);
    if (result.changes === 0) {
      throw new OrderError(409, `Not enough stock for "${book.title}" (${book.stock} left)`);
    }

    total += book.price * quantity;
    lines.push({ bookId, quantity, price: book.price });
  }

  total = Math.round(total * 100) / 100;
  const orderId = insertOrder.run({ user_id: userId, total, ...delivery }).lastInsertRowid;

  for (const line of lines) {
    insertItem.run(orderId, line.bookId, line.quantity, line.price);
  }

  return { id: Number(orderId), total, status: 'pending' };
});

// Checks the delivery details the customer typed. Returns { delivery } or { error }.
function parseDelivery(body) {
  const phone = String(body.phone || '').replace(/[\s\-().]/g, '');
  const city = String(body.city || '').trim();
  const address = String(body.address || '').trim();
  const notes = String(body.notes || '').trim();
  const paymentMethod = String(body.payment_method || 'cash');

  if (!/^\+?\d{9,15}$/.test(phone)) {
    return { error: 'Please enter a valid phone number, for example 01012345678' };
  }
  if (city.length < 2 || city.length > 60) {
    return { error: 'Please enter your city' };
  }
  if (address.length < 8 || address.length > 300) {
    return { error: 'Please enter your full address (street, building, floor, apartment)' };
  }
  if (notes.length > 300) {
    return { error: 'Notes are too long (300 characters at most)' };
  }
  if (paymentMethod === 'card' && !paymob.enabled()) {
    return { error: 'Card payments are not available right now. Please choose cash on delivery.' };
  }
  if (paymentMethod !== 'cash' && paymentMethod !== 'card') {
    return { error: 'Please choose a payment method' };
  }

  return { delivery: { phone, city, address, notes: notes || null, payment_method: paymentMethod } };
}

// Creates a fresh Paymob payment for an unpaid card order and returns its page address
async function startCardPayment(orderId, userId) {
  const order = db.prepare('SELECT * FROM orders WHERE id = ? AND user_id = ?').get(orderId, userId);
  if (!order || order.payment_method !== 'card' || order.payment_status !== 'unpaid' || order.status !== 'pending') {
    return null;
  }
  const customer = db.prepare('SELECT name, email FROM users WHERE id = ?').get(userId);
  const payment = await paymob.createPayment(order, customer);
  db.prepare('UPDATE orders SET payment_ref = ? WHERE id = ?').run(payment.reference, order.id);
  return payment.url;
}

// GET /api/orders/payment-options  -> { card: true/false }  (the cart page shows Visa only if true)
router.get('/payment-options', (req, res) => {
  res.json({ card: paymob.enabled(), demo: paymob.mode() === 'demo' });
});

// POST /api/orders/:id/pay  -> { url }  "Pay now" for an order that is not paid yet
router.post('/:id/pay', requireAuth, async (req, res) => {
  if (!paymob.enabled()) return res.status(400).json({ error: 'Card payments are not available right now' });
  try {
    const url = await startCardPayment(Number(req.params.id), req.user.id);
    if (!url) return res.status(409).json({ error: 'This order does not need a payment' });
    res.json({ url });
  } catch (error) {
    console.error(error.message);
    res.status(502).json({ error: 'The payment page could not be opened. Please try again.' });
  }
});

// POST /api/orders
// body: { items: [{ id, quantity }], phone, city, address, notes, payment_method }
router.post('/', requireAuth, async (req, res) => {
  const body = req.body || {};
  const raw = body.items;

  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 50) {
    return res.status(400).json({ error: 'Your cart is empty' });
  }

  const { delivery, error } = parseDelivery(body);
  if (error) return res.status(400).json({ error });

  // Validate every line and merge duplicates of the same book
  const items = new Map();
  for (const entry of raw) {
    const id = Number(entry && entry.id);
    const quantity = Number(entry && entry.quantity);

    if (!Number.isInteger(id) || !Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
      return res.status(400).json({ error: 'Invalid cart data' });
    }
    items.set(id, (items.get(id) || 0) + quantity);
  }

  try {
    const order = createOrder(req.user.id, items, delivery);

    // Card: open Paymob's payment page. If that fails the order still exists and the
    // customer can press "Pay now" on the Orders page.
    let payUrl = null;
    if (delivery.payment_method === 'card') {
      payUrl = await startCardPayment(order.id, req.user.id).catch((e) => { console.error(e.message); return null; });
    }
    res.status(201).json({ ...order, payment_method: delivery.payment_method, pay_url: payUrl });
  } catch (err) {
    if (err instanceof OrderError) {
      return res.status(err.status).json({ error: err.message });
    }
    console.error(err);
    res.status(500).json({ error: 'Could not place the order' });
  }
});

// GET /api/orders  -> my orders, newest first, with their items
router.get('/', requireAuth, (req, res) => {
  const orders = db
    .prepare(
      `SELECT id, total, status, phone, city, address, notes, payment_method, payment_status,
              eta_from, eta_to, cancel_reason, created_at
       FROM orders WHERE user_id = ? ORDER BY id DESC`
    )
    .all(req.user.id);

  const itemsOf = db.prepare(`
    SELECT oi.book_id, b.title, oi.quantity, oi.unit_price
    FROM order_items oi
    JOIN books b ON b.id = oi.book_id
    WHERE oi.order_id = ?`);

  res.json(orders.map((order) => ({ ...order, items: itemsOf.all(order.id) })));
});

module.exports = router;
