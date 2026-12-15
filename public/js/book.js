const detail = document.getElementById('book-detail');
const status = document.getElementById('status');

const id = new URLSearchParams(location.search).get('id');

function renderBook(book) {
  document.title = `${book.title} - Bookworms`;

  const inStock = book.stock > 0;

  detail.innerHTML = `
    <div class="detail-layout">
      ${coverHtml(book, 'detail-cover')}

      <div class="detail-info">
        <h2>${escapeHtml(book.title)}</h2>
        <p class="author">by ${escapeHtml(book.author)}</p>
        <p class="category">${escapeHtml(book.category)}</p>
        <p class="genre-tags">${(book.genres || '').split(',').filter((g) => g.trim()).map((g) => `<span>${escapeHtml(g.trim())}</span>`).join('')}</p>
        <p class="detail-description">${escapeHtml(book.description || 'No description yet.')}</p>
        <p class="detail-price">$${book.price.toFixed(2)}</p>
        <p class="stock ${inStock ? 'in-stock' : 'out-of-stock'}">
          ${inStock ? `In stock (${book.stock} left)` : 'Out of stock'}
        </p>

        <div class="detail-actions">
          <button id="add-btn" class="btn add-btn" ${inStock ? '' : 'disabled'}>Add to cart</button>
          <a href="/cart.html" class="btn btn-secondary btn-link check-cart">Check cart</a>
        </div>
        <p id="cart-msg" class="cart-msg"></p>
      </div>
    </div>`;

  document.getElementById('add-btn').addEventListener('click', () => {
    const before = Cart.get().find((item) => item.id === book.id)?.quantity || 0;
    Cart.add(book, 1);
    const after = Cart.get().find((item) => item.id === book.id).quantity;

    const msg = document.getElementById('cart-msg');
    if (after === before) {
      msg.textContent = 'You already have all available copies in your cart.';
    } else {
      msg.innerHTML = 'Added to cart. <a href="/cart.html">View cart</a>';
    }
  });
}

async function loadBook() {
  if (!/^\d+$/.test(id || '')) {
    status.textContent = 'Invalid book.';
    return;
  }

  try {
    const response = await fetch('/api/books/' + id);

    if (response.status === 404) {
      status.textContent = 'This book does not exist.';
      return;
    }
    if (!response.ok) throw new Error('Server error');

    const book = await response.json();
    status.textContent = '';
    renderBook(book);
  } catch (error) {
    status.textContent = 'Could not load the book. Please try again later.';
    console.error(error);
  }
}

loadBook();