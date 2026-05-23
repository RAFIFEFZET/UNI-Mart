// ═══════════════════════════════════════════════════════
//  produk.js — render, filter, sort, paginate
//  Requires: config.js (JSONBin credentials)
// ═══════════════════════════════════════════════════════

// ─── JSONBin helpers ─────────────────────────────────────
const JSONBIN_BASE = 'https://api.jsonbin.io/v3/b';

async function fetchProducts() {
  const res = await fetch(`${JSONBIN_BASE}/${JSONBIN_BIN_ID}/latest`, {
    headers: { 'X-Master-Key': JSONBIN_API_KEY }
  });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const json = await res.json();
  return json.record; // JSONBin wraps data in { record: [...] }
}

const PER_PAGE = 8;

let allProducts    = [];
let filteredProducts = [];
let currentPage    = 1;
let activeCategory = 'semua';
let sortBy         = '';
let priceMin       = 0;
let priceMax       = Infinity;
let searchQuery    = '';

// Cart & wishlist — persisted in localStorage
let cartItems     = JSON.parse(localStorage.getItem('unimart-cart')     || '[]');
let wishlistItems = JSON.parse(localStorage.getItem('unimart-wishlist') || '[]');

// ─── ICON URLS (reuse same Figma assets as original) ────
const ICON_WISHLIST = 'https://www.figma.com/api/mcp/asset/e7a62886-acc7-4e7a-984e-3b9958417515';
const ICON_ADD      = 'https://www.figma.com/api/mcp/asset/6dc85bdd-1485-4391-b5d6-439b5dc85fe8';

// ─── INIT ────────────────────────────────────────────────
async function init() {
  try {
    allProducts = await fetchProducts();
  } catch (err) {
    document.getElementById('product-cards-container').innerHTML =
      `<p style="grid-column:1/-1;padding:40px 0;text-align:center;color:#c00;">
         Gagal memuat produk. Periksa koneksi atau konfigurasi <strong>config.js</strong>.
       </p>`;
    return;
  }

  applyFilters();
  updateCategoryCounts();

  // Baca query dari URL (misal dari search di home)
  const qParam = new URLSearchParams(window.location.search).get('q');
  if (qParam) {
    searchQuery = qParam.trim();
    const input = document.getElementById('searchInput');
    if (input) input.value = searchQuery;
    applyFilters();
  }

  updateBadges();
  bindEvents();
  loadDrawers();
}

// ─── EVENT LISTENERS ─────────────────────────────────────
function bindEvents() {
  // Kategori sidebar
  document.querySelectorAll('.cat-list-item').forEach(item => {
    item.addEventListener('click', e => {
      e.preventDefault();
      document.querySelectorAll('.cat-list-item').forEach(i => i.classList.remove('active'));
      item.classList.add('active');
      activeCategory = item.dataset.kategori;
      applyFilters();
    });
  });

  // Sort dropdown
  document.getElementById('sortSelect').addEventListener('change', e => {
    sortBy = e.target.value;
    applyFilters();
  });

  // Rentang harga — tombol Terapkan
  document.querySelector('.price-apply-btn').addEventListener('click', () => {
    const minRaw = document.getElementById('priceMin').value.replace(/\D/g, '');
    const maxRaw = document.getElementById('priceMax').value.replace(/\D/g, '');
    priceMin = minRaw ? parseInt(minRaw, 10) : 0;
    priceMax = maxRaw ? parseInt(maxRaw, 10) : Infinity;
    applyFilters();
  });

  // Format rupiah + Enter pada input harga
  [document.getElementById('priceMin'), document.getElementById('priceMax')].forEach(input => {
    input.addEventListener('input', e => {
      const digits = e.target.value.replace(/\D/g, '');
      e.target.value = digits ? parseInt(digits, 10).toLocaleString('id-ID') : '';
    });
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') document.querySelector('.price-apply-btn').click();
    });
  });

  // Reset harga
  document.getElementById('priceReset').addEventListener('click', e => {
    e.preventDefault();
    document.getElementById('priceMin').value = '0';
    document.getElementById('priceMax').value = '';
    priceMin = 0;
    priceMax = Infinity;
    applyFilters();
  });

  // Product cards — wishlist & cart (event delegation)
  document.getElementById('product-cards-container').addEventListener('click', e => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const id      = parseInt(btn.dataset.id, 10);
    const product = allProducts.find(p => p.id === id);
    if (!product) return;
    if (btn.dataset.action === 'wishlist') toggleWishlist(product);
    if (btn.dataset.action === 'cart')     addToCart(product);
  });

  // Search — real-time saat mengetik
  const searchInput = document.getElementById('searchInput');
  if (searchInput) {
    searchInput.addEventListener('input', e => {
      searchQuery = e.target.value.trim();
      applyFilters();
    });
    searchInput.closest('form').addEventListener('submit', e => {
      e.preventDefault();
      searchQuery = searchInput.value.trim();
      applyFilters();
      // Scroll ke produk grid
      const grid = document.querySelector('.produk-section');
      if (grid) window.scrollTo({ top: grid.offsetTop - 88, behavior: 'smooth' });
    });
  }
}

