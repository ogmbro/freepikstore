// Cross-browser API abstraction (Chrome / Edge / Firefox)
const browserAPI = typeof browser !== 'undefined' ? browser : chrome;

const DEFAULT_API = 'https://credential-delivery.preview.emergentagent.com';
const TRASH_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

// State
let state = {
  apiUrl: DEFAULT_API,
  user: null,
  products: [],
  purchases: [],
  trashed: {},          // { [purchaseId]: trashedAtMs }
  purchaseView: 'active', // 'active' | 'trash'
};

// ---------- Storage helpers ----------
function storageGet(keys) {
  return new Promise(resolve => browserAPI.storage.local.get(keys, resolve));
}
function storageSet(obj) {
  return new Promise(resolve => browserAPI.storage.local.set(obj, resolve));
}
function storageRemove(keys) {
  return new Promise(resolve => browserAPI.storage.local.remove(keys, resolve));
}

// ---------- Toast ----------
function toast(message, type = 'info') {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.className = `toast ${type}`;
  setTimeout(() => el.classList.add('hidden'), 3000);
}

// ---------- Trash helpers (local, per-device) ----------
async function loadTrash() {
  const stored = await storageGet(['trashedPurchases']);
  const raw = stored.trashedPurchases || {};
  const now = Date.now();
  const cleaned = {};
  // Auto-purge anything older than 7 days
  Object.keys(raw).forEach(id => {
    const ts = Number(raw[id]) || 0;
    if (ts && (now - ts) < TRASH_TTL_MS) cleaned[id] = ts;
  });
  // Persist cleaned map back if we removed anything
  if (Object.keys(cleaned).length !== Object.keys(raw).length) {
    await storageSet({ trashedPurchases: cleaned });
  }
  state.trashed = cleaned;
  return cleaned;
}
async function trashPurchase(id) {
  state.trashed[id] = Date.now();
  await storageSet({ trashedPurchases: state.trashed });
}
async function restorePurchase(id) {
  delete state.trashed[id];
  await storageSet({ trashedPurchases: state.trashed });
}
async function permanentlyDelete(id) {
  delete state.trashed[id];
  await storageSet({ trashedPurchases: state.trashed });
  // Also hide from any future list even if it re-arrives from API — we mark a "hiddenForever" set
  const stored = await storageGet(['hiddenPurchases']);
  const hidden = stored.hiddenPurchases || {};
  hidden[id] = Date.now();
  await storageSet({ hiddenPurchases: hidden });
  state.hidden = hidden;
}
async function loadHidden() {
  const stored = await storageGet(['hiddenPurchases']);
  state.hidden = stored.hiddenPurchases || {};
  return state.hidden;
}
function daysRemaining(trashedAtMs) {
  const remaining = TRASH_TTL_MS - (Date.now() - trashedAtMs);
  if (remaining <= 0) return 'expiring';
  const days = Math.ceil(remaining / (24 * 60 * 60 * 1000));
  return days === 1 ? '1 day' : `${days} days`;
}

// ---------- Init ----------
document.addEventListener('DOMContentLoaded', async () => {
  const stored = await storageGet(['apiUrl', 'user']);
  state.apiUrl = stored.apiUrl || DEFAULT_API;
  state.user = stored.user || null;
  document.getElementById('api-url').value = state.apiUrl;

  await loadTrash();
  await loadHidden();

  setupTabs();
  setupHandlers();
  renderAccountView();
  await loadProducts();
  if (state.user) await loadPurchases();
});

// ---------- Tab switching ----------
function setupTabs() {
  document.querySelectorAll('.tab').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
      if (btn.dataset.tab === 'purchases' && state.user) loadPurchases();
    });
  });

  // Purchases sub-tabs (Active / Trash)
  document.querySelectorAll('.ptab').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.ptab').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.purchaseView = btn.dataset.ptab;
      document.getElementById('trash-hint').classList.toggle('hidden', state.purchaseView !== 'trash');
      renderPurchases();
    });
  });
}

// ---------- Event handlers ----------
function setupHandlers() {
  document.getElementById('search').addEventListener('input', renderProducts);
  document.getElementById('login-btn').addEventListener('click', handleLogin);
  document.getElementById('logout-btn').addEventListener('click', handleLogout);
  document.getElementById('show-login-btn').addEventListener('click', () => {
    document.querySelector('[data-tab="account"]').click();
  });
  document.getElementById('open-store-btn').addEventListener('click', () => {
    browserAPI.tabs.create({ url: state.apiUrl });
  });
  document.getElementById('save-url-btn').addEventListener('click', async () => {
    let url = document.getElementById('api-url').value.trim().replace(/\/+$/, '');
    if (!url) url = DEFAULT_API;
    state.apiUrl = url;
    await storageSet({ apiUrl: url });
    toast('Store URL saved. Reloading…', 'success');
    setTimeout(() => location.reload(), 500);
  });
}

