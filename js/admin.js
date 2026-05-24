// ═══════════════════════════════════════════════════════
//  admin.js — CRUD produk via JSONBin + Cloudinary upload
//  Requires: config.js (JSONBIN_BIN_ID, JSONBIN_API_KEY,
//            CLOUDINARY_CLOUD_NAME, CLOUDINARY_UPLOAD_PRESET)
// ═══════════════════════════════════════════════════════

// ─── Kata sandi admin (ubah sesuai kebutuhan) ────────────
const ADMIN_PASSWORD = 'unimart2026';

// ─── State ───────────────────────────────────────────────
let products        = [];
let uploadedImageUrl = '';
let adminPage       = 1;
let activeFilter    = 'semua';
let selectedIds     = new Set();
const ADMIN_PER_PAGE = 8;

// ─── Auth ────────────────────────────────────────────────
function checkAuth() {
  const pwd = document.getElementById('pwdInput').value;
  if (pwd === ADMIN_PASSWORD) {
    document.getElementById('authOverlay').style.display = 'none';
    document.getElementById('adminContent').style.display = '';
    loadProducts();
  } else {
    document.getElementById('authError').textContent = 'Kata sandi salah.';
  }
}

document.getElementById('pwdInput').addEventListener('keydown', e => {
  if (e.key === 'Enter') checkAuth();
});

// ─── JSONBin helpers ─────────────────────────────────────
const JSONBIN_BASE = 'https://api.jsonbin.io/v3/b';

