// Pretend card page. The card details are only checked here in the browser and are never sent anywhere.
const ref = new URLSearchParams(location.search).get('ref') || '';
const headers = { Authorization: 'Bearer ' + Auth.getToken() };
const msg = document.getElementById('pay-msg');
const btn = document.getElementById('pay-btn');
const info = document.getElementById('pay-status');

async function load() {
  if (!Auth.getUser() || !/^demo-[\w-]+$/.test(ref)) {
    info.textContent = 'This payment link is not valid.';
    return;
  }
  try {
    const response = await fetch('/api/payments/demo/' + encodeURIComponent(ref), { headers });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Payment not found');
    if (data.paid) {
      info.innerHTML = 'This order is already paid. <a href="/orders.html">Go to my orders</a>';
      return;
    }
    info.innerHTML = `Order #${data.id}: <strong>$${data.total.toFixed(2)}</strong>`;
    btn.textContent = `Pay $${data.total.toFixed(2)}`;
    btn.disabled = false;
  } catch (error) {
    info.textContent = error.message;
  }
}

document.getElementById('pay-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  msg.textContent = '';

  const digits = document.getElementById('card').value.replace(/\s/g, '');
  const expiry = document.getElementById('expiry').value;
  if (!/^\d{13,19}$/.test(digits)) { msg.textContent = 'Enter a card number (any 16 digits works in the demo)'; return; }
  if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(expiry)) { msg.textContent = 'Enter the expiry like 12/30'; return; }
  if (!/^\d{3,4}$/.test(document.getElementById('cvc').value)) { msg.textContent = 'Enter the 3 digit CVC'; return; }

  btn.disabled = true;
  btn.textContent = 'Processing...';
  try {
    await new Promise((r) => setTimeout(r, 1200)); // looks like a real bank check
    const response = await fetch(`/api/payments/demo/${encodeURIComponent(ref)}/pay`, { method: 'POST', headers });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Payment failed');
    location.href = '/orders.html?payment=done';
  } catch (error) {
    msg.textContent = error.message;
    btn.disabled = false;
    btn.textContent = 'Pay';
  }
});

load();