// ---------- API ----------
async function api(path, options = {}) {
  const url = `${state.apiUrl}${path}`;
  let res;
  try {
    res = await fetch(url, {
      ...options,
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    });
  } catch (netErr) {
    throw new Error(`Network error contacting ${state.apiUrl} — check Store URL in Account tab.`);
  }
  if (!res.ok) {
    let detail = '';
    try { detail = ((await res.json()).detail || '').toString().slice(0, 120); } catch (_e) { /* ignore parse err */ }
    throw new Error(`HTTP ${res.status}${detail ? ' — ' + detail : ''}`);
  }
  return res.json();
}

// ---------- Products ----------
async function loadProducts() {
  try {
    const data = await api('/api/store/products');
    state.products = data.products || [];
    renderProducts();
  } catch (err) {
    document.getElementById('product-list').innerHTML =
      `<div class="empty">Could not load products.<br>Check Store URL in Account tab.</div>`;
  }
}

function renderProducts() {
  const query = document.getElementById('search').value.toLowerCase();
  const list = state.products.filter(p =>
    !query || (p.name || '').toLowerCase().includes(query) || (p.category || '').toLowerCase().includes(query)
  );
  const el = document.getElementById('product-list');
  if (!list.length) {
    el.innerHTML = '<div class="empty">No products found.</div>';
    return;
  }
  el.innerHTML = list.map(p => {
    const img = p.image_url || p.image || '';
    const src = img ? (/^https?:/i.test(img) ? img : `${state.apiUrl}${img.startsWith('/') ? '' : '/'}${img}`) : '';
    const price = p.min_price || p.price || p.base_price || 0;
    const inStock = p.stock_count === undefined || p.stock_count > 0;
    return `
      <div class="product-card" data-id="${p.id}" data-testid="product-card-${p.id}">
        <div class="img">${src ? `<img src="${src}" alt="">` : '📦'}</div>
        <div class="body">
          <div class="name">${escapeHtml(p.name || 'Product')}</div>
          <div class="price">৳${Math.round(price)}</div>
          ${inStock ? `<div class="stock">In stock</div>` : `<div class="oos">Sold out</div>`}
        </div>
      </div>
    `;
  }).join('');

  el.querySelectorAll('.product-card').forEach(card => {
    card.addEventListener('click', () => {
      openProductBuyView(card.dataset.id);
    });
  });
}

// ---------- Buy-inside-extension flow ----------
async function openProductBuyView(productId) {
  if (!state.user) {
    toast('Please log in first', 'error');
    document.querySelector('[data-tab="account"]').click();
    return;
  }
  const el = document.getElementById('product-list');
  el.innerHTML = '<div class="empty">Loading product…</div>';
  try {
    const data = await api(`/api/store/product-folders/${productId}`);
    const folder = data.folder || {};
    const items = (data.items || []).filter(it => !it.sold);
    if (!items.length) {
      el.innerHTML = `
        <div class="empty">
          <p><strong>${escapeHtml(folder.name || 'Product')}</strong> is out of stock.</p>
          <button id="back-to-shop" class="btn-secondary" style="width:auto;margin-top:8px;">← Back</button>
        </div>`;
      document.getElementById('back-to-shop').onclick = renderProducts;
      return;
    }

    // Sort by cheapest first
    items.sort((a, b) => (a.price || 0) - (b.price || 0));

    el.innerHTML = `
      <div style="grid-column: 1 / -1;">
        <button id="back-to-shop" class="btn-secondary small" style="margin-bottom:10px;">← Back</button>
        <h3 style="margin-bottom:10px;">${escapeHtml(folder.name || 'Product')}</h3>
        <div class="list" style="max-height: 400px;">
          ${items.slice(0, 20).map(it => `
            <div class="purchase-card">
              <h4>${escapeHtml((folder.name || '') + ' ' + (it.plan || ''))}</h4>
              <div class="meta">
                ${it.credits ? `⭐ ${Number(it.credits).toLocaleString()} credits · ` : ''}
                ${it.warranty_days || folder.warranty_days || 30}-day warranty
              </div>
              <div class="row">
                <span class="pill pill-ok">৳${Math.round(it.price || 0)}</span>
                <button class="btn-primary" style="width:auto;padding:7px 14px;margin:0;" data-buy="${it.id}" data-price="${it.price || 0}">Buy Now</button>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
    document.getElementById('back-to-shop').onclick = renderProducts;
    el.querySelectorAll('button[data-buy]').forEach(btn => {
      btn.addEventListener('click', () => buyItem(productId, btn.dataset.buy, parseFloat(btn.dataset.price)));
    });
  } catch (err) {
    el.innerHTML = `<div class="empty">Failed to load: ${escapeHtml(err.message)}</div>`;
  }
}