// ─── FILTER + SORT ───────────────────────────────────────
function applyFilters() {
  filteredProducts = allProducts.filter(p => {
    const matchCat    = activeCategory === 'semua' || p.kategori === activeCategory;
    const matchPrice  = p.harga >= priceMin && p.harga <= priceMax;
    const matchSearch = !searchQuery || p.nama.toLowerCase().includes(searchQuery.toLowerCase());
    return matchCat && matchPrice && matchSearch;
  });

  switch (sortBy) {
    case 'harga-rendah': filteredProducts.sort((a, b) => a.harga - b.harga); break;
    case 'harga-tinggi': filteredProducts.sort((a, b) => b.harga - a.harga); break;
    default: /* terbaru: urutan JSON */ break;
  }

  currentPage = 1;
  renderCards();
  renderPagination();
  updateSubtitle();
}

// ─── RENDER CARDS ────────────────────────────────────────
function renderCards() {
  const container = document.getElementById('product-cards-container');
  const start     = (currentPage - 1) * PER_PAGE;
  const pageItems = filteredProducts.slice(start, start + PER_PAGE);

  if (pageItems.length === 0) {
    container.innerHTML =
      `<p style="grid-column:1/-1;text-align:center;padding:48px 0;color:#9aa3b2;font-size:15px;">
         Tidak ada produk yang sesuai filter.
       </p>`;
    return;
  }

  container.innerHTML = pageItems.map(cardHTML).join('');
}

function cardHTML(p) {
  const inWishlist = wishlistItems.some(w => w.id === p.id);
  return `
    <div class="product-card">
      <div class="product-card__img-wrap">
        <img class="product-card__img" src="${p.img}" alt="${p.nama}" loading="lazy" />
        <button class="product-card__wishlist${inWishlist ? ' product-card__wishlist--active' : ''}"
                data-action="wishlist" data-id="${p.id}" aria-label="Tambah ke wishlist">
          <img src="${ICON_WISHLIST}" alt="" />
        </button>
      </div>
      <div class="product-card__info">
        <p class="product-card__name">${p.nama}</p>
        <p class="product-card__weight">${p.berat}</p>
        <div class="product-card__footer">
          <div class="product-card__prices">
            <span class="product-card__price">Rp ${p.harga.toLocaleString('id-ID')}</span>
          </div>
          <button class="product-card__add-btn" data-action="cart" data-id="${p.id}" aria-label="Tambah ke keranjang">
            <img src="${ICON_ADD}" alt="+" />
          </button>
        </div>
      </div>
    </div>`;
}

