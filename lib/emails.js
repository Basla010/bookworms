const { STORE_NAME } = require('../config');

const esc = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const money = (n) => '$' + Number(n).toFixed(2);

// "2026-12-09" -> "Wed, 9 Dec 2026"
const day = (iso) =>
  new Date(iso + 'T00:00:00Z').toLocaleDateString('en-GB', {
    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
  });

const PAYMENT = { cash: 'Cash on delivery', card: 'Card' };

function itemRows(order) {
  return order.items
    .map(
      (i) => `<tr>
        <td style="padding:6px 0">${esc(i.title)}</td>
        <td style="padding:6px 12px;text-align:center">${i.quantity}</td>
        <td style="padding:6px 0;text-align:right">${money(i.unit_price * i.quantity)}</td>
      </tr>`
    )
    .join('');
}

function itemLines(order) {
  return order.items.map((i) => `  - ${i.title} x ${i.quantity}   ${money(i.unit_price * i.quantity)}`).join('\n');
}

function wrap(title, body) {
  return `<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:auto;color:#0f172a">
    <h2 style="background:#4f46e5;color:#fff;margin:0;padding:16px 20px;border-radius:10px 10px 0 0">${esc(STORE_NAME)}</h2>
    <div style="border:1px solid #e2e8f0;border-top:none;padding:20px;border-radius:0 0 10px 10px">
      <h3 style="margin-top:0">${esc(title)}</h3>${body}
    </div></div>`;
}

// Sent when a worker confirms an order and gives the arrival window
function confirmedEmail(order) {
  const window = order.eta_from === order.eta_to ? day(order.eta_from) : `${day(order.eta_from)} and ${day(order.eta_to)}`;
  const arrival = order.eta_from === order.eta_to ? `on ${window}` : `between ${window}`;

  const text = `Hi ${order.customer_name},

Your order #${order.id} is confirmed and being prepared.

Expected arrival: ${arrival}

Books:
${itemLines(order)}

Total: ${money(order.total)}
Payment: ${PAYMENT[order.payment_method] || order.payment_method}

Delivery to:
  ${order.address}, ${order.city}
  Phone: ${order.phone}

If a book is unavailable or anything looks wrong, we will call you on ${order.phone}.

Thank you for shopping with ${STORE_NAME}.`;

  const html = wrap(`Order #${order.id} is confirmed`, `
    <p>Hi ${esc(order.customer_name)}, your order is confirmed and being prepared.</p>
    <p style="background:#eef2ff;padding:12px;border-radius:8px"><strong>Expected arrival:</strong> ${esc(arrival)}</p>
    <table style="width:100%;border-collapse:collapse;border-top:1px solid #e2e8f0;border-bottom:1px solid #e2e8f0">${itemRows(order)}</table>
    <p style="text-align:right;font-size:18px"><strong>Total: ${money(order.total)}</strong></p>
    <p><strong>Payment:</strong> ${esc(PAYMENT[order.payment_method] || order.payment_method)}</p>
    <p><strong>Delivery to:</strong><br>${esc(order.address)}, ${esc(order.city)}<br>Phone: ${esc(order.phone)}</p>
    <p style="color:#64748b">If a book is unavailable or anything looks wrong, we will call you on ${esc(order.phone)}.</p>`);

  return { to: order.customer_email, subject: `${STORE_NAME}: your order #${order.id} is confirmed`, text, html };
}

// Sent when a worker cancels an order
function cancelledEmail(order) {
  const text = `Hi ${order.customer_name},

We are sorry, but your order #${order.id} was cancelled.

Reason: ${order.cancel_reason}

Books:
${itemLines(order)}

${order.payment_status === 'paid' ? 'You paid by card, so your money will be refunded to your card.' : 'You were not charged for this order.'} If you have questions, reply to this email or call us.

${STORE_NAME}`;

  const html = wrap(`Order #${order.id} was cancelled`, `
    <p>Hi ${esc(order.customer_name)}, we are sorry, but your order was cancelled.</p>
    <p style="background:#fef2f2;padding:12px;border-radius:8px"><strong>Reason:</strong> ${esc(order.cancel_reason)}</p>
    <table style="width:100%;border-collapse:collapse;border-top:1px solid #e2e8f0;border-bottom:1px solid #e2e8f0">${itemRows(order)}</table>
    <p style="color:#64748b">${order.payment_status === 'paid' ? 'You paid by card, so your money will be refunded to your card.' : 'You were not charged for this order.'}</p>`);

  return { to: order.customer_email, subject: `${STORE_NAME}: your order #${order.id} was cancelled`, text, html };
}

module.exports = { confirmedEmail, cancelledEmail };
