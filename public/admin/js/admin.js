// public/admin/admin.js

let allProducts = [];
let editingProductId = null;

/* ---------------- Auth gate ---------------- */

function checkAdminAccess() {
  const user = getUser();
  if (!isLoggedIn() || !user || !user.is_admin) {
    document.getElementById('access-check').innerHTML = `
      <div class="empty-state">
        <p>You need to be logged in as an admin to view this page.</p>
        <a class="btn" href="/admin/login.html">Go to Admin Login</a>
      </div>`;
    return false;
  }
  document.getElementById('dashboard-content').style.display = 'block';
  return true;
}

document.getElementById('logout-btn').addEventListener('click', () => {
  clearSession();
  window.location.href = '/admin/login.html';
});

/* ---------------- Multipart upload helper (apiFetch forces JSON, so we need our own) ---------------- */

async function apiUpload(path, formData, method = 'POST') {
  const headers = {};
  const token = getToken();
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`/api${path}`, { method, headers, body: formData });
  let data = null;
  try { data = await res.json(); } catch (e) { /* no body */ }

  if (!res.ok) {
    throw new Error((data && data.error) || `Request failed (${res.status})`);
  }
  return data;
}

/* ---------------- Tabs ---------------- */

document.querySelectorAll('.admin-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.admin-tab').forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    const target = tab.dataset.tab;
    document.getElementById('tab-products').style.display = target === 'products' ? 'block' : 'none';
    document.getElementById('tab-orders').style.display = target === 'orders' ? 'block' : 'none';
    if (target === 'orders') loadOrders();
  });
});

/* ---------------- Stat cards ---------------- */

function renderStats(products, orders) {
  const totalRevenue = (orders || []).reduce((sum, o) => sum + o.total, 0);
  const lowStock = products.filter(p => p.stock <= 5).length;

  document.getElementById('stat-cards').innerHTML = `
    <div class="stat-card"><div class="value">${products.length}</div><div class="label">Products</div></div>
    <div class="stat-card"><div class="value">${lowStock}</div><div class="label">Low Stock (&le;5)</div></div>
    <div class="stat-card"><div class="value">${orders ? orders.length : '—'}</div><div class="label">Total Orders</div></div>
    <div class="stat-card"><div class="value">${orders ? formatPrice(totalRevenue) : '—'}</div><div class="label">Total Revenue</div></div>
  `;
}

/* ---------------- Products table ---------------- */

async function loadProducts() {
  const wrapper = document.getElementById('products-table-wrapper');
  try {
    const { products } = await apiFetch('/admin/products');
    allProducts = products;
    renderProductsTable(products);
    renderStats(products, null);
    loadOrderStatsOnly();
  } catch (err) {
    wrapper.innerHTML = `<div class="alert alert-error">${escapeHtml(err.message)}</div>`;
  }
}

async function loadOrderStatsOnly() {
  try {
    const { orders } = await apiFetch('/admin/orders');
    renderStats(allProducts, orders);
  } catch (err) {
    // non-fatal for the products view
  }
}

function renderProductsTable(products) {
  const wrapper = document.getElementById('products-table-wrapper');
  if (products.length === 0) {
    wrapper.innerHTML = `<div class="empty-state">No products yet. Click "+ Add Product" to create one.</div>`;
    return;
  }

  wrapper.innerHTML = `
    <table class="admin-table">
      <thead>
        <tr>
          <th>Photo</th><th>Name</th><th>Category</th><th>Price</th><th>Stock</th><th>Actions</th>
        </tr>
      </thead>
      <tbody>
        ${products.map(p => `
          <tr>
            <td><img src="${p.image_url}" alt="${escapeHtml(p.name)}"></td>
            <td>${escapeHtml(p.name)}</td>
            <td>${escapeHtml(p.category)}</td>
            <td>${formatPrice(p.price)}</td>
            <td>${p.stock}</td>
            <td>
              <div class="admin-actions">
                <button class="edit-btn" data-id="${p.id}">Edit</button>
                <button class="delete-btn" data-id="${p.id}">Delete</button>
              </div>
            </td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;

  wrapper.querySelectorAll('.edit-btn').forEach(btn => {
    btn.addEventListener('click', () => openEditModal(parseInt(btn.dataset.id, 10)));
  });
  wrapper.querySelectorAll('.delete-btn').forEach(btn => {
    btn.addEventListener('click', () => handleDelete(parseInt(btn.dataset.id, 10)));
  });
}

async function handleDelete(productId) {
  const product = allProducts.find(p => p.id === productId);
  if (!confirm(`Delete "${product ? product.name : 'this product'}"? This cannot be undone.`)) return;

  try {
    await apiFetch(`/admin/products/${productId}`, { method: 'DELETE' });
    loadProducts();
  } catch (err) {
    alert(err.message);
  }
}

/* ---------------- Add/Edit modal ---------------- */

