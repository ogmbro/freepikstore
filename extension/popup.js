// Cross-browser API abstraction (Chrome / Edge / Firefox)
const browserAPI = typeof browser !== 'undefined' ? browser : chrome;

const DEFAULT_API = 'https://credential-delivery.preview.emergentagent.com';

// State
let state = {
  apiUrl: DEFAULT_API,
  user: null,
  products: [],
  purchases: [],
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

// ---------- Init ----------
document.addEventListener('DOMContentLoaded', async () => {
  const stored = await storageGet(['apiUrl', 'user']);
  state.apiUrl = stored.apiUrl || DEFAULT_API;
  state.user = stored.user || null;
  document.getElementById('api-url').value = state.apiUrl;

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
    toast('Store URL saved. Reloading...', 'success');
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
      <div class="product-card" data-id="${p.id}">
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
        <button id="back-to-shop" class="btn-secondary" style="width:auto;margin-bottom:8px;">← Back</button>
        <h3 style="margin-bottom:8px;">${escapeHtml(folder.name || 'Product')}</h3>
        <div class="list" style="max-height: 380px;">
          ${items.slice(0, 20).map(it => `
            <div class="purchase-card">
              <h4>${escapeHtml((folder.name || '') + ' ' + (it.plan || ''))}</h4>
              <div class="meta">
                ${it.credits ? `⭐ ${Number(it.credits).toLocaleString()} credits · ` : ''}
                ${it.warranty_days || folder.warranty_days || 30}-day warranty
              </div>
              <div class="row">
                <span class="pill pill-ok">৳${Math.round(it.price || 0)}</span>
                <button class="btn-primary" style="width:auto;padding:6px 12px;" data-buy="${it.id}" data-price="${it.price || 0}">Buy Now</button>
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
    state.purchases = data.purchases || [];
    renderPurchases();
  } catch (err) {
    document.getElementById('purchase-list').innerHTML =
      `<div class="empty">Could not load purchases.</div>`;
  }
}

function renderPurchases() {
  const el = document.getElementById('purchase-list');
  if (!state.purchases.length) {
    el.innerHTML = '<div class="empty">No purchases yet.<br>Buy something from the Shop tab!</div>';
    return;
  }
  el.innerHTML = state.purchases.map(p => {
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

    return `
      <div class="purchase-card" data-id="${p.id}">
        <div class="row">
          <h4>${name}</h4>
          ${statusPill}
        </div>
        <div class="meta">Purchased ${date} · ৳${Math.round(p.price || p.amount || 0)} · ${escapeHtml(status)}</div>
        <div class="actions">
          ${hasCredentials ? `<button class="btn-primary" data-action="open" data-id="${p.id}">🚀 Open Account</button>` : ''}
          ${hasCredentials ? `<button class="btn-secondary" data-action="refresh" data-id="${p.id}" title="Re-check account status">🔄</button>` : ''}
          <button class="btn-secondary" data-action="view" data-id="${p.id}">Details</button>
        </div>
      </div>
    `;
  }).join('');

  el.querySelectorAll('button[data-action]').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.id;
      if (btn.dataset.action === 'open') openAccount(id);
      else if (btn.dataset.action === 'refresh') refreshStatus(id, btn);
      else if (btn.dataset.action === 'view') browserAPI.tabs.create({ url: `${state.apiUrl}/store/purchases` });
    });
  });
}

// ---------- Refresh live account status ----------
async function refreshStatus(purchaseId, btn) {
  if (!state.user) return toast('Please log in first', 'error');
  const originalText = btn.textContent;
  btn.disabled = true;
  btn.textContent = '⏳';
  try {
    toast('Checking account...');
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
    if (targetBtn) { targetBtn.disabled = true; targetBtn.textContent = 'Opening...'; }
    toast('Fetching credentials...');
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
      toast('Credentials are not in cookie format. Opening store...');
      browserAPI.tabs.create({ url: `${state.apiUrl}/store/purchases` });
      return;
    }

    // Send to background service worker for injection
    const result = await browserAPI.runtime.sendMessage({ action: 'injectCookies', cookies });
    if (!result || !result.ok) {
      toast(`Injection failed: ${result?.error || result?.errors?.[0] || 'unknown'}`, 'error');
      return;
    }

    toast(`✅ ${result.set}/${cookies.length} cookies injected. Opening site...`, 'success');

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
