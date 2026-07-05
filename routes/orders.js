// routes/orders.js
const express = require('express');
const { db } = require('../db/init');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

// POST /api/orders — place an order from a cart payload
// body: { items: [{ productId, quantity }], shippingName, shippingAddress }
router.post('/', requireAuth, (req, res) => {
  const { items, shippingName, shippingAddress } = req.body || {};

  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Your cart is empty.' });
  }
  if (!shippingName || !shippingAddress) {
    return res.status(400).json({ error: 'Shipping name and address are required.' });
  }

  // Validate stock and compute total inside a transaction so it's all-or-nothing.
  const getProduct = db.prepare('SELECT * FROM products WHERE id = ?');
  const updateStock = db.prepare('UPDATE products SET stock = stock - ? WHERE id = ?');
  const insertOrder = db.prepare(
    'INSERT INTO orders (user_id, total, status, shipping_name, shipping_address) VALUES (?, ?, ?, ?, ?)'
  );
  const insertItem = db.prepare(
    'INSERT INTO order_items (order_id, product_id, product_name, quantity, price) VALUES (?, ?, ?, ?, ?)'
  );

  try {
    db.exec('BEGIN');

    let total = 0;
    const resolvedItems = [];

    for (const item of items) {
      const qty = parseInt(item.quantity, 10);
      if (!item.productId || !Number.isInteger(qty) || qty <= 0) {
        throw new Error('Each cart item needs a valid productId and quantity.');
      }

      const product = getProduct.get(item.productId);
      if (!product) {
        throw new Error(`Product with id ${item.productId} no longer exists.`);
      }
      if (product.stock < qty) {
        throw new Error(`Not enough stock for "${product.name}". Only ${product.stock} left.`);
      }

      total += product.price * qty;
      resolvedItems.push({ product, qty });
    }

    const result = insertOrder.run(req.user.id, Math.round(total * 100) / 100, 'confirmed', shippingName, shippingAddress);
    const orderId = result.lastInsertRowid;

    for (const { product, qty } of resolvedItems) {
      insertItem.run(orderId, product.id, product.name, qty, product.price);
      updateStock.run(qty, product.id);
    }

    db.exec('COMMIT');

    res.status(201).json({ order: { id: orderId, total: Math.round(total * 100) / 100, status: 'confirmed' } });
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch (rollbackErr) { /* no active transaction */ }
    res.status(400).json({ error: err.message || 'Could not process order.' });
  }
});

// GET /api/orders — list current user's orders
router.get('/', requireAuth, (req, res) => {
  const orders = db.prepare(
    'SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC'
  ).all(req.user.id);

  const itemsStmt = db.prepare('SELECT * FROM order_items WHERE order_id = ?');
  const withItems = orders.map(order => ({
    ...order,
    items: itemsStmt.all(order.id),
  }));

  res.json({ orders: withItems });
});

// GET /api/orders/:id — single order detail (must belong to the user)
router.get('/:id', requireAuth, (req, res) => {
  const order = db.prepare('SELECT * FROM orders WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!order) {
    return res.status(404).json({ error: 'Order not found.' });
  }
  const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(order.id);
  res.json({ order: { ...order, items } });
});

module.exports = router;