// ─── PAGINATION ──────────────────────────────────────────
function renderPagination() {
  const nav        = document.getElementById('pagination');
  const totalPages = Math.ceil(filteredProducts.length / PER_PAGE);

  if (totalPages <= 1) { nav.innerHTML = ''; return; }

  const prevDisabled = currentPage === 1        ? 'disabled' : '';
  const nextDisabled = currentPage === totalPages ? 'disabled' : '';

  let html = `<button class="pagination__btn pagination__btn--nav" id="prevPage" ${prevDisabled}>&#8249;</button>`;

  for (let i = 1; i <= totalPages; i++) {
    const active      = i === currentPage ? ' active' : '';
    const ariaCurrent = i === currentPage ? ' aria-current="page"' : '';
    html += `<button class="pagination__btn${active}" data-page="${i}"${ariaCurrent}>${i}</button>`;
  }

  html += `<button class="pagination__btn pagination__btn--nav" id="nextPage" ${nextDisabled}>&#8250;</button>`;

  nav.innerHTML = html;

  nav.querySelector('#prevPage').addEventListener('click', () => goToPage(currentPage - 1));
  nav.querySelector('#nextPage').addEventListener('click', () => goToPage(currentPage + 1));
  nav.querySelectorAll('[data-page]').forEach(btn =>
    btn.addEventListener('click', () => goToPage(parseInt(btn.dataset.page, 10)))
  );
}

function goToPage(page) {
  currentPage = page;
  renderCards();
  renderPagination();
  updateSubtitle();
  // Scroll ke atas grid produk
  const grid = document.querySelector('.produk-section');
  if (grid) window.scrollTo({ top: grid.offsetTop - 88, behavior: 'smooth' });
}

// ─── SUBTITLE ────────────────────────────────────────────
function updateSubtitle() {
  const el    = document.getElementById('product-subtitle');
  if (!el) return;
  const total = filteredProducts.length;
  if (total === 0) { el.textContent = 'Tidak ada produk ditemukan'; return; }
  const start = (currentPage - 1) * PER_PAGE + 1;
  const end   = Math.min(currentPage * PER_PAGE, total);
  el.textContent = `Menampilkan ${start}–${end} dari ${total} produk`;
}

// ─── CATEGORY COUNTS ─────────────────────────────────────
function updateCategoryCounts() {
  document.querySelectorAll('.cat-list-item').forEach(item => {
    const kat   = item.dataset.kategori;
    const count = kat === 'semua'
      ? allProducts.length
      : allProducts.filter(p => p.kategori === kat).length;
    const el = item.querySelector('.cat-list-item__count');
    if (el) el.textContent = count;
  });
}

// ─── DRAWERS ─────────────────────────────────────────────
async function loadDrawers() {
  // Tunggu navbar selesai di-inject sebelum bind event cartBtn/wishlistBtn
  if (window.navbarReady) await window.navbarReady;

  const inject = async (url, mountId) => {
    try {
      const res = await fetch(url);
      if (!res.ok) return;
      document.getElementById(mountId).innerHTML = await res.text();
    } catch { /* silently skip if unavailable */ }
  };
  await Promise.all([
    inject('cart-drawer.html',     'cart-drawer-mount'),
    inject('wishlist-drawer.html', 'wishlist-drawer-mount'),
  ]);
  bindDrawerEvents();
  renderCart();
  renderWishlist();
}

function openCart()      { document.getElementById('cartDrawer').classList.add('open');       document.getElementById('cartOverlay').classList.add('open');       document.body.style.overflow = 'hidden'; }
function closeCart()     { document.getElementById('cartDrawer').classList.remove('open');    document.getElementById('cartOverlay').classList.remove('open');    document.body.style.overflow = ''; }
function openWishlist()  { document.getElementById('wishlistDrawer').classList.add('open');    document.getElementById('wishlistOverlay').classList.add('open');    document.body.style.overflow = 'hidden'; }
function closeWishlist() { document.getElementById('wishlistDrawer').classList.remove('open'); document.getElementById('wishlistOverlay').classList.remove('open'); document.body.style.overflow = ''; }

