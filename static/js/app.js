// ── API Helpers ────────────────────────────────────────────────────────────

async function api(path, method = 'GET', body = null) {
  const opts = { method, headers: { 'Content-Type': 'application/json' } };
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(path, opts);
  return res.json();
}

// ── Router ─────────────────────────────────────────────────────────────────

const pages = {
  dashboard:  renderDashboard,
  inventory:  renderInventory,
  orders:     renderOrders,
  suppliers:  renderSuppliers,
  alerts:     renderAlerts
};

async function init() {
  await updateAlertBadge();
  const fn = pages[CURRENT_PAGE];
  if (fn) fn();
}

async function updateAlertBadge() {
  const alerts = await api('/api/alerts');
  const badge = document.getElementById('alert-badge');
  if (alerts.length > 0) {
    badge.textContent = alerts.length;
    badge.style.display = 'inline-block';
  } else {
    badge.style.display = 'none';
  }
}

// ── Dashboard ──────────────────────────────────────────────────────────────

async function renderDashboard() {
  const stats = await api('/api/stats');
  const maxCat = Math.max(...Object.values(stats.categories));

  const lowStockRows = stats.low_stock_items.map(i => `
    <tr>
      <td>${i.id}</td>
      <td>${i.name}</td>
      <td><span class="stock-low">${i.quantity}</span> / ${i.reorder_level} ${i.unit}</td>
      <td><span class="pill pill-red">Reorder Now</span></td>
    </tr>`).join('');

  const categoryBars = Object.entries(stats.categories).map(([cat, qty]) => `
    <div class="chart-row">
      <div class="chart-label">${cat}</div>
      <div class="chart-track">
        <div class="chart-fill" style="width:${Math.round(qty/maxCat*100)}%"></div>
      </div>
      <div class="chart-count">${qty}</div>
    </div>`).join('');

  document.getElementById('page-content').innerHTML = `
    <div class="page-header">
      <div>
        <div class="page-title">Dashboard</div>
        <div class="page-sub">Welcome back, Manthan — here's today's snapshot</div>
      </div>
    </div>

    <div class="stats-grid">
      <div class="stat-card">
        <div class="stat-icon">📦</div>
        <div class="stat-label">Total Products</div>
        <div class="stat-value">${stats.total_items}</div>
      </div>
      <div class="stat-card green">
        <div class="stat-icon">🗃️</div>
        <div class="stat-label">Total Stock Units</div>
        <div class="stat-value">${stats.total_stock.toLocaleString()}</div>
      </div>
      <div class="stat-card amber">
        <div class="stat-icon">⚠️</div>
        <div class="stat-label">Low Stock Items</div>
        <div class="stat-value">${stats.low_stock_count}</div>
      </div>
      <div class="stat-card red">
        <div class="stat-icon">🔔</div>
        <div class="stat-label">Active Alerts</div>
        <div class="stat-value">${stats.active_alerts}</div>
      </div>
      <div class="stat-card amber">
        <div class="stat-icon">📋</div>
        <div class="stat-label">Pending Orders</div>
        <div class="stat-value">${stats.pending_orders}</div>
      </div>
      <div class="stat-card green">
        <div class="stat-icon">💰</div>
        <div class="stat-label">Inventory Value</div>
        <div class="stat-value">₹${(stats.total_value/1000).toFixed(1)}K</div>
      </div>
    </div>

    <div style="display:grid;grid-template-columns:1fr 1fr;gap:20px">
      <div class="card">
        <div class="card-header"><span class="card-title">Stock by Category</span></div>
        <div class="card-body"><div class="chart-bar-wrap">${categoryBars}</div></div>
      </div>
      <div class="card">
        <div class="card-header">
          <span class="card-title">⚠️ Low Stock Items</span>
          <a href="/inventory" class="btn btn-outline btn-sm">View All</a>
        </div>
        <div class="card-body">
          ${lowStockRows ? `<div class="table-wrap"><table><thead><tr><th>ID</th><th>Product</th><th>Stock / Reorder</th><th>Status</th></tr></thead><tbody>${lowStockRows}</tbody></table></div>` : '<p style="color:var(--text-2);text-align:center;padding:20px">All stock levels are healthy 🎉</p>'}
        </div>
      </div>
    </div>`;
}

// ── Inventory ──────────────────────────────────────────────────────────────

