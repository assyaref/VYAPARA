// Ambil screenshot asli aplikasi untuk Panduan Singkat.
// Usage (dari root repo, setelah build desktop): node docs/manual/shot-panduan-singkat.cjs
const { _electron: electron } = require('playwright');
const path = require('path');
const os = require('os');
const fs = require('fs');

const root = process.cwd();
const outDir = path.join(root, 'docs', 'manual', 'panduan-singkat');
fs.mkdirSync(outDir, { recursive: true });

(async () => {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'vyapara-panduan-'));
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

  const shot = async (name) => {
    await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(outDir, name + '.png') });
    console.log('shot', name);
  };
  const step = async (label, fn) => {
    try { await fn(); } catch (e) { console.log('[skip]', label, e.message.split('\n')[0]); }
  };
  const nav = async (label) => {
    await page.locator('nav button', { hasText: label }).first().click();
    await page.waitForTimeout(1000);
  };

  // 1. Setup admin pertama kali
  await page.locator('#name').waitFor({ state: 'visible', timeout: 20000 });
  await page.fill('#name', 'Admin Toko');
  await page.fill('#email', 'admin@tokosaya.id');
  await page.fill('#password', 'Rahasia12345');
  await page.fill('#confirm', 'Rahasia12345');
  await shot('01-setup-admin');
  await page.click('button[type="submit"]');
  await page.waitForFunction(() => /omzet hari ini/i.test(document.body.innerText || ''), undefined, { timeout: 20000 });

  // seed data
  await page.evaluate(async () => {
    const v = window.vyapara;
    const items = [
      ['Kertas HVS A4 80gsm', 'KRT-A4-80', '8991001001', 55000, 42000, 100],
      ['Pulpen Standard AE7', 'PULP-AE7', '8991001002', 3500, 1800, 250],
      ['Buku Tulis Sidu 38 lbr', 'BUKU-SIDU38', '8991001003', 4500, 3000, 180],
      ['Map Plastik Kancing', 'MAP-KCG', '8991001004', 3000, 1500, 6],
      ['Tinta Printer Epson 664', 'TINTA-664', '8991001005', 95000, 78000, 24],
      ['Jasa Fotokopi per lembar', 'JASA-FC', '8991001006', 300, 100, 9999],
    ];
    for (const [name, sku, barcode, price, cost, stock] of items) {
      await v.createProduct({ token: '', name, sku, barcode, price, cost, stock });
    }
    await v.createCustomer({ token: '', name: 'Budi Santoso', phone: '081234567890' });
    await v.createCustomer({ token: '', name: 'CV Maju Jaya', phone: '0215551234' });
  });

  // 2. Login (logout lalu tampilkan layar login)
  await step('login', async () => {
    await page.evaluate(async () => { await window.vyapara.authLogout(); });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(2500);
    await page.locator('input[type="email"]').first().fill('admin@tokosaya.id');
    await page.locator('input[type="password"]').first().fill('Rahasia12345');
    await shot('02-login');
    await page.locator('button[type="submit"]').first().click();
    await page.waitForFunction(() => /omzet hari ini/i.test(document.body.innerText || ''), undefined, { timeout: 20000 });
  });

  // 3. Produk
  await step('produk', async () => {
    await nav('Produk');
    await shot('04-produk');
    await page.locator('button:has-text("Tambah Produk")').first().click();
    await page.waitForTimeout(700);
    await shot('04b-tambah-produk');
    await page.keyboard.press('Escape');
    await page.locator('button:has-text("Batal")').first().click({ timeout: 2000 }).catch(() => {});
    await page.waitForTimeout(400);
  });

  // 4. Kasir: tambah ke keranjang + bayar
  await step('pos', async () => {
    await nav('Kasir (POS)');
    const search = page.locator('input[placeholder="Cari produk atau layanan…"]');
    await search.fill('Kertas');
    await page.waitForTimeout(500);
    await page.locator('button:has-text("Kertas HVS A4")').first().click();
    await search.fill('Pulpen');
    await page.waitForTimeout(500);
    await page.locator('button:has-text("Pulpen Standard")').first().click();
    await page.locator('button:has-text("Pulpen Standard")').first().click();
    await search.fill('');
    await page.waitForTimeout(400);
    await shot('05-kasir-keranjang');
    await page.locator('input[aria-label="Jumlah bayar"]').fill('100000');
    await shot('06-kasir-bayar');
    await page.locator('button:has-text("Periksa Pesanan")').click();
    await page.waitForTimeout(900);
    await shot('07-kasir-konfirmasi');
    await page.locator('button:has-text("Konfirmasi & Bayar")').click();
    await page.waitForTimeout(1800);
    await shot('08-kasir-struk');
    await page.locator('button:has-text("Selesai")').first().click();
    await page.waitForTimeout(500);
  });

  // 5. Dashboard setelah ada transaksi
  await step('dashboard', async () => { await nav('Dashboard'); await shot('03-dashboard'); });
  await step('pelanggan', async () => { await nav('Pelanggan'); await shot('09-pelanggan'); });
  await step('retur', async () => { await nav('Retur Penjualan'); await shot('10-retur'); });
  await step('stok', async () => { await nav('Penyesuaian Stok'); await shot('11-penyesuaian-stok'); });
  await step('opname', async () => { await nav('Stok Opname'); await shot('12-stok-opname'); });
  await step('laporan', async () => { await nav('Laporan & Analisis'); await shot('13-laporan'); });
  await step('pengaturan', async () => {
    await nav('Pengaturan');
    await page.locator('button:has-text("Backup & Restore")').first().click();
    await shot('14-backup');
    await page.locator('button:has-text("Printer")').first().click();
    await shot('15-printer');
  });

  await app.close();
  fs.rmSync(profile, { recursive: true, force: true });
  process.exit(0);
})().catch((e) => { console.error('ERR', e); process.exit(1); });