async function loadProducts() {
  try {
    const res = await fetch(`${JSONBIN_BASE}/${JSONBIN_BIN_ID}/latest`, {
      headers: { 'X-Master-Key': JSONBIN_API_KEY }
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const json = await res.json();
    products = json.record;
    renderTable();
  } catch (err) {
    showToast('Gagal memuat data: ' + err.message);
  }
}

async function saveToJsonBin() {
  const res = await fetch(`${JSONBIN_BASE}/${JSONBIN_BIN_ID}`, {
    method:  'PUT',
    headers: {
      'Content-Type': 'application/json',
      'X-Master-Key':  JSONBIN_API_KEY
    },
    body: JSON.stringify(products)
  });
  if (!res.ok) throw new Error('HTTP ' + res.status);
}

// ─── Cloudinary upload ───────────────────────────────────
async function uploadToCloudinary(file) {
  const form = new FormData();
  form.append('file', file);
  form.append('upload_preset', CLOUDINARY_UPLOAD_PRESET);

  const res = await fetch(
    `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`,
    { method: 'POST', body: form }
  );
  if (!res.ok) throw new Error('Upload gagal: HTTP ' + res.status);
  const json = await res.json();
  return json.secure_url;
}

// ─── Image file change → preview + upload ────────────────
async function handleImageChange() {
  const file = document.getElementById('fImgFile').files[0];
  if (!file) return;

  // Preview lokal
  const preview = document.getElementById('imgPreview');
  preview.src = URL.createObjectURL(file);
  preview.style.display = 'block';

  // Upload ke Cloudinary
  const status = document.getElementById('uploadStatus');
  const btnSave = document.getElementById('btnSave');
  status.textContent = 'Mengunggah gambar…';
  btnSave.disabled = true;
  uploadedImageUrl = '';

  try {
    uploadedImageUrl = await uploadToCloudinary(file);
    status.textContent = '✓ Gambar berhasil diunggah';
  } catch (err) {
    status.textContent = '✗ ' + err.message;
  } finally {
    btnSave.disabled = false;
  }
}

// ─── Table render ─────────────────────────────────────────
const LABEL = {
  'sembako':       'Sembako & Bahan Pokok',
  'bumbu-masak':   'Bumbu & Bahan Masak',
  'makanan-instan':'Makanan Instan',
  'snack':         'Snack & Cemilan',
  'minuman':       'Minuman Kemasan',
  'bahan-seduh':   'Bahan Seduh',
  'rumah-diri':    'Kebutuhan Rumah & Diri'
};

function getFiltered() {
  const q = (document.getElementById('adminSearch')?.value || '').toLowerCase();
  return products.filter(p => {
    const matchCat  = activeFilter === 'semua' || p.kategori === activeFilter;
    const matchText = !q || p.nama.toLowerCase().includes(q);
    return matchCat && matchText;
  });
}

function setFilter(kat) {
  activeFilter = kat;
  adminPage = 1;
  // update tombol aktif
  document.querySelectorAll('.filter-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.kat === kat);
  });
  renderTable();
}

function renderTable() {
  const filtered = getFiltered();
  const totalPages = Math.max(1, Math.ceil(filtered.length / ADMIN_PER_PAGE));
  if (adminPage > totalPages) adminPage = totalPages;

  const start = (adminPage - 1) * ADMIN_PER_PAGE;
  const page  = filtered.slice(start, start + ADMIN_PER_PAGE);

  const tbody = document.getElementById('adminTableBody');
  if (!filtered.length) {
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:32px;color:#9aa3b2;">Tidak ada produk.</td></tr>`;
    document.getElementById('adminPagination').innerHTML = '';
    return;
  }

  tbody.innerHTML = page.map(p => `
    <tr>
      <td class="td-check"><input type="checkbox" id="chk-${p.id}" ${selectedIds.has(p.id) ? 'checked' : ''} onchange="toggleSelect(${p.id})" /></td>
      <td class="td-img"><img src="${p.img || ''}" alt="${p.nama}" onerror="this.style.display='none'" /></td>
      <td class="td-name">${p.nama}</td>
      <td>${p.berat}</td>
      <td>Rp ${p.harga.toLocaleString('id-ID')}</td>
      <td><span class="badge-cat">${LABEL[p.kategori] || p.kategori}</span></td>
      <td><div class="td-actions">
        <button class="btn-edit" onclick="openModal(${p.id})">Edit</button>
        <button class="btn-del"  onclick="deleteProduct(${p.id})">Hapus</button>
      </div></td>
    </tr>
  `).join('');

  // Update checkAll state
  const pageIds = page.map(p => p.id);
  const checkedOnPage = pageIds.filter(id => selectedIds.has(id));
  const checkAllEl = document.getElementById('checkAll');
  if (checkAllEl) {
    checkAllEl.checked       = checkedOnPage.length === pageIds.length && pageIds.length > 0;
    checkAllEl.indeterminate = checkedOnPage.length > 0 && checkedOnPage.length < pageIds.length;
  }
  updateBulkUI();

  renderPagination(totalPages);
}

function renderPagination(totalPages) {
  const el = document.getElementById('adminPagination');
  if (totalPages <= 1) { el.innerHTML = ''; return; }

  let html = '';
  // Prev
  html += `<button class="page-btn" ${adminPage === 1 ? 'disabled' : ''} onclick="goPage(${adminPage - 1})">&#8249;</button>`;
  // Numbered
  for (let i = 1; i <= totalPages; i++) {
    html += `<button class="page-btn ${i === adminPage ? 'active' : ''}" onclick="goPage(${i})">${i}</button>`;
  }
  // Next
  html += `<button class="page-btn" ${adminPage === totalPages ? 'disabled' : ''} onclick="goPage(${adminPage + 1})">&#8250;</button>`;

  el.innerHTML = html;
}

function goPage(n) {
  adminPage = n;
  renderTable();
}

// ─── Bulk select & delete ─────────────────────────────────
function toggleSelect(id) {
  if (selectedIds.has(id)) {
    selectedIds.delete(id);
  } else {
    selectedIds.add(id);
  }
  // Update checkAll state
  const filtered = getFiltered();
  const start = (adminPage - 1) * ADMIN_PER_PAGE;
  const pageIds = filtered.slice(start, start + ADMIN_PER_PAGE).map(p => p.id);
  const checkedOnPage = pageIds.filter(id => selectedIds.has(id));
  const checkAllEl = document.getElementById('checkAll');
  if (checkAllEl) {
    checkAllEl.checked       = checkedOnPage.length === pageIds.length && pageIds.length > 0;
    checkAllEl.indeterminate = checkedOnPage.length > 0 && checkedOnPage.length < pageIds.length;
  }
  updateBulkUI();
}

function toggleSelectAll(cb) {
  const filtered = getFiltered();
  const start = (adminPage - 1) * ADMIN_PER_PAGE;
  const page  = filtered.slice(start, start + ADMIN_PER_PAGE);
  page.forEach(p => {
    if (cb.checked) selectedIds.add(p.id);
    else selectedIds.delete(p.id);
    const chk = document.getElementById(`chk-${p.id}`);
    if (chk) chk.checked = cb.checked;
  });
  updateBulkUI();
}

function updateBulkUI() {
  const btn = document.getElementById('btnBulkDel');
  const count = selectedIds.size;
  if (count > 0) {
    btn.classList.add('visible');
    document.getElementById('selectedCount').textContent = count;
  } else {
    btn.classList.remove('visible');
  }
}

async function bulkDelete() {
  const count = selectedIds.size;
  if (!count) return;
  if (!confirm(`Hapus ${count} produk yang dipilih? Tindakan ini tidak dapat dibatalkan.`)) return;

  products = products.filter(p => !selectedIds.has(p.id));
  selectedIds.clear();

  try {
    await saveToJsonBin();
    renderTable();
    showToast(`${count} produk berhasil dihapus.`);
  } catch (err) {
    showToast('Gagal menghapus: ' + err.message);
    await loadProducts();
  }
}

// ─── Modal open / close ───────────────────────────────────
function openModal(id = null) {
  uploadedImageUrl = '';
  document.getElementById('uploadStatus').textContent = '';
  document.getElementById('imgPreview').style.display = 'none';
  document.getElementById('imgPreview').src = '';
  document.getElementById('fImgFile').value = '';
  document.getElementById('btnSave').disabled = false;

  if (id) {
    const p = products.find(x => x.id === id);
    document.getElementById('modalTitle').textContent = 'Edit Produk';
    document.getElementById('editId').value = id;
    document.getElementById('fNama').value     = p.nama;
    document.getElementById('fBerat').value    = p.berat;
    document.getElementById('fHarga').value    = p.harga;
    document.getElementById('fKategori').value = p.kategori;
    if (p.img) {
      document.getElementById('imgPreview').src = p.img;
      document.getElementById('imgPreview').style.display = 'block';
      uploadedImageUrl = p.img; // gunakan img lama jika tidak diganti
    }
  } else {
    document.getElementById('modalTitle').textContent = 'Tambah Produk';
    document.getElementById('editId').value  = '';
    document.getElementById('fNama').value   = '';
    document.getElementById('fBerat').value  = '';
    document.getElementById('fHarga').value  = '';
    document.getElementById('fKategori').value = 'beras';
  }

  document.getElementById('modalOverlay').classList.add('open');
}

function closeModal() {
  document.getElementById('modalOverlay').classList.remove('open');
}

// Tutup modal jika klik overlay
document.getElementById('modalOverlay').addEventListener('click', e => {
  if (e.target === document.getElementById('modalOverlay')) closeModal();
});

// ─── Save (tambah / edit) ─────────────────────────────────
async function saveProduct() {
  const nama     = document.getElementById('fNama').value.trim();
  const berat    = document.getElementById('fBerat').value.trim();
  const harga    = parseInt(document.getElementById('fHarga').value, 10);
  const kategori = document.getElementById('fKategori').value;
  const editId   = document.getElementById('editId').value;

  if (!nama || !berat || isNaN(harga) || harga < 0) {
    showToast('Lengkapi semua field dengan benar.');
    return;
  }
  if (!uploadedImageUrl) {
    showToast('Pilih gambar produk terlebih dahulu.');
    return;
  }

  const btnSave = document.getElementById('btnSave');
  btnSave.disabled = true;
  btnSave.textContent = 'Menyimpan…';

  try {
    if (editId) {
      const idx = products.findIndex(p => p.id === parseInt(editId));
      products[idx] = { ...products[idx], nama, berat, harga, kategori, img: uploadedImageUrl };
    } else {
      const newId = products.length ? Math.max(...products.map(p => p.id)) + 1 : 1;
      products.push({ id: newId, nama, berat, harga, kategori, img: uploadedImageUrl });
    }

    await saveToJsonBin();
    closeModal();
    renderTable();
    showToast(editId ? 'Produk berhasil diperbarui.' : 'Produk berhasil ditambahkan.');
  } catch (err) {
    showToast('Gagal menyimpan: ' + err.message);
  } finally {
    btnSave.disabled = false;
    btnSave.textContent = 'Simpan';
  }
}

// ─── Delete ───────────────────────────────────────────────
async function deleteProduct(id) {
  const p = products.find(x => x.id === id);
  if (!confirm(`Hapus "${p.nama}"?`)) return;

  products = products.filter(x => x.id !== id);

  try {
    await saveToJsonBin();
    renderTable();
    showToast('Produk berhasil dihapus.');
  } catch (err) {
    showToast('Gagal menghapus: ' + err.message);
    // rollback
    await loadProducts();
  }
}

// ─── Toast ────────────────────────────────────────────────
function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 3000);
}