async function renderInventory(search = '', category = '') {
  let url = '/api/inventory?';
  if (search)   url += `search=${encodeURIComponent(search)}&`;
  if (category) url += `category=${encodeURIComponent(category)}`;
  const items = await api(url);
  const suppliers = await api('/api/suppliers');
  const supMap = Object.fromEntries(suppliers.map(s => [s.id, s.name]));

  const categories = [...new Set(items.map(i => i.category))];
  const catOptions = ['<option value="">All Categories</option>',
    ...categories.map(c => `<option value="${c}" ${c===category?'selected':''}>${c}</option>`)].join('');

  const rows = items.map(i => {
    const isLow = i.quantity <= i.reorder_level;
    return `<tr>
      <td><strong>${i.id}</strong></td>
      <td>${i.name}</td>
      <td><span class="pill pill-blue">${i.category}</span></td>
      <td class="${isLow ? 'stock-low' : 'stock-ok'}">${i.quantity} ${i.unit}</td>
      <td>${i.reorder_level}</td>
      <td>₹${i.price.toFixed(2)}</td>
      <td>${supMap[i.supplier_id] || '—'}</td>
      <td>${i.location}</td>
      <td>
        <button class="btn btn-outline btn-sm" onclick="showEditItem('${i.id}')">✏️</button>
        <button class="btn btn-danger btn-sm" onclick="deleteItem('${i.id}')">🗑️</button>
      </td>
    </tr>`;
  }).join('');

  document.getElementById('page-content').innerHTML = `
    <div class="page-header">
      <div>
        <div class="page-title">Inventory</div>
        <div class="page-sub">${items.length} products tracked</div>
      </div>
      <button class="btn btn-primary" onclick="showAddItem()">+ Add Product</button>
    </div>
    <div class="card">
      <div class="card-header">
        <div class="search-bar">
          <input type="text" id="inv-search" placeholder="🔍  Search by name or ID..." value="${search}"
            onkeyup="if(event.key==='Enter') renderInventory(this.value, document.getElementById('inv-cat').value)"/>
          <select id="inv-cat" onchange="renderInventory(document.getElementById('inv-search').value, this.value)">
            ${catOptions}
          </select>
          <button class="btn btn-outline btn-sm" onclick="renderInventory(document.getElementById('inv-search').value, document.getElementById('inv-cat').value)">Search</button>
        </div>
      </div>
      <div class="card-body" style="padding:0">
        <div class="table-wrap">
          <table>
            <thead><tr><th>ID</th><th>Product</th><th>Category</th><th>Stock</th><th>Reorder At</th><th>Price</th><th>Supplier</th><th>Location</th><th>Actions</th></tr></thead>
            <tbody>${rows || '<tr><td colspan="9" style="text-align:center;color:var(--text-2);padding:30px">No items found</td></tr>'}</tbody>
          </table>
        </div>
      </div>
    </div>`;
}

function showAddItem() {
  showModal('Add New Product', `
    <div class="form-grid">
      <div class="form-group"><label>Product Name</label><input id="f-name" placeholder="e.g. Basmati Rice 5kg"/></div>
      <div class="form-group"><label>Category</label><input id="f-cat" placeholder="e.g. Grains"/></div>
      <div class="form-group"><label>Quantity</label><input id="f-qty" type="number" min="0" value="0"/></div>
      <div class="form-group"><label>Unit</label><input id="f-unit" placeholder="e.g. bags, bottles"/></div>
      <div class="form-group"><label>Reorder Level</label><input id="f-reorder" type="number" min="0" value="10"/></div>
      <div class="form-group"><label>Price (₹)</label><input id="f-price" type="number" step="0.01" value="0"/></div>
      <div class="form-group"><label>Supplier ID</label><input id="f-sup" placeholder="e.g. S001"/></div>
      <div class="form-group"><label>Location</label><input id="f-loc" placeholder="e.g. Rack A1"/></div>
    </div>`,
    async () => {
      await api('/api/inventory', 'POST', {
        name: document.getElementById('f-name').value,
        category: document.getElementById('f-cat').value,
        quantity: +document.getElementById('f-qty').value,
        unit: document.getElementById('f-unit').value,
        reorder_level: +document.getElementById('f-reorder').value,
        price: +document.getElementById('f-price').value,
        supplier_id: document.getElementById('f-sup').value,
        location: document.getElementById('f-loc').value
      });
      closeModal(); renderInventory(); updateAlertBadge();
    });
}