async function buyItem(productId, itemId, price) {
  if (!state.user) return toast('Please log in first', 'error');
  const balance = Number(state.user.balance || 0);
  if (balance < price) {
    toast(`Insufficient balance (৳${Math.round(balance)}) for ৳${Math.round(price)} purchase.`, 'error');
    return;
  }
  if (!confirm(`Buy this item for ৳${Math.round(price)}?\n\nBalance after: ৳${Math.round(balance - price)}`)) return;
  try {
    toast('Processing purchase…');
    const data = await api('/api/store/checkout', {
      method: 'POST',
      body: JSON.stringify({
        user_id: state.user.id,
        items: [{ product_id: itemId, price }],
        total: price,
        payment_method: 'balance',
        folder_id: productId,
      }),
    });
    if (data.success) {
      state.user.balance = (data.new_balance ?? balance - price);
      await storageSet({ user: state.user });
      renderAccountView();
      toast(`✅ Purchased! Balance: ৳${Math.round(state.user.balance)}`, 'success');
      await loadPurchases();
      document.querySelector('[data-tab="purchases"]').click();
    } else {
      toast(`Purchase failed: ${data.detail || data.error || 'unknown'}`, 'error');
    }
  } catch (err) {
    toast('Purchase failed: ' + err.message, 'error');
  }
}

