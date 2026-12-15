const express = require('express');
const rateLimit = require('express-rate-limit');
const { recommendSmart } = require('../lib/ai');

const router = express.Router();

// A limit per connection so nobody can flood the server
router.use(rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please try again in a few minutes.' },
}));

// POST /api/recommend   body: { cart: [bookId, ...], message: "something like Dune", history: [earlier messages], seen: [bookId, ...], last: [...], convo: [{ role, text }] }
router.post('/', async (req, res) => {
  const body = req.body || {};
  const cartIds = [...new Set((Array.isArray(body.cart) ? body.cart : []).map(Number))]
    .filter((n) => Number.isInteger(n) && n > 0).slice(0, 20);
  const message = String(body.message || '').trim().slice(0, 300);
  // What the customer said earlier and which books were already shown, so "more" and "cheaper" make sense
  const history = (Array.isArray(body.history) ? body.history : []).slice(-6).map((m) => String(m).slice(0, 300));
  const seen = (Array.isArray(body.seen) ? body.seen : []).map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(-60);

  if (!message && cartIds.length === 0) {
    return res.status(400).json({ error: 'Tell me what you like, or add a book to your cart' });
  }
  const last = (Array.isArray(body.last) ? body.last : []).map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 6);
  // The last messages of the chat (both sides), so the AI can follow the conversation
  const convo = (Array.isArray(body.convo) ? body.convo : []).slice(-8)
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.text === 'string')
    .map((m) => ({ role: m.role, text: m.text.slice(0, 600) }));
  res.json(await recommendSmart({ cartIds, message, history, seen, last, convo }));
});

module.exports = router;