async function showEditItem(id) {
  const items = await api('/api/inventory');
  const item = items.find(i => i.id === id);
  showModal('Edit Product', `
    <div class="form-grid">
      <div class="form-group"><label>Product Name</label><input id="f-name" value="${item.name}"/></div>
      <div class="form-group"><label>Category</label><input id="f-cat" value="${item.category}"/></div>
      <div class="form-group"><label>Quantity</label><input id="f-qty" type="number" value="${item.quantity}"/></div>
      <div class="form-group"><label>Unit</label><input id="f-unit" value="${item.unit}"/></div>
      <div class="form-group"><label>Reorder Level</label><input id="f-reorder" type="number" value="${item.reorder_level}"/></div>
      <div class="form-group"><label>Price (₹)</label><input id="f-price" type="number" step="0.01" value="${item.price}"/></div>
      <div class="form-group"><label>Supplier ID</label><input id="f-sup" value="${item.supplier_id || ''}"/></div>
      <div class="form-group"><label>Location</label><input id="f-loc" value="${item.location}"/></div>
    </div>`,
    async () => {
      await api(`/api/inventory/${id}`, 'PUT', {
        name: document.getElementById('f-name').value,
        category: document.getElementById('f-cat').value,
        quantity: +document.getElementById('f-qty').value,
        unit: document.getElementById('f-unit').value,
        reorder_level: +document.getElementById('f-reorder').value,
        price: +document.getElementById('f-price').value,
        supplier_id: document.getElementById('f-sup').value,
        location: document.getElementById('f-loc').value
      });
      closeModal(); renderInventory(); updateAlertBadge();
    });
}

async function deleteItem(id) {
  if (!confirm('Delete this product?')) return;
  await api(`/api/inventory/${id}`, 'DELETE');
  renderInventory(); updateAlertBadge();
}

// ── Orders ─────────────────────────────────────────────────────────────────

const STATUS_PILLS = {
  pending:    'pill-amber', processing: 'pill-blue',
  delivered:  'pill-green', dispatched: 'pill-green', cancelled: 'pill-gray'
};

async function renderOrders() {
  const orders = await api('/api/orders');
  const rows = [...orders].reverse().map(o => `<tr>
    <td><strong>${o.id}</strong></td>
    <td>${o.product_name}</td>
    <td><span class="pill ${o.type === 'inbound' ? 'pill-blue' : 'pill-amber'}">${o.type}</span></td>
    <td>${o.quantity}</td>
    <td><span class="pill ${STATUS_PILLS[o.status] || 'pill-gray'}">${o.status}</span></td>
    <td>${o.date}</td>
    <td>${o.notes || '—'}</td>
    <td>
      ${o.status === 'pending' ? `<button class="btn btn-success btn-sm" onclick="markOrder('${o.id}', '${o.type === 'inbound' ? 'delivered' : 'dispatched'}')">✅ Mark Done</button>` : ''}
    </td>
  </tr>`).join('');

  document.getElementById('page-content').innerHTML = `
    <div class="page-header">
      <div><div class="page-title">Orders</div><div class="page-sub">Inbound & outbound shipments</div></div>
      <button class="btn btn-primary" onclick="showAddOrder()">+ New Order</button>
    </div>
    <div class="card">
      <div class="card-body" style="padding:0">
        <div class="table-wrap">
          <table>
            <thead><tr><th>Order ID</th><th>Product</th><th>Type</th><th>Qty</th><th>Status</th><th>Date</th><th>Notes</th><th>Action</th></tr></thead>
            <tbody>${rows || '<tr><td colspan="8" style="text-align:center;padding:30px;color:var(--text-2)">No orders yet</td></tr>'}</tbody>
          </table>
        </div>
      </div>
    </div>`;
}

async function showAddOrder() {
  const inventory = await api('/api/inventory');
  const prodOptions = inventory.map(i => `<option value="${i.id}">${i.name}</option>`).join('');
  showModal('New Order', `
    <div class="form-grid">
      <div class="form-group"><label>Product</label>
        <select id="f-prod">${prodOptions}</select></div>
      <div class="form-group"><label>Type</label>
        <select id="f-type"><option value="inbound">Inbound (Receiving)</option><option value="outbound">Outbound (Dispatch)</option></select></div>
      <div class="form-group"><label>Quantity</label><input id="f-qty" type="number" min="1" value="1"/></div>
      <div class="form-group"><label>Status</label>
        <select id="f-status"><option value="pending">Pending</option><option value="processing">Processing</option><option value="delivered">Delivered</option></select></div>
      <div class="form-group full"><label>Notes</label><textarea id="f-notes" placeholder="Optional notes..."></textarea></div>
    </div>`,
    async () => {
      const pid = document.getElementById('f-prod').value;
      const inv = inventory.find(i => i.id === pid);
      await api('/api/orders', 'POST', {
        product_id: pid,
        product_name: inv.name,
        type: document.getElementById('f-type').value,
        quantity: +document.getElementById('f-qty').value,
        status: document.getElementById('f-status').value,
        notes: document.getElementById('f-notes').value
      });
      closeModal(); renderOrders(); updateAlertBadge();
    });
}

