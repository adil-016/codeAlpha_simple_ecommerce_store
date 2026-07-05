// server.js
require('dotenv').config();
const path = require('path');
const fs = require('fs');
const express = require('express');
const cors = require('cors');

const { init, DB_PATH } = require('./db/init');

// Initialize the database (creates tables + seeds products) if it doesn't exist yet.
if (!fs.existsSync(DB_PATH)) {
  init();
} else {
  init(); // safe to call again — createTables uses IF NOT EXISTS, seed checks count
}

const authRoutes = require('./routes/auth');
const productRoutes = require('./routes/products');
const orderRoutes = require('./routes/orders');
const adminRoutes = require('./routes/admin');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// API routes
app.use('/api/auth', authRoutes);
app.use('/api/products', productRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/admin', adminRoutes);

// Serve the frontend
app.use(express.static(path.join(__dirname, 'public')));

// Fallback: any non-API route serves index.html (simple multi-page app also works
// since each page is a real .html file in /public, this just covers direct navigation)
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api/')) return next();
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Basic error handler
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the server.' });
});

app.listen(PORT, () => {
  console.log(`\n🛒 E-commerce store running at http://localhost:${PORT}\n`);
});