// ---------- Auth ----------
async function handleLogin() {
  const email = document.getElementById('login-email').value.trim();
  const password = document.getElementById('login-password').value;
  if (!email || !password) return toast('Enter email + password', 'error');

  try {
    const data = await api('/api/store/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    if (!data.user) throw new Error(data.detail || 'Login failed');
    state.user = data.user;
    await storageSet({ user: data.user });
    toast('Logged in!', 'success');
    renderAccountView();
    await loadPurchases();
    document.querySelector('[data-tab="purchases"]').click();
  } catch (err) {
    toast('Login failed: ' + err.message, 'error');
  }
}

async function handleLogout() {
  state.user = null;
  state.purchases = [];
  await storageRemove(['user']);
  renderAccountView();
  toast('Logged out', 'success');
}

function renderAccountView() {
  const loggedIn = !!state.user;
  document.getElementById('logged-in-view').classList.toggle('hidden', !loggedIn);
  document.getElementById('logged-out-view').classList.toggle('hidden', loggedIn);
  document.getElementById('not-logged-in').classList.toggle('hidden', loggedIn);
  document.getElementById('purchases-header').classList.toggle('hidden', !loggedIn);

  if (loggedIn) {
    document.getElementById('user-email').textContent = state.user.email || 'Unknown';
    document.getElementById('user-balance').textContent = `৳${Math.round(state.user.balance || 0)}`;
    document.getElementById('user-avatar').textContent = (state.user.email || 'U').charAt(0).toUpperCase();
  }
}

// ---------- Purchases ----------
async function loadPurchases() {
  if (!state.user) return;
  try {
    const data = await api(`/api/store/user/${state.user.id}/purchases`);
    // Exclude items the user permanently deleted on this device
    const hidden = state.hidden || {};
    state.purchases = (data.purchases || []).filter(p => !hidden[p.id]);
    renderPurchases();
  } catch (err) {
    document.getElementById('purchase-list').innerHTML =
      `<div class="empty">Could not load purchases.</div>`;
  }
}

function renderPurchases() {
  const el = document.getElementById('purchase-list');

  // Split into active vs trashed based on local trashed map
  const active = state.purchases.filter(p => !state.trashed[p.id]);
  const trashed = state.purchases
    .filter(p => state.trashed[p.id])
    .map(p => ({ ...p, __trashedAt: state.trashed[p.id] }))
    .sort((a, b) => b.__trashedAt - a.__trashedAt);

  // Update counts + badge
  document.getElementById('active-count').textContent = active.length;
  document.getElementById('trash-count').textContent = trashed.length;
  const badge = document.getElementById('purchases-badge');
  if (active.length > 0) {
    badge.textContent = active.length;
    badge.classList.remove('hidden');
  } else {
    badge.classList.add('hidden');
  }

  const view = state.purchaseView === 'trash' ? trashed : active;

  if (!view.length) {
    if (state.purchaseView === 'trash') {
      el.innerHTML = '<div class="empty">Trash is empty.<br>Items you delete will appear here for 7 days.</div>';
    } else {
      el.innerHTML = '<div class="empty">No active purchases.<br>Buy something from the Shop tab!</div>';
    }
    return;
  }

  el.innerHTML = view.map(p => {
    const isTrashed = state.purchaseView === 'trash';
    const name = escapeHtml(p.display_name || p.product_name || 'Purchase');
    const date = p.purchased_at ? new Date(p.purchased_at).toLocaleDateString() : '';
    const hasCredentials = !!(p.has_credentials || p.credentials || p.cookie);
    const status = (p.status || 'delivered').toString();

    // Live status pill from last cookie check
    let statusPill = '';
    if (p.last_check_valid === true) {
      statusPill = '<span class="pill pill-ok">✓ Active</span>';
    } else if (p.last_check_valid === false) {
      statusPill = `<span class="pill pill-bad">✗ Invalid${p.last_check_status ? ' · ' + escapeHtml(p.last_check_status) : ''}</span>`;
    } else {
      statusPill = '<span class="pill pill-unknown">? Not checked</span>';
    }

    // Trash icon SVG
    const trashSvg = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-2 14a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2"/></svg>`;
    const restoreSvg = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9"/><polyline points="3 4 3 10 9 10"/></svg>`;

    const activeActions = `
      ${hasCredentials ? `<button class="btn-primary" data-action="open" data-id="${p.id}" data-testid="open-account-${p.id}">🚀 Open Account</button>` : ''}
      ${hasCredentials ? `<button class="btn-secondary" data-action="refresh" data-id="${p.id}" title="Re-check account status" data-testid="refresh-status-${p.id}">🔄</button>` : ''}
      <button class="btn-icon" data-action="trash" data-id="${p.id}" title="Move to trash" data-testid="trash-purchase-${p.id}">${trashSvg}</button>
    `;

    const trashedActions = `
      <button class="btn-icon restore" data-action="restore" data-id="${p.id}" title="Restore" data-testid="restore-purchase-${p.id}">${restoreSvg} Restore</button>
      <button class="btn-icon" data-action="delete-now" data-id="${p.id}" title="Delete forever" data-testid="delete-forever-${p.id}">${trashSvg} Delete forever</button>
    `;

    const expiryLine = isTrashed
      ? `<div class="expiry">🗑 Deletes in ${daysRemaining(p.__trashedAt)}</div>`
      : '';

    return `
      <div class="purchase-card ${isTrashed ? 'trashed' : ''}" data-id="${p.id}" data-testid="purchase-card-${p.id}">
        <div class="row head">
          <div class="title-block">
            <h4>${name}</h4>
            <div class="meta">Purchased ${date} · ৳${Math.round(p.price || p.amount || 0)} · ${escapeHtml(status)}</div>
          </div>
          ${statusPill}
        </div>
        ${expiryLine}
        <div class="actions">
          ${isTrashed ? trashedActions : activeActions}
        </div>
      </div>
    `;
  }).join('');

  el.querySelectorAll('button[data-action]').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.id;
      const action = btn.dataset.action;
      if (action === 'open') openAccount(id);
      else if (action === 'refresh') refreshStatus(id, btn);
      else if (action === 'trash') handleTrash(id);
      else if (action === 'restore') handleRestore(id);
      else if (action === 'delete-now') handleDeleteForever(id);
    });
  });
}

// ---------- Trash actions ----------
async function handleTrash(id) {
  await trashPurchase(id);
  toast('Moved to trash. Kept for 7 days.', 'success');
  renderPurchases();
}
async function handleRestore(id) {
  await restorePurchase(id);
  toast('Restored to active.', 'success');
  renderPurchases();
}
async function handleDeleteForever(id) {
  if (!confirm('Delete this purchase forever?\n\nIt will disappear from this extension permanently. Your store account is not affected.')) return;
  await permanentlyDelete(id);
  // Also remove from in-memory list so it disappears immediately
  state.purchases = state.purchases.filter(p => p.id !== id);
  toast('Deleted forever.', 'success');
  renderPurchases();
}

