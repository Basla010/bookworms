# Bookworms

Online bookstore built with Node.js, Express, SQLite and vanilla HTML/CSS/JavaScript.

## Run it

1. Install Node.js 20.12 or newer (nodejs.org, LTS).
2. Open this folder in VS Code, open the terminal (`Ctrl + ` `) and run:

   ```bash
   npm install
   npm run dev
   ```

3. Open http://localhost:3000

The first start creates the database and loads 345 books (45 Arabic) from `db/catalog.json`.

## People and roles

Register on the site first, then give the account a role:

```bash
npm run make-admin -- you@example.com     # manages books, can also handle orders
npm run make-worker -- worker@example.com # handles orders
```

Log out and log in again. Workers see a **Staff** link, admins also see **Admin**.

## How an order works

1. The customer fills in phone, city and address (the phone is required, so a worker can call
   about a missing book) and chooses **cash on delivery**, then places the order. Status: *waiting*.
2. Every worker gets an alert (pop-up, beep, red number on **Staff**) within about 10 seconds.
   Turn on desktop alerts with the button on the Staff page.
3. The worker opens **Staff**, calls the customer if needed, enters the arrival window
   (for example 2 to 4 days) and presses **Confirm and email customer**. Status: *in progress*.
   The customer receives an email with the books, total, address, payment and arrival dates.
4. The worker then marks the order **on the way** and **delivered** (cash orders become *paid*).
5. A worker can **cancel** an order with a reason. The books go back into stock and the
   customer gets an email with the reason.

## Emails

Without setup, emails are printed in the terminal so you can see exactly what would be sent.
To send real emails, fill in these lines in `.env` and restart (Gmail example, it needs
2-Step Verification and an App password):

```
SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
SMTP_USER=you@gmail.com
SMTP_PASS=your-app-password
MAIL_FROM=Bookworms <you@gmail.com>
```

## Visa payments

With nothing set up, choosing **Visa card** opens a **demo payment page**: a pretend card form
(already filled with a test card) that marks the order as paid. No money moves, and the card
details never leave the browser. Demo mode is switched off automatically when `NODE_ENV=production`.

For real payments, create a Paymob account and fill the `PAYMOB_...` lines in `.env`
(see `.env.example`). The demo page then disappears and customers pay on Paymob's page.

## Bookworms assistant (shop bot) and genres

A chat window ("Need a book idea?") on every page. It works like a shop assistant: it answers
simple questions about the books, recommends books from a genre, a mood, a book the customer read,
or a movie / show they watched ("I watched Game of Thrones"), compares two books ("Dune or The
Hobbit?"), says a little about a book ("tell me about Dune") and keeps to a budget ("thrillers
under $15"). It understands English and Arabic. It only uses the books in your shop, so it can
never invent one, and the offline bot needs no API key.

### Free AI (optional)

Put a free key in `.env` and the bot answers with an AI model that talks more naturally and knows the
books (it still only recommends books from your shop):

```
LLM_PROVIDER=groq        # or gemini
LLM_API_KEY=your-free-key
```

Free keys (no credit card): Groq https://console.groq.com/keys, Google Gemini
https://aistudio.google.com/apikey (not available in the EU/UK). With no key, no internet, an error or a
slow answer, the offline bot answers instead, so customers always get a reply. The terminal shows
which one is used. `LLM_MODEL` changes the model if a provider retires one.

The conversation is saved in the customer's browser and is shown again on every page and after a
reload. It is only removed when the customer presses "Delete chat".

Every book has several genre tags (Fantasy, Magic, Coming-of-Age, ...). They are added
automatically when the server starts, shown on the book page, searched by the search box, and can
be edited in the admin panel ("Genres" field; leave it empty to add them automatically).

```bash
npm run tag-genres           # tag books that have no genres yet
npm run tag-genres -- --all  # re-tag every book (replaces tags typed in the admin panel)
```

What the bot understands (genre words, movies and shows) lives in `lib/botdata.js`; the genre
rules and the tags of known books live in `lib/genres.js`.

## Reset the books

```bash
npm run import
```

Deletes all books and orders (users are kept), saves a backup first, and reloads `db/catalog.json`.

## Upgrading from an older version

Copy your old `db/bookstore.db` into this folder's `db` folder before the first start.
The database is upgraded automatically and nothing is lost.

## Features

- Catalog with search, category filter, pages (24 per page), book details, Check cart button
- Cart saved in the browser, checkout with delivery details, server-side prices and stock check
- Register / login (bcrypt + JWT), order history with status and arrival dates
- Workers: live new-order alerts, confirm with arrival window, ship, deliver, cancel, emails
- Admin: add, edit, delete books, upload cover images
- Security: helmet, rate limits, input validation, parameterized SQL, XSS-safe rendering,
  roles checked on the server for every request

## Covers

Catalog covers load from Open Library and Goodreads in the browser. If one fails, the
site shows a colored box. Covers you upload in the admin panel are saved in `public/uploads/`.

## Structure

```
server.js        app setup          config.js   environment variables
db/              schema.sql, database.js, catalog.json, catalog-import.js
scripts/         import-catalog.js, set-role.js
lib/             mailer.js, emails.js
middleware/      auth.js (requireAuth, requireAdmin, requireStaff)
routes/          books, auth, orders, staff, admin
public/          pages, css/, js/
```

Book data derived from goodbooks-10k (CC BY-SA 4.0). Cover images belong to their publishers.
