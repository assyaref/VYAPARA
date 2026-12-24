// Ambil screenshot asli semua menu untuk Panduan Lengkap.
// Usage (dari root repo, setelah build desktop): node docs/manual/shot-panduan-lengkap.cjs [--dump]
//   --dump : juga simpan teks tombol/tab tiap halaman ke panduan-lengkap/_dump.txt
const { _electron: electron } = require('playwright');
const path = require('path');
const os = require('os');
const fs = require('fs');

const root = process.cwd();
const outDir = path.join(root, 'docs', 'manual', 'panduan-lengkap');
const DUMP = process.argv.includes('--dump');
fs.mkdirSync(outDir, { recursive: true });
const dumpLines = [];

(async () => {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'vyapara-lengkap-'));
  const appData = path.join(profile, 'appdata');
  const localAppData = path.join(profile, 'localappdata');
  fs.mkdirSync(appData, { recursive: true });
  fs.mkdirSync(localAppData, { recursive: true });
  const app = await electron.launch({
    executablePath: path.join(root, 'node_modules', 'electron', 'dist', 'electron.exe'),
    args: ['--no-sandbox', `--user-data-dir=${profile}`, path.join(root, 'apps', 'desktop', 'out', 'main', 'main.js')],
    env: { ...process.env, NODE_ENV: 'production', APPDATA: appData, LOCALAPPDATA: localAppData },
    timeout: 45000,
  });
  const page = await app.firstWindow({ timeout: 45000 });
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  await app.evaluate(({ BrowserWindow }) => {
    const w = BrowserWindow.getAllWindows()[0];
    w.unmaximize(); w.setSize(1366, 800); w.center();
  });
  await page.waitForTimeout(2500);

  // Numbered orange markers drawn on the real UI elements before each shot.
  // Target = visible text of a button/label/heading (exact match preferred, then prefix), or 'css:<selector>'.
  const MARKS = {
    'a01-setup-admin': ['Nama Lengkap', 'Username / Email', 'Kata Sandi (min', 'Buat Administrator'],
    'a02-login': ['Username / Email', 'Password', 'Masuk'],
    'b01-dashboard': ['css:main .grid', 'Grafik Penjualan 7 Hari Terakhir', 'Stok Menipis', 'Pesanan Terbaru'],
    'c01-pos': ['css:input[placeholder="Cari produk atau layanan…"]', 'Semua', 'css:main .grid button', 'Keranjang Pesanan'],
    'c02-pos-pelanggan': ['PELANGGAN (OPSIONAL)', 'CV Maju Jaya'],
    'c04-pos-kredit': ['Kredit', 'Periksa Pesanan'],
    'c05-pos-review': ['Kembali ke Keranjang', 'Konfirmasi & Bayar'],
    'c06-pos-struk': ['Cetak Struk', 'Cetak Invoice', 'Cetak DO', 'Selesai'],
    'c07-pos-reseller': ['Nilai Invoice Perusahaan', 'Komisi Reseller (Selisih)', 'Nama reseller', 'Konfirmasi & Bayar'],
    'd01-pembelian': ['Tambah Purchase Order', 'css:[title="Lihat detail PO"]', 'css:[title="Terima Barang"]'],
    'd02-po-baru': ['Pemasok *', '+ Tambah Item', 'Simpan Purchase Order'],
    'd04-terima-barang': ['Qty Terima', 'Catatan Penerimaan', 'Konfirmasi Penerimaan'],
    'e01-keuangan': ['Status Dompet Kas', 'Dompet Kas', 'Tutup Dompet Kas'],
    'e02-tutup-kas': ['Saldo Penutup *', 'Tutup Dompet'],
    'e03-pemasukan': ['Tipe Pemasukan *', 'Jumlah *', 'Catat Pemasukan'],
    'e04-pengeluaran': ['Kategori *', 'Jumlah *', 'Catat Pengeluaran'],
    'e05-laporan-keuangan': ['Laporan'],
    'e06-komisi-dashboard': ['Komisi Reseller', 'Dashboard Komisi', '7H'],
    'e07-komisi-performa': ['Penjualan per Reseller', 'Export Excel / CSV'],
    'e08-komisi-settlement': ['Settlement Komisi', 'PILIH', 'BAYAR'],
    'e09-komisi-rekonsiliasi': ['Rekonsiliasi'],
    'e10-komisi-profit': ['Profitabilitas', 'Export Excel / CSV'],
    'f01-pelanggan': ['Tambah Pelanggan', 'Import CSV', 'css:[title="Edit"]', 'css:[title="Bayar Piutang"]', 'css:[title="Transaksi & Piutang"]'],
    'f02-tambah-pelanggan': ['Nama Pelanggan *', 'Telepon', 'Simpan Pelanggan'],
    'f03-bayar-piutang': ['NOMINAL PEMBAYARAN', 'Otomatis (invoice terlama dulu)', 'METODE *', 'Simpan Pembayaran'],
    'g01-laporan': ['DARI TANGGAL', 'Penjualan Harian', 'Export PDF', 'Export CSV'],
    'g02-terlaris': ['Produk Terlaris'], 'g03-lambat': ['Produk Lambat Gerak'], 'g04-laba-kotor': ['Laba Kotor'],
    'g05-nilai-inventaris': ['Nilai Inventaris'], 'g06-pembelian': ['Pembelian'], 'g07-pengeluaran': ['Pengeluaran'],
    'g08-kinerja-kasir': ['Kinerja Kasir'], 'g09-transaksi': ['Transaksi'], 'g10-rekap-shift': ['Rekap Shift'],
    'g11-piutang': ['Piutang Pelanggan', 'Detail'],
    'h01-pemasok': ['Tambah Pemasok', 'css:[title="Edit"]', 'css:[title="Transaksi"]'],
    'h02-tambah-pemasok': ['Nama Pemasok *', 'Payment Terms (hari)', 'Simpan Pemasok'],
    'h03-pemasok-transaksi': ['PT Sinar Dunia Distribusi'],
    'h04-faktur': ['Faktur Baru', 'Bayar'],
    'h05-faktur-baru': ['PEMASOK *', 'JATUH TEMPO', '+ Tambah baris', 'Simpan Faktur'],
    'h06-bayar-faktur': ['NOMINAL BAYAR *', 'Bayar Sekarang'],
    'h07-retur-pembelian': ['Retur', 'KUANTITAS RETUR', 'Ajukan Retur'],
    'i01-asset-dashboard': ['Nilai Buku per Kategori', 'Buka Manajemen Penyusutan'],
    'i02-inventaris-lama': ['+ Daftarkan Inventaris Lama', '⤒ Import / Template CSV', 'Detail', '⤓ PDF'],
    'i03-daftar-lama': ['NAMA ASET *', 'TANGGAL PEROLEHAN (HISTORIS) *', 'HARGA PEROLEHAN AWAL (RP) *', 'TANGGAL MULAI PEMBUKUAN', 'Simpan & Jurnal'],
    'i04-import-aset': ['⤓ Unduh Template CSV', 'Pilih File…', 'Import 0 Aset'],
    'i06-inventaris-baru': ['+ Daftarkan Inventaris Baru', 'Detail'],
    'i07-daftar-baru': ['Ambil dari Faktur Pembelian', 'HARGA PEMBELIAN (RP) *', 'SUMBER DANA', 'Simpan & Jurnal'],
    'i08-penyusutan': ['SAMPAI PERIODE', 'Posting Penyusutan', 'Kebijakan & Kontrol'],
    'i09-pemeliharaan': ['ASET *', 'JENIS', 'BIAYA (RP)', 'Simpan Pemeliharaan'],
    'i10-pelepasan': ['ASET *', 'JENIS *', 'ALASAN *', 'Proses Pelepasan'],
    'i11-laporan-aset': ['JENIS LAPORAN', 'Tampilkan', '⤓ PDF'],
    'j01-opname': ['LOKASI (OPSIONAL)', 'Buat Sesi Opname'],
    'j02-opname-sesi': ['SCAN BARCODE / SKU', 'FISIK', 'Simpan'],
    'j03-opname-riwayat': ['Riwayat Opname', 'Buka'],
    'j04-alarm-stok': ['PRODUK *', 'STOK MINIMUM', 'Simpan Setelan'],
    'j05-valuation': ['Modal per Kategori', 'Simpan Snapshot', '⤓ Excel'],
    'k01-offline': ['URL server sync', 'Kode pendaftaran', 'Sambungkan', 'Sinkronkan Sekarang'],
    'l01-produk': ['Tambah Produk', 'Import CSV', 'Cetak Label', 'Edit'],
    'l02-tambah-produk': ['Nama Produk *', 'Harga (Rp) *', 'Stok *', 'Simpan'],
    'l03-cetak-label': ['Salinan per label', 'Cetak Sekarang'],
    'l05-retur-penjualan': ['Retur'],
    'l06-retur-form': ['Riwayat Retur'],
    'l07-penyesuaian': ['Produk *', 'Alasan *', 'Ajukan Penyesuaian', 'Setuju'],
    'l08-katalog': ['Kategori', 'Nama *', 'Tambah'],
    'l09-satuan': ['Satuan', 'Simbol', 'Tambah'],
    'm01-pengaturan': ['Periksa Pembaruan'],
    'm02-audit': ['Audit Log', 'Muat Ulang'],
    'm03-printer': ['NAMA PRINTER (WINDOWS)', 'LEBAR KERTAS', 'Test Print', 'Simpan Pengaturan'],
    'm04-backup': ['Buat Backup Sekarang', 'Restore dari File'],
    'm05-pengguna': ['Nama *', 'Peran *', 'Buat Pengguna', 'Nonaktifkan'],
    'm06-peran': ['Tambah role'],
    'm07-izin': ['Izin Akses'],
    'm08-login-kasir': ['css:nav'],
  };
  const mark = async (targets) => {
    await page.evaluate((targets) => {
      const norm = (s) => (s || '').replace(/\s+/g, ' ').trim();
      const visible = (e) => {
        const r = e.getBoundingClientRect();
        if (!(r.width > 2 && r.height > 2 && r.top >= 0 && r.bottom <= innerHeight + 2)) return false;
        const hit = document.elementFromPoint(r.left + Math.min(r.width / 2, 12), r.top + Math.min(r.height / 2, 10));
        return !!hit && (hit === e || e.contains(hit) || hit.contains(e));
      };
      const scope = document;
      const used = new Set();
      const find = (t) => {
        if (t.startsWith('css:')) {
          const sel = t.slice(4).split(' >> text=');
          let els = [...scope.querySelectorAll(sel[0])].filter(visible);
          if (sel[1]) els = els.filter((e) => norm(e.innerText).includes(sel[1]));
          return els.find((e) => !used.has(e));
        }
        const cand = [...scope.querySelectorAll('button, label, th, h1, h2, h3, a, [role="tab"]')].filter(visible).filter((e) => !used.has(e));
        return cand.find((e) => norm(e.innerText) === t) || cand.find((e) => norm(e.innerText).startsWith(t));
      };
      targets.forEach((t, i) => {
        const el = find(t);
        if (!el) { console.log('MARK-MISS ' + t); return; }
        used.add(el);
        const r = el.getBoundingClientRect();
        const box = document.createElement('div');
        box.className = '__mk';
        Object.assign(box.style, { position: 'fixed', left: r.left - 4 + 'px', top: r.top - 4 + 'px', width: r.width + 8 + 'px', height: r.height + 8 + 'px',
          border: '3px solid #FF8F00', borderRadius: '8px', zIndex: 2147483646, pointerEvents: 'none', boxShadow: '0 0 0 2px rgba(255,255,255,.8)' });
        const b = document.createElement('div');
        b.className = '__mk'; b.textContent = String(i + 1);
        Object.assign(b.style, { position: 'fixed', left: Math.max(2, r.left - 16) + 'px', top: Math.max(2, r.top - 16) + 'px', width: '26px', height: '26px',
          borderRadius: '50%', background: '#FF8F00', color: '#fff', font: '800 15px/26px Inter, Segoe UI, sans-serif', textAlign: 'center',
          border: '2px solid #fff', boxShadow: '0 2px 6px rgba(0,0,0,.4)', zIndex: 2147483647, pointerEvents: 'none' });
        document.body.append(box, b);
      });
    }, targets);
  };
  const unmark = () => page.evaluate(() => document.querySelectorAll('.__mk').forEach((e) => e.remove()));
  page.on('console', (m) => { if (m.text().startsWith('MARK-MISS')) console.log('[' + curShot + '] ' + m.text()); });
  let curShot = '';

  const shot = async (name) => {
    await page.waitForTimeout(700);
    curShot = name;
    if (MARKS[name]) await mark(MARKS[name]);
    await page.screenshot({ path: path.join(outDir, name + '.png') });
    await unmark();
    console.log('shot', name);
    if (DUMP) {
      const txt = await page.evaluate(() => {
        const main = document.querySelector('main') || document.body;
        const dlg = document.querySelector('[role="dialog"], .fixed.inset-0');
        const scope = dlg || main;
        const heads = [...scope.querySelectorAll('h1,h2,h3')].map((e) => e.innerText.trim()).filter(Boolean);
        const btns = [...scope.querySelectorAll('button')].map((e) => e.innerText.trim().replace(/\s+/g, ' ')).filter(Boolean);
        const labels = [...scope.querySelectorAll('label, th')].map((e) => e.innerText.trim().replace(/\s+/g, ' ')).filter(Boolean);
        return `H: ${heads.join(' | ')}\nB: ${[...new Set(btns)].join(' | ')}\nL: ${[...new Set(labels)].slice(0, 60).join(' | ')}`;
      });
      dumpLines.push(`### ${name}\n${txt}\n`);
    }
  };
  const step = async (label, fn) => {
    try { await fn(); } catch (e) {
      console.log('[skip]', label, e.message.split('\n')[0]);
      await page.screenshot({ path: path.join(outDir, '_fail-' + label.replace(/[^a-z0-9]+/gi, '_') + '.png') }).catch(() => {});
      await closeDialog().catch(() => {});
    }
  };
  const nav = async (label) => {
    await page.locator('nav button', { hasText: label }).first().click();
    await page.waitForTimeout(1200);
  };
  const tab = async (label) => {
    await page.locator('main button', { hasText: label }).first().click();
    await page.waitForTimeout(900);
  };
  const closeDialog = async () => {
    for (const t of ['Batal', 'Tutup', 'Selesai', 'Kembali']) {
      const b = page.locator(`button:text-is("${t}")`).last();
      if (await b.isVisible().catch(() => false)) { await b.click().catch(() => {}); await page.waitForTimeout(400); return; }
    }
    const x = page.locator('button[aria-label*="utup"], button:text-is("×"), button:text-is("✕"), .fixed.inset-0 button:not(:has-text(" "))').filter({ hasNotText: /\w{2,}/ }).first();
    if (await x.isVisible().catch(() => false)) { await x.click().catch(() => {}); await page.waitForTimeout(400); return; }
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    // last resort: overlay still open -> reload (session survives reload)
    if (await page.locator('.fixed.inset-0').first().isVisible().catch(() => false)) {
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForSelector('nav button', { timeout: 20000 });
      await page.waitForTimeout(1500);
    }
  };

  // ---------- Setup admin ----------
  await page.locator('#name').waitFor({ state: 'visible', timeout: 20000 });
  await page.fill('#name', 'Admin Toko');
  await page.fill('#email', 'admin@tokosaya.id');
  await page.fill('#password', 'Rahasia12345');
  await page.fill('#confirm', 'Rahasia12345');
  await shot('a01-setup-admin');
  await page.click('button[type="submit"]');
  await page.waitForFunction(() => /omzet hari ini/i.test(document.body.innerText || ''), undefined, { timeout: 20000 });

  // ---------- Seed data ----------
  const seedLog = await page.evaluate(async () => {
    const v = window.vyapara; const log = [];
    const ok = (r, what) => { if (!r || !r.ok) log.push(what + ': ' + JSON.stringify(r && r.error)); return r && r.data; };
    const cats = {};
    for (const n of ['ATK', 'Kertas', 'Jasa', 'Tinta']) await v.createCategory({ name: n });
    const cl = ok(await v.getCategories({}), 'getcats') || [];
    for (const c of (Array.isArray(cl) ? cl : (cl.categories || []))) cats[c.name] = c.id;
    const items = [
      ['Kertas HVS A4 80gsm', 'KRT-A4-80', '8991001001', 55000, 42000, 100, 'Kertas'],
      ['Kertas F4 70gsm', 'KRT-F4-70', '8991001007', 52000, 40000, 60, 'Kertas'],
      ['Pulpen Standard AE7', 'PULP-AE7', '8991001002', 3500, 1800, 250, 'ATK'],
      ['Buku Tulis Sidu 38 lbr', 'BUKU-SIDU38', '8991001003', 4500, 3000, 180, 'ATK'],
      ['Map Plastik Kancing', 'MAP-KCG', '8991001004', 3000, 1500, 6, 'ATK'],
      ['Spidol Snowman Hitam', 'SPD-SNW', '8991001008', 9000, 6000, 4, 'ATK'],
      ['Tinta Printer Epson 664', 'TINTA-664', '8991001005', 95000, 78000, 24, 'Tinta'],
      ['Jasa Fotokopi per lembar', 'JASA-FC', '8991001006', 300, 100, 9999, 'Jasa'],
      ['Jasa Jilid Spiral', 'JASA-JLD', '8991001009', 7000, 2000, 9999, 'Jasa'],
    ];
    const prods = {};
    for (const [name, sku, barcode, price, cost, stock, cat] of items) {
      const p = ok(await v.createProduct({ name, sku, barcode, price, cost, stock, categoryId: cats[cat] }), 'prod ' + name);
      if (p) prods[sku] = p.id;
    }
    for (const [name, phone] of [['Budi Santoso', '081234567890'], ['CV Maju Jaya', '0215551234'], ['Sekolah Harapan Bangsa', '0217778899']]) {
      ok(await v.createCustomer({ name, phone }), 'cust ' + name);
    }
    const sup1 = ok(await v.createSupplier({ name: 'PT Sinar Dunia Distribusi', contactPerson: 'Andi', phone: '0213334455', city: 'Jakarta', paymentTerms: 30 }), 'sup1');
    ok(await v.createSupplier({ name: 'UD Tinta Jaya', contactPerson: 'Rina', phone: '0812998877', city: 'Bandung', paymentTerms: 14 }), 'sup2');
    ok(await v.openCashDrawer({ openingBalance: 500000, notes: 'Modal awal shift pagi' }), 'drawer');
    // a few cash sales
    const sales = [[['KRT-A4-80', 2], ['PULP-AE7', 5]], [['TINTA-664', 1]], [['JASA-FC', 120], ['JASA-JLD', 2]], [['BUKU-SIDU38', 10]], [['KRT-F4-70', 1], ['SPD-SNW', 2]]];
    for (const s of sales) {
      const its = s.map(([sku, q]) => ({ productId: prods[sku], quantity: q }));
      ok(await v.createTransaction({ idempotencyKey: crypto.randomUUID(), items: its, discountAmount: 0, payments: [{ method: 'cash', amount: 1000000 }] }), 'trx');
    }
    ok(await v.recordExpense({ category: 'Listrik', amount: 350000, description: 'Token listrik bulan ini' }), 'exp1');
    ok(await v.recordExpense({ category: 'Operasional', amount: 75000, description: 'Galon & kebersihan' }), 'exp2');
    ok(await v.recordIncome({ incomeType: 'Lain-lain', amount: 50000, description: 'Jual kardus bekas' }), 'inc');
    if (sup1) {
      const po = ok(await v.createPurchaseOrder({ supplierId: sup1.id, items: [{ productId: prods['KRT-A4-80'], quantity: 20, unitPrice: 42000 }, { productId: prods['MAP-KCG'], quantity: 50, unitPrice: 1500 }], notes: 'Restock bulanan' }), 'po1');
      ok(await v.createPurchaseOrder({ supplierId: sup1.id, items: [{ productId: prods['KRT-F4-70'], quantity: 10, unitPrice: 40000 }] }), 'po2');
      if (po) {
        const poId = po.id || (po.purchaseOrder && po.purchaseOrder.id);
        const rcv = ok(await v.receiveGoods({ purchaseOrderId: poId, items: [{ productId: prods['KRT-A4-80'], quantity: 20 }, { productId: prods['MAP-KCG'], quantity: 50 }] }), 'receive');
        ok(await v.createSupplierInvoice({ supplierId: sup1.id, purchaseOrderId: poId, dueDate: Date.now() + 30 * 86400000, items: [{ productId: prods['KRT-A4-80'], quantity: 20, unitPrice: 42000 }, { productId: prods['MAP-KCG'], quantity: 50, unitPrice: 1500 }] }), 'sinv');
      }
    }
    // assets
    const ac = ok(await v.assetCategories({}), 'assetcats') || [];
    const list = Array.isArray(ac) ? ac : (ac.categories || ac.items || []);
    log.push('assetcats=' + list.map((c) => c.code + ':' + c.name).join(','));
    if (!list.length) { const c = ok(await v.assetCreateCategory({ code: 'ELK', name: 'Elektronik', defaultMethod: 'STRAIGHT_LINE', defaultUsefulLifeMonths: 48 }), 'acat'); if (c) list.push(c); }
    const byCode = (code) => (list.find((c) => c.code === code) || list[0] || {}).id;
    const today = new Date().toISOString().slice(0, 10);
    if (list.length) {
      ok(await v.assetSetSettings({ openingDate: '2026-01-01' }), 'assetsettings');
      ok(await v.assetRegister({ origin: 'OLD', name: 'Mesin Fotokopi Canon iR 2520', categoryId: byCode('MSN'), brand: 'Canon', condition: 'GOOD', location: 'Toko depan', responsiblePerson: 'Admin Toko', acquisitionDate: '2024-03-10', acquisitionCost: 18000000, residualValue: 2000000, usefulLifeMonths: 60, openingDate: '2026-01-01' }), 'asset old');
      ok(await v.assetRegister({ origin: 'OLD', name: 'Etalase Kaca 2 Pintu', categoryId: byCode('TKO'), condition: 'FAIR', location: 'Toko depan', acquisitionDate: '2023-06-01', acquisitionCost: 3500000, usefulLifeMonths: 96, openingDate: '2026-01-01' }), 'asset old2');
      ok(await v.assetRegister({ origin: 'OLD', name: 'Meja Kasir Kayu', categoryId: byCode('FUR'), condition: 'GOOD', location: 'Meja kasir', acquisitionDate: '2022-01-15', acquisitionCost: 1800000, usefulLifeMonths: 96, openingDate: '2026-01-01' }), 'asset old3');
      ok(await v.assetRegister({ origin: 'NEW', name: 'Laptop Kasir Lenovo V14', categoryId: byCode('ELK'), brand: 'Lenovo', condition: 'GOOD', location: 'Meja kasir', responsiblePerson: 'Siti Kasir', acquisitionDate: today, acquisitionCost: 7500000, usefulLifeMonths: 48, fundingSource: 'CASH', supplierName: 'Toko Komputer Prima' }), 'asset new');
      ok(await v.assetRegister({ origin: 'NEW', name: 'Printer Thermal Epson TM-T82', categoryId: byCode('ELK'), brand: 'Epson', condition: 'GOOD', location: 'Meja kasir', acquisitionDate: today, acquisitionCost: 2300000, usefulLifeMonths: 36, fundingSource: 'CASH' }), 'asset new2');
    }
    // kasir user
    const roles = ok(await v.rolesGetAll({}), 'roles') || [];
    const rl = Array.isArray(roles) ? roles : (roles.roles || []);
    log.push('roles=' + rl.map((r) => r.name).join(','));
    const kasir = rl.find((r) => /kasir|cashier/i.test(r.name));
    if (kasir) ok(await v.usersCreate({ name: 'Siti Kasir', email: 'siti@tokosaya.id', password: 'Kasir1234567', roleId: kasir.id }), 'user');
    return log;
  });
  console.log('seed:', seedLog.join('\n  '));

  // ---------- Login ----------
  await step('login', async () => {
    await page.evaluate(async () => { await window.vyapara.authLogout(); });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(2500);
    await page.locator('input[type="email"]').first().fill('admin@tokosaya.id');
    await page.locator('input[type="password"]').first().fill('Rahasia12345');
    await page.locator('button:has-text("Lupa password?")').click().catch(() => {});
    await shot('a02-login');
    await page.locator('button[type="submit"]').first().click();
    await page.waitForFunction(() => /omzet hari ini/i.test(document.body.innerText || ''), undefined, { timeout: 20000 });
  });

  // ---------- POS: credit sale to customer + reseller ----------
  await step('pos', async () => {
    await nav('Kasir (POS)');
    await shot('c01-pos');
    const search = page.locator('input[placeholder="Cari produk atau layanan…"]');
    await search.fill('Tinta'); await page.waitForTimeout(400);
    await page.locator('button:has-text("Tinta Printer")').first().click();
    await search.fill('Kertas HVS'); await page.waitForTimeout(400);
    await page.locator('button:has-text("Kertas HVS A4")').first().click();
    await search.fill(''); await page.waitForTimeout(300);
    const cust = page.locator('input[placeholder^="Ketik nama / kode"]');
    await cust.fill('CV Maju'); await page.waitForTimeout(900);
    await shot('c02-pos-pelanggan');
    await page.locator('button:has-text("CV Maju Jaya")').first().click().catch(() => {});
    await page.waitForTimeout(600);
    await shot('c03-pos-metode');
  });
  await step('pos-credit', async () => {
    await page.locator('main button', { hasText: /^Kredit$/ }).first().click({ timeout: 4000 });
    await page.waitForTimeout(500);
    await shot('c04-pos-kredit');
    await page.locator('button:has-text("Periksa Pesanan")').click();
    await page.waitForTimeout(900);
    await shot('c05-pos-review');
    await page.locator('button:has-text("Konfirmasi & Bayar")').click();
    await page.waitForTimeout(1800);
    await shot('c06-pos-struk');
    await page.locator('button:has-text("Selesai")').first().click();
    await page.waitForTimeout(600);
  });

  // reseller sale: invoice value higher than POS total -> commission
  await step('pos-reseller', async () => {
    const search = page.locator('input[placeholder="Cari produk atau layanan…"]');
    await search.fill('Kertas HVS'); await page.waitForTimeout(400);
    const card = page.locator('button:has-text("Kertas HVS A4")').first();
    for (let i = 0; i < 5; i++) await card.click();
    await search.fill(''); await page.waitForTimeout(300);
    await page.locator('main button:text-is("Tunai")').first().click();
    await page.waitForTimeout(300);
    await page.locator('input[aria-label="Jumlah bayar"]').fill('300000');
    await page.locator('button:has-text("Periksa Pesanan")').click();
    await page.waitForTimeout(900);
    await page.locator('input[aria-label="Nilai invoice perusahaan"]').fill('300000');
    await page.locator('input[aria-label="Komisi reseller"]').fill('25000');
    await page.locator('input[placeholder="Opsional"]').first().fill('Pak Joko (Reseller)');
    await page.waitForTimeout(500);
    await page.locator('input[placeholder="Opsional"]').first().scrollIntoViewIfNeeded();
    await shot('c07-pos-reseller');
    await page.locator('button:has-text("Konfirmasi & Bayar")').click();
    await page.waitForTimeout(1800);
    await page.locator('button:has-text("Selesai")').first().click();
    await page.waitForTimeout(600);
  });

  const openDlg = async (btnText, name, opts = {}) => {
    await step(name, async () => {
      const b = opts.exact ? page.locator(`main button:text-is("${btnText}")`).first() : page.locator('main button', { hasText: btnText }).first();
      await b.click({ timeout: 5000 });
      await page.waitForTimeout(900);
      await shot(name);
      if (!opts.keep) await closeDialog();
    });
  };
  const openTitle = async (title, name) => {
    await step(name, async () => {
      await page.locator(`main [title="${title}"]`).first().click({ timeout: 5000 });
      await page.waitForTimeout(900);
      await shot(name);
      await closeDialog();
    });
  };
  const newWindow = async (trigger, name) => {
    await step(name, async () => {
      const [win] = await Promise.all([app.waitForEvent('window', { timeout: 10000 }), trigger()]);
      await win.waitForLoadState('domcontentloaded');
      await win.waitForTimeout(2500);
      await win.screenshot({ path: path.join(outDir, name + '.png') });
      console.log('shot', name);
      await win.close();
      await page.waitForTimeout(500);
    });
  };
  const top = async () => page.evaluate(() => { document.querySelectorAll('main, main *').forEach((e) => { if (e.scrollTop) e.scrollTop = 0; }); window.scrollTo(0, 0); });

  // ---------- Tour every page ----------
  await step('dashboard', async () => { await nav('Dashboard'); await shot('b01-dashboard'); });

  await step('pembelian', async () => {
    await nav('Pembelian'); await shot('d01-pembelian');
    await openDlg('Tambah Purchase Order', 'd02-po-baru');
    await openTitle('Lihat detail PO', 'd03-po-detail');
    await openTitle('Terima Barang', 'd04-terima-barang');
  });

  await step('keuangan', async () => {
    await nav('Keuangan'); await shot('e01-keuangan');
    await openDlg('Tutup Dompet Kas', 'e02-tutup-kas');
    await tab('Pemasukan'); await shot('e03-pemasukan');
    await tab('Pengeluaran'); await shot('e04-pengeluaran');
    await page.locator('main button:text-is("Laporan")').first().click(); await page.waitForTimeout(900); await shot('e05-laporan-keuangan');
    await page.locator('main button:text-is("Komisi Reseller")').first().click(); await page.waitForTimeout(1200); await shot('e06-komisi-dashboard');
    for (const [t, n] of [['Penjualan per Reseller', 'e07-komisi-performa'], ['Settlement Komisi', 'e08-komisi-settlement'], ['Rekonsiliasi', 'e09-komisi-rekonsiliasi'], ['Profitabilitas', 'e10-komisi-profit']]) {
      await step(n, async () => { await tab(t); await shot(n); });
    }
  });

  await step('pelanggan', async () => {
    await nav('Pelanggan'); await shot('f01-pelanggan');
    await openDlg('Tambah Pelanggan', 'f02-tambah-pelanggan');
    await step('f03', async () => {
      await page.locator('main [aria-label^="Bayar piutang CV Maju"]').first().click({ timeout: 5000 });
      await page.waitForTimeout(900); await shot('f03-bayar-piutang'); await closeDialog();
    });
    await newWindow(() => page.locator('main [title="Transaksi & Piutang"]').nth(1).click(), 'f04-jendela-pelanggan');
  });

  await step('laporan', async () => {
    await nav('Laporan & Analisis'); await shot('g01-laporan');
    for (const [t, n] of [['Produk Terlaris', 'g02-terlaris'], ['Produk Lambat Gerak', 'g03-lambat'], ['Laba Kotor', 'g04-laba-kotor'], ['Nilai Inventaris', 'g05-nilai-inventaris'], ['Pembelian', 'g06-pembelian'], ['Pengeluaran', 'g07-pengeluaran'], ['Kinerja Kasir', 'g08-kinerja-kasir'], ['Transaksi', 'g09-transaksi'], ['Rekap Shift', 'g10-rekap-shift'], ['Piutang Pelanggan', 'g11-piutang']]) {
      await step(n, async () => { await page.locator(`main button:text-is("${t}")`).first().click(); await page.waitForTimeout(1000); await shot(n); });
    }
  });

  await step('pemasok', async () => {
    await nav('Pemasok'); await shot('h01-pemasok');
    await openDlg('Tambah Pemasok', 'h02-tambah-pemasok');
    await openTitle('Transaksi', 'h03-pemasok-transaksi');
  });
  await step('faktur', async () => {
    await nav('Faktur Pemasok'); await shot('h04-faktur');
    await openDlg('Faktur Baru', 'h05-faktur-baru');
    await nav('Faktur Pemasok');
    await openDlg('Bayar', 'h06-bayar-faktur', { exact: true });
  });
  await step('retur-beli', async () => {
    await nav('Retur Pembelian');
    await page.locator('main button:text-is("Retur")').first().click().catch(() => {});
    await page.waitForTimeout(900);
    await shot('h07-retur-pembelian');
  });

  await step('asset', async () => {
    await nav('Asset Dashboard'); await shot('i01-asset-dashboard');
    await nav('Inventaris Lama'); await shot('i02-inventaris-lama');
    await openDlg('Daftarkan Inventaris Lama', 'i03-daftar-lama');
    await openDlg('Import / Template CSV', 'i04-import-aset');
    await newWindow(() => page.locator('main button:text-is("Detail")').first().click(), 'i05-detail-aset');
    await nav('Inventaris Baru'); await shot('i06-inventaris-baru');
    await openDlg('Daftarkan Inventaris Baru', 'i07-daftar-baru');
    await nav('Penyusutan'); await shot('i08-penyusutan');
    await nav('Pemeliharaan Aset'); await shot('i09-pemeliharaan');
    await nav('Pelepasan Aset'); await shot('i10-pelepasan');
    await nav('Laporan Aset');
    await page.locator('main button:text-is("Tampilkan")').first().click().catch(() => {});
    await page.waitForTimeout(1200); await shot('i11-laporan-aset');
  });

  await step('opname', async () => {
    await nav('Stok Opname'); await shot('j01-opname');
    await page.locator('main input').first().fill('Rak ATK');
    await page.locator('main button:has-text("Buat Sesi Opname")').click(); await page.waitForTimeout(1500);
    page.once('dialog', (d) => d.accept());
    await page.locator('main button:has-text("Tambah Semua Produk")').click().catch(() => {});
    await page.waitForTimeout(1500);
    await shot('j02-opname-sesi');
    await top();
    await tab('Riwayat Opname'); await shot('j03-opname-riwayat');
    await tab('Setelan Alarm Stok'); await shot('j04-alarm-stok');
    await nav('Inventory Valuation'); await shot('j05-valuation');
  });

  await step('offline', async () => { await nav('Offline Sync'); await shot('k01-offline'); });

  await step('produk', async () => {
    await nav('Produk'); await shot('l01-produk');
    await openDlg('Tambah Produk', 'l02-tambah-produk');
    await openDlg('Cetak Label', 'l03-cetak-label');
    await openDlg('Edit', 'l04-edit-produk', { exact: true });
  });
  await step('retur-jual', async () => {
    await nav('Retur Penjualan'); await shot('l05-retur-penjualan');
    page.once('dialog', (d) => d.accept());
    await page.locator('main button:text-is("Retur")').last().click(); await page.waitForTimeout(1500);
    await shot('l06-retur-form');
  });
  await step('penyesuaian', async () => {
    await nav('Penyesuaian Stok');
    await page.locator('main select').first().selectOption({ index: 5 });
    await page.locator('main select').nth(1).selectOption({ index: 1 }).catch(() => {});
    await page.locator('main input[type="number"]').first().fill('2');
    await page.locator('main input[placeholder^="mis. rusak"]').fill('Rusak terkena air');
    await page.locator('main button:has-text("Ajukan Penyesuaian")').click(); await page.waitForTimeout(1200);
    await shot('l07-penyesuaian');
  });
  await step('katalog', async () => {
    await nav('Katalog'); await shot('l08-katalog');
    await tab('Satuan'); await shot('l09-satuan');
  });

  await step('pengaturan', async () => {
    await nav('Pengaturan'); await shot('m01-pengaturan');
    for (const [t, n] of [['Audit Log', 'm02-audit'], ['Printer', 'm03-printer'], ['Backup & Restore', 'm04-backup'], ['Pengguna', 'm05-pengguna'], ['Peran', 'm06-peran'], ['Izin Akses', 'm07-izin']]) {
      await step(n, async () => { await page.locator(`main button:text-is("${t}")`).first().click(); await page.waitForTimeout(1000); await shot(n); });
    }
  });

  // Login as kasir to show limited menu
  await step('kasir', async () => {
    await page.evaluate(async () => { await window.vyapara.authLogout(); });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(2500);
    await page.locator('input[type="email"]').first().fill('siti@tokosaya.id');
    await page.locator('input[type="password"]').first().fill('Kasir1234567');
    await page.locator('button[type="submit"]').first().click();
    await page.waitForTimeout(3000);
    await shot('m08-login-kasir');
  });

  if (DUMP) fs.writeFileSync(path.join(outDir, '_dump.txt'), dumpLines.join('\n'));
  await app.close();
  fs.rmSync(profile, { recursive: true, force: true });
  process.exit(0);
})().catch((e) => { console.error('ERR', e); process.exit(1); });
