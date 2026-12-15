const express = require('express');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const path = require('path');

const { PORT } = require('./config');
require('./db/database');

const app = express();

// Security headers
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        ...helmet.contentSecurityPolicy.getDefaultDirectives(),
        // Our own images, plus the sites the book covers come from
        'img-src': [
          "'self'",
          'data:',
          'https://covers.openlibrary.org',
          'https://*.archive.org',
          'https://images.gr-assets.com',
        ],
      },
    },
  })
);

// Paymob's payment confirmations (has its own JSON reader, so it comes before the 10kb limit below)
app.use('/api/payments', require('./routes/payments'));

// Read JSON bodies, but refuse huge ones
app.use(express.json({ limit: '10kb' }));

app.use(express.static(path.join(__dirname, 'public')));

const orderLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many orders from this connection. Please try again later.' },
});

// At most 20 login/register attempts per IP address every 15 minutes
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many attempts. Please try again in 15 minutes.' },
});
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);

// At most 20 order attempts per IP address every hour
app.use(
  '/api/orders',
  (req, res, next) => (req.method === 'POST' ? orderLimiter(req, res, next) : next())
);

app.use('/api/books', require('./routes/books'));
app.use('/api/auth', require('./routes/auth'));
app.use('/api/orders', require('./routes/orders'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api/staff', require('./routes/staff'));
app.use('/api/recommend', require('./routes/recommend'));

// Unknown API routes get a JSON 404
app.use('/api', (req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// Central error handler: nothing crashes, nothing leaks
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON' });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request is too large' });
  }
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});