function bindDrawerEvents() {
  document.getElementById('cartClose').addEventListener('click', closeCart);
  document.getElementById('cartOverlay').addEventListener('click', closeCart);
  document.getElementById('wishlistClose').addEventListener('click', closeWishlist);
  document.getElementById('wishlistOverlay').addEventListener('click', closeWishlist);
  document.getElementById('cartBtn').addEventListener('click', openCart);
  document.getElementById('wishlistBtn').addEventListener('click', openWishlist);

  // Cart footer — checkout
  document.getElementById('cartFooter').addEventListener('click', e => {
    if (e.target.closest('.drawer__checkout-btn')) checkoutViaWhatsApp();
  });

  // Cart items — event delegation
  document.getElementById('cartBody').addEventListener('click', e => {
    const id = parseInt(e.target.closest('[data-id]')?.dataset.id, 10);
    if (!id) return;
    if (e.target.closest('[data-action="inc"]'))        updateCartQty(id,  1);
    else if (e.target.closest('[data-action="dec"]'))   updateCartQty(id, -1);
    else if (e.target.closest('.drawer-item__remove'))  removeFromCart(id);
  });

  // Wishlist items — event delegation
  document.getElementById('wishlistBody').addEventListener('click', e => {
    const id = parseInt(e.target.closest('[data-id]')?.dataset.id, 10);
    if (!id) return;
    if (e.target.closest('.drawer-item__remove'))   removeFromWishlist(id);
    if (e.target.closest('.drawer-item__move-btn')) moveToCart(id);
  });

  // Pindah semua wishlist ke keranjang
  document.getElementById('wishlistFooter').addEventListener('click', e => {
    if (!e.target.closest('.drawer__move-all-btn')) return;
    [...wishlistItems].forEach(item => addToCart(item, false));
    wishlistItems = [];
    saveWishlist();
    renderWishlist();
    renderCards();
    openCart();
  });
}

// ─── CART ─────────────────────────────────────────────────
function addToCart(product, autoOpen = true) {
  const existing = cartItems.find(i => i.id === product.id);
  if (existing) existing.qty += 1;
  else cartItems.push({ id: product.id, nama: product.nama, berat: product.berat, harga: product.harga, img: product.img, qty: 1 });
  saveCart();
  renderCart();
  updateBadges();
  if (autoOpen) openCart();
}

function removeFromCart(id) {
  cartItems = cartItems.filter(i => i.id !== id);
  saveCart(); renderCart(); updateBadges();
}

function updateCartQty(id, delta) {
  const item = cartItems.find(i => i.id === id);
  if (!item) return;
  item.qty += delta;
  if (item.qty <= 0) removeFromCart(id);
  else { saveCart(); renderCart(); }
}

const TRASH_ICON = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4h6v2"/></svg>`;

function renderCart() {
  const body   = document.getElementById('cartBody');
  const footer = document.getElementById('cartFooter');
  const badge  = document.getElementById('cartBadgeDrawer');
  if (!body) return;
  const totalQty = cartItems.reduce((s, i) => s + i.qty, 0);
  if (badge) badge.textContent = totalQty;

  if (cartItems.length === 0) {
    body.innerHTML = `
      <div class="drawer__empty">
        <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="#c5cdd8" stroke-width="1.5"><path d="M6 2 3 6v14a2 2 0 002 2h14a2 2 0 002-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 01-8 0"/></svg>
        <p>Keranjang masih kosong</p>
        <span>Tambahkan produk favoritmu!</span>
      </div>`;
    footer.innerHTML = '';
    return;
  }

  body.innerHTML = cartItems.map(item => `
    <div class="drawer-item" data-id="${item.id}">
      <img class="drawer-item__img" src="${item.img}" alt="${item.nama}" loading="lazy" />
      <div class="drawer-item__info">
        <p class="drawer-item__name">${item.nama}</p>
        <p class="drawer-item__weight">${item.berat}</p>
        <p class="drawer-item__price">Rp ${item.harga.toLocaleString('id-ID')}</p>
        <div class="qty-control">
          <button class="qty-btn" data-action="dec" data-id="${item.id}">&#8722;</button>
          <span class="qty-value">${item.qty}</span>
          <button class="qty-btn" data-action="inc" data-id="${item.id}">+</button>
        </div>
      </div>
      <button class="drawer-item__remove" data-id="${item.id}" aria-label="Hapus">${TRASH_ICON}</button>
    </div>`).join('');

  const total = cartItems.reduce((s, i) => s + i.harga * i.qty, 0);
  footer.innerHTML = `
    <div class="drawer__total">
      <span class="drawer__total-label">Total</span>
      <span class="drawer__total-price">Rp ${total.toLocaleString('id-ID')}</span>
    </div>
    <button class="drawer__checkout-btn">Checkout</button>`;
}

