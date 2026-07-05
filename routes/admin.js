// routes/admin.js
const express = require('express');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const { db } = require('../db/init');
const { requireAdmin } = require('../middleware/auth');

const router = express.Router();

const UPLOAD_DIR = path.join(__dirname, '..', 'public', 'uploads', 'products');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// --- Multer setup: store uploaded images on disk with a safe unique filename ---
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeExt = ['.jpg', '.jpeg', '.png', '.webp', '.gif'].includes(ext) ? ext : '.jpg';
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}${safeExt}`;
    cb(null, unique);
  },
});

function fileFilter(req, file, cb) {
  const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
  if (allowed.includes(file.mimetype)) cb(null, true);
  else cb(new Error('Only JPG, PNG, WEBP, or GIF images are allowed.'));
}

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB max
});

// Wrap multer so its errors come back as clean JSON instead of crashing/HTML error pages
function uploadSingleImage(req, res, next) {
  upload.single('image')(req, res, (err) => {
    if (err) return res.status(400).json({ error: err.message || 'Image upload failed.' });
    next();
  });
}

function deleteUploadedFileIfLocal(imageUrl) {
  if (!imageUrl || !imageUrl.startsWith('/uploads/products/')) return; // don't delete external URLs
  const filePath = path.join(__dirname, '..', 'public', imageUrl);
  fs.unlink(filePath, () => {}); // best-effort, ignore errors
}

// All routes below require an admin-authenticated user.
router.use(requireAdmin);

// GET /api/admin/products — same as public list, but no filters, admin-only view
router.get('/products', (req, res) => {
  const products = db.prepare('SELECT * FROM products ORDER BY created_at DESC').all();
  res.json({ products });
});

// POST /api/admin/products — create a product (multipart/form-data with optional "image" file)
router.post('/products', uploadSingleImage, (req, res) => {
  const { name, description, price, category, stock, image_url } = req.body || {};

  if (!name || !price || !category) {
    return res.status(400).json({ error: 'Name, price, and category are required.' });
  }
  const priceNum = parseFloat(price);
  const stockNum = parseInt(stock, 10) || 0;
  if (isNaN(priceNum) || priceNum < 0) {
    return res.status(400).json({ error: 'Price must be a valid non-negative number.' });
  }

  // Priority: uploaded file > pasted image_url > placeholder
  let finalImageUrl = image_url && image_url.trim() ? image_url.trim() : null;
  if (req.file) {
    finalImageUrl = `/uploads/products/${req.file.filename}`;
  }
  if (!finalImageUrl) {
    finalImageUrl = 'https://picsum.photos/seed/placeholder/500/500';
  }

  const result = db.prepare(`
    INSERT INTO products (name, description, price, image_url, category, stock)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(name.trim(), (description || '').trim(), priceNum, finalImageUrl, category.trim(), stockNum);

  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).json({ product });
});

// PUT /api/admin/products/:id — update a product (multipart/form-data, image optional)
router.put('/products/:id', uploadSingleImage, (req, res) => {
  const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Product not found.' });

  const { name, description, price, category, stock, image_url } = req.body || {};

  const priceNum = price !== undefined && price !== '' ? parseFloat(price) : existing.price;
  const stockNum = stock !== undefined && stock !== '' ? parseInt(stock, 10) : existing.stock;
  if (isNaN(priceNum) || priceNum < 0) {
    return res.status(400).json({ error: 'Price must be a valid non-negative number.' });
  }

  let finalImageUrl = existing.image_url;
  if (req.file) {
    deleteUploadedFileIfLocal(existing.image_url);
    finalImageUrl = `/uploads/products/${req.file.filename}`;
  } else if (image_url && image_url.trim()) {
    finalImageUrl = image_url.trim();
  }

  db.prepare(`
    UPDATE products SET name = ?, description = ?, price = ?, image_url = ?, category = ?, stock = ?
    WHERE id = ?
  `).run(
    (name || existing.name).trim(),
    (description !== undefined ? description : existing.description || ''),
    priceNum,
    finalImageUrl,
    (category || existing.category).trim(),
    stockNum,
    req.params.id
  );

  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  res.json({ product });
});

// DELETE /api/admin/products/:id
router.delete('/products/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Product not found.' });

  const inOrders = db.prepare('SELECT COUNT(*) AS c FROM order_items WHERE product_id = ?').get(req.params.id).c;
  if (inOrders > 0) {
    return res.status(409).json({
      error: 'This product appears in existing orders and cannot be deleted. Consider setting its stock to 0 instead.',
    });
  }

  db.prepare('DELETE FROM products WHERE id = ?').run(req.params.id);
  deleteUploadedFileIfLocal(existing.image_url);

  res.json({ success: true });
});

// GET /api/admin/orders — view all orders from all customers
router.get('/orders', (req, res) => {
  const orders = db.prepare(`
    SELECT orders.*, users.name AS customer_name, users.email AS customer_email
    FROM orders
    JOIN users ON users.id = orders.user_id
    ORDER BY orders.created_at DESC
  `).all();

  const itemsStmt = db.prepare('SELECT * FROM order_items WHERE order_id = ?');
  const withItems = orders.map(order => ({ ...order, items: itemsStmt.all(order.id) }));

  res.json({ orders: withItems });
});

module.exports = router;
