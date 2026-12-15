// Stops text from being treated as HTML (protects against XSS)
function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

// The cover image if the book has one, otherwise the colored box.
// className is the CSS class of the page that uses it.
function coverHtml(book, className) {
  if (book.cover_image) {
    return `<img class="${className} cover-img" src="${escapeHtml(book.cover_image)}"
      data-alt="${escapeHtml(book.cover_alt || '')}"
      data-color="${escapeHtml(book.cover_color)}"
      data-title="${escapeHtml(book.title)}"
      alt="Cover of ${escapeHtml(book.title)}" loading="lazy">`;
  }
  return `<div class="${className}" style="background:${escapeHtml(book.cover_color)}">
    <span dir="auto">${escapeHtml(book.title)}</span></div>`;
}

// If a cover fails to load: try the backup address, then show the colored box.
// (Image errors don't bubble up, so we listen in the capture phase.)
document.addEventListener(
  'error',
  (event) => {
    const img = event.target;
    if (!(img instanceof HTMLImageElement) || !img.classList.contains('cover-img')) return;

    if (img.dataset.alt && !img.dataset.triedAlt) {
      img.dataset.triedAlt = '1';
      img.src = img.dataset.alt;
      return;
    }

    const box = document.createElement('div');
    box.className = img.className.replace('cover-img', '').trim();
    box.style.background = img.dataset.color || '#4f46e5';

    const label = document.createElement('span');
    label.dir = 'auto';
    label.textContent = img.dataset.title || '';
    box.appendChild(label);

    img.replaceWith(box);
  },
  true
);

// Remembers who is logged in, using the browser's localStorage
const Auth = {
  getToken() {
    return localStorage.getItem('token');
  },
  getUser() {
    try {
      return JSON.parse(localStorage.getItem('user'));
    } catch {
      return null;
    }
  },
  save(token, user) {
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(user));
  },
  logout() {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    location.href = '/';
  },
};

// The shopping cart: a list of { id, title, price, cover_color, stock, quantity }
const Cart = {
  get() {
    try {
      return JSON.parse(localStorage.getItem('cart')) || [];
    } catch {
      return [];
    }
  },
  save(items) {
    localStorage.setItem('cart', JSON.stringify(items));
    renderNav(); // keeps the "Cart (n)" counter up to date
  },
  add(book, quantity = 1) {
    const items = this.get();
    const existing = items.find((item) => item.id === book.id);

    if (existing) {
      existing.stock = book.stock;
      existing.quantity = Math.min(existing.quantity + quantity, book.stock);
    } else {
      items.push({
        id: book.id,
        title: book.title,
        price: book.price,
        cover_color: book.cover_color,
        cover_image: book.cover_image,
        cover_alt: book.cover_alt,
        stock: book.stock,
        quantity: Math.min(quantity, book.stock),
      });
    }
    this.save(items);
  },
  setQuantity(id, quantity) {
    if (quantity < 1) return this.remove(id);
    const items = this.get();
    const item = items.find((i) => i.id === id);
    if (item) {
      item.quantity = Math.min(quantity, item.stock);
      this.save(items);
    }
  },
  remove(id) {
    this.save(this.get().filter((item) => item.id !== id));
  },
  clear() {
    this.save([]);
  },
  count() {
    return this.get().reduce((sum, item) => sum + item.quantity, 0);
  },
  total() {
    return this.get().reduce((sum, item) => sum + item.price * item.quantity, 0);
  },
};

// Sends JSON to the server and throws a readable error if it fails
async function postJson(url, body) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Something went wrong');
  return data;
}

// Fills the navbar: cart button, then Login/Register or the user's name and Logout
let staffPending = 0; // waiting orders, shown as a red number on the Staff link

function isStaff(user) {
  return Boolean(user) && (user.role === 'worker' || user.role === 'admin');
}

function renderNav() {
  const nav = document.getElementById('nav');
  if (!nav) return;

  const cartLink = `<a href="/cart.html" class="cart-btn">Check cart (${Cart.count()})</a>`;
  const user = Auth.getUser();

  if (user) {
    nav.innerHTML = `
      ${cartLink}
      <a href="/orders.html">Orders</a>
      ${isStaff(user)
        ? `<a href="/staff.html" id="staff-link">Staff<span id="staff-badge" class="badge" ${staffPending ? '' : 'hidden'}>${staffPending}</span></a>`
        : ''
      }
      ${user.role === 'admin' ? '<a href="/admin.html">Admin</a>' : ''}
      <span class="nav-user">Hi, ${escapeHtml(user.name)}</span>
      <button id="logout-btn" class="nav-btn">Logout</button>`;
    document.getElementById('logout-btn').addEventListener('click', Auth.logout);
  } else {
    nav.innerHTML = `
      ${cartLink}
      <a href="/login.html">Login</a>
      <a href="/register.html" class="nav-btn">Register</a>`;
  }
}

renderNav();

/* ---------- Alerts for workers and admins ---------- */

function beep() {
  try {
    const context = new (window.AudioContext || window.webkitAudioContext)();
    const oscillator = context.createOscillator();
    const volume = context.createGain();
    oscillator.connect(volume);
    volume.connect(context.destination);
    oscillator.frequency.value = 880;
    volume.gain.value = 0.1;
    oscillator.start();
    oscillator.stop(context.currentTime + 0.25);
  } catch {
    // sound is blocked, the pop-up still shows
  }
}

function showToast(text, href) {
  const toast = document.createElement('a');
  toast.className = 'toast';
  toast.href = href;
  toast.textContent = text;
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 12000);
}

let staffTimer = null;

async function pollStaff() {
  const user = Auth.getUser();
  if (!isStaff(user)) return;

  try {
    const response = await fetch('/api/staff/summary', {
      headers: { Authorization: 'Bearer ' + Auth.getToken() },
    });
    if (response.status === 401 || response.status === 403) {
      clearInterval(staffTimer);
      return;
    }
    const summary = await response.json();

    staffPending = summary.pending;
    const badge = document.getElementById('staff-badge');
    if (badge) {
      badge.textContent = summary.pending;
      badge.hidden = summary.pending === 0;
    }

    const seen = sessionStorage.getItem('lastOrderId');
    if (seen !== null && summary.latest_order_id > Number(seen) && summary.pending > 0) {
      const text = `New order #${summary.latest_order_id} is waiting`;
      showToast(text, '/staff.html');
      beep();
      if ('Notification' in window && Notification.permission === 'granted') {
        new Notification('Bookworms', { body: text });
      }
    }
    sessionStorage.setItem('lastOrderId', String(summary.latest_order_id));

    document.dispatchEvent(new CustomEvent('staff-summary', { detail: summary }));
  } catch {
    // the server is not reachable right now, try again next time
  }
}

