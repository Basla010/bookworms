const status = document.getElementById('status');
const panel = document.getElementById('admin-panel');
const form = document.getElementById('book-form');
const message = document.getElementById('message');
const formTitle = document.getElementById('form-title');
const saveBtn = document.getElementById('save-btn');
const cancelBtn = document.getElementById('cancel-btn');
const booksBody = document.getElementById('books-body');

let books = [];

const coverFile = document.getElementById('cover_file');
const coverInput = document.getElementById('cover_image');
const coverPreview = document.getElementById('cover-preview');
const coverImg = document.getElementById('cover-img');
const coverStatus = document.getElementById('cover-status');

// Shows (or clears) the cover preview and remembers the path
function showCover(path) {
  coverInput.value = path || '';
  coverPreview.hidden = !path;
  if (path) coverImg.src = path;
  coverStatus.textContent = '';
}

// Uploads the picked file right away
coverFile.addEventListener('change', async () => {
  const file = coverFile.files[0];
  if (!file) return;

  coverPreview.hidden = false;
  coverStatus.textContent = 'Uploading...';

  const data = new FormData();
  data.append('cover', file);

  try {
    // No Content-Type header here: the browser sets it for file uploads
    const response = await fetch('/api/admin/upload', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + Auth.getToken() },
      body: data,
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Upload failed');

    showCover(result.path);
    coverStatus.textContent = 'Uploaded.';
  } catch (error) {
    showCover(coverInput.value); // go back to the previous cover
    message.classList.remove('ok');
    message.textContent = error.message;
  } finally {
    coverFile.value = '';
  }
});

// Calls the API with the login token and throws readable errors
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

/* ---------- Books ---------- */

function renderBooks() {
  booksBody.innerHTML = books
    .map(
      (book) => `
      <tr>
        <td>
          <span class="swatch" style="background:${escapeHtml(book.cover_color)}"></span>
          ${escapeHtml(book.title)}
        </td>
        <td>${escapeHtml(book.category)}</td>
        <td>$${book.price.toFixed(2)}</td>
        <td>${book.stock}</td>
        <td class="row-actions">
          <button class="link-btn" data-action="edit" data-id="${book.id}">Edit</button>
          <button class="link-btn danger" data-action="delete" data-id="${book.id}">Delete</button>
        </td>
      </tr>`
    )
    .join('');
}

async function loadBooks() {
  let all = [];
  let page = 1;
  let pages = 1;

  // The API sends books in pages, so keep asking until we have them all
  do {
    const response = await fetch(`/api/books?limit=100&page=${page}`);
    const data = await response.json();
    all = all.concat(data.books);
    pages = data.pages;
    page++;
  } while (page <= pages);

  books = all;
  renderBooks();
}

function resetForm() {
  form.reset();
  document.getElementById('book-id').value = '';
  document.getElementById('cover_color').value = '#4f46e5';
  formTitle.textContent = 'Add a book';
  saveBtn.textContent = 'Add book';
  cancelBtn.hidden = true;
}

function startEdit(book) {
  document.getElementById('book-id').value = book.id;
  document.getElementById('title').value = book.title;
  document.getElementById('author').value = book.author;
  document.getElementById('category').value = book.category;
  document.getElementById('genres').value = book.genres || '';
  document.getElementById('price').value = book.price;
  document.getElementById('stock').value = book.stock;
  document.getElementById('cover_color').value = book.cover_color;
  document.getElementById('description').value = book.description || '';

  formTitle.textContent = `Edit: ${book.title}`;
  saveBtn.textContent = 'Save changes';
  cancelBtn.hidden = false;
  message.textContent = '';
  form.scrollIntoView({ behavior: 'smooth' });
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  message.textContent = '';
  message.classList.remove('ok');

  const id = document.getElementById('book-id').value;
  const body = {
    title: document.getElementById('title').value,
    author: document.getElementById('author').value,
    category: document.getElementById('category').value,
    genres: document.getElementById('genres').value,
    price: document.getElementById('price').value,
    stock: document.getElementById('stock').value,
    cover_color: document.getElementById('cover_color').value,
    description: document.getElementById('description').value,
  };

  try {
    if (id) {
      await api('/api/admin/books/' + id, 'PUT', body);
    } else {
      await api('/api/admin/books', 'POST', body);
    }
    message.classList.add('ok');
    message.textContent = id ? 'Book updated.' : 'Book added.';
    resetForm();
    await loadBooks();
  } catch (error) {
    message.textContent = error.message;
  }
});

cancelBtn.addEventListener('click', () => {
  resetForm();
  message.textContent = '';
});

// One listener for all Edit / Delete buttons (event delegation)
booksBody.addEventListener('click', async (event) => {
  const button = event.target.closest('[data-action]');
  if (!button) return;

  const book = books.find((b) => b.id === Number(button.dataset.id));
  if (!book) return;

  if (button.dataset.action === 'edit') {
    startEdit(book);
  }

  if (button.dataset.action === 'delete') {
    if (!confirm(`Delete "${book.title}"? This cannot be undone.`)) return;

    try {
      await api('/api/admin/books/' + book.id, 'DELETE');
      message.classList.remove('ok');
      message.textContent = '';
      await loadBooks();
    } catch (error) {
      message.classList.remove('ok');
      message.textContent = error.message;
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }
});

/* ---------- Start ---------- */

async function init() {
  const user = Auth.getUser();

  if (!user) {
    status.innerHTML = 'Please <a href="/login.html">log in</a>.';
    return;
  }
  if (user.role !== 'admin') {
    status.textContent = 'This page is for admins only. (If you were just made an admin, log out and log in again.)';
    return;
  }

  try {
    await loadBooks();
    panel.hidden = false;
  } catch (error) {
    status.textContent = error.message;
  }
}

init();