// Paymob tells us here (server to server) when a card payment succeeded.
// The customer's browser is NOT trusted for this: only a correctly signed message counts.
const express = require('express');
const db = require('../db/database');
const { validSignature, toCents, mode } = require('../lib/paymob');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(express.json({ limit: '200kb' }));

router.post('/paymob/callback', (req, res) => {
  const obj = req.body && req.body.obj;
  if (!obj || typeof obj !== 'object' || !validSignature(obj, req.query.hmac)) {
    return res.status(401).json({ error: 'Bad signature' });
  }

  const reference = obj.order && obj.order.merchant_order_id;
  const order = reference && db.prepare('SELECT id, total, payment_status FROM orders WHERE payment_ref = ?').get(String(reference));
  if (!order) return res.sendStatus(200); // not one of ours (or an old attempt), nothing to do

  if (obj.is_refunded || obj.is_voided) {
    db.prepare("UPDATE orders SET payment_status = 'refunded' WHERE id = ?").run(order.id);
  } else if (obj.success === true && !obj.pending && !obj.is_auth) {
    if (Number(obj.amount_cents) !== toCents(order.total)) {
      console.error(`Order #${order.id}: paid amount ${obj.amount_cents} does not match the order, not marked as paid`);
    } else {
      db.prepare("UPDATE orders SET payment_status = 'paid' WHERE id = ? AND payment_status = 'unpaid'").run(order.id);
    }
  }
  res.sendStatus(200);
});

// ---------- Demo payments: a pretend card page, no real money ----------
function demoOrder(req) {
  if (mode() !== 'demo') return null;
  return db
    .prepare("SELECT id, total, payment_status FROM orders WHERE payment_ref = ? AND user_id = ? AND payment_method = 'card'")
    .get(String(req.params.ref), req.user.id);
}

// What the demo page shows: the order number and total
router.get('/demo/:ref', requireAuth, (req, res) => {
  const order = demoOrder(req);
  if (!order) return res.status(404).json({ error: 'Payment not found' });
  res.json({ id: order.id, total: order.total, paid: order.payment_status === 'paid' });
});

// "Pay" on the demo page. No card number is ever sent here, only the payment reference.
router.post('/demo/:ref/pay', requireAuth, (req, res) => {
  const order = demoOrder(req);
  if (!order) return res.status(404).json({ error: 'Payment not found' });
  db.prepare("UPDATE orders SET payment_status = 'paid' WHERE id = ? AND payment_status = 'unpaid'").run(order.id);
  res.json({ ok: true });
});

module.exports = router;
