// public/js/main.js
// Shared utilities used across all pages: API helper, auth state, cart state, header.

const API_BASE = '/api';

/* ---------------- Auth helpers ---------------- */

function getToken() {
  return localStorage.getItem('token');
}

function getUser() {
  const raw = localStorage.getItem('user');
  return raw ? JSON.parse(raw) : null;
}

function setSession(token, user) {
  localStorage.setItem('token', token);
  localStorage.setItem('user', JSON.stringify(user));
}

function clearSession() {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
}

function isLoggedIn() {
  return !!getToken();
}

/* ---------------- API helper ---------------- */

async function apiFetch(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  const token = getToken();
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  let data = null;
  try { data = await res.json(); } catch (e) { /* no body */ }

  if (!res.ok) {
    const message = (data && data.error) || `Request failed (${res.status})`;
    throw new Error(message);
  }
  return data;
}

/* ---------------- Cart helpers (localStorage-based) ----------------
   Cart shape: [{ productId, name, price, image_url, quantity }]
--------------------------------------------------------------------- */

function getCart() {
  const raw = localStorage.getItem('cart');
  return raw ? JSON.parse(raw) : [];
}

function saveCart(cart) {
  localStorage.setItem('cart', JSON.stringify(cart));
  updateCartBadge();
}

function addToCart(product, quantity) {
  const cart = getCart();
  const existing = cart.find(item => item.productId === product.id);
  if (existing) {
    existing.quantity += quantity;
  } else {
    cart.push({
      productId: product.id,
      name: product.name,
      price: product.price,
      image_url: product.image_url,
      quantity,
    });
  }
  saveCart(cart);
}

function updateCartItemQty(productId, quantity) {
  let cart = getCart();
  if (quantity <= 0) {
    cart = cart.filter(item => item.productId !== productId);
  } else {
    const item = cart.find(i => i.productId === productId);
    if (item) item.quantity = quantity;
  }
  saveCart(cart);
}

function removeFromCart(productId) {
  const cart = getCart().filter(item => item.productId !== productId);
  saveCart(cart);
}

function clearCart() {
  localStorage.removeItem('cart');
  updateCartBadge();
}

function cartCount() {
  return getCart().reduce((sum, item) => sum + item.quantity, 0);
}

function cartTotal() {
  return getCart().reduce((sum, item) => sum + item.price * item.quantity, 0);
}

function updateCartBadge() {
  const badge = document.getElementById('cart-badge');
  if (!badge) return;
  const count = cartCount();
  badge.textContent = count;
  badge.style.display = count > 0 ? 'inline-block' : 'none';
}

/* ---------------- Header rendering ---------------- */

function renderHeader() {
  const mount = document.getElementById('site-header');
  if (!mount) return;

  const user = getUser();

  mount.innerHTML = `
    <div class="header-inner">
      <a href="/index.html" class="logo">🛍️ SimpleShop</a>
      <nav class="nav-links">
        <a href="/index.html">Shop</a>
        <a href="/orders.html">My Orders</a>
        <a href="/cart.html" class="cart-link">Cart <span id="cart-badge" class="cart-badge">0</span></a>
        ${user
          ? `<span style="color:var(--color-muted)">Hi, ${escapeHtml(user.name)}</span>${user.is_admin ? `<a href="/admin/index.html">Admin Panel</a>` : ''}<button id="logout-btn">Log out</button>`
          : `<a href="/login.html">Log in</a><a href="/register.html">Sign up</a>`}
      </nav>
    </div>
  `;

  updateCartBadge();

  const logoutBtn = document.getElementById('logout-btn');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', () => {
      clearSession();
      window.location.href = '/index.html';
    });
  }
}

/* ---------------- Misc helpers ---------------- */

function formatPrice(value) {
  return `$${Number(value).toFixed(2)}`;
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function qs(param) {
  return new URLSearchParams(window.location.search).get(param);
}

document.addEventListener('DOMContentLoaded', renderHeader);
