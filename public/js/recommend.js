// Book suggestions: a "You might also like" row (cart and book pages) and a chat box
async function askRecommender(cart, message) {
  return postJson('/api/recommend', { cart, message });
}

function recCards(books) {
  const inCart = new Set(Cart.get().map((i) => i.id));
  return books
    .map(
      (b) => `
      <div class="rec-card">
        <a href="/book.html?id=${b.id}">${coverHtml(b, 'rec-cover')}</a>
        <a class="rec-title" dir="auto" href="/book.html?id=${b.id}">${escapeHtml(b.title)}</a>
        <span class="author" dir="auto">${escapeHtml(b.author)}</span>
        ${b.why ? `<span class="rec-why" dir="auto">${escapeHtml(b.why)}</span>` : ''}
        <span class="price">$${b.price.toFixed(2)}</span>
        ${inCart.has(b.id)
          ? '<button class="btn rec-add" disabled>In your cart</button>'
          : `<button class="btn rec-add" data-add="${escapeHtml(JSON.stringify(b)).replace(/"/g, '&quot;')}">Add to cart</button>`}
      </div>`
    )
    .join('');
}

document.addEventListener('click', (event) => {
  const button = event.target.closest('[data-add]');
  if (!button) return;
  Cart.add(JSON.parse(button.dataset.add), 1);
  button.textContent = 'Added';
  button.disabled = true;
  document.dispatchEvent(new CustomEvent('cart-changed'));
});

// A row under the cart or under a book
async function fillRow(box, cartIds, title) {
  try {
    const data = await askRecommender(cartIds, '');
    if (!data.books.length) { box.innerHTML = ''; return; }
    box.innerHTML = `<h3>${title}</h3><div class="rec-row">${recCards(data.books)}</div>`;
  } catch {
    box.innerHTML = ''; // suggestions are a bonus, never show an error
  }
}

const cartBox = document.getElementById('cart-recs');
if (cartBox) {
  let timer;
  const refresh = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const ids = Cart.get().map((i) => i.id);
      if (ids.length) fillRow(cartBox, ids, 'You might also like');
      else cartBox.innerHTML = '';
    }, 400);
  };
  refresh();
  document.addEventListener('cart-changed', refresh);
  document.getElementById('cart-content')?.addEventListener('click', refresh);
}

const bookBox = document.getElementById('book-recs');
if (bookBox && /^\d+$/.test(new URLSearchParams(location.search).get('id') || '')) {
  fillRow(bookBox, [Number(new URLSearchParams(location.search).get('id'))], 'Readers also like');
}

/* ---------- Bookworms chat window ----------
   The conversation is saved in this browser (localStorage), so the window shows the same chat on
   every page and after a reload. It only disappears when the customer presses "Delete chat". */
const CHAT_KEY = 'bookworms_chat';
const MAX_MESSAGES = 80;
const WELCOME = {
  role: 'bot',
  text: "Hi! I'm the Bookworms assistant 📚 Tell me what you like: a genre, a mood, or a book, movie or show you enjoyed, and I'll suggest your next read.\nمرحباً! تقدر تكلمني بالعربي كمان.",
  books: [],
  chips: ['Something exciting', 'Make me laugh', 'A good cry', 'Learn something new', 'Arabic books', 'For kids'],
};

function loadChat() {
  try {
    const data = JSON.parse(localStorage.getItem(CHAT_KEY));
    if (data && Array.isArray(data.messages) && data.messages.length) return { open: !!data.open, messages: data.messages };
  } catch {
    // broken or missing data: start a fresh chat
  }
  return { open: false, messages: [WELCOME] };
}
let chatState = loadChat();

function saveChat() {
  chatState.messages = chatState.messages.slice(-MAX_MESSAGES);
  try {
    localStorage.setItem(CHAT_KEY, JSON.stringify(chatState));
  } catch {
    // storage full or blocked: the chat still works, it just will not be remembered
  }
}

const chat = document.createElement('div');
chat.className = 'bw-chat';
chat.innerHTML = `
  <div class="bw-window" id="bw-window" role="dialog" aria-label="Bookworms assistant" hidden>
    <div class="bw-head">
      <strong>📚 Bookworms assistant</strong>
      <button type="button" id="bw-clear" title="Delete the whole conversation">Delete chat</button>
      <button type="button" id="bw-min" title="Close the window (your chat is kept)" aria-label="Close">✕</button>
    </div>
    <div class="bw-log" id="bw-log" aria-live="polite"></div>
    <form id="bw-form" class="bw-form">
      <input id="bw-input" maxlength="300" autocomplete="off" placeholder="e.g. I loved Dune, what next?" dir="auto">
      <button class="btn" id="bw-send">Send</button>
    </form>
    <p class="bw-note">Your chat is saved on this device until you delete it.</p>
  </div>
  <button class="bw-toggle" id="bw-toggle"> Need a book idea?</button>`;
document.body.appendChild(chat);

const win = document.getElementById('bw-window');
const log = document.getElementById('bw-log');
const input = document.getElementById('bw-input');
const sendBtn = document.getElementById('bw-send');
const toggle = document.getElementById('bw-toggle');
let waiting = false;

function messageHtml(m, isLast) {
  if (m.role === 'me') return `<p class="bw-me" dir="auto">${escapeHtml(m.text)}</p>`;
  const paragraphs = String(m.text).split('\n').filter(Boolean).map((t) => `<p dir="auto">${escapeHtml(t)}</p>`).join('');
  const cards = m.showCards && (m.books || []).length ? `<div class="rec-row rec-row-chat">${recCards(m.books)}</div>` : '';
  const chips = isLast && (m.chips || []).length
    ? `<div class="bw-chips">${m.chips.map((c) => `<button type="button" data-chip="${escapeHtml(c)}">${escapeHtml(c)}</button>`).join('')}</div>`
    : '';
  return `<div class="bw-bot">${paragraphs}${cards}${chips}</div>`;
}

function renderChat() {
  win.hidden = !chatState.open;
  toggle.hidden = chatState.open;
  const last = chatState.messages.length - 1;
  log.innerHTML = chatState.messages.map((m, i) => messageHtml(m, i === last)).join('') + (waiting ? '<p class="bw-bot">Typing...</p>' : '');
  log.scrollTop = log.scrollHeight;
}

function setOpen(open) {
  chatState.open = open;
  saveChat();
  renderChat();
  if (open) input.focus();
}

async function sendMessage(text) {
  text = text.trim();
  if (!text || waiting) return;
  const before = chatState.messages.filter((m) => m.role === 'me').map((m) => m.text);
  const seen = chatState.messages.flatMap((m) => (m.books || []).map((b) => b.id));
  const lastBot = [...chatState.messages].reverse().find((m) => m.role === 'bot' && (m.books || []).length);
  const last = lastBot ? lastBot.books.slice(0, 4).map((b) => b.id) : [];
  const convo = chatState.messages.slice(-8).map((m) => ({ role: m.role === 'me' ? 'user' : 'assistant', text: m.text }));
  chatState.messages.push({ role: 'me', text });
  waiting = true;
  sendBtn.disabled = true;
  saveChat();
  renderChat();

  let reply;
  try {
    const data = await postJson('/api/recommend', { cart: Cart.get().map((i) => i.id), message: text, history: before, seen, last, convo });
    reply = { role: 'bot', text: data.reply, books: data.books || [], showCards: !!data.showCards, chips: data.suggestions || [] };
  } catch (error) {
    reply = { role: 'bot', text: error.message || 'Something went wrong. Please try again.', books: [], chips: [] };
  }
  chatState = loadChat().messages.length >= chatState.messages.length ? loadChat() : chatState; // another tab may have added messages
  chatState.messages.push(reply);
  waiting = false;
  sendBtn.disabled = false;
  saveChat();
  renderChat();
  input.focus();
}

toggle.addEventListener('click', () => setOpen(true));
document.getElementById('bw-min').addEventListener('click', () => setOpen(false));
document.getElementById('bw-clear').addEventListener('click', () => {
  if (!confirm('Delete this whole conversation?')) return;
  chatState = { open: true, messages: [WELCOME] };
  saveChat();
  renderChat();
});
document.getElementById('bw-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const text = input.value;
  input.value = '';
  sendMessage(text);
});
log.addEventListener('click', (event) => {
  const chip = event.target.closest('[data-chip]');
  if (chip) sendMessage(chip.dataset.chip);
});
document.addEventListener('cart-changed', renderChat);

// The same chat in another open tab stays in sync
window.addEventListener('storage', (event) => {
  if (event.key === CHAT_KEY && !waiting) { chatState = loadChat(); renderChat(); }
});

renderChat();
