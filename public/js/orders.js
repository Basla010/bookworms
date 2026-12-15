const list = document.getElementById('orders');
const status = document.getElementById('status');

if (new URLSearchParams(location.search).get('placed')) {
  document.getElementById('banner').hidden = false;
}

const params = new URLSearchParams(location.search);
if (params.get('payment') === 'done') {
  status.textContent = 'Thank you! Your payment is being confirmed. This page shows "paid" within a minute.';
}
if (params.get('unpaid')) {
  status.textContent = 'Your order is saved, but the payment page could not be opened. Press "Pay now" on the order.';
}

const STATUS_TEXT = {
  pending: 'Waiting for confirmation',
  in_progress: 'Confirmed, being prepared',
  shipped: 'On the way',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};
const PAYMENT_TEXT = { cash: 'Cash on delivery', card: 'Card' };

// SQLite stores UTC time as "2026-12-01 18:30:00"
function formatDate(text) {
  return new Date(text.replace(' ', 'T') + 'Z').toLocaleString();
}

// "2026-12-09" -> "Wed, 9 Dec"
function formatDay(iso) {
  return new Date(iso + 'T00:00:00Z').toLocaleDateString(undefined, {
    weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC',
  });
}

function arrival(order) {
  if (!order.eta_from) return '';
  const when =
    order.eta_from === order.eta_to
      ? `on ${formatDay(order.eta_from)}`
      : `between ${formatDay(order.eta_from)} and ${formatDay(order.eta_to)}`;
  return `<p class="order-line"><strong>Expected arrival:</strong> ${escapeHtml(when)}</p>`;
}

function renderOrders(orders) {
  list.innerHTML = orders
    .map(
      (order) => `
      <article class="order-card">
        <div class="order-head">
          <strong>Order #${order.id}</strong>
          <span class="status status-${escapeHtml(order.status)}">${escapeHtml(STATUS_TEXT[order.status] || order.status)}</span>
          <span class="author">${escapeHtml(formatDate(order.created_at))}</span>
          <strong class="order-total">$${order.total.toFixed(2)}</strong>
        </div>

        <div class="order-body">
          ${arrival(order)}
          ${
            order.cancel_reason
              ? `<p class="order-line"><strong>Reason:</strong> <span dir="auto">${escapeHtml(order.cancel_reason)}</span></p>`
              : ''
          }
          <p class="order-line"><strong>Delivery:</strong> <span dir="auto">${escapeHtml(order.address || '')}, ${escapeHtml(order.city || '')}</span> &middot; ${escapeHtml(order.phone || '')}</p>
          <p class="order-line"><strong>Payment:</strong> ${escapeHtml(PAYMENT_TEXT[order.payment_method] || order.payment_method)}${order.payment_status === 'paid' ? ' (paid)' : order.payment_method === 'card' ? ' (not paid yet)' : ''}</p>
          ${
            order.payment_method === 'card' && order.payment_status === 'unpaid' && order.status === 'pending'
              ? `<button class="btn" data-pay="${order.id}">Pay now</button>`
              : ''
          }
        </div>

        <ul class="order-items">
          ${order.items
            .map(
              (item) => `
            <li>
              <a href="/book.html?id=${item.book_id}" dir="auto">${escapeHtml(item.title)}</a>
              <span>${item.quantity} &times; $${item.unit_price.toFixed(2)}</span>
            </li>`
            )
            .join('')}
        </ul>
      </article>`
    )
    .join('');
}

async function loadOrders() {
  if (!Auth.getUser()) {
    status.innerHTML = 'Please <a href="/login.html">log in</a> to see your orders.';
    return;
  }

  try {
    const response = await fetch('/api/orders', {
      headers: { Authorization: 'Bearer ' + Auth.getToken() },
    });

    if (response.status === 401) {
      Auth.logout();
      return;
    }
    if (!response.ok) throw new Error('Server error');

    const orders = await response.json();
    status.textContent = orders.length === 0 ? 'You have no orders yet.' : '';
    renderOrders(orders);
  } catch (error) {
    status.textContent = 'Could not load your orders. Please try again later.';
    console.error(error);
  }
}

loadOrders();

list.addEventListener('click', async (event) => {
  const button = event.target.closest('[data-pay]');
  if (!button) return;
  button.disabled = true;
  try {
    const response = await fetch(`/api/orders/${button.dataset.pay}/pay`, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + Auth.getToken() },
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Could not open the payment page');
    location.href = data.url;
  } catch (error) {
    status.textContent = error.message;
    button.disabled = false;
  }
});