async function markOrder(id, newStatus) {
  await api(`/api/orders/${id}`, 'PUT', { status: newStatus });
  renderOrders(); updateAlertBadge();
}

// ── Suppliers ──────────────────────────────────────────────────────────────

async function renderSuppliers() {
  const suppliers = await api('/api/suppliers');
  const rows = suppliers.map(s => `<tr>
    <td><strong>${s.id}</strong></td>
    <td>${s.name}</td>
    <td>${s.contact}</td>
    <td>${s.email}</td>
    <td><span class="pill pill-blue">${s.category}</span></td>
    <td>${s.city}</td>
  </tr>`).join('');

  document.getElementById('page-content').innerHTML = `
    <div class="page-header">
      <div><div class="page-title">Suppliers</div><div class="page-sub">${suppliers.length} registered suppliers</div></div>
      <button class="btn btn-primary" onclick="showAddSupplier()">+ Add Supplier</button>
    </div>
    <div class="card">
      <div class="card-body" style="padding:0">
        <div class="table-wrap">
          <table>
            <thead><tr><th>ID</th><th>Name</th><th>Contact</th><th>Email</th><th>Category</th><th>City</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </div>
    </div>`;
}

function showAddSupplier() {
  showModal('Add Supplier', `
    <div class="form-grid">
      <div class="form-group"><label>Supplier Name</label><input id="f-name" placeholder="e.g. Agro Fresh Ltd"/></div>
      <div class="form-group"><label>Category</label><input id="f-cat" placeholder="e.g. Grains & Pulses"/></div>
      <div class="form-group"><label>Contact No.</label><input id="f-contact" placeholder="10-digit number"/></div>
      <div class="form-group"><label>Email</label><input id="f-email" type="email" placeholder="supplier@email.com"/></div>
      <div class="form-group"><label>City</label><input id="f-city" placeholder="e.g. Pune"/></div>
    </div>`,
    async () => {
      await api('/api/suppliers', 'POST', {
        name: document.getElementById('f-name').value,
        category: document.getElementById('f-cat').value,
        contact: document.getElementById('f-contact').value,
        email: document.getElementById('f-email').value,
        city: document.getElementById('f-city').value
      });
      closeModal(); renderSuppliers();
    });
}

// ── Alerts ─────────────────────────────────────────────────────────────────

async function renderAlerts() {
  const alerts = await api('/api/alerts');
  const items = alerts.map(a => `
    <div class="alert-item ${a.severity}">
      <div class="alert-icon">${a.severity === 'critical' ? '🚨' : '⚠️'}</div>
      <div class="alert-msg">
        <div class="alert-title">${a.product_name}</div>
        <div class="alert-sub">${a.message}</div>
        <div class="alert-sub" style="margin-top:4px;color:#999">🕒 ${a.created_at}</div>
      </div>
      <button class="btn btn-outline btn-sm" onclick="dismissAlert('${a.id}')">Dismiss</button>
    </div>`).join('');

  document.getElementById('page-content').innerHTML = `
    <div class="page-header">
      <div><div class="page-title">Alerts</div><div class="page-sub">${alerts.length} active alert${alerts.length !== 1 ? 's' : ''}</div></div>
    </div>
    <div class="card">
      <div class="card-body">
        ${items || '<div style="text-align:center;padding:40px;color:var(--text-2)">✅ No active alerts — all stock levels are healthy!</div>'}
      </div>
    </div>`;
}

async function dismissAlert(id) {
  await api(`/api/alerts/${id}/dismiss`, 'PUT');
  renderAlerts(); updateAlertBadge();
}

// ── Modal ──────────────────────────────────────────────────────────────────

let _modalCallback = null;

function showModal(title, bodyHtml, onSave) {
  _modalCallback = onSave;
  const el = document.createElement('div');
  el.className = 'modal-backdrop';
  el.id = 'modal-backdrop';
  el.innerHTML = `
    <div class="modal">
      <div class="modal-header">
        <span class="modal-title">${title}</span>
        <button class="modal-close" onclick="closeModal()">×</button>
      </div>
      <div class="modal-body">${bodyHtml}</div>
      <div class="modal-footer">
        <button class="btn btn-outline" onclick="closeModal()">Cancel</button>
        <button class="btn btn-primary" onclick="_modalCallback && _modalCallback()">Save</button>
      </div>
    </div>`;
  document.body.appendChild(el);
}

function closeModal() {
  const el = document.getElementById('modal-backdrop');
  if (el) el.remove();
}

// ── Boot ───────────────────────────────────────────────────────────────────
init();