// ---------- Refresh live account status ----------
async function refreshStatus(purchaseId, btn) {
  if (!state.user) return toast('Please log in first', 'error');
  const originalText = btn.textContent;
  btn.disabled = true;
  btn.textContent = '⏳';
  try {
    toast('Checking account…');
    const data = await api(`/api/store/user/${state.user.id}/purchases/${purchaseId}/validate`, {
      method: 'POST',
    });
    // Update local purchase and re-render
    const p = state.purchases.find(x => x.id === purchaseId);
    if (p) {
      p.last_check_valid = data.valid;
      p.last_check_status = data.status;
      p.last_check_credits = data.credits;
    }
    renderPurchases();
    if (data.valid) toast(`✅ Account active · ${data.plan || ''} · ${data.credits || 0} credits`, 'success');
    else toast(`✗ ${data.error || 'Account invalid'}`, 'error');
  } catch (err) {
    toast('Check failed: ' + err.message, 'error');
    btn.disabled = false;
    btn.textContent = originalText;
  }
}

// ---------- Open Account: inject cookies + open target site ----------
async function openAccount(purchaseId) {
  if (!state.user) return toast('Please log in first', 'error');
  const targetBtn = document.querySelector(`button[data-action="open"][data-id="${purchaseId}"]`);
  const originalText = targetBtn ? targetBtn.textContent : '';
  try {
    if (targetBtn) { targetBtn.disabled = true; targetBtn.textContent = 'Opening…'; }
    toast('Fetching credentials…');
    const data = await api(`/api/store/user/${state.user.id}/purchases/${purchaseId}`);

    // API returns cookie_content at TOP level, purchase details nested
    const cookieText = data.cookie_content || data.credentials
      || (data.purchase && (data.purchase.credentials || data.purchase.cookie))
      || '';

    if (!cookieText || !cookieText.trim()) {
      toast('No cookies found for this purchase.', 'error');
      return;
    }

    const cookies = parseNetscapeCookies(cookieText);
    if (!cookies.length) {
      // Non-Netscape credentials — maybe email/password. Just open the store's purchase page.
      toast('Credentials are not in cookie format. Opening store…');
      browserAPI.tabs.create({ url: `${state.apiUrl}/store/purchases` });
      return;
    }

    // Send to background service worker for injection
    const result = await browserAPI.runtime.sendMessage({ action: 'injectCookies', cookies });
    if (!result || !result.ok) {
      toast(`Injection failed: ${result?.error || result?.errors?.[0] || 'unknown'}`, 'error');
      return;
    }

    toast(`✅ ${result.set}/${cookies.length} cookies injected. Opening site…`, 'success');

    // Pick the "main" domain: prefer magnific.com for freepik, otherwise the most-common domain
    const domainCounts = {};
    cookies.forEach(c => {
      const d = c.domain.replace(/^\./, '');
      domainCounts[d] = (domainCounts[d] || 0) + 1;
    });
    let targetDomain = Object.keys(domainCounts).sort((a, b) => domainCounts[b] - domainCounts[a])[0];
    if (Object.keys(domainCounts).some(d => d.includes('magnific.com'))) {
      targetDomain = 'www.magnific.com';
    } else if (Object.keys(domainCounts).some(d => d.includes('freepik.com'))) {
      targetDomain = 'www.freepik.com';
    }
    setTimeout(() => browserAPI.tabs.create({ url: `https://${targetDomain}` }), 400);
  } catch (err) {
    toast('Failed: ' + err.message, 'error');
  } finally {
    if (targetBtn) { targetBtn.disabled = false; targetBtn.textContent = originalText; }
  }
}

// ---------- Netscape cookie parser ----------
function parseNetscapeCookies(text) {
  const out = [];
  const lines = text.split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const parts = trimmed.split('\t');
    if (parts.length < 7) continue;
    const [domain, includeSub, path, secure, expires, name, value] = parts;
    out.push({
      domain: domain.trim(),
      path: path.trim() || '/',
      secure: secure.trim().toUpperCase() === 'TRUE',
      expirationDate: expires && expires !== '0' ? parseInt(expires, 10) : undefined,
      name: name.trim(),
      value: value.trim(),
    });
  }
  return out;
}

function escapeHtml(str) {
  return String(str || '').replace(/[&<>"']/g, s => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[s]);
}
