const status = document.getElementById('status');
const panel = document.getElementById('staff-panel');
const notice = document.getElementById('notice');
const tabs = document.getElementById('tabs');
const ordersBox = document.getElementById('orders');
const notifyBtn = document.getElementById('notify-btn');

const LABELS = {
  pending: 'Waiting',
  in_progress: 'In progress',
  shipped: 'On the way',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};
const PAYMENT_TEXT = { cash: 'Cash on delivery', card: 'Card' };

let current = 'pending';
let lastSignature = '';

async function api(url, method = 'GET', body) {
  const response = await fetch(url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + Auth.getToken(),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json();

  if (response.status === 401) {
    Auth.logout();
    throw new Error('Session expired');
  }
  if (!response.ok) throw new Error(data.error || 'Something went wrong');
  return data;
}

function formatDate(text) {
  return new Date(text.replace(' ', 'T') + 'Z').toLocaleString();
}

function formatDay(iso) {
  return new Date(iso + 'T00:00:00Z').toLocaleDateString(undefined, {
    weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC',
  });
}

function showNotice(text, isError = false) {
  notice.hidden = false;
  notice.textContent = text;
  notice.classList.toggle('notice-error', isError);
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function actionsHtml(order) {
  const id = order.id;

  if (order.status === 'pending') {
    return `
      <form class="confirm-form" data-id="${id}">
        <label>Arrives in
          <input type="number" name="min" min="1" max="60" value="2" required>
          to
          <input type="number" name="max" min="1" max="60" value="4" required>
          days
        </label>
        <button type="submit" class="btn">Confirm and email customer</button>
      </form>
      <button class="btn btn-secondary" data-action="cancelled" data-id="${id}">Cancel order</button>`;
  }

  if (order.status === 'in_progress') {
    return `
      <button class="btn" data-action="shipped" data-id="${id}">Mark as on the way</button>
      <button class="btn btn-secondary" data-action="delivered" data-id="${id}">Mark as delivered</button>
      <button class="btn btn-secondary" data-action="cancelled" data-id="${id}">Cancel order</button>`;
  }

  if (order.status === 'shipped') {
    return `
      <button class="btn" data-action="delivered" data-id="${id}">Mark as delivered</button>
      <button class="btn btn-secondary" data-action="cancelled" data-id="${id}">Cancel order</button>`;
  }

  return '';
}

function renderOrder(order) {
  const eta = order.eta_from
    ? `<div><strong>Arrival:</strong> ${escapeHtml(
        order.eta_from === order.eta_to
          ? formatDay(order.eta_from)
          : `${formatDay(order.eta_from)} to ${formatDay(order.eta_to)}`
      )}</div>`
    : '';

  const actions = actionsHtml(order);

  return `
    <article class="order-card">
      <div class="order-head">
        <strong>Order #${order.id}</strong>
        <span class="status status-${escapeHtml(order.status)}">${escapeHtml(LABELS[order.status])}</span>
        <span class="author">${escapeHtml(formatDate(order.created_at))}</span>
        <span class="category">${escapeHtml(PAYMENT_TEXT[order.payment_method] || order.payment_method)}${order.payment_status === 'paid' ? ' (paid)' : order.payment_method === 'card' ? ' (NOT paid yet)' : ''}</span>
        <strong class="order-total">$${order.total.toFixed(2)}</strong>
      </div>

      <div class="order-body">
        <div class="customer">
          <div><strong dir="auto">${escapeHtml(order.customer_name)}</strong>
            &middot; <a href="tel:${escapeHtml(order.phone || '')}">${escapeHtml(order.phone || 'no phone')}</a>
            &middot; ${escapeHtml(order.customer_email)}</div>
          <div dir="auto">${escapeHtml(order.address || '')}, ${escapeHtml(order.city || '')}</div>
          ${order.notes ? `<div dir="auto"><strong>Note:</strong> ${escapeHtml(order.notes)}</div>` : ''}
          ${eta}
          ${order.cancel_reason ? `<div dir="auto"><strong>Cancelled because:</strong> ${escapeHtml(order.cancel_reason)}</div>` : ''}
          ${order.handled_by_name ? `<div class="author">Handled by ${escapeHtml(order.handled_by_name)}</div>` : ''}
        </div>
      </div>

      <ul class="order-items">
        ${order.items
          .map(
            (item) => `
          <li>
            <span dir="auto">${escapeHtml(item.title)}</span>
            <span>${item.quantity} &times; $${item.unit_price.toFixed(2)}</span>
          </li>`
          )
          .join('')}
      </ul>

      ${actions ? `<div class="order-actions">${actions}</div>` : ''}
    </article>`;
}

async function loadOrders() {
  const orders = await api('/api/staff/orders?status=' + current);
  ordersBox.innerHTML =
    orders.length === 0
      ? `<p class="empty">No orders here.</p>`
      : orders.map(renderOrder).join('');
}

function showCounts(summary) {
  for (const key of ['pending', 'in_progress']) {
    const badge = document.getElementById('count-' + key);
    badge.textContent = summary[key];
    badge.hidden = summary[key] === 0;
  }
}

tabs.addEventListener('click', (event) => {
  const tab = event.target.closest('.tab');
  if (!tab) return;

  current = tab.dataset.status;
  for (const t of tabs.querySelectorAll('.tab')) t.classList.toggle('active', t === tab);
  notice.hidden = true;
  loadOrders().catch((error) => showNotice(error.message, true));
});

// Confirm: pending -> in progress, with the arrival window
ordersBox.addEventListener('submit', async (event) => {
  const form = event.target.closest('.confirm-form');
  if (!form) return;
  event.preventDefault();

  try {
    const result = await api(`/api/staff/orders/${form.dataset.id}/confirm`, 'PATCH', {
      eta_min_days: form.elements.min.value,
      eta_max_days: form.elements.max.value,
    });
    showNotice(
      result.email.sent
        ? `Order #${result.order.id} confirmed. The customer got an email.`
        : `Order #${result.order.id} confirmed. Email not sent: ${result.email.reason}`
    );
    await loadOrders();
  } catch (error) {
    showNotice(error.message, true);
  }
});

// Shipped / delivered / cancelled
ordersBox.addEventListener('click', async (event) => {
  const button = event.target.closest('[data-action]');
  if (!button) return;

  const newStatus = button.dataset.action;
  let reason;

  if (newStatus === 'cancelled') {
    reason = prompt('Why is this order cancelled? The customer will get this reason by email.');
    if (reason === null) return;
  }

  try {
    const result = await api(`/api/staff/orders/${button.dataset.id}/status`, 'PATCH', {
      status: newStatus,
      reason,
    });
    showNotice(
      newStatus === 'cancelled'
        ? `Order #${result.order.id} cancelled and the books are back in stock. ` +
            (result.email && result.email.sent ? 'The customer got an email.' : 'Email not sent.')
        : `Order #${result.order.id} is now: ${LABELS[result.order.status]}.`
    );
    await loadOrders();
  } catch (error) {
    showNotice(error.message, true);
  }
});

notifyBtn.addEventListener('click', async () => {
  beep(); // this click also allows sound for later alerts
  if ('Notification' in window && Notification.permission === 'default') {
    await Notification.requestPermission();
  }
  notifyBtn.textContent = 'Alerts are on';
});

// The navbar checks for new orders every few seconds and tells this page
document.addEventListener('staff-summary', (event) => {
  const summary = event.detail;
  showCounts(summary);

  const signature = `${summary.pending}-${summary.in_progress}-${summary.latest_order_id}`;
  if (signature !== lastSignature) {
    lastSignature = signature;
    loadOrders().catch(() => {});
  }
});

async function init() {
  const user = Auth.getUser();

  if (!user) {
    status.innerHTML = 'Please <a href="/login.html">log in</a>.';
    return;
  }
  if (!isStaff(user)) {
    status.textContent = 'This page is for workers and admins only.';
    return;
  }

  try {
    showCounts(await api('/api/staff/summary'));
    await loadOrders();
    panel.hidden = false;
  } catch (error) {
    status.textContent = error.message;
  }
}

init();
