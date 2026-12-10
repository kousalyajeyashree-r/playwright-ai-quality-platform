import http from 'node:http';
import { URL } from 'node:url';

const PORT = Number(process.env.PORT || 4173);

const CATALOG = [
  {
    id: 'SKU-101',
    name: 'AeroRun Wireless Earbuds',
    category: 'electronics',
    price: 79.99,
    stock: 18,
    rating: 4.7,
    shippingEtaDays: 1,
  },
  {
    id: 'SKU-102',
    name: 'Nordic Thermal Flask 1L',
    category: 'home',
    price: 34.5,
    stock: 42,
    rating: 4.8,
    shippingEtaDays: 2,
  },
  {
    id: 'SKU-103',
    name: 'ProMech Compact Keyboard',
    category: 'electronics',
    price: 119.0,
    stock: 9,
    rating: 4.9,
    shippingEtaDays: 1,
  },
  {
    id: 'SKU-104',
    name: 'Urban Commuter Laptop Pack',
    category: 'accessories',
    price: 64.0,
    stock: 15,
    rating: 4.6,
    shippingEtaDays: 2,
  },
  {
    id: 'SKU-105',
    name: 'Smart LED Desk Lamp',
    category: 'home',
    price: 45.0,
    stock: 0,
    rating: 4.5,
    shippingEtaDays: 3,
  },
  {
    id: 'SKU-106',
    name: 'USB-C 100W GaN Charger',
    category: 'electronics',
    price: 49.99,
    stock: 27,
    rating: 4.8,
    shippingEtaDays: 1,
  },
];

const PROMOS = {
  SAVE10: { type: 'percent', value: 10 },
  FLAT15: { type: 'flat', value: 15 },
};

/** @type {Map<string, any>} */
const orders = new Map();
let orderSeq = 1000;

