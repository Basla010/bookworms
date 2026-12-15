HOW TO INSTALL (about 3 minutes)

1. Stop the server (Ctrl + C).

2. Copy everything in this folder over the same paths inside your "bookstore"
   folder (overwrite when asked):
     db/catalog.json  db/catalog-import.js  db/database.js  db/schema.sql
     scripts/import-catalog.js
     server.js
     routes/books.js  routes/admin.js
     public/index.html
     public/js/app.js  public/js/common.js  public/js/admin.js

3. Open public/css/style.css and paste APPEND-to-style.css.txt at the very end.

4. Open package.json. In "scripts":
     - delete the "seed" line
     - add:   "import": "node scripts/import-catalog.js"
   (keep commas right: every line except the last needs one)
   Then delete the file db/seed.js (the old 66-book list).

5. In the terminal (prompt must end with ...\bookstore>):
     npm run import
   Type yes. It saves a backup of your database, deletes the old books and
   orders, and loads 345 books. User accounts are kept.

6. npm run dev   and open http://localhost:3000

Book data: derived from goodbooks-10k (CC BY-SA 4.0).
