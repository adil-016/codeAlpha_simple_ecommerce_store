// db/init.js
// Creates the SQLite database, tables, and seeds sample products.
// Run manually with: npm run seed
// It is also called automatically on server start if the DB file doesn't exist.

const path = require('path');
const { DatabaseSync } = require('node:sqlite'); // built into Node 22.5+, no native compile needed

const DB_PATH = path.join(__dirname, 'database.db');
const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA journal_mode = WAL');
db.exec('PRAGMA foreign_keys = ON');

function createTables() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      is_admin INTEGER NOT NULL DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT,
      price REAL NOT NULL,
      image_url TEXT,
      category TEXT,
      stock INTEGER NOT NULL DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      total REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      shipping_name TEXT,
      shipping_address TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      product_name TEXT NOT NULL,
      quantity INTEGER NOT NULL,
      price REAL NOT NULL,
      FOREIGN KEY (order_id) REFERENCES orders(id),
      FOREIGN KEY (product_id) REFERENCES products(id)
    );
  `);
}

function seedProducts() {
  const count = db.prepare('SELECT COUNT(*) AS c FROM products').get().c;
  if (count > 0) {
    console.log(`Products already seeded (${count} rows). Skipping.`);
    return;
  }

  const products = [
    ['Wireless Headphones', 'Over-ear Bluetooth headphones with active noise cancellation and 30-hour battery life.', 79.99, 'https://picsum.photos/seed/headphones/500/500', 'Electronics', 25],
    ['Mechanical Keyboard', 'RGB backlit mechanical keyboard with hot-swappable switches.', 59.99, 'https://picsum.photos/seed/keyboard/500/500', 'Electronics', 40],
    ['Running Shoes', 'Lightweight breathable running shoes with cushioned soles.', 89.99, 'https://picsum.photos/seed/shoes/500/500', 'Apparel', 60],
    ['Ceramic Coffee Mug', 'Hand-glazed 12oz ceramic mug, microwave and dishwasher safe.', 14.99, 'https://picsum.photos/seed/mug/500/500', 'Home', 100],
    ['Yoga Mat', 'Non-slip eco-friendly yoga mat, 6mm thick.', 24.99, 'https://picsum.photos/seed/yogamat/500/500', 'Fitness', 50],
    ['Backpack', 'Water-resistant 25L backpack with laptop sleeve.', 49.99, 'https://picsum.photos/seed/backpack/500/500', 'Accessories', 35],
    ['Desk Lamp', 'Adjustable LED desk lamp with 3 brightness levels.', 22.99, 'https://picsum.photos/seed/lamp/500/500', 'Home', 45],
    ['Water Bottle', 'Insulated stainless steel water bottle, keeps drinks cold 24h.', 19.99, 'https://picsum.photos/seed/bottle/500/500', 'Fitness', 80],
    ['Sunglasses', 'Polarized UV400 protection sunglasses.', 34.99, 'https://picsum.photos/seed/sunglasses/500/500', 'Accessories', 30],
    ['Bluetooth Speaker', 'Portable waterproof speaker with 12-hour playtime.', 44.99, 'https://picsum.photos/seed/speaker/500/500', 'Electronics', 20],
    ['Notebook Set', 'Pack of 3 hardcover dot-grid notebooks.', 16.99, 'https://picsum.photos/seed/notebook/500/500', 'Office', 70],
    ['Plant Pot', 'Minimalist ceramic plant pot with drainage tray.', 12.99, 'https://picsum.photos/seed/pot/500/500', 'Home', 55],
  ];

  const insert = db.prepare(`
    INSERT INTO products (name, description, price, image_url, category, stock)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const insertMany = (rows) => {
    db.exec('BEGIN');
    try {
      for (const row of rows) insert.run(...row);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  };

  insertMany(products);
  console.log(`Seeded ${products.length} products.`);
}

function migrate() {
  // For people who already have a database.db from before is_admin existed.
  const columns = db.prepare("PRAGMA table_info(users)").all();
  const hasIsAdmin = columns.some(col => col.name === 'is_admin');
  if (!hasIsAdmin) {
    db.exec("ALTER TABLE users ADD COLUMN is_admin INTEGER NOT NULL DEFAULT 0");
    console.log('Migrated: added is_admin column to users table.');
  }
}

function seedAdmin() {
  const bcrypt = require('bcryptjs');
  const existingAdmin = db.prepare('SELECT id FROM users WHERE is_admin = 1').get();
  if (existingAdmin) return;

  const email = 'admin@example.com';
  const existingUser = db.prepare('SELECT id FROM users WHERE email = ?').get(email);

  if (existingUser) {
    db.prepare('UPDATE users SET is_admin = 1 WHERE id = ?').run(existingUser.id);
    console.log(`Promoted existing user ${email} to admin.`);
  } else {
    const password_hash = bcrypt.hashSync('admin123', 10);
    db.prepare(
      'INSERT INTO users (name, email, password_hash, is_admin) VALUES (?, ?, ?, 1)'
    ).run('Admin', email, password_hash);
    console.log(`Created default admin account: ${email} / admin123 — change this password!`);
  }
}

function init() {
  createTables();
  migrate();
  seedProducts();
  seedAdmin();
}

// If run directly (npm run seed), execute immediately.
if (require.main === module) {
  init();
  console.log('Database initialized at', DB_PATH);
  db.close();
}

module.exports = { init, db, DB_PATH };
