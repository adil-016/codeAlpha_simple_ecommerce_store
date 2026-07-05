# SimpleShop — Basic E-commerce Store

A full-stack e-commerce demo: Express.js backend + vanilla HTML/CSS/JS frontend + SQLite database.

## Features

- **Product listings** with search, category filter, and sorting
- **Product details page** with quantity selector and add-to-cart
- **Shopping cart** (persisted in the browser, editable quantities)
- **User registration / login** with hashed passwords (bcrypt) and JWT sessions
- **Order processing** — checkout deducts stock and records order history, wrapped in a database transaction so it's all-or-nothing
- **Order history page** showing past orders and their line items
- **Admin panel** — add, edit, and delete products (with photo upload), and view all customer orders

## Admin Panel

A default admin account is created automatically the first time you run the app:

```
Email:    admin@example.com
Password: admin123
```

**Change this password before showing the app to anyone else.** The easiest way is to log in as admin on the regular site, or update it directly in the database with DB Browser for SQLite (see below).

**To access the admin panel:** go to **http://localhost:3000/admin/login.html** and log in with the credentials above. From there you can:

- **Products tab:** add new products (name, description, price, stock, category, and a photo — either upload a file or paste an image URL), edit existing products, or delete them
- **Orders tab:** see every order placed by every customer, with shipping info and line items

Products that already appear in a placed order can't be deleted (to avoid breaking order history) — set their stock to 0 instead if you want to retire them.

**To make another user an admin:** open `db/database.db` in DB Browser for SQLite (see below) and run:
```sql
UPDATE users SET is_admin = 1 WHERE email = 'their-email@example.com';
```

Uploaded product photos are saved to `public/uploads/products/` and served at `/uploads/products/<filename>`.

## Tech Stack

- **Backend:** Express.js (Node.js)
- **Database:** SQLite via Node's built-in `node:sqlite` module — no native compilation, no separate DB server to install
- **Frontend:** Plain HTML, CSS, and JavaScript (no framework, no build step)
- **Auth:** JWT tokens + bcrypt password hashing

## Requirements

- **Node.js 22.5 or newer** (needed for the built-in `node:sqlite` module). Check your version with `node -v`. If you're on an older Node, see "Using an older Node version" below.

## Setup

```bash
# 1. Install dependencies
npm install

# 2. (Optional) Seed the database manually — this also runs automatically on first start
npm run seed

# 3. Start the server
npm start
```

Then open **http://localhost:3000** in your browser.

The server runs on port 3000 by default. Change it in `.env` if needed.

## Project Structure

```
ecommerce-app/
├── server.js              # Express app entry point
├── db/
│   ├── init.js             # Creates tables + seeds sample products
│   └── database.db         # SQLite file (created automatically)
├── middleware/
│   └── auth.js              # JWT verification middleware
├── routes/
│   ├── auth.js              # /api/auth — register, login, me
│   ├── products.js          # /api/products — listing, detail, categories
│   └── orders.js            # /api/orders — checkout, order history
└── public/                  # Static frontend
    ├── index.html            # Product listing / home page
    ├── product.html          # Product detail page
    ├── cart.html             # Cart + checkout
    ├── login.html / register.html
    ├── orders.html           # Order history
    ├── css/style.css
    └── js/main.js             # Shared auth/cart/API helpers
```

## How the Cart Works

The cart is stored in the browser's `localStorage`, so it persists across page loads without needing a login. When the user clicks "Proceed to Checkout," they're required to log in (or register). On checkout submission, the cart contents are sent to `POST /api/orders`, which validates stock, computes the total server-side (never trusts client-sent prices), decrements inventory, and records the order — all inside a single transaction.

## API Overview

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| GET | `/api/products` | No | List products (supports `?search=`, `?category=`, `?sort=`) |
| GET | `/api/products/categories` | No | List distinct categories |
| GET | `/api/products/:id` | No | Product detail |
| POST | `/api/auth/register` | No | Create account, returns JWT |
| POST | `/api/auth/login` | No | Log in, returns JWT |
| GET | `/api/auth/me` | Yes | Current user info |
| POST | `/api/orders` | Yes | Place an order from cart items |
| GET | `/api/orders` | Yes | List current user's orders |
| GET | `/api/orders/:id` | Yes | Single order detail |
| GET | `/api/admin/products` | Admin | List all products (admin view) |
| POST | `/api/admin/products` | Admin | Create a product (multipart form, optional image file) |
| PUT | `/api/admin/products/:id` | Admin | Update a product (multipart form, optional new image) |
| DELETE | `/api/admin/products/:id` | Admin | Delete a product (blocked if it's in an existing order) |
| GET | `/api/admin/orders` | Admin | View every order from every customer |

## Using an Older Node Version

This project uses Node's built-in `node:sqlite` module (stable/experimental since Node 22.5) specifically so you don't need to compile native SQLite bindings. If you're stuck on an older Node version, swap it out for the `better-sqlite3` npm package instead:

1. `npm install better-sqlite3`
2. In `db/init.js`, replace the `node:sqlite` import with `const Database = require('better-sqlite3'); const db = new Database(DB_PATH);`
3. Replace `db.exec('PRAGMA ...')` calls with `db.pragma('...')`
4. In `routes/orders.js` and `db/init.js`, replace the manual `BEGIN`/`COMMIT`/`ROLLBACK` blocks with `db.transaction(fn)()`

## Security Notes (for production use)

This is a learning/demo project. Before deploying for real:
- Set a strong, random `JWT_SECRET` in `.env` (never commit real secrets)
- Add rate limiting to `/api/auth/*` routes
- Serve over HTTPS
- Add CSRF protection if you move off pure token-in-header auth
- Add proper input sanitization/validation library (e.g. `zod` or `joi`)
- Use a production-grade database (Postgres/MySQL) if you expect concurrent write load beyond SQLite's comfort zone