const modal = document.getElementById('product-modal');

document.getElementById('add-product-btn').addEventListener('click', () => openAddModal());
document.getElementById('cancel-modal-btn').addEventListener('click', closeModal);
modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });

function closeModal() {
  modal.classList.remove('open');
  document.getElementById('product-form').reset();
  document.getElementById('image-preview').style.display = 'none';
  document.getElementById('modal-alert').innerHTML = '';
  editingProductId = null;
}

function openAddModal() {
  editingProductId = null;
  document.getElementById('modal-title').textContent = 'Add Product';
  document.getElementById('product-form').reset();
  document.getElementById('image-preview').style.display = 'none';
  document.getElementById('modal-alert').innerHTML = '';
  modal.classList.add('open');
}

function openEditModal(productId) {
  const product = allProducts.find(p => p.id === productId);
  if (!product) return;

  editingProductId = productId;
  document.getElementById('modal-title').textContent = 'Edit Product';
  document.getElementById('modal-alert').innerHTML = '';
  document.getElementById('product-id').value = product.id;
  document.getElementById('product-name').value = product.name;
  document.getElementById('product-description').value = product.description || '';
  document.getElementById('product-price').value = product.price;
  document.getElementById('product-stock').value = product.stock;
  document.getElementById('product-category').value = product.category;
  document.getElementById('product-image-url').value = '';
  document.getElementById('product-image-file').value = '';

  const preview = document.getElementById('image-preview');
  preview.src = product.image_url;
  preview.style.display = 'block';

  modal.classList.add('open');
}

document.getElementById('product-image-file').addEventListener('change', (e) => {
  const file = e.target.files[0];
  const preview = document.getElementById('image-preview');
  if (file) {
    preview.src = URL.createObjectURL(file);
    preview.style.display = 'block';
  }
});

document.getElementById('product-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const alertBox = document.getElementById('modal-alert');
  const btn = document.getElementById('save-product-btn');
  alertBox.innerHTML = '';
  btn.disabled = true;
  btn.textContent = 'Saving...';

  const formData = new FormData();
  formData.append('name', document.getElementById('product-name').value.trim());
  formData.append('description', document.getElementById('product-description').value.trim());
  formData.append('price', document.getElementById('product-price').value);
  formData.append('stock', document.getElementById('product-stock').value);
  formData.append('category', document.getElementById('product-category').value.trim());

  const imageUrl = document.getElementById('product-image-url').value.trim();
  if (imageUrl) formData.append('image_url', imageUrl);

  const imageFile = document.getElementById('product-image-file').files[0];
  if (imageFile) formData.append('image', imageFile);

  try {
    if (editingProductId) {
      await apiUpload(`/admin/products/${editingProductId}`, formData, 'PUT');
    } else {
      await apiUpload('/admin/products', formData, 'POST');
    }
    closeModal();
    loadProducts();
  } catch (err) {
    alertBox.innerHTML = `<div class="alert alert-error">${escapeHtml(err.message)}</div>`;
  } finally {
    btn.disabled = false;
    btn.textContent = 'Save Product';
  }
});

/* ---------------- Orders tab ---------------- */

async function loadOrders() {
  const wrapper = document.getElementById('orders-list-wrapper');
  wrapper.innerHTML = '<p>Loading orders...</p>';

  try {
    const { orders } = await apiFetch('/admin/orders');
    renderStats(allProducts, orders);

    if (orders.length === 0) {
      wrapper.innerHTML = `<div class="empty-state">No orders yet.</div>`;
      return;
    }

    wrapper.innerHTML = orders.map(order => `
      <div class="order-card">
        <div class="order-card-header">
          <div>
            <strong>Order #${order.id}</strong> — ${escapeHtml(order.customer_name)} (${escapeHtml(order.customer_email)})<br>
            <span style="color:var(--color-muted); font-size:0.85rem;">${new Date(order.created_at).toLocaleString()}</span>
          </div>
          <div style="text-align:right;">
            <span class="order-status">${escapeHtml(order.status)}</span><br>
            <strong>${formatPrice(order.total)}</strong>
          </div>
        </div>
        ${order.items.map(item => `
          <div class="order-item-row">
            <span>${escapeHtml(item.product_name)} × ${item.quantity}</span>
            <span>${formatPrice(item.price * item.quantity)}</span>
          </div>
        `).join('')}
        <div style="margin-top:10px; font-size:0.85rem; color:var(--color-muted);">
          Shipping to: ${escapeHtml(order.shipping_name)} — ${escapeHtml(order.shipping_address)}
        </div>
      </div>
    `).join('');
  } catch (err) {
    wrapper.innerHTML = `<div class="alert alert-error">${escapeHtml(err.message)}</div>`;
  }
}

/* ---------------- Init ---------------- */

if (checkAdminAccess()) {
  loadProducts();
}