function sendJson(res, status, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1_000_000) reject(new Error('Payload too large'));
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function renderHtml() {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>NovaCart — Demo E-Commerce Storefront</title>
  <style>
    :root { --bg:#f6f8fc; --panel:#ffffff; --ink:#0f172a; --muted:#475569; --accent:#0f766e; --line:#cbd5e1; --err:#b91c1c; }
    * { box-sizing:border-box; }
    body { margin:0; font-family:system-ui,-apple-system,sans-serif; background:var(--bg); color:var(--ink); }
    header { background:#0f172a; color:#fff; padding:1rem 1.5rem; display:flex; align-items:center; justify-content:space-between; gap:1rem; }
    header h1 { margin:0; font-size:1.15rem; letter-spacing:-0.02em; }
    main { max-width:1100px; margin:1.5rem auto; padding:0 1.25rem; display:grid; grid-template-columns:1.6fr 1fr; gap:1.5rem; }
    .controls { display:flex; flex-wrap:wrap; gap:0.75rem; margin-bottom:1rem; }
    input, select, button { font:inherit; padding:0.55rem 0.75rem; border-radius:8px; border:1px solid var(--line); }
    button { background:var(--accent); color:#fff; border-color:var(--accent); cursor:pointer; font-weight:600; }
    button.secondary { background:#fff; color:var(--ink); border-color:var(--line); }
    button:disabled { opacity:0.5; cursor:not-allowed; }
    .grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(220px,1fr)); gap:1rem; }
    .card { background:var(--panel); border:1px solid var(--line); border-radius:12px; padding:1rem; display:flex; flex-direction:column; gap:0.5rem; }
    .card h3 { margin:0; font-size:1rem; }
    .meta { color:var(--muted); font-size:0.85rem; display:flex; justify-content:space-between; }
    .price { font-size:1.15rem; font-weight:700; color:var(--accent); }
    .panel { background:var(--panel); border:1px solid var(--line); border-radius:12px; padding:1.25rem; height:fit-content; }
    .cart-item { display:flex; justify-content:space-between; align-items:center; padding:0.5rem 0; border-bottom:1px solid #e2e8f0; font-size:0.92rem; }
    .totals { margin-top:0.75rem; display:grid; gap:0.35rem; font-size:0.95rem; }
    .totals .grand { font-weight:700; font-size:1.1rem; border-top:1px solid var(--line); padding-top:0.5rem; }
    .alert { padding:0.65rem 0.85rem; border-radius:8px; font-size:0.9rem; margin-top:0.75rem; }
    .alert.error { background:#fee2e2; color:var(--err); border:1px solid #fecaca; }
    .alert.success { background:#ccfbf1; color:#115e59; border:1px solid #99f6e4; }
    .field { display:flex; flex-direction:column; gap:0.3rem; margin-top:0.65rem; }
    .field label { font-size:0.85rem; font-weight:600; }
    @media (max-width:820px) { main { grid-template-columns:1fr; } }
  </style>
</head>
<body>
  <header>
    <h1>NovaCart Express</h1>
    <div data-testid="cart-badge">Cart: <strong id="cart-count">0</strong> items</div>
  </header>
  <main>
    <section aria-label="Product catalog">
      <div class="controls">
        <input id="search-input" data-testid="search-input" type="search" placeholder="Search products..." aria-label="Search products" />
        <select id="category-filter" data-testid="category-filter" aria-label="Filter by category">
          <option value="all">All categories</option>
          <option value="electronics">Electronics</option>
          <option value="home">Home</option>
          <option value="accessories">Accessories</option>
        </select>
        <select id="sort-select" data-testid="sort-select" aria-label="Sort products">
          <option value="featured">Sort: Featured</option>
          <option value="price-asc">Price: Low to High</option>
          <option value="price-desc">Price: High to Low</option>
        </select>
      </div>
      <div id="catalog-error" role="alert" class="alert error" hidden></div>
      <div id="product-grid" class="grid" data-testid="product-grid"></div>
    </section>

    <aside class="panel" aria-label="Cart and Checkout">
      <h2 style="margin-top:0">Your Cart</h2>
      <div id="cart-items" data-testid="cart-items">Your cart is empty.</div>

      <div style="display:flex; gap:0.5rem; margin-top:0.9rem;">
        <input id="promo-input" data-testid="promo-input" placeholder="Promo code (SAVE10)" aria-label="Promo code" style="flex:1" />
        <button id="apply-promo" data-testid="apply-promo" type="button" class="secondary">Apply</button>
      </div>
      <div id="promo-feedback" data-testid="promo-feedback" style="font-size:0.85rem; margin-top:0.35rem; color:var(--muted);"></div>

      <div class="totals" data-testid="order-totals">
        <div>Subtotal: <span id="subtotal" data-testid="subtotal">$0.00</span></div>
        <div>Discount: <span id="discount" data-testid="discount">-$0.00</span></div>
        <div>Shipping: <span id="shipping" data-testid="shipping">$0.00</span></div>
        <div class="grand">Total: <span id="grand-total" data-testid="grand-total">$0.00</span></div>
      </div>

      <hr style="margin:1.25rem 0; border:none; border-top:1px solid var(--line);" />
      <h3 style="margin:0 0 0.5rem">Express Checkout</h3>
      <form id="checkout-form" data-testid="checkout-form">
        <div class="field">
          <label for="customer-name">Full Name</label>
          <input id="customer-name" data-testid="customer-name" required placeholder="Jeyashree Saravanan" />
        </div>
        <div class="field">
          <label for="customer-email">Email</label>
          <input id="customer-email" data-testid="customer-email" type="email" required placeholder="name@example.com" />
        </div>
        <div class="field">
          <label for="shipping-city">Delivery City</label>
          <input id="shipping-city" data-testid="shipping-city" required placeholder="Bengaluru" />
        </div>
        <button id="place-order-btn" data-testid="place-order-btn" type="submit" style="width:100%; margin-top:1rem;">Place Order</button>
      </form>
      <div id="checkout-status" data-testid="checkout-status" role="status" hidden></div>
    </aside>
  </main>

  <script>
    const state = { products: [], cart: new Map(), promo: null };
    const els = {
      grid: document.getElementById('product-grid'),
      err: document.getElementById('catalog-error'),
      search: document.getElementById('search-input'),
      category: document.getElementById('category-filter'),
      sort: document.getElementById('sort-select'),
      cartCount: document.getElementById('cart-count'),
      cartItems: document.getElementById('cart-items'),
      promoInput: document.getElementById('promo-input'),
      applyPromo: document.getElementById('apply-promo'),
      promoFeedback: document.getElementById('promo-feedback'),
      subtotal: document.getElementById('subtotal'),
      discount: document.getElementById('discount'),
      shipping: document.getElementById('shipping'),
      total: document.getElementById('grand-total'),
      form: document.getElementById('checkout-form'),
      status: document.getElementById('checkout-status'),
    };

    async function loadProducts() {
      const params = new URLSearchParams();
      if (els.search.value.trim()) params.set('q', els.search.value.trim());
      if (els.category.value !== 'all') params.set('category', els.category.value);
      if (els.sort.value !== 'featured') params.set('sort', els.sort.value);

      els.err.hidden = true;
      try {
        const res = await fetch('/api/products?' + params.toString());
        if (!res.ok) throw new Error('Catalog service unavailable (' + res.status + ')');
        const data = await res.json();
        state.products = data.items || [];
        renderProducts();
      } catch (e) {
        els.err.textContent = e.message || 'Unable to load products.';
        els.err.hidden = false;
        els.grid.innerHTML = '';
      }
    }

    function renderProducts() {
      if (!state.products.length) {
        els.grid.innerHTML = '<p data-testid="empty-catalog">No matching products found.</p>';
        return;
      }
      els.grid.innerHTML = state.products.map((p) => \`
        <article class="card" data-testid="product-card" data-sku="\${p.id}">
          <div class="meta"><span>\${p.category}</span><span>★ \${p.rating}</span></div>
          <h3>\${p.name}</h3>
          <div class="price">$\${p.price.toFixed(2)}</div>
          <div class="meta"><span>\${p.stock > 0 ? p.stock + ' in stock' : 'Out of stock'}</span><span>ETA: \${p.shippingEtaDays}d</span></div>
          <button type="button" data-testid="add-\${p.id}" \${p.stock === 0 ? 'disabled' : ''} onclick="addToCart('\${p.id}')">
            \${p.stock === 0 ? 'Out of Stock' : 'Add to Cart'}
          </button>
        </article>
      \`).join('');
    }

    window.addToCart = function(sku) {
      const product = state.products.find((p) => p.id === sku);
      if (!product || product.stock === 0) return;
      const existing = state.cart.get(sku) || { product, qty: 0 };
      if (existing.qty < product.stock) existing.qty += 1;
      state.cart.set(sku, existing);
      renderCart();
    };

    window.removeFromCart = function(sku) {
      state.cart.delete(sku);
      renderCart();
    };

    function computeTotals() {
      let subtotal = 0;
      let count = 0;
      for (const { product, qty } of state.cart.values()) {
        subtotal += product.price * qty;
        count += qty;
      }
      let discount = 0;
      if (state.promo === 'SAVE10') discount = subtotal * 0.1;
      if (state.promo === 'FLAT15' && subtotal >= 50) discount = 15;
      const shipping = subtotal === 0 || subtotal >= 75 ? 0 : 7.99;
      const total = Math.max(0, subtotal - discount + shipping);
      return { subtotal, discount, shipping, total, count };
    }

    function renderCart() {
      const { subtotal, discount, shipping, total, count } = computeTotals();
      els.cartCount.textContent = String(count);
      if (count === 0) {
        els.cartItems.textContent = 'Your cart is empty.';
      } else {
        els.cartItems.innerHTML = Array.from(state.cart.values()).map(({ product, qty }) => \`
          <div class="cart-item" data-testid="cart-row-\${product.id}">
            <span>\${product.name} × \${qty}</span>
            <span>
              $\${(product.price * qty).toFixed(2)}
              <button type="button" class="secondary" style="padding:0.2rem 0.45rem;margin-left:0.4rem" data-testid="remove-\${product.id}" onclick="removeFromCart('\${product.id}')">×</button>
            </span>
          </div>
        \`).join('');
      }
      els.subtotal.textContent = '$' + subtotal.toFixed(2);
      els.discount.textContent = '-$' + discount.toFixed(2);
      els.shipping.textContent = '$' + shipping.toFixed(2);
      els.total.textContent = '$' + total.toFixed(2);
    }

    els.applyPromo.addEventListener('click', () => {
      const code = els.promoInput.value.trim().toUpperCase();
      if (code === 'SAVE10' || code === 'FLAT15') {
        state.promo = code;
        els.promoFeedback.textContent = 'Promo ' + code + ' applied.';
      } else {
        state.promo = null;
        els.promoFeedback.textContent = 'Invalid promo code.';
      }
      renderCart();
    });

    els.form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      els.status.hidden = true;
      if (state.cart.size === 0) {
        els.status.className = 'alert error';
        els.status.textContent = 'Add at least one item before placing an order.';
        els.status.hidden = false;
        return;
      }
      const payload = {
        customer: {
          name: document.getElementById('customer-name').value.trim(),
          email: document.getElementById('customer-email').value.trim(),
          city: document.getElementById('shipping-city').value.trim(),
        },
        promoCode: state.promo,
        items: Array.from(state.cart.values()).map(({ product, qty }) => ({ sku: product.id, qty })),
      };
      try {
        const res = await fetch('/api/orders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-api-token': 'novacart-demo-token' },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Checkout failed');
        state.cart.clear();
        state.promo = null;
        renderCart();
        els.status.className = 'alert success';
        els.status.textContent = 'Order confirmed: ' + data.orderId + ' (Total: $' + data.total.toFixed(2) + ')';
        els.status.hidden = false;
      } catch (e) {
        els.status.className = 'alert error';
        els.status.textContent = e.message || 'Unable to place order.';
        els.status.hidden = false;
      }
    });

    els.search.addEventListener('input', loadProducts);
    els.category.addEventListener('change', loadProducts);
    els.sort.addEventListener('change', loadProducts);
    loadProducts();
  </script>
</body>
</html>`;
}

const server = http.createServer(async (req, res) => {
  const reqUrl = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);
  const fault = req.headers['x-mock-fault'];

  if (fault === '500') {
    return sendJson(res, 500, { error: 'Injected upstream service failure', code: 'UPSTREAM_500' });
  }
  if (fault === 'timeout') {
    await new Promise((r) => setTimeout(r, 2500));
  }

  if (req.method === 'GET' && reqUrl.pathname === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end(renderHtml());
  }

  if (req.method === 'GET' && reqUrl.pathname === '/api/health') {
    return sendJson(res, 200, { status: 'ok', service: 'novacart-api', timestamp: new Date().toISOString() });
  }

  if (req.method === 'GET' && reqUrl.pathname === '/api/products') {
    const q = (reqUrl.searchParams.get('q') || '').toLowerCase();
    const category = reqUrl.searchParams.get('category') || 'all';
    const sort = reqUrl.searchParams.get('sort') || 'featured';
    const page = Math.max(1, Number(reqUrl.searchParams.get('page') || 1));
    const limit = Math.min(50, Math.max(1, Number(reqUrl.searchParams.get('limit') || 20)));

    let items = CATALOG.filter((item) => {
      const matchesQ = !q || item.name.toLowerCase().includes(q) || item.id.toLowerCase().includes(q);
      const matchesCat = category === 'all' || item.category === category;
      return matchesQ && matchesCat;
    });

    if (sort === 'price-asc') items = [...items].sort((a, b) => a.price - b.price);
    if (sort === 'price-desc') items = [...items].sort((a, b) => b.price - a.price);

    const start = (page - 1) * limit;
    const paged = items.slice(start, start + limit);

    if (fault === 'schema-drift') {
      return sendJson(res, 200, { products_v2: paged, count: items.length });
    }

    return sendJson(res, 200, {
      items: paged,
      pagination: { page, limit, total: items.length },
    });
  }

  if (req.method === 'POST' && reqUrl.pathname === '/api/orders') {
    if (req.headers['x-api-token'] !== 'novacart-demo-token') {
      return sendJson(res, 401, { error: 'Missing or invalid API token', code: 'UNAUTHORIZED' });
    }
    try {
      const body = await readJsonBody(req);
      if (!body.customer?.name || !body.customer?.email || !Array.isArray(body.items) || body.items.length === 0) {
        return sendJson(res, 400, { error: 'Invalid order payload', code: 'VALIDATION_ERROR' });
      }
      let subtotal = 0;
      const resolvedItems = [];
      for (const line of body.items) {
        const product = CATALOG.find((p) => p.id === line.sku);
        if (!product) {
          return sendJson(res, 404, { error: `Unknown SKU: ${line.sku}`, code: 'SKU_NOT_FOUND' });
        }
        if (line.qty <= 0 || line.qty > product.stock) {
          return sendJson(res, 409, { error: `Insufficient stock for ${line.sku}`, code: 'OUT_OF_STOCK' });
        }
        subtotal += product.price * line.qty;
        resolvedItems.push({ sku: product.id, name: product.name, unitPrice: product.price, qty: line.qty });
      }

      let discount = 0;
      const promo = typeof body.promoCode === 'string' ? PROMOS[body.promoCode.toUpperCase()] : null;
      if (promo) {
        if (promo.type === 'percent') discount = Number(((subtotal * promo.value) / 100).toFixed(2));
        if (promo.type === 'flat' && subtotal >= 50) discount = promo.value;
      }
      const shipping = subtotal >= 75 ? 0 : 7.99;
      const total = Number(Math.max(0, subtotal - discount + shipping).toFixed(2));
      const orderId = `ORD-${++orderSeq}`;
      const record = {
        orderId,
        status: 'CONFIRMED',
        customer: body.customer,
        items: resolvedItems,
        subtotal: Number(subtotal.toFixed(2)),
        discount,
        shipping,
        total,
        createdAt: new Date().toISOString(),
      };
      orders.set(orderId, record);
      return sendJson(res, 201, record);
    } catch (err) {
      return sendJson(res, 400, { error: err.message || 'Bad Request', code: 'BAD_JSON' });
    }
  }

  if (req.method === 'GET' && reqUrl.pathname.startsWith('/api/orders/')) {
    const orderId = reqUrl.pathname.replace('/api/orders/', '');
    const record = orders.get(orderId);
    if (!record) return sendJson(res, 404, { error: 'Order not found', code: 'NOT_FOUND' });
    return sendJson(res, 200, record);
  }

  return sendJson(res, 404, { error: 'Route not found' });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`NovaCart demo storefront & API running at http://127.0.0.1:${PORT}`);
});
