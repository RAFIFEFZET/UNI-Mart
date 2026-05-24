// ═══════════════════════════════════════════════════════
//  cart.js — cart, wishlist & drawers (shared across pages)
//  Depends on: navbar.js (untuk cartBtn/wishlistBtn)
// ═══════════════════════════════════════════════════════

// ─── State ───────────────────────────────────────────────
let cartItems     = JSON.parse(localStorage.getItem('unimart-cart')     || '[]');
let wishlistItems = JSON.parse(localStorage.getItem('unimart-wishlist') || '[]');

const TRASH_ICON = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4h6v2"/></svg>`;

// ─── Drawer open/close ────────────────────────────────────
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

  // Cart footer — checkout (step 1 → step 2)
  document.getElementById('cartFooter').addEventListener('click', e => {
    if (e.target.closest('.drawer__checkout-btn')) showCheckoutStep();
  });

  // Checkout step 2 — delegate on cartDrawer to avoid ID-lookup timing issues
  document.getElementById('cartDrawer').addEventListener('click', e => {
    if (e.target.closest('#checkoutBack')) { showCartStep(); return; }
    if (e.target.closest('#cartClose2'))   { closeCart();   return; }
    if (!e.target.closest('#btnOrder'))    return;
    const nama   = document.getElementById('coNama').value.trim();
    const alamat = document.getElementById('coAlamat').value.trim();
    const isBP1  = document.getElementById('coBP1').checked;
    if (!nama)   { document.getElementById('coNama').focus();   return; }
    if (!alamat) { document.getElementById('coAlamat').focus(); return; }
    checkoutViaWhatsApp(nama, alamat, isBP1);
  });
  document.getElementById('cartDrawer').addEventListener('change', e => {
    if (e.target.id === 'coBP1') updateOngkirBadge();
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
    if (typeof renderCards === 'function') renderCards();
    openCart();
  });
}

// ─── Load drawer HTML fragments ───────────────────────────
async function loadDrawers() {
  const inject = async (url, mountId) => {
    const el = document.getElementById(mountId);
    if (!el) return;
    try {
      const res = await fetch(url);
      if (!res.ok) return;
      el.innerHTML = await res.text();
    } catch { /* silently skip */ }
  };
  await Promise.all([
    inject('components/cart-drawer.html',     'cart-drawer-mount'),
    inject('components/wishlist-drawer.html', 'wishlist-drawer-mount'),
  ]);
  bindDrawerEvents();
  renderCart();
  renderWishlist();
}

// ─── Cart ─────────────────────────────────────────────────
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
    <button class="drawer__checkout-btn">Lanjutkan</button>`;
}

function saveCart() { localStorage.setItem('unimart-cart', JSON.stringify(cartItems)); }

// ─── 2-Step Checkout ──────────────────────────────────────
function showCheckoutStep() {
  if (cartItems.length === 0) return;
  document.getElementById('cartStep').style.display      = 'none';
  const step2 = document.getElementById('checkoutStep');
  step2.style.display = 'flex';
  updateOngkirBadge();
}

function showCartStep() {
  document.getElementById('checkoutStep').style.display = 'none';
  document.getElementById('cartStep').style.display     = '';
}

function updateOngkirBadge() {
  const subtotal = cartItems.reduce((s, i) => s + i.harga * i.qty, 0);
  const isBP1    = document.getElementById('coBP1')?.checked;
  let ongkir, label;

  if (isBP1) {
    ongkir = 0;
    label  = 'Gratis ongkir — Warga BP1';
  } else if (subtotal >= 100000) {
    ongkir = 0;
    label  = 'Gratis ongkir — Belanja ≥ Rp\u00a0100.000';
  } else {
    ongkir = 5000;
    label  = `Ongkir reguler — Rp\u00a0${ongkir.toLocaleString('id-ID')}`;
  }

  const grand = subtotal + ongkir;
  const badge = document.getElementById('coOngkirBadge');
  if (badge) badge.innerHTML = `<span class="co-ongkir-label${ongkir === 0 ? ' co-ongkir-label--free' : ''}">${label}</span>`;
  const totalEl = document.getElementById('coGrandTotal');
  if (totalEl) totalEl.textContent = `Rp\u00a0${grand.toLocaleString('id-ID')}`;
}

function checkoutViaWhatsApp(namaCustomer, alamatCustomer, isWargaBP1) {
  if (cartItems.length === 0) return;

  const lines = cartItems.map((item, index) =>
    `${index + 1}. ${item.nama} (${item.berat}) - ${item.qty}x = Rp ${(item.harga * item.qty).toLocaleString('id-ID')}`
  ).join('\n');

  const subtotal = cartItems.reduce((s, i) => s + i.harga * i.qty, 0);

  let ongkir, statusOngkir;
  if (isWargaBP1) {
    ongkir = 0; statusOngkir = '(Gratis Ongkir - Warga BP1)';
  } else if (subtotal >= 100000) {
    ongkir = 0; statusOngkir = '(Gratis Ongkir - Promo Belanja \u2265 100rb)';
  } else {
    ongkir = 5000; statusOngkir = '(Ongkir Reguler)';
  }

  const grandTotal = subtotal + ongkir;

  const msg =
`Halo Admin UNIMart! \uD83D\uDC4B Pesanan baru dari website.

\uD83D\uDCDD *Data Pengiriman:*
- Nama: ${namaCustomer}
- Alamat: ${alamatCustomer}
- Area: ${isWargaBP1 ? 'Bumi Pertiwi 1' : 'Luar BP1'}

\uD83D\uDED2 *Detail Pesanan:*
${lines}

\uD83E\uDDFE *Rincian Biaya:*
- Subtotal Belanja: Rp ${subtotal.toLocaleString('id-ID')}
- Ongkos Kirim   : Rp ${ongkir.toLocaleString('id-ID')} ${statusOngkir}
---------------------------------
\uD83D\uDCB0 *Total Tagihan: Rp ${grandTotal.toLocaleString('id-ID')}*

Mohon segera diproses ya. Terima kasih! \u2728`;

  window.open(`https://wa.me/6287771647019?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
}

// ─── Wishlist ─────────────────────────────────────────────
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

// ─── Badges ───────────────────────────────────────────────
function updateBadges() {
  const cartBadge     = document.querySelector('#cartBtn .icon-badge');
  const wishlistBadge = document.querySelector('#wishlistBtn .icon-badge');
  if (cartBadge)     cartBadge.textContent     = cartItems.length;
  if (wishlistBadge) wishlistBadge.textContent = wishlistItems.length;
}

// ─── Init (runs on all pages) ─────────────────────────────
window.cartReady = (async function () {
  if (window.navbarReady) await window.navbarReady;
  await loadDrawers();
  updateBadges();
})();