function saveCart() { localStorage.setItem('unimart-cart', JSON.stringify(cartItems)); }

function checkoutViaWhatsApp() {
  if (cartItems.length === 0) return;
  const lines = cartItems.map(item =>
    `\u2022 ${item.nama} (${item.berat}) x${item.qty} = Rp ${(item.harga * item.qty).toLocaleString('id-ID')}`
  ).join('\n');
  const total = cartItems.reduce((s, i) => s + i.harga * i.qty, 0);
  const msg = `Halo, saya ingin memesan dari UNIMart 🛒\n\n${lines}\n\n*Total: Rp ${total.toLocaleString('id-ID')}*\n\nMohon konfirmasi pesanan saya. Terima kasih!`;
  window.open(`https://wa.me/6287771647019?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
}

// ─── WISHLIST ─────────────────────────────────────────────
function toggleWishlist(product) {
  const idx = wishlistItems.findIndex(i => i.id === product.id);
  if (idx >= 0) wishlistItems.splice(idx, 1);
  else wishlistItems.push({ id: product.id, nama: product.nama, berat: product.berat, harga: product.harga, img: product.img });
  saveWishlist();
  renderWishlist();
  updateBadges();
  const inWishlist = wishlistItems.some(w => w.id === product.id);
  document.querySelectorAll(`[data-action="wishlist"][data-id="${product.id}"]`).forEach(btn =>
    btn.classList.toggle('product-card__wishlist--active', inWishlist)
  );
}

function removeFromWishlist(id) {
  wishlistItems = wishlistItems.filter(i => i.id !== id);
  saveWishlist(); renderWishlist(); updateBadges();
  document.querySelectorAll(`[data-action="wishlist"][data-id="${id}"]`).forEach(btn =>
    btn.classList.remove('product-card__wishlist--active')
  );
}

function moveToCart(id) {
  const item = wishlistItems.find(i => i.id === id);
  if (item) { addToCart(item, false); removeFromWishlist(id); }
}

function renderWishlist() {
  const body   = document.getElementById('wishlistBody');
  const footer = document.getElementById('wishlistFooter');
  const badge  = document.getElementById('wishlistBadgeDrawer');
  if (!body) return;
  if (badge) badge.textContent = wishlistItems.length;

  if (wishlistItems.length === 0) {
    body.innerHTML = `
      <div class="drawer__empty">
        <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="#c5cdd8" stroke-width="1.5"><path d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z"/></svg>
        <p>Wishlist masih kosong</p>
        <span>Simpan produk yang kamu suka!</span>
      </div>`;
    footer.innerHTML = '';
    return;
  }

  body.innerHTML = wishlistItems.map(item => `
    <div class="drawer-item" data-id="${item.id}">
      <img class="drawer-item__img" src="${item.img}" alt="${item.nama}" loading="lazy" />
      <div class="drawer-item__info">
        <p class="drawer-item__name">${item.nama}</p>
        <p class="drawer-item__weight">${item.berat}</p>
        <p class="drawer-item__price">Rp ${item.harga.toLocaleString('id-ID')}</p>
        <button class="drawer-item__move-btn" data-id="${item.id}">+ Keranjang</button>
      </div>
      <button class="drawer-item__remove" data-id="${item.id}" aria-label="Hapus dari wishlist">${TRASH_ICON}</button>
    </div>`).join('');

  footer.innerHTML = wishlistItems.length > 1
    ? `<button class="drawer__move-all-btn">Pindah Semua ke Keranjang</button>`
    : '';
}

function saveWishlist() { localStorage.setItem('unimart-wishlist', JSON.stringify(wishlistItems)); }

// ─── BADGES ───────────────────────────────────────────────
function updateBadges() {
  const cartBadge     = document.querySelector('#cartBtn .icon-badge');
  const wishlistBadge = document.querySelector('#wishlistBtn .icon-badge');
  if (cartBadge)     cartBadge.textContent     = cartItems.reduce((s, i) => s + i.qty, 0);
  if (wishlistBadge) wishlistBadge.textContent = wishlistItems.length;
}

// ─── START ───────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', init);
