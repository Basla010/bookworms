const grid = document.getElementById('book-grid');
const status = document.getElementById('status');
const searchInput = document.getElementById('search');
const categorySelect = document.getElementById('category');
const categoryPills = document.getElementById('category-pills');
const catalogHeading = document.getElementById('catalog-heading');
const resultsCount = document.getElementById('results-count');
const pager = document.getElementById('pager');
const heroShowcase = document.getElementById('hero-showcase');

const catDropdown = document.getElementById('cat-dropdown');
const catTrigger = document.getElementById('cat-trigger');
const catTriggerLabel = document.getElementById('cat-trigger-label');
const catMenu = document.getElementById('cat-menu');
const catMenuGrid = document.getElementById('cat-menu-grid');

let currentBooks = [];
let heroPopulated = false;

function renderHeroBooks(books) {
  if (!heroShowcase || heroPopulated || books.length < 3) return;
  heroPopulated = true;

  // Prefer books that have real cover images
  const withCovers = books.filter((b) => b.cover_url || b.image || b.cover);
  const pool = withCovers.length >= 3 ? withCovers : books;
  const featured = [...pool].sort(() => 0.5 - Math.random()).slice(0, 3);

  heroShowcase.innerHTML = featured
    .map(
      (b, idx) => `
      <a href="/book.html?id=${b.id}" class="showcase-book b${idx + 1}" title="${escapeHtml(b.title)} — $${b.price.toFixed(2)}">
        ${coverHtml(b, 'showcase-cover')}
        <span class="showcase-tag">$${b.price.toFixed(2)}</span>
      </a>`
    )
    .join('');
}

function showSkeletons(count = 8) {
  grid.innerHTML = Array.from({ length: count })
    .map(
      () => `
      <div class="skeleton-card">
        <div class="skeleton-box" style="aspect-ratio: 2/3; margin-bottom: 1rem;"></div>
        <div class="skeleton-box" style="height: 18px; width: 80%; margin-bottom: 0.5rem;"></div>
        <div class="skeleton-box" style="height: 14px; width: 55%; margin-bottom: 1rem;"></div>
        <div class="skeleton-box" style="height: 28px; width: 100%;"></div>
      </div>`
    )
    .join('');
}

function renderBooks(books) {
  currentBooks = books;
  renderHeroBooks(books);

  grid.innerHTML = books
    .map(
      (book) => `
      <article class="book-card">
        <div class="book-cover-wrap">
          <a class="book-cover-link" href="/book.html?id=${book.id}">
            ${coverHtml(book, 'book-cover')}
          </a>
        </div>
        <div class="book-info">
          <a class="book-title-link" href="/book.html?id=${book.id}">
            <h2 dir="auto">${escapeHtml(book.title)}</h2>
          </a>
          <p class="author" dir="auto">${escapeHtml(book.author)}</p>
          <span class="category">${escapeHtml(book.category)}</span>
          <div class="genre-tags">${(book.genres || '')
          .split(',')
          .slice(1, 4)
          .filter((g) => g.trim())
          .map((g) => `<span>${escapeHtml(g.trim())}</span>`)
          .join('')}</div>
          <div class="card-footer">
            <span class="price">$${book.price.toFixed(2)}</span>
            <button type="button" class="quick-add-btn" data-add-id="${book.id}">+ Add</button>
          </div>
        </div>
      </article>`
    )
    .join('');
}

grid.addEventListener('click', (event) => {
  const btn = event.target.closest('[data-add-id]');
  if (!btn) return;

  const id = Number(btn.dataset.addId);
  const book = currentBooks.find((b) => b.id === id);
  if (!book) return;

  if (typeof addToCart === 'function') {
    addToCart(book, 1);
  } else {
    const cart = JSON.parse(localStorage.getItem('cart') || '[]');
    const existing = cart.find((item) => item.id === book.id);
    if (existing) {
      existing.qty = (existing.qty || 1) + 1;
    } else {
      cart.push({ ...book, qty: 1 });
    }
    localStorage.setItem('cart', JSON.stringify(cart));
    if (typeof updateNav === 'function') updateNav();
  }

  btn.textContent = '✓ Added';
  btn.classList.add('added');
  setTimeout(() => {
    btn.textContent = '+ Add';
    btn.classList.remove('added');
  }, 1200);
});