if (isStaff(Auth.getUser())) {
  pollStaff();
  staffTimer = setInterval(pollStaff, window.STAFF_POLL_MS || 10000);
}

document.addEventListener('click', (e) => {
  const btn = e.target.closest('.toggle-pass');
  if (!btn) return;
  e.preventDefault();
  e.stopPropagation();
  const wrapper = btn.closest('.input-with-icon');
  const input = wrapper ? wrapper.querySelector('input') : null;
  if (!input) return;
  const isHidden = input.type === 'password';
  input.type = isHidden ? 'text' : 'password';
  btn.textContent = isHidden ? 'Hide' : 'Show';
});

(function () {
  const preloader = document.getElementById('bw-preloader');
  if (!preloader) return;

  let finished = false;

  const hidePreloader = () => {
    if (finished) return;
    finished = true;
    preloader.classList.add('is-done');
    setTimeout(() => {
      preloader.remove();
    }, 700);
  };

  window.addEventListener('load', () => {
    setTimeout(hidePreloader, 5600);
  });

  setTimeout(hidePreloader, 6700);
})();

/* ---------- Frontend Reading List & Smart Catalog Sort/Filter ---------- */
(function () {
  const SAVED_KEY = 'bw_saved_books_v1';
  const SORT_LABELS = {
    default: 'Featured',
    'price-asc': 'Price: Low to High',
    'price-desc': 'Price: High to Low',
    'title-asc': 'Title: A to Z',
  };

  const state = {
    sortBy: 'default',
    inStockOnly: false,
    savedModalOpen: false,
    sortMenuOpen: false,
    syncTimer: null,
  };

  function getSavedBooks() {
    try {
      const raw = localStorage.getItem(SAVED_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function setSavedBooks(list) {
    try {
      localStorage.setItem(SAVED_KEY, JSON.stringify(list));
    } catch (_) { }
    updateSavedBadge();
    renderSavedModalContent();
    syncCardButtons();
  }

  function parsePrice(text) {
    if (!text) return 0;
    const match = String(text).replace(/,/g, '').match(/(\d+(?:\.\d+)?)/);
    return match ? parseFloat(match[1]) : 0;
  }

  function extractBookFromCard(card) {
    const titleEl = card.querySelector('.book-info h2, h2');
    const authorEl = card.querySelector('.author');
    const priceEl = card.querySelector('.price');
    const linkEl = card.querySelector('.book-cover-link, .book-title-link, a[href*="book"]');
    const imgEl = card.querySelector('.book-cover-wrap img, .book-cover img, img');
    const stockText = (card.textContent || '').toLowerCase();
    const outOfStock =
      card.classList.contains('out-of-stock') ||
      stockText.includes('out of stock') ||
      stockText.includes('sold out');

    const title = (titleEl ? titleEl.textContent : '').trim() || 'Untitled Book';
    const author = (authorEl ? authorEl.textContent : '').trim() || '';
    const priceText = (priceEl ? priceEl.textContent : '').trim() || '';
    const priceNum = parsePrice(priceText);
    const href = linkEl ? linkEl.getAttribute('href') || '#' : '#';
    const coverSrc = imgEl ? imgEl.getAttribute('src') || '' : '';

    const id = href && href !== '#' ? href : `${title}__${author}`.toLowerCase();

    return {
      id,
      title,
      author,
      priceText,
      priceNum,
      href,
      coverSrc,
      outOfStock,
    };
  }

  function isBookSaved(id) {
    return getSavedBooks().some((b) => b.id === id);
  }

  function toggleSaveBook(book) {
    const current = getSavedBooks();
    const exists = current.some((b) => b.id === book.id);
    if (exists) {
      setSavedBooks(current.filter((b) => b.id !== book.id));
    } else {
      setSavedBooks([book, ...current]);
    }
  }

  function ensureHeaderSavedButton() {
    const nav = document.querySelector('.site-header nav');
    if (!nav) return;
    if (document.getElementById('bw-saved-nav-btn')) {
      updateSavedBadge();
      return;
    }

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'bw-saved-nav-btn';
    btn.className = 'bw-saved-nav-btn';
    btn.setAttribute('aria-label', 'Saved reading list');
    btn.innerHTML = `
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/>
      </svg>
      <span>Saved</span>
      <span class="bw-saved-count" id="bw-saved-count">0</span>
    `;
    btn.addEventListener('click', openSavedModal);
    nav.appendChild(btn);
    updateSavedBadge();
  }

  function updateSavedBadge() {
    const badge = document.getElementById('bw-saved-count');
    if (!badge) return;
    const count = getSavedBooks().length;
    badge.textContent = String(count);
    badge.classList.toggle('has-items', count > 0);
  }

  function createSaveButtonForCard(card) {
    const book = extractBookFromCard(card);
    const saved = isBookSaved(book.id);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'bw-save-btn' + (saved ? ' is-saved' : '');
    btn.setAttribute('aria-pressed', saved ? 'true' : 'false');
    btn.title = saved ? 'Remove from saved list' : 'Save for later';
    btn.innerHTML = `
      <svg width="14" height="14" viewBox="0 0 24 24" fill="${saved ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/>
      </svg>
      <span>${saved ? 'Saved' : 'Save'}</span>
    `;

    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      toggleSaveBook(extractBookFromCard(card));
    });

    return btn;
  }

  function enhanceCards() {
    const cards = document.querySelectorAll('.book-card');
    cards.forEach((card, index) => {
      if (!card.dataset.bwIndex) {
        card.dataset.bwIndex = String(index);
      }
      const info = extractBookFromCard(card);
      card.dataset.bwPrice = String(info.priceNum);
      card.dataset.bwTitle = info.title.toLowerCase();
      card.dataset.bwOutOfStock = info.outOfStock ? '1' : '0';

      if (!card.querySelector('.bw-save-btn')) {
        const footer = card.querySelector('.card-footer');
        const saveBtn = createSaveButtonForCard(card);
        if (footer) {
          const addBtn = footer.querySelector('.quick-add-btn');
          if (addBtn) {
            footer.insertBefore(saveBtn, addBtn);
          } else {
            footer.appendChild(saveBtn);
          }
        } else {
          const target = card.querySelector('.book-info') || card;
          target.appendChild(saveBtn);
        }
      }
    });
    syncCardButtons();
  }

  function syncCardButtons() {
    const savedIds = new Set(getSavedBooks().map((b) => b.id));
    document.querySelectorAll('.book-card').forEach((card) => {
      const info = extractBookFromCard(card);
      const isSaved = savedIds.has(info.id);
      const btn = card.querySelector('.bw-save-btn');
      if (!btn) return;
      btn.classList.toggle('is-saved', isSaved);
      btn.setAttribute('aria-pressed', isSaved ? 'true' : 'false');
      const label = btn.querySelector('span');
      const svg = btn.querySelector('svg');
      if (label) label.textContent = isSaved ? 'Saved' : 'Save';
      if (svg) svg.setAttribute('fill', isSaved ? 'currentColor' : 'none');
    });
  }

  function ensureSavedModal() {
    if (document.getElementById('bw-saved-modal')) return;

    const backdrop = document.createElement('div');
    backdrop.id = 'bw-saved-modal';
    backdrop.className = 'bw-saved-modal';
    backdrop.hidden = true;
    backdrop.innerHTML = `
      <div class="bw-saved-backdrop" data-close-saved="1"></div>
      <div class="bw-saved-dialog" role="dialog" aria-modal="true" aria-labelledby="bw-saved-title">
        <div class="bw-saved-head">
          <div>
            <h3 id="bw-saved-title">Reading List</h3>
            <p class="bw-saved-sub">Books saved on this device for later</p>
          </div>
          <button type="button" class="bw-saved-close" id="bw-saved-close" aria-label="Close">×</button>
        </div>
        <div class="bw-saved-body" id="bw-saved-body"></div>
      </div>
    `;
    document.body.appendChild(backdrop);

    backdrop.addEventListener('click', (e) => {
      if (e.target.dataset.closeSaved === '1' || e.target.id === 'bw-saved-close') {
        closeSavedModal();
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && state.savedModalOpen) {
        closeSavedModal();
      }
    });
  }

  function openSavedModal() {
    ensureSavedModal();
    const modal = document.getElementById('bw-saved-modal');
    if (!modal) return;
    renderSavedModalContent();
    modal.hidden = false;
    state.savedModalOpen = true;
  }

  function closeSavedModal() {
    const modal = document.getElementById('bw-saved-modal');
    if (!modal) return;
    modal.hidden = true;
    state.savedModalOpen = false;
  }

  function renderSavedModalContent() {
    const body = document.getElementById('bw-saved-body');
    if (!body) return;
    const saved = getSavedBooks();

    if (!saved.length) {
      body.innerHTML = `
        <div class="bw-saved-empty">
          <p>Your reading list is empty right now.</p>
          <span>Click <strong>Save</strong> on any book card to keep it here for later.</span>
        </div>
      `;
      return;
    }

    body.innerHTML = '';
    const listEl = document.createElement('div');
    listEl.className = 'bw-saved-list';

    saved.forEach((item) => {
      const row = document.createElement('div');
      row.className = 'bw-saved-item';

      const thumbHtml = item.coverSrc
        ? `<img src="${escapeHtml(item.coverSrc)}" alt="" class="bw-saved-thumb">`
        : `<div class="bw-saved-thumb bw-saved-thumb-placeholder"></div>`;

      const titleLink =
        item.href && item.href !== '#'
          ? `<a href="${escapeHtml(item.href)}" class="bw-saved-item-title">${escapeHtml(item.title)}</a>`
          : `<span class="bw-saved-item-title">${escapeHtml(item.title)}</span>`;

      row.innerHTML = `
        ${thumbHtml}
        <div class="bw-saved-item-meta">
          ${titleLink}
          ${item.author ? `<span class="bw-saved-item-author">${escapeHtml(item.author)}</span>` : ''}
          ${item.priceText ? `<span class="bw-saved-item-price">${escapeHtml(item.priceText)}</span>` : ''}
        </div>
        <button type="button" class="bw-saved-remove">Remove</button>
      `;

      const removeBtn = row.querySelector('.bw-saved-remove');
      removeBtn.addEventListener('click', () => {
        setSavedBooks(getSavedBooks().filter((b) => b.id !== item.id));
      });

      listEl.appendChild(row);
    });

    body.appendChild(listEl);
  }

  function setSortMenuOpen(open) {
    const trigger = document.getElementById('bw-sort-trigger');
    const menu = document.getElementById('bw-sort-menu');
    if (!trigger || !menu) return;
    state.sortMenuOpen = open;
    trigger.setAttribute('aria-expanded', open ? 'true' : 'false');
    menu.hidden = !open;
  }

  function syncSortUI() {
    const label = document.getElementById('bw-sort-label');
    const select = document.getElementById('bw-sort-select');
    if (label) label.textContent = SORT_LABELS[state.sortBy] || SORT_LABELS.default;
    if (select) select.value = state.sortBy;

    document.querySelectorAll('.bw-sort-option').forEach((opt) => {
      const active = opt.dataset.sortValue === state.sortBy;
      opt.classList.toggle('is-active', active);
      opt.setAttribute('aria-selected', active ? 'true' : 'false');
    });
  }

  function ensureCatalogControls() {
    const grid = document.querySelector('.book-grid');
    if (!grid || document.getElementById('bw-catalog-toolbar')) return;

    const toolbar = document.createElement('div');
    toolbar.id = 'bw-catalog-toolbar';
    toolbar.className = 'bw-catalog-toolbar';
    toolbar.innerHTML = `
      <div class="bw-sort-group">
        <span class="bw-sort-caption">Sort by</span>
        <div class="bw-sort-dropdown" id="bw-sort-dropdown">
          <button type="button" id="bw-sort-trigger" class="bw-sort-trigger" aria-expanded="false" aria-haspopup="listbox">
            <span id="bw-sort-label">Featured</span>
            <svg class="bw-sort-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="m6 9 6 6 6-6"/>
            </svg>
          </button>
          <div id="bw-sort-menu" class="bw-sort-menu" role="listbox" hidden>
            <button type="button" class="bw-sort-option is-active" role="option" aria-selected="true" data-sort-value="default">
              <span class="bw-sort-dot"></span>
              <span>Featured</span>
            </button>
            <button type="button" class="bw-sort-option" role="option" aria-selected="false" data-sort-value="price-asc">
              <span class="bw-sort-dot"></span>
              <span>Price: Low to High</span>
            </button>
            <button type="button" class="bw-sort-option" role="option" aria-selected="false" data-sort-value="price-desc">
              <span class="bw-sort-dot"></span>
              <span>Price: High to Low</span>
            </button>
            <button type="button" class="bw-sort-option" role="option" aria-selected="false" data-sort-value="title-asc">
              <span class="bw-sort-dot"></span>
              <span>Title: A to Z</span>
            </button>
          </div>
        </div>
        <select id="bw-sort-select" class="bw-sr-select" aria-hidden="true" tabindex="-1">
          <option value="default">Featured</option>
          <option value="price-asc">Price: Low to High</option>
          <option value="price-desc">Price: High to Low</option>
          <option value="title-asc">Title: A to Z</option>
        </select>
      </div>

      <button type="button" id="bw-stock-pill" class="bw-stock-pill" aria-pressed="false">
        <span class="bw-stock-indicator" aria-hidden="true"></span>
        <span>In stock only</span>
      </button>
      <input type="checkbox" id="bw-stock-only" class="bw-sr-checkbox" aria-hidden="true" tabindex="-1">
    `;

    grid.parentNode.insertBefore(toolbar, grid);

    const trigger = document.getElementById('bw-sort-trigger');
    const stockPill = document.getElementById('bw-stock-pill');
    const stockCheckbox = document.getElementById('bw-stock-only');

    trigger.addEventListener('click', (e) => {
      e.stopPropagation();
      setSortMenuOpen(!state.sortMenuOpen);
    });

    toolbar.querySelectorAll('.bw-sort-option').forEach((opt) => {
      opt.addEventListener('click', (e) => {
        e.stopPropagation();
        state.sortBy = opt.dataset.sortValue || 'default';
        syncSortUI();
        setSortMenuOpen(false);
        applySortAndFilter();
      });
    });

    stockPill.addEventListener('click', () => {
      state.inStockOnly = !state.inStockOnly;
      stockPill.classList.toggle('is-active', state.inStockOnly);
      stockPill.setAttribute('aria-pressed', state.inStockOnly ? 'true' : 'false');
      if (stockCheckbox) stockCheckbox.checked = state.inStockOnly;
      applySortAndFilter();
    });

    document.addEventListener('click', (e) => {
      if (state.sortMenuOpen && !e.target.closest('#bw-sort-dropdown')) {
        setSortMenuOpen(false);
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && state.sortMenuOpen) {
        setSortMenuOpen(false);
      }
    });
  }

  function applySortAndFilter() {
    const grid = document.querySelector('.book-grid');
    if (!grid) return;

    const cards = Array.from(grid.querySelectorAll('.book-card'));
    if (!cards.length) return;

    cards.forEach((card, i) => {
      if (!card.dataset.bwIndex) card.dataset.bwIndex = String(i);
      const info = extractBookFromCard(card);
      card.dataset.bwPrice = String(info.priceNum);
      card.dataset.bwTitle = info.title.toLowerCase();
      card.dataset.bwOutOfStock = info.outOfStock ? '1' : '0';
    });

    const sorted = [...cards].sort((a, b) => {
      if (state.sortBy === 'price-asc') {
        return parseFloat(a.dataset.bwPrice || '0') - parseFloat(b.dataset.bwPrice || '0');
      }
      if (state.sortBy === 'price-desc') {
        return parseFloat(b.dataset.bwPrice || '0') - parseFloat(a.dataset.bwPrice || '0');
      }
      if (state.sortBy === 'title-asc') {
        return (a.dataset.bwTitle || '').localeCompare(b.dataset.bwTitle || '');
      }
      return parseInt(a.dataset.bwIndex || '0', 10) - parseInt(b.dataset.bwIndex || '0', 10);
    });

    sorted.forEach((card) => {
      const isOut = card.dataset.bwOutOfStock === '1';
      card.style.display = state.inStockOnly && isOut ? 'none' : '';
      grid.appendChild(card);
    });
  }

  function refreshAll() {
    ensureHeaderSavedButton();
    ensureCatalogControls();
    syncSortUI();
    enhanceCards();
    applySortAndFilter();
  }

  function scheduleRefresh() {
    clearTimeout(state.syncTimer);
    state.syncTimer = setTimeout(refreshAll, 150);
  }

  document.addEventListener('DOMContentLoaded', () => {
    refreshAll();
    setTimeout(refreshAll, 600);
    setTimeout(refreshAll, 1600);
  });

  window.addEventListener('load', scheduleRefresh);
})();

/* ---------- Frontend Quick Preview on Card Hover (Frosted Lens) ---------- */
(function () {
  const HOVER_DELAY_MS = 800;

  const state = {
    previewOpen: false,
    syncTimer: null,
  };

  function getCardBookData(card) {
    const titleEl = card.querySelector('.book-info h2, h2');
    const authorEl = card.querySelector('.author');
    const categoryEl = card.querySelector('.category');
    const priceEl = card.querySelector('.price');
    const linkEl = card.querySelector('.book-cover-link, .book-title-link, a[href*="book"]');
    const imgEl = card.querySelector('.book-cover-wrap img, .book-cover img, img');
    const descEl = card.querySelector('.book-description, .description, p[data-description]');

    const tagEls = card.querySelectorAll('.genre-tags span, .book-tags .tag, .tags span');
    const tags = Array.from(tagEls)
      .map((el) => (el.textContent || '').trim())
      .filter(Boolean);

    const stockText = (card.textContent || '').toLowerCase();
    const outOfStock =
      card.classList.contains('out-of-stock') ||
      stockText.includes('out of stock') ||
      stockText.includes('sold out');

    const title = (titleEl ? titleEl.textContent : '').trim() || 'Untitled Book';
    const author = (authorEl ? authorEl.textContent : '').trim() || 'Unknown Author';
    const category = (categoryEl ? categoryEl.textContent : '').trim() || '';
    const priceText = (priceEl ? priceEl.textContent : '').trim() || '';
    const href = linkEl ? linkEl.getAttribute('href') || '' : '';
    const coverSrc = imgEl ? imgEl.getAttribute('src') || '' : '';
    const coverBg = imgEl
      ? ''
      : (card.querySelector('.book-cover')?.style.background || '');

    const rawDesc = (descEl ? descEl.textContent : '').trim();
    const summary =
      rawDesc ||
      `A curated title${author ? ` by ${author}` : ''}${category ? ` under ${category}` : ''}. Open the full book page to view complete details and availability.`;

    return {
      title,
      author,
      category,
      tags,
      priceText,
      href,
      coverSrc,
      coverBg,
      outOfStock,
      summary,
    };
  }

  function ensurePreviewModal() {
    if (document.getElementById('bw-preview-modal')) return;

    const modal = document.createElement('div');
    modal.id = 'bw-preview-modal';
    modal.className = 'bw-preview-modal';
    modal.hidden = true;
    modal.innerHTML = `
      <div class="bw-preview-backdrop" data-close-preview="1"></div>
      <div class="bw-preview-dialog" role="dialog" aria-modal="true" aria-labelledby="bw-preview-title">
        <button type="button" class="bw-preview-close" id="bw-preview-close" aria-label="Close preview">×</button>
        <div class="bw-preview-grid">
          <div class="bw-preview-cover-col" id="bw-preview-cover-col"></div>
          <div class="bw-preview-info-col">
            <span class="bw-preview-kicker" id="bw-preview-kicker">Quick Preview</span>
            <h3 id="bw-preview-title"></h3>
            <p class="bw-preview-author" id="bw-preview-author"></p>
            <div class="bw-preview-meta-row" id="bw-preview-meta"></div>
            <div class="bw-preview-tags" id="bw-preview-tags"></div>
            <p class="bw-preview-summary" id="bw-preview-summary"></p>
            <div class="bw-preview-actions" id="bw-preview-actions"></div>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    modal.addEventListener('click', (e) => {
      if (e.target.dataset.closePreview === '1' || e.target.id === 'bw-preview-close') {
        closePreviewModal();
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && state.previewOpen) {
        closePreviewModal();
      }
    });
  }

  function openPreviewModal(book) {
    ensurePreviewModal();
    const modal = document.getElementById('bw-preview-modal');
    if (!modal) return;

    const coverCol = document.getElementById('bw-preview-cover-col');
    const kickerEl = document.getElementById('bw-preview-kicker');
    const titleEl = document.getElementById('bw-preview-title');
    const authorEl = document.getElementById('bw-preview-author');
    const metaEl = document.getElementById('bw-preview-meta');
    const tagsEl = document.getElementById('bw-preview-tags');
    const summaryEl = document.getElementById('bw-preview-summary');
    const actionsEl = document.getElementById('bw-preview-actions');

    coverCol.innerHTML = '';
    if (book.coverSrc) {
      const img = document.createElement('img');
      img.src = book.coverSrc;
      img.alt = book.title;
      img.className = 'bw-preview-cover-img';
      coverCol.appendChild(img);
    } else {
      const ph = document.createElement('div');
      ph.className = 'bw-preview-cover-placeholder';
      if (book.coverBg) ph.style.background = book.coverBg;
      ph.textContent = book.title;
      coverCol.appendChild(ph);
    }

    kickerEl.textContent = book.category || 'Book Preview';
    titleEl.textContent = book.title;
    authorEl.textContent = book.author;

    metaEl.innerHTML = '';
    if (book.priceText) {
      const priceSpan = document.createElement('span');
      priceSpan.className = 'bw-preview-price';
      priceSpan.textContent = book.priceText;
      metaEl.appendChild(priceSpan);
    }

    const stockSpan = document.createElement('span');
    stockSpan.className = 'bw-preview-stock ' + (book.outOfStock ? 'is-out' : 'is-in');
    stockSpan.textContent = book.outOfStock ? 'Out of stock' : 'In stock';
    metaEl.appendChild(stockSpan);

    tagsEl.innerHTML = '';
    book.tags.slice(0, 4).forEach((t) => {
      const chip = document.createElement('span');
      chip.className = 'bw-preview-tag';
      chip.textContent = t;
      tagsEl.appendChild(chip);
    });

    summaryEl.textContent = book.summary;

    actionsEl.innerHTML = '';
    if (book.href) {
      const link = document.createElement('a');
      link.href = book.href;
      link.className = 'bw-preview-full-link';
      link.textContent = 'Full Details';
      actionsEl.appendChild(link);
    }

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'bw-preview-secondary-btn';
    closeBtn.textContent = 'Close';
    closeBtn.addEventListener('click', closePreviewModal);
    actionsEl.appendChild(closeBtn);

    modal.hidden = false;
    state.previewOpen = true;
  }

  function closePreviewModal() {
    const modal = document.getElementById('bw-preview-modal');
    if (!modal) return;
    modal.hidden = true;
    state.previewOpen = false;
  }

  function attachCardHoverPreview() {
    document.querySelectorAll('.book-card').forEach((card) => {
      const legacyBtn = card.querySelector('.bw-preview-btn');
      if (legacyBtn) legacyBtn.remove();

      if (card.dataset.bwHoverBound === '1') return;
      card.dataset.bwHoverBound = '1';

      if (!card.querySelector('.bw-card-lens')) {
        const lens = document.createElement('div');
        lens.className = 'bw-card-lens';
        lens.setAttribute('aria-hidden', 'true');
        lens.innerHTML = `
          <span class="bw-card-lens-pill">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
              <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/>
              <circle cx="12" cy="12" r="3"/>
            </svg>
            <span>Preview</span>
          </span>
        `;
        card.appendChild(lens);
      }

      let hoverTimer = null;

      const armPreview = () => {
        clearTimeout(hoverTimer);
        hoverTimer = setTimeout(() => {
          card.classList.add('is-preview-ready');
        }, HOVER_DELAY_MS);
      };

      const disarmPreview = () => {
        clearTimeout(hoverTimer);
        hoverTimer = null;
        card.classList.remove('is-preview-ready');
      };

      card.addEventListener('mouseenter', armPreview);
      card.addEventListener('mouseleave', disarmPreview);
      card.addEventListener('focusin', armPreview);
      card.addEventListener('focusout', (e) => {
        if (!card.contains(e.relatedTarget)) {
          disarmPreview();
        }
      });

      card.addEventListener('click', (e) => {
        if (!card.classList.contains('is-preview-ready')) return;
        if (e.target.closest('button, a, input, select')) return;
        e.preventDefault();
        e.stopPropagation();
        const bookData = getCardBookData(card);
        disarmPreview();
        openPreviewModal(bookData);
      });
    });
  }

  function schedulePreviewSync() {
    clearTimeout(state.syncTimer);
    state.syncTimer = setTimeout(attachCardHoverPreview, 160);
  }

  document.addEventListener('DOMContentLoaded', () => {
    attachCardHoverPreview();
    setTimeout(attachCardHoverPreview, 650);
    setTimeout(attachCardHoverPreview, 1700);
  });

  window.addEventListener('load', schedulePreviewSync);
})();
/* ---------- Frontend Famous Authors & Scholars Showcase ---------- */
(function () {
  const AUTHORS_DATA = [
    {
      id: 'ibn-sina',
      name: 'Ibn Sina (Avicenna)',
      field: 'Medicine',
      lifespan: '980 – 1037',
      image: '/images/authors/ibn-sina.jpg',
      quote: 'Medicine is the science by which we learn the various states of the human body.',
      bio: 'Born near Bukhara, Ibn Sina mastered medicine, philosophy, and natural sciences at a young age and wrote hundreds of treatises while serving as a physician and scholar.',
      achievements: 'Systematized clinical observation and medical logic, influencing medical education in the Islamic world and Europe for centuries.',
      books: ['The Canon of Medicine (Al-Qanun fi al-Tibb)', 'The Book of Healing (Kitab al-Shifa)'],
    },
    {
      id: 'william-osler',
      name: 'Sir William Osler',
      field: 'Medicine',
      lifespan: '1849 – 1919',
      image: '/images/authors/william-osler.jpg',
      quote: 'To study the phenomena of disease without books is to sail an uncharted sea.',
      bio: 'A Canadian physician and one of the founding figures of modern bedside medical teaching, known for combining deep clinical care with clear, humane writing.',
      achievements: 'Transformed medical residency and ward-based learning while inspiring generations of doctors through essays on lifelong learning.',
      books: ['The Principles and Practice of Medicine', 'Aequanimitas'],
    },
    {
      id: 'al-khwarizmi',
      name: 'Al-Khwarizmi',
      field: 'Engineering',
      lifespan: 'c. 780 – c. 850',
      image: '/images/authors/al-khwarizmi.jpg',
      quote: 'Structured rules turn complex problems into clear, repeatable steps.',
      bio: 'A scholar at the House of Wisdom in Baghdad whose work on systematic calculation and astronomy laid foundational methods for applied mathematics and computing.',
      achievements: 'Gave algebra its systematic foundation and inspired the term "algorithm" through his works on arithmetic and astronomical tables.',
      books: ['The Compendious Book on Calculation by Completion and Balancing', 'Zij al-Sindhind'],
    },
    {
      id: 'nikola-tesla',
      name: 'Nikola Tesla',
      field: 'Engineering',
      lifespan: '1856 – 1943',
      image: '/images/authors/nikola-tesla.jpg',
      quote: 'The present is theirs; the future, for which I really worked, is mine.',
      bio: 'An electrical and mechanical engineer known for visualizing entire machines mentally before building prototypes and advancing alternating-current power systems.',
      achievements: 'Pioneered polyphase AC power distribution and high-voltage coil experiments that shaped modern electrical engineering.',
      books: ['My Inventions: The Autobiography of Nikola Tesla', 'Experiments with Alternate Currents of High Potential and High Frequency'],
    },
    {
      id: 'ibn-al-haytham',
      name: 'Ibn al-Haytham (Alhazen)',
      field: 'Science',
      lifespan: 'c. 965 – c. 1040',
      image: '/images/authors/ibn-al-haytham.jpg',
      quote: 'The seeker after truth is not one who studies the writings of the ancients, but one who puts his trust in reason and experiment.',
      bio: 'Born in Basra and active in Cairo, Ibn al-Haytham combined mathematics, camera obscura experiments, and critical inquiry into vision and light.',
      achievements: 'Demonstrated how light rays travel and enter the eye, championing controlled experimentation as a pillar of scientific method.',
      books: ['Book of Optics (Kitab al-Manazir)', 'Doubts Concerning Ptolemy'],
    },
    {
      id: 'marie-curie',
      name: 'Marie Curie',
      field: 'Science',
      lifespan: '1867 – 1934',
      image: '/images/authors/marie-curie.jpg',
      quote: 'Nothing in life is to be feared, it is only to be understood.',
      bio: 'Born Maria Sklodowska in Warsaw, she pursued higher scientific research with extraordinary persistence and became the first person to win two Nobel Prizes across two sciences.',
      achievements: 'Developed techniques for isolating radioactive isotopes and discovered polonium and radium, opening new frontiers in physics and chemistry.',
      books: ['Radioactive Substances (Doctoral Thesis)', 'Pierre Curie'],
    },
    {
      id: 'al-biruni',
      name: 'Al-Biruni',
      field: 'Astronomy',
      lifespan: '973 – c. 1050',
      image: '/images/authors/al-biruni.jpg',
      quote: 'Knowledge is the sprout of desires, and curiosity keeps inquiry alive.',
      bio: 'A polymath who wrote on astronomy, geodesy, earth measurement, history, and comparative cultures with remarkable precision and fairness.',
      achievements: 'Proposed careful methods for estimating Earth’s radius and contributed detailed astronomical and trigonometric observations.',
      books: ['Al-Qanun al-Masudi (Canon Masudicus)', 'Tahdid Nihayat al-Amakin (The Determination of the Coordinates of Cities)'],
    },
    {
      id: 'galileo-galilei',
      name: 'Galileo Galilei',
      field: 'Astronomy',
      lifespan: '1564 – 1642',
      image: '/images/authors/galileo-galilei.jpg',
      quote: 'The book of nature is written in the language of mathematics.',
      bio: 'An Italian astronomer and physicist who improved telescope observation and turned close sky watching into quantitative physical argument.',
      achievements: 'Observed lunar craters, phases of Venus, and Jupiter’s largest moons, challenging long-held geocentric assumptions.',
      books: ['Sidereus Nuncius (The Starry Messenger)', 'Dialogue Concerning the Two Chief World Systems'],
    },
    {
      id: 'carl-sagan',
      name: 'Carl Sagan',
      field: 'Astronomy',
      lifespan: '1934 – 1996',
      image: '/images/authors/carl-sagan.jpg',
      quote: 'Somewhere, something incredible is waiting to be known.',
      bio: 'A planetary scientist and science communicator who helped translate astrophysics, planetary exploration, and critical thinking into vivid prose.',
      achievements: 'Advised NASA planetary missions and made astronomy and scientific skepticism accessible to millions of readers.',
      books: ['Cosmos', 'Pale Blue Dot: A Vision of the Human Future in Space'],
    },
    {
      id: 'stephen-hawking',
      name: 'Stephen Hawking',
      field: 'Astronomy',
      lifespan: '1942 – 2018',
      image: '/images/authors/stephen-hawking.jpg',
      quote: 'However difficult life may seem, there is always something you can do and succeed at.',
      bio: 'A theoretical physicist and cosmologist who studied black holes and the origins of the universe while living for decades with motor neuron disease.',
      achievements: 'Formulated theoretical insights on black hole radiation and wrote clear books explaining cosmology to general readers.',
      books: ['A Brief History of Time', 'The Universe in a Nutshell'],
    },
    {
      id: 'fyodor-dostoevsky',
      name: 'Fyodor Dostoevsky',
      field: 'Foreign Authors',
      lifespan: '1821 – 1881',
      image: '/images/authors/fyodor-dostoevsky.jpg',
      quote: 'The soul is healed by being with children and through deep human reflection.',
      bio: 'A Russian novelist whose psychological depth, moral tension, and dramatic storytelling shaped modern world literature.',
      achievements: 'Authored enduring works exploring conscience, freedom, alienation, and human resilience under pressure.',
      books: ['Crime and Punishment', 'The Brothers Karamazov'],
    },
    {
      id: 'virginia-woolf',
      name: 'Virginia Woolf',
      field: 'Foreign Authors',
      lifespan: '1882 – 1941',
      image: '/images/authors/virginia-woolf.jpg',
      quote: 'Lock up your libraries if you like; but there is no gate, no lock, no bolt that you can set upon the freedom of my mind.',
      bio: 'An English writer and essayist central to modernist literature, known for lyrical prose and perceptive essays on reading and creative independence.',
      achievements: 'Pioneered interior narrative techniques and wrote influential essays on women’s writing and literary craft.',
      books: ['Mrs Dalloway', 'A Room of One’s Own'],
    },
  ];

  const FIELDS = [
    'All',
    'Medicine',
    'Engineering',
    'Science',
    'Astronomy',
    'Foreign Authors',
  ];

  const state = {
    modalOpen: false,
    activeField: 'All',
    selectedAuthorId: AUTHORS_DATA[0].id,
    syncTimer: null,
  };

  function getInitials(name) {
    return String(name || '')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0].toUpperCase())
      .join('');
  }

  function getFilteredAuthors() {
    return state.activeField === 'All'
      ? AUTHORS_DATA
      : AUTHORS_DATA.filter((item) => item.field === state.activeField);
  }

  function ensureSelectedAuthor() {
    const list = getFilteredAuthors();
    if (!list.length) {
      state.selectedAuthorId = null;
      return null;
    }
    const stillExists = list.some((item) => item.id === state.selectedAuthorId);
    if (!stillExists) {
      state.selectedAuthorId = list[0].id;
    }
    return list.find((item) => item.id === state.selectedAuthorId) || list[0];
  }

  function buildPortrait(author, classPrefix) {
    const wrap = document.createElement('div');
    wrap.className = `${classPrefix}-portrait-wrap`;

    const fallback = document.createElement('div');
    fallback.className = `${classPrefix}-fallback`;
    fallback.textContent = getInitials(author.name);
    wrap.appendChild(fallback);

    if (author.image) {
      const img = document.createElement('img');
      img.src = author.image;
      img.alt = author.name;
      img.className = `${classPrefix}-img`;
      img.loading = 'lazy';
      img.addEventListener('error', () => {
        img.remove();
      });
      wrap.appendChild(img);
    }

    return wrap;
  }

  function ensureAuthorsModal() {
    if (document.getElementById('bw-authors-modal')) return;

    const modal = document.createElement('div');
    modal.id = 'bw-authors-modal';
    modal.className = 'bw-authors-modal';
    modal.hidden = true;
    modal.innerHTML = `
      <div class="bw-authors-backdrop" data-close-authors="1"></div>
      <div class="bw-authors-dialog" role="dialog" aria-modal="true" aria-labelledby="bw-authors-title">
        <div class="bw-authors-head">
          <div>
            <span class="bw-authors-kicker">Minds Behind the Books</span>
            <h3 id="bw-authors-title">Famous Scientists & Authors</h3>
            <p>Select a scholar or writer to explore biography, key achievements, and landmark works in full view</p>
          </div>
          <button type="button" class="bw-authors-close" id="bw-authors-close" aria-label="Close">×</button>
        </div>
        <div class="bw-authors-filters" id="bw-authors-filters" role="tablist" aria-label="Filter authors by field"></div>
        <div class="bw-authors-workspace">
          <aside class="bw-authors-sidebar" id="bw-authors-sidebar" aria-label="Scholars and authors list"></aside>
          <section class="bw-authors-detail" id="bw-authors-detail" aria-live="polite"></section>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    modal.addEventListener('click', (e) => {
      if (e.target.dataset.closeAuthors === '1' || e.target.id === 'bw-authors-close') {
        closeAuthorsModal();
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && state.modalOpen) {
        closeAuthorsModal();
      }
    });

    renderShowcase();
  }

  function renderFieldTabs() {
    const container = document.getElementById('bw-authors-filters');
    if (!container) return;
    container.innerHTML = '';

    FIELDS.forEach((field) => {
      const count =
        field === 'All'
          ? AUTHORS_DATA.length
          : AUTHORS_DATA.filter((item) => item.field === field).length;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'bw-authors-tab' + (state.activeField === field ? ' is-active' : '');
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', state.activeField === field ? 'true' : 'false');
      btn.innerHTML = `<span>${field}</span><span class="bw-authors-tab-count">${count}</span>`;
      btn.addEventListener('click', () => {
        state.activeField = field;
        ensureSelectedAuthor();
        renderShowcase();
      });
      container.appendChild(btn);
    });
  }

  function renderAuthorsSidebar() {
    const sidebar = document.getElementById('bw-authors-sidebar');
    if (!sidebar) return;
    sidebar.innerHTML = '';

    const filtered = getFilteredAuthors();
    const selected = ensureSelectedAuthor();

    const listEl = document.createElement('div');
    listEl.className = 'bw-authors-roster';

    filtered.forEach((author) => {
      const isSelected = selected && selected.id === author.id;
      const itemBtn = document.createElement('button');
      itemBtn.type = 'button';
      itemBtn.className = 'bw-roster-item' + (isSelected ? ' is-selected' : '');
      itemBtn.setAttribute('aria-pressed', isSelected ? 'true' : 'false');

      itemBtn.appendChild(buildPortrait(author, 'bw-roster'));

      const meta = document.createElement('div');
      meta.className = 'bw-roster-meta';

      const nameEl = document.createElement('div');
      nameEl.className = 'bw-roster-name';
      nameEl.textContent = author.name;

      const subEl = document.createElement('div');
      subEl.className = 'bw-roster-sub';
      subEl.textContent = `${author.field} • ${author.lifespan}`;

      meta.appendChild(nameEl);
      meta.appendChild(subEl);
      itemBtn.appendChild(meta);

      const arrow = document.createElement('span');
      arrow.className = 'bw-roster-arrow';
      arrow.setAttribute('aria-hidden', 'true');
      arrow.textContent = '→';
      itemBtn.appendChild(arrow);

      itemBtn.addEventListener('click', () => {
        state.selectedAuthorId = author.id;
        renderAuthorsSidebar();
        renderAuthorDetail();
      });

      listEl.appendChild(itemBtn);
    });

    sidebar.appendChild(listEl);
  }

  function renderAuthorDetail() {
    const detail = document.getElementById('bw-authors-detail');
    if (!detail) return;
    detail.innerHTML = '';

    const author = ensureSelectedAuthor();
    if (!author) {
      detail.innerHTML = '<p class="bw-detail-empty">No scholar selected.</p>';
      return;
    }

    const sheet = document.createElement('article');
    sheet.className = 'bw-detail-sheet';

    // 1. Top Hero Header
    const header = document.createElement('div');
    header.className = 'bw-detail-hero';
    header.appendChild(buildPortrait(author, 'bw-detail'));

    const titleGroup = document.createElement('div');
    titleGroup.className = 'bw-detail-title-group';

    const badgesRow = document.createElement('div');
    badgesRow.className = 'bw-detail-badges';

    const fieldPill = document.createElement('span');
    fieldPill.className = 'bw-detail-field';
    fieldPill.textContent = author.field;

    const yearsPill = document.createElement('span');
    yearsPill.className = 'bw-detail-years';
    yearsPill.textContent = author.lifespan;

    badgesRow.appendChild(fieldPill);
    badgesRow.appendChild(yearsPill);

    const h4 = document.createElement('h4');
    h4.className = 'bw-detail-name';
    h4.textContent = author.name;

    titleGroup.appendChild(badgesRow);
    titleGroup.appendChild(h4);
    header.appendChild(titleGroup);
    sheet.appendChild(header);

    // 2. Quote
    const quoteBox = document.createElement('blockquote');
    quoteBox.className = 'bw-detail-quote';
    quoteBox.textContent = `“${author.quote}”`;
    sheet.appendChild(quoteBox);

    // 3. Stacked Sections Below Each Other
    const stack = document.createElement('div');
    stack.className = 'bw-detail-stack';

    const bioSection = document.createElement('section');
    bioSection.className = 'bw-detail-section';
    bioSection.innerHTML = `<h5 class="bw-detail-section-title">Biography & Background</h5>`;
    const bioP = document.createElement('p');
    bioP.className = 'bw-detail-text';
    bioP.textContent = author.bio;
    bioSection.appendChild(bioP);
    stack.appendChild(bioSection);

    const achSection = document.createElement('section');
    achSection.className = 'bw-detail-section';
    achSection.innerHTML = `<h5 class="bw-detail-section-title">Key Achievements & Legacy</h5>`;
    const achP = document.createElement('p');
    achP.className = 'bw-detail-text';
    achP.textContent = author.achievements;
    achSection.appendChild(achP);
    stack.appendChild(achSection);

    const booksSection = document.createElement('section');
    booksSection.className = 'bw-detail-section';
    booksSection.innerHTML = `<h5 class="bw-detail-section-title">Notable Books & Works</h5>`;
    const booksGrid = document.createElement('div');
    booksGrid.className = 'bw-detail-books-list';

    author.books.forEach((bookTitle, idx) => {
      const bookRow = document.createElement('div');
      bookRow.className = 'bw-detail-book-item';
      bookRow.innerHTML = `
        <span class="bw-detail-book-num">0${idx + 1}</span>
        <span class="bw-detail-book-title">${escapeHtml(bookTitle)}</span>
      `;
      booksGrid.appendChild(bookRow);
    });

    booksSection.appendChild(booksGrid);
    stack.appendChild(booksSection);

    sheet.appendChild(stack);
    detail.appendChild(sheet);
    detail.scrollTop = 0;
  }

  function renderShowcase() {
    renderFieldTabs();
    renderAuthorsSidebar();
    renderAuthorDetail();
  }

  function openAuthorsModal() {
    ensureAuthorsModal();
    const modal = document.getElementById('bw-authors-modal');
    if (!modal) return;
    ensureSelectedAuthor();
    renderShowcase();
    modal.hidden = false;
    state.modalOpen = true;
  }

  function closeAuthorsModal() {
    const modal = document.getElementById('bw-authors-modal');
    if (!modal) return;
    modal.hidden = true;
    state.modalOpen = false;
  }

  function attachAuthorsHeroButton() {
    const oldCatPill = document.getElementById('bw-authors-category-pill');
    if (oldCatPill) oldCatPill.remove();

    const heroActions = document.querySelector('.hero-actions');
    if (!heroActions || document.getElementById('bw-authors-hero-btn')) return;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'bw-authors-hero-btn';
    btn.className = 'bw-authors-hero-btn';
    btn.innerHTML = `
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M12 20h9"/>
        <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>
      </svg>
      <span>Authors & Scholars</span>
    `;

    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      openAuthorsModal();
    });

    heroActions.appendChild(btn);
  }

  function scheduleAuthorsSync() {
    clearTimeout(state.syncTimer);
    state.syncTimer = setTimeout(attachAuthorsHeroButton, 150);
  }

  document.addEventListener('DOMContentLoaded', () => {
    attachAuthorsHeroButton();
    setTimeout(attachAuthorsHeroButton, 600);
    setTimeout(attachAuthorsHeroButton, 1600);
  });

  window.addEventListener('load', scheduleAuthorsSync);
})();