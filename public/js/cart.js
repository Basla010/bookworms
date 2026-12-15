const content = document.getElementById('cart-content');

const EMPTY = `
  <p class="empty">Your cart is empty.</p>
  <a class="btn btn-link" href="/">Browse books</a>`;

// What the customer typed last time, so they don't have to type it again
function savedDelivery() {
  try {
    return JSON.parse(localStorage.getItem('delivery')) || {};
  } catch {
    return {};
  }
}

function checkoutHtml() {
  const user = Auth.getUser();

  if (!user) {
    return `
      <div class="panel">
        <p>Please log in to place your order.</p>
        <a class="btn btn-link" href="/login.html">Log in</a>
      </div>`;
  }

  const saved = savedDelivery();

  return `
    <form id="checkout-form" class="panel admin-form checkout" novalidate>
      <h3 class="wide">Delivery details</h3>
      <p class="wide author">
        We will call you on this number if a book is missing or something is wrong with your order.
      </p>

      <label>Phone number
        <input type="tel" id="phone" required inputmode="tel" autocomplete="tel"
               placeholder="01012345678" value="${escapeHtml(saved.phone || '')}">
      </label>
      <label>City
        <input type="text" id="city" required maxlength="60" autocomplete="address-level2"
               value="${escapeHtml(saved.city || '')}">
      </label>
      <label class="wide">Address
        <textarea id="address" required rows="2" maxlength="300"
          placeholder="Street, building, floor, apartment, landmark">${escapeHtml(saved.address || '')}</textarea>
      </label>
      <label class="wide">Notes for the delivery (optional)
        <input type="text" id="notes" maxlength="300">
      </label>

      <fieldset class="wide pay">
        <legend>Payment</legend>
        <label class="pay-option">
          <input type="radio" name="payment" value="cash" checked> Cash on delivery
        </label>
        <label class="pay-option" id="card-option" hidden>
          <input type="radio" name="payment" value="card"> Visa card (you pay on a secure page)
        </label>
      </fieldset>

      <p id="checkout-msg" class="message wide"></p>
      <div class="form-actions wide">
        <button type="submit" class="btn" id="checkout-btn">Place order</button>
      </div>
    </form>`;
}

function renderRows(items) {
  return items
    .map(
      (item) => `
      <div class="cart-row">
        ${coverHtml(item, 'cart-cover')}

        <div class="cart-title">
          <a href="/book.html?id=${item.id}" dir="auto">${escapeHtml(item.title)}</a>
          <span class="author">$${item.price.toFixed(2)} each</span>
        </div>

        <div class="qty">
          <button data-action="dec" data-id="${item.id}" aria-label="Decrease">-</button>
          <span>${item.quantity}</span>
          <button data-action="inc" data-id="${item.id}" aria-label="Increase"
            ${item.quantity >= item.stock ? 'disabled' : ''}>+</button>
        </div>

        <div class="cart-line-total">$${(item.price * item.quantity).toFixed(2)}</div>

        <button class="remove" data-action="remove" data-id="${item.id}" aria-label="Remove">&times;</button>
      </div>`
    )
    .join('');
}

// The delivery form is built once, so what the customer typed is not lost
// when they change a quantity.
function render() {
  const items = Cart.get();

  if (items.length === 0) {
    content.innerHTML = EMPTY;
    return;
  }

  if (!document.getElementById('cart-list')) {
    content.innerHTML = `
      <div class="cart-list" id="cart-list"></div>
      <div class="cart-summary"><div class="cart-total" id="cart-total"></div></div>
      <div id="checkout-area">${checkoutHtml()}</div>`;
  }

  document.getElementById('cart-list').innerHTML = renderRows(items);
  document.getElementById('cart-total').innerHTML = `Total: <strong>$${Cart.total().toFixed(2)}</strong>`;
}

async function placeOrder() {
  const message = document.getElementById('checkout-msg');
  const button = document.getElementById('checkout-btn');
  message.textContent = '';

  const delivery = {
    phone: document.getElementById('phone').value.trim(),
    city: document.getElementById('city').value.trim(),
    address: document.getElementById('address').value.trim(),
    notes: document.getElementById('notes').value.trim(),
    payment_method: document.querySelector('input[name="payment"]:checked').value,
  };

  // Quick checks for the customer. The server checks everything again.
  if (!/^\+?\d{9,15}$/.test(delivery.phone.replace(/[\s\-().]/g, ''))) {
    message.textContent = 'Please enter a valid phone number, for example 01012345678';
    return;
  }
  if (delivery.city.length < 2) {
    message.textContent = 'Please enter your city';
    return;
  }
  if (delivery.address.length < 8) {
    message.textContent = 'Please enter your full address (street, building, floor, apartment)';
    return;
  }

  button.disabled = true;
  button.textContent = 'Placing order...';

  try {
    const response = await fetch('/api/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + Auth.getToken(),
      },
      // Only ids and quantities. The server decides the prices.
      body: JSON.stringify({
        items: Cart.get().map((item) => ({ id: item.id, quantity: item.quantity })),
        ...delivery,
      }),
    });
    const data = await response.json();

    if (response.status === 401) {
      Auth.logout(); // token expired or invalid
      return;
    }
    if (!response.ok) throw new Error(data.error || 'Could not place the order');

    localStorage.setItem(
      'delivery',
      JSON.stringify({ phone: delivery.phone, city: delivery.city, address: delivery.address })
    );
    Cart.clear();
    // Card: go to the secure payment page. Cash: straight to the orders page.
    location.href = data.pay_url || (delivery.payment_method === 'card' ? '/orders.html?placed=1&unpaid=1' : '/orders.html?placed=1');
  } catch (error) {
    message.textContent = error.message;
    button.disabled = false;
    button.textContent = 'Place order';
  }
}

// One listener handles every button inside the cart (event delegation)
content.addEventListener('click', (event) => {
  const button = event.target.closest('[data-action]');
  if (!button) return;

  const id = Number(button.dataset.id);
  const item = Cart.get().find((i) => i.id === id);
  if (!item) return;

  if (button.dataset.action === 'inc') Cart.setQuantity(id, item.quantity + 1);
  if (button.dataset.action === 'dec') Cart.setQuantity(id, item.quantity - 1);
  if (button.dataset.action === 'remove') Cart.remove(id);

  render();
});

content.addEventListener('submit', (event) => {
  if (event.target.id !== 'checkout-form') return;
  event.preventDefault();
  placeOrder();
});

render();

// Show the Visa option only if the shop has card payments set up
fetch('/api/orders/payment-options')
  .then((r) => r.json())
  .then((o) => {
    const option = document.getElementById('card-option');
    if (option && o.card) option.hidden = false;
  })
  .catch(() => {});
