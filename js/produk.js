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
  const params = new URLSearchParams(window.location.search);

  const qParam = params.get('q');
  if (qParam) {
    searchQuery = qParam.trim();
    const input = document.getElementById('searchInput');
    if (input) input.value = searchQuery;
    applyFilters();
  }

  const sortParam = params.get('sort');
  if (sortParam) {
    sortBy = sortParam;
    const select = document.getElementById('sortSelect');
    if (select) select.value = sortBy;
    applyFilters();
  }

  updateBadges();
  bindEvents();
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
    case 'terbaru':     filteredProducts.sort((a, b) => b.id - a.id); break;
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

  const prevDisabled = currentPage === 1         ? 'disabled' : '';
  const nextDisabled = currentPage === totalPages ? 'disabled' : '';

  // Build the set of page numbers to show
  const WINDOW = 5;
  let pages = [];

  if (totalPages <= WINDOW + 2) {
    // Not enough pages to need ellipsis — show all
    for (let i = 1; i <= totalPages; i++) pages.push(i);
  } else {
    // Always show first page
    pages.push(1);

    // Calculate window around currentPage
    let winStart = Math.max(2, currentPage - Math.floor(WINDOW / 2));
    let winEnd   = winStart + WINDOW - 1;
    if (winEnd >= totalPages) {
      winEnd   = totalPages - 1;
      winStart = Math.max(2, winEnd - WINDOW + 1);
    }

    if (winStart > 2) pages.push('...');
    for (let i = winStart; i <= winEnd; i++) pages.push(i);
    if (winEnd < totalPages - 1) pages.push('...');

    // Always show last page
    pages.push(totalPages);
  }

  const ellipsis = `<span class="pagination__ellipsis">&hellip;</span>`;

  let html = `<button class="pagination__btn pagination__btn--nav" id="prevPage" ${prevDisabled}>&#8249;</button>`;

  pages.forEach(p => {
    if (p === '...') {
      html += ellipsis;
    } else {
      const active      = p === currentPage ? ' active' : '';
      const ariaCurrent = p === currentPage ? ' aria-current="page"' : '';
      html += `<button class="pagination__btn${active}" data-page="${p}"${ariaCurrent}>${p}</button>`;
    }
  });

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

document.addEventListener('DOMContentLoaded', init);