async function loadBooks(page = 1) {
  showSkeletons(8);
  status.textContent = '';

  const params = new URLSearchParams({ page, limit: 24 });
  const q = searchInput.value.trim();
  const cat = categorySelect.value;

  if (q) params.set('search', q);
  if (cat) params.set('category', cat);

  catalogHeading.textContent = cat ? cat : q ? `Search: "${q}"` : 'All Books';

  try {
    const response = await fetch('/api/books?' + params);
    if (!response.ok) throw new Error('Server error');

    const data = await response.json();
    status.textContent = data.books.length === 0 ? 'No books match your search.' : '';
    resultsCount.textContent = data.total ? `${data.total} titles available` : '';
    renderBooks(data.books);
    renderPager(data.page, data.pages);
  } catch (error) {
    grid.innerHTML = '';
    status.textContent = 'Could not load books. Please try again later.';
    console.error(error);
  }
}

function renderPager(page, pages) {
  if (pages <= 1) {
    pager.innerHTML = '';
    return;
  }

  pager.innerHTML = `
    <button class="pager-btn" data-page="${page - 1}" ${page <= 1 ? 'disabled' : ''}>← Previous</button>
    <span>Page ${page} of ${pages}</span>
    <button class="pager-btn" data-page="${page + 1}" ${page >= pages ? 'disabled' : ''}>Next →</button>`;
}

pager.addEventListener('click', (event) => {
  const button = event.target.closest('[data-page]');
  if (!button || button.disabled) return;

  loadBooks(Number(button.dataset.page));
  document.getElementById('catalog').scrollIntoView({ behavior: 'smooth' });
});

function selectCategory(catValue) {
  categorySelect.value = catValue;
  if (catTriggerLabel) {
    catTriggerLabel.textContent = catValue || 'All categories';
  }
  if (categoryPills) {
    categoryPills.querySelectorAll('.cat-pill').forEach((pill) => {
      pill.classList.toggle('active', pill.dataset.cat === catValue);
    });
  }
  if (catMenuGrid) {
    catMenuGrid.querySelectorAll('.cat-menu-item').forEach((item) => {
      item.classList.toggle('active', item.dataset.cat === catValue);
    });
  }
  loadBooks(1);
}

async function loadCategories() {
  try {
    const response = await fetch('/api/books/categories');
    const categories = await response.json();

    categorySelect.innerHTML =
      '<option value="">All categories</option>' +
      categories
        .map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`)
        .join('');

    if (catMenuGrid) {
      catMenuGrid.innerHTML =
        `<button type="button" class="cat-menu-item active" data-cat=""><span class="cat-dot"></span>All categories</button>` +
        categories
          .map(
            (c) =>
              `<button type="button" class="cat-menu-item" data-cat="${escapeHtml(c)}"><span class="cat-dot"></span>${escapeHtml(c)}</button>`
          )
          .join('');
    }

    if (categoryPills) {
      categoryPills.innerHTML =
        `<button type="button" class="cat-pill active" data-cat="">All</button>` +
        categories
          .map(
            (c) =>
              `<button type="button" class="cat-pill" data-cat="${escapeHtml(c)}">${escapeHtml(c)}</button>`
          )
          .join('');
    }
  } catch (error) {
    console.error(error);
  }
}

if (catTrigger && catMenu) {
  catTrigger.addEventListener('click', (e) => {
    e.stopPropagation();
    const isOpen = !catMenu.hidden;
    catMenu.hidden = isOpen;
    catTrigger.setAttribute('aria-expanded', String(!isOpen));
  });

  catMenuGrid.addEventListener('click', (e) => {
    const item = e.target.closest('.cat-menu-item');
    if (!item) return;
    selectCategory(item.dataset.cat);
    catMenu.hidden = true;
    catTrigger.setAttribute('aria-expanded', 'false');
  });

  document.addEventListener('click', (e) => {
    if (!catDropdown.contains(e.target)) {
      catMenu.hidden = true;
      catTrigger.setAttribute('aria-expanded', 'false');
    }
  });
}

if (categoryPills) {
  categoryPills.addEventListener('click', (event) => {
    const pill = event.target.closest('.cat-pill');
    if (!pill) return;
    selectCategory(pill.dataset.cat);
  });
}

function debounce(fn, delay) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

searchInput.addEventListener('input', debounce(() => loadBooks(1), 300));

loadCategories();
loadBooks();