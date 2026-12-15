// Card payments with Paymob. Card details are typed on Paymob's own page, never on our site,
// so our server never sees or stores a card number.
const crypto = require('crypto');
const { PAYMOB } = require('../config');

const configured = () =>
  Boolean(PAYMOB.secretKey && PAYMOB.publicKey && PAYMOB.integrationId && PAYMOB.hmacSecret && PAYMOB.egpPerUsd);

// 'paymob' = real payments, 'demo' = a pretend payment page (no money, for testing and showing
// the project), null = card is off. Demo is never used when NODE_ENV=production.
const mode = () => (configured() ? 'paymob' : process.env.NODE_ENV === 'production' ? null : 'demo');
const enabled = () => mode() !== null;

// Dollars -> piasters (what Paymob wants). The same function is used to check the amount we get back.
const toCents = (usd) => Math.round(usd * PAYMOB.egpPerUsd * 100);

// Starts a payment and returns the address of Paymob's payment page
async function createPayment(order, customer) {
  if (mode() === 'demo') {
    const reference = `demo-${order.id}-${crypto.randomBytes(4).toString('hex')}`;
    return { reference, url: `/pay-demo.html?ref=${reference}` };
  }
  const reference = `bookstore-${order.id}-${crypto.randomBytes(4).toString('hex')}`;
  const amount = toCents(order.total);
  const [first, ...rest] = String(customer.name || 'Customer').trim().split(/\s+/);

  const response = await fetch('https://accept.paymob.com/v1/intention/', {
    method: 'POST',
    headers: { Authorization: `Token ${PAYMOB.secretKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      amount,
      currency: 'EGP',
      payment_methods: [PAYMOB.integrationId],
      items: [{ name: `Bookworms order #${order.id}`, amount, description: 'Books', quantity: 1 }],
      billing_data: {
        first_name: first || 'Customer',
        last_name: rest.join(' ') || 'NA',
        email: customer.email,
        phone_number: order.phone,
        city: order.city || 'NA',
        country: 'EG',
        street: order.address || 'NA',
        building: 'NA', floor: 'NA', apartment: 'NA', state: 'NA', postal_code: 'NA', shipping_method: 'NA',
      },
      special_reference: reference,
      notification_url: `${PAYMOB.siteUrl}/api/payments/paymob/callback`,
      redirection_url: `${PAYMOB.siteUrl}/orders.html?payment=done`,
    }),
    signal: AbortSignal.timeout(15000),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.client_secret) {
    console.error('Paymob error:', response.status, JSON.stringify(data).slice(0, 300));
    throw new Error('The payment page could not be opened');
  }

  return {
    reference,
    url: `https://accept.paymob.com/unifiedcheckout/?publicKey=${encodeURIComponent(PAYMOB.publicKey)}&clientSecret=${encodeURIComponent(data.client_secret)}`,
  };
}

// Paymob signs 20 fields of the payment, joined with nothing in between (SHA-512)
function validSignature(obj, received) {
  const s = obj.source_data || {};
  const text = [
    obj.amount_cents, obj.created_at, obj.currency, obj.error_occured, obj.has_parent_transaction, obj.id,
    obj.integration_id, obj.is_3d_secure, obj.is_auth, obj.is_capture, obj.is_refunded, obj.is_standalone_payment,
    obj.is_voided, obj.order && obj.order.id, obj.owner, obj.pending, s.pan, s.sub_type, s.type, obj.success,
  ].map(String).join('');

  const expected = crypto.createHmac('sha512', PAYMOB.hmacSecret).update(text).digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(String(received || ''));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

module.exports = { enabled, mode, createPayment, validSignature, toCents };
