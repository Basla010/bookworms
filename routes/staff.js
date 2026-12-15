// Order handling for workers (and admins)
const express = require('express');
const db = require('../db/database');
const { requireStaff } = require('../middleware/auth');
const { sendMail } = require('../lib/mailer');
const { confirmedEmail, cancelledEmail } = require('../lib/emails');

const router = express.Router();
router.use(requireStaff);

const STATUSES = ['pending', 'in_progress', 'shipped', 'delivered', 'cancelled'];

// Which status an order may move to next (confirming is its own route)
const NEXT = {
  pending: ['cancelled'],
  in_progress: ['shipped', 'delivered', 'cancelled'],
  shipped: ['delivered', 'cancelled'],
  delivered: [],
  cancelled: [],
};

const ORDER_SELECT = `
  SELECT o.*, u.name AS customer_name, u.email AS customer_email, h.name AS handled_by_name
  FROM orders o
  JOIN users u ON u.id = o.user_id
  LEFT JOIN users h ON h.id = o.handled_by`;

const itemsOf = db.prepare(`
  SELECT oi.book_id, b.title, b.author, oi.quantity, oi.unit_price
  FROM order_items oi
  JOIN books b ON b.id = oi.book_id
  WHERE oi.order_id = ?`);

function getOrder(id) {
  const order = db.prepare(ORDER_SELECT + ' WHERE o.id = ?').get(id);
  return order ? { ...order, items: itemsOf.all(order.id) } : null;
}

// Today + n days as "YYYY-MM-DD"
function addDays(n) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + n);
  return date.toISOString().slice(0, 10);
}

// GET /api/staff/summary  -> small and cheap, the browser asks every few seconds
router.get('/summary', (req, res) => {
  const row = db
    .prepare(
      `SELECT COUNT(CASE WHEN status = 'pending' THEN 1 END) AS pending,
              COUNT(CASE WHEN status = 'in_progress' THEN 1 END) AS in_progress,
              COALESCE(MAX(id), 0) AS latest_order_id
       FROM orders`
    )
    .get();
  res.json(row);
});

// GET /api/staff/orders?status=pending   (or in_progress, shipped, delivered, cancelled, all)
router.get('/orders', (req, res) => {
  const status = String(req.query.status || 'pending');
  if (status !== 'all' && !STATUSES.includes(status)) {
    return res.status(400).json({ error: 'Unknown status' });
  }

  const rows =
    status === 'all'
      ? db.prepare(ORDER_SELECT + ' ORDER BY o.id DESC LIMIT 200').all()
      : db
          // waiting orders: oldest first, so nobody is forgotten
          .prepare(ORDER_SELECT + ` WHERE o.status = ? ORDER BY o.id ${status === 'pending' ? 'ASC' : 'DESC'} LIMIT 200`)
          .all(status);

  res.json(rows.map((order) => ({ ...order, items: itemsOf.all(order.id) })));
});

// PATCH /api/staff/orders/:id/confirm   body: { eta_min_days, eta_max_days }
// pending -> in_progress, with the arrival window, then emails the customer
router.patch('/orders/:id/confirm', async (req, res) => {
  const min = Number(req.body.eta_min_days);
  const max = Number(req.body.eta_max_days);

  if (!Number.isInteger(min) || !Number.isInteger(max) || min < 1 || max < min || max > 60) {
    return res.status(400).json({ error: 'Give the arrival time in whole days, for example from 2 to 4 days' });
  }

  const waiting = db.prepare('SELECT payment_method, payment_status FROM orders WHERE id = ?').get(req.params.id);
  if (waiting && waiting.payment_method === 'card' && waiting.payment_status !== 'paid') {
    return res.status(409).json({ error: 'The customer has not paid by card yet. Wait for the payment, or cancel the order.' });
  }

  const result = db
    .prepare(
      `UPDATE orders
       SET status = 'in_progress', eta_from = ?, eta_to = ?, handled_by = ?, confirmed_at = CURRENT_TIMESTAMP
       WHERE id = ? AND status = 'pending'`
    )
    .run(addDays(min), addDays(max), req.user.id, req.params.id);

  if (result.changes === 0) {
    return getOrder(req.params.id)
      ? res.status(409).json({ error: 'This order is no longer waiting for confirmation' })
      : res.status(404).json({ error: 'Order not found' });
  }

  const order = getOrder(req.params.id);
  const email = await sendMail(confirmedEmail(order));
  res.json({ ok: true, order, email });
});

// PATCH /api/staff/orders/:id/status   body: { status, reason }
// in_progress -> shipped / delivered / cancelled, and so on (see NEXT above)
router.patch('/orders/:id/status', async (req, res) => {
  const status = String(req.body.status || '');
  const reason = String(req.body.reason || '').trim();

  const order = getOrder(req.params.id);
  if (!order) return res.status(404).json({ error: 'Order not found' });

  if (!(NEXT[order.status] || []).includes(status)) {
    return res.status(409).json({ error: `A ${order.status.replace('_', ' ')} order cannot be changed to ${status.replace('_', ' ')}` });
  }
  if (status === 'cancelled' && (reason.length < 3 || reason.length > 200)) {
    return res.status(400).json({ error: 'Please write why the order is cancelled (3 to 200 characters)' });
  }

  db.transaction(() => {
    if (status === 'cancelled') {
      // the books go back on the shelf
      const restock = db.prepare('UPDATE books SET stock = stock + ? WHERE id = ?');
      for (const item of order.items) restock.run(item.quantity, item.book_id);

      db.prepare("UPDATE orders SET status = 'cancelled', cancel_reason = ?, handled_by = ? WHERE id = ?").run(
        reason, req.user.id, order.id
      );
    } else if (status === 'delivered' && order.payment_method === 'cash') {
      // the driver collected the cash
      db.prepare("UPDATE orders SET status = 'delivered', payment_status = 'paid', handled_by = ? WHERE id = ?").run(
        req.user.id, order.id
      );
    } else {
      db.prepare('UPDATE orders SET status = ?, handled_by = ? WHERE id = ?').run(status, req.user.id, order.id);
    }
  })();

  const updated = getOrder(order.id);
  const email = status === 'cancelled' ? await sendMail(cancelledEmail(updated)) : null;
  res.json({ ok: true, order: updated, email });
});

module.exports = router;
