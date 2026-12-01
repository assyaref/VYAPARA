#!/usr/bin/env node
// VYAPARA client demo — runs everything locally on this laptop (no internet needed).
//
//   node scripts/demo/demo.mjs prepare [--store "Nama Toko"]   build + fresh demo data (run the day before)
//   node scripts/demo/demo.mjs start [--lan]                    start server, owner dashboard and the cashier app
//
// Everything lives in .demo/ (git-ignored): sync-server DB, cashier profile, logins.
// The cashier app uses its own profile, so your normal VYAPARA data is never touched.
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
// Overridable for testing a second demo next to a running one.
const DEMO = process.env.VYAPARA_DEMO_DIR ? path.resolve(process.env.VYAPARA_DEMO_DIR) : path.join(ROOT, '.demo');
const STATE = path.join(DEMO, 'state.json');
const SERVER_BUNDLE = path.join(DEMO, 'sync-server.mjs');
const PROFILE = path.join(DEMO, 'cashier-profile');
const SYNC_PORT = Number(process.env.VYAPARA_DEMO_SYNC_PORT ?? 8787);
const DASH_PORT = Number(process.env.VYAPARA_DEMO_DASH_PORT ?? 5180);
const SYNC_URL = `http://127.0.0.1:${SYNC_PORT}`;
const ELECTRON = path.join(ROOT, 'node_modules', 'electron', 'dist', process.platform === 'win32' ? 'electron.exe' : 'electron');
const DESKTOP_MAIN = path.join(ROOT, 'apps', 'desktop', 'out', 'main', 'main.js');

const args = process.argv.slice(2);
const command = args[0];
const flag = (name) => args.includes(`--${name}`);
const option = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};

const log = (msg) => console.log(`\x1b[36m[demo]\x1b[0m ${msg}`);
const fail = (msg) => {
  console.error(`\x1b[31m[demo] ${msg}\x1b[0m`);
  process.exit(1);
};

// ---------------------------------------------------------------------------
// helpers

function run(label, file, argv, cwd = ROOT) {
  log(label);
  const r = spawnSync(process.execPath, [file, ...argv], { cwd, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' });
  if (r.status !== 0) {
    console.error(r.stdout?.slice(-3000), r.stderr?.slice(-3000));
    fail(`${label} gagal`);
  }
}

function serverEnv(state) {
  return {
    ...process.env,
    SYNC_DB_PATH: path.join(DEMO, 'sync-server.db'),
    SYNC_ENROLLMENT_SECRET: state.enrollmentSecret,
    SYNC_ADMIN_TOKEN: state.adminToken,
    HOST: '127.0.0.1',
    PORT: String(SYNC_PORT),
    NODE_PATH: path.join(ROOT, 'node_modules'),
  };
}

function startServer(state) {
  const child = spawn(process.execPath, [SERVER_BUNDLE], { cwd: ROOT, env: serverEnv(state), stdio: ['ignore', 'pipe', 'pipe'] });
  child.stderr.on('data', (d) => process.stderr.write(`[sync-server] ${d}`));
  return child;
}

async function waitFor(url, tries = 60) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`${url} tidak merespons`);
}

async function portInUse(port) {
  try {
    await fetch(`http://127.0.0.1:${port}/`, { signal: AbortSignal.timeout(800) });
    return true;
  } catch (e) {
    return !(e?.cause?.code === 'ECONNREFUSED');
  }
}

async function api(method, pathname, body, token) {
  const res = await fetch(`${SYNC_URL}${pathname}`, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.ok) throw new Error(`${method} ${pathname} → ${res.status} ${JSON.stringify(json.error ?? json)}`);
  return json.data;
}

const secret = (n = 18) => randomBytes(n).toString('base64url');
// Readable but random test password (letters + digits), e.g. "kasir-7f3k9q2m"
const password = (prefix) => `${prefix}-${randomBytes(6).toString('hex')}`;

// ---------------------------------------------------------------------------
// demo catalogue (ATK / fotokopi shop). Items with stock < 20 are deliberately low and
// get no history sales; the others start high enough to absorb three weeks of sales.

const CATEGORIES = ['Kertas', 'Alat Tulis', 'Perlengkapan Kantor'];

const PRODUCTS = [
  { name: 'Kertas HVS A4 70gr (rim)', sku: 'HVS-A4-70', price: 52000, cost: 44000, stock: 420, category: 'Kertas' },
  { name: 'Kertas HVS F4 70gr (rim)', sku: 'HVS-F4-70', price: 56000, cost: 47500, stock: 260, category: 'Kertas' },
  { name: 'Pulpen Standard AE7 Hitam', sku: 'PEN-AE7-H', price: 3000, cost: 1800, stock: 900, category: 'Alat Tulis' },
  { name: 'Pensil 2B Faber-Castell', sku: 'PSL-2B', price: 4000, cost: 2600, stock: 700, category: 'Alat Tulis' },
  { name: 'Buku Tulis 38 lbr', sku: 'BT-38', price: 4500, cost: 3100, stock: 900, category: 'Kertas' },
  { name: 'Map Plastik Kancing', sku: 'MAP-KCG', price: 4000, cost: 2300, stock: 8, category: 'Perlengkapan Kantor' },
  { name: 'Spidol Whiteboard Snowman', sku: 'SPD-WB', price: 8500, cost: 5600, stock: 380, category: 'Alat Tulis' },
  { name: 'Lakban Bening 2 inch', sku: 'LKB-2IN', price: 12000, cost: 8500, stock: 5, category: 'Perlengkapan Kantor' },
  { name: 'Tip-Ex Kertas', sku: 'TPX-KRT', price: 9000, cost: 6000, stock: 320, category: 'Alat Tulis' },
  { name: 'Amplop Coklat F4', sku: 'AMP-F4', price: 1500, cost: 800, stock: 3, category: 'Kertas' },
  { name: 'Stapler HD-10 + Isi', sku: 'STP-HD10', price: 18000, cost: 12500, stock: 160, category: 'Perlengkapan Kantor' },
  { name: 'Penggaris Besi 30 cm', sku: 'PGR-30', price: 7500, cost: 4800, stock: 260, category: 'Alat Tulis' },
];

// ---------------------------------------------------------------------------

async function prepare() {
  const store = option('store', 'Toko ATK Sinar Jaya');
  if (await portInUse(SYNC_PORT)) fail(`Port ${SYNC_PORT} sedang dipakai. Tutup demo/server lain dulu.`);

  log(`Menyiapkan demo baru untuk "${store}"`);
  fs.rmSync(DEMO, { recursive: true, force: true });
  fs.mkdirSync(DEMO, { recursive: true });

  run('Build server sync…', path.join(ROOT, 'node_modules/rolldown/bin/cli.mjs'), [
    'apps/sync-server/src/cli.ts', '--platform', 'node', '--format', 'esm', '--external', 'better-sqlite3', '--file', SERVER_BUNDLE,
  ]);
  run('Build Owner Dashboard…', path.join(ROOT, 'node_modules/vite/bin/vite.js'), ['build', 'apps/web']);
  run('Build tampilan kasir…', path.join(ROOT, 'node_modules/vite/bin/vite.js'), ['build'], path.join(ROOT, 'apps/desktop'));
  run('Build proses kasir…', path.join(ROOT, 'node_modules/electron-vite/bin/electron-vite.js'), ['build'], path.join(ROOT, 'apps/desktop'));

  const state = {
    store,
    createdAt: new Date().toISOString(),
    enrollmentSecret: secret(24),
    adminToken: secret(24),
    cashier: { name: 'Admin Toko', email: 'admin@toko.demo', password: password('kasir') },
    owner: { username: 'owner', password: password('owner'), displayName: 'Pemilik Toko' },
  };

  const server = startServer(state);
  let electronApp;
  try {
    await waitFor(`${SYNC_URL}/v1/sync/health`);
    log('Server sync jalan');

    const license = await api('POST', '/admin/licenses', { organizationName: store, maxActivations: 2, notes: 'demo' }, state.adminToken);
    state.organizationId = license.organizationId;
    await api('POST', '/admin/owners', { organizationId: license.organizationId, ...state.owner }, state.adminToken);
    log('Lisensi dan akun owner dibuat');

    // --- cashier app: activate, set up admin, products, history, connect sync ---
    const { _electron: electron } = require('playwright');
    const errors = [];
    let page;
    const openCashier = async () => {
      electronApp = await electron.launch({
        executablePath: ELECTRON,
        args: ['--no-sandbox', `--user-data-dir=${PROFILE}`, DESKTOP_MAIN],
        env: { ...process.env, NODE_ENV: 'production', VYAPARA_FORCE_LICENSE: '1' },
        timeout: 60000,
      });
      page = await electronApp.firstWindow({ timeout: 60000 });
      page.on('pageerror', (e) => errors.push(e.message));
    };
    const closeCashier = async () => {
      await electronApp.close();
      electronApp = undefined;
    };
    await openCashier();
    const body = () => page.evaluate(() => document.body.innerText || '');

    const call = (method, input) =>
      page.evaluate(async ([m, i]) => {
        const res = await window.vyapara[m](i);
        if (!res?.ok) throw new Error(`${m}: ${res?.error?.message ?? JSON.stringify(res)}`);
        return res.data;
      }, [method, input]);

    // The app may ask for the license before or after the admin setup; handle both orders.
    const activateOnScreen = async () => {
      await page.fill('#license-server', SYNC_URL);
      await page.fill('#license-serial', license.key);
      await page.fill('#license-org', store);
      await page.locator('button:has-text("Aktivasi Sekarang")').click();
      await page.waitForSelector('#license-serial', { state: 'detached', timeout: 20000 });
      log('Lisensi kasir aktif');
    };
    const screen = () =>
      page.waitForFunction(() => {
        if (document.querySelector('#license-serial')) return 'license';
        if (document.querySelector('#confirm')) return 'setup';
        if (/omzet hari ini/i.test(document.body.innerText || '')) return 'home';
        return false;
      }, undefined, { timeout: 30000 }).then((h) => h.jsonValue());

    let current = await screen();
    if (current === 'license') {
      await activateOnScreen();
      current = await screen();
    }
    if (current === 'setup') {
      await page.fill('#name', state.cashier.name);
      await page.fill('#email', state.cashier.email);
      await page.fill('#password', state.cashier.password);
      await page.fill('#confirm', state.cashier.password);
      await page.click('button[type="submit"]');
      await page.waitForSelector('#confirm', { state: 'detached', timeout: 20000 });
      log('Admin kasir dibuat');
      current = await screen();
    }
    if (current === 'license') {
      await activateOnScreen();
      current = await screen();
    }
    const lic = await call('getLicenseStatus', {});
    if (lic?.state !== 'licensed' || lic.organizationId !== state.organizationId) {
      await call('activateLicense', { licenseKey: license.key, serverUrl: SYNC_URL, organizationName: store });
      log('Lisensi kasir aktif');
    }
    if (current !== 'home') {
      await page.waitForFunction(() => /omzet hari ini/i.test(document.body.innerText || ''), undefined, { timeout: 20000 });
    }

    // A fresh install ships with some default categories; reuse them, create the rest.
    const existing = await call('getCategories', {});
    const categoryIds = {};
    for (const name of CATEGORIES) {
      const found = (Array.isArray(existing) ? existing : []).find((c) => String(c.name).toLowerCase() === name.toLowerCase());
      categoryIds[name] = found ? found.id : (await call('createCategory', { name })).id;
    }
    const products = [];
    for (const { category, ...p } of PRODUCTS) {
      const created = await call('createProduct', { ...p, categoryId: categoryIds[category], barcode: `899${String(products.length + 1).padStart(10, '0')}` });
      products.push({ id: created.id, name: created.name ?? p.name, price: p.price, cost: p.cost, history: p.stock >= 20 });
    }
    log(`${products.length} produk dibuat`);

    // --- sales history, made by the cashier itself (one source of truth for both screens) ---
    // Every sale goes through the real POS service, then its date is moved back. Low-stock
    // items are kept out of the history so they stay low.
    let seed = 7;
    const rand = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
    const sellable = products.filter((p) => p.history);
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const cutoff = now.getTime() - 15 * 60_000; // today: only sales up to ~15 minutes ago
    const plan = [];
    for (let day = 21; day >= 0; day--) {
      const dayStart = startOfToday - day * 86_400_000;
      const weekend = [0, 6].includes(new Date(dayStart).getDay());
      const count = Math.round((weekend ? 6 : 12) + rand() * 10);
      const times = Array.from({ length: count }, () => dayStart + (8 + rand() * 12) * 3_600_000)
        .filter((t) => t <= cutoff)
        .sort((x, y) => x - y);
      for (const t of times) {
        const picked = new Map();
        for (let k = 0, n = 1 + Math.floor(rand() * 3); k < n; k++) {
          const p = sellable[Math.floor(rand() * sellable.length)];
          picked.set(p.id, (picked.get(p.id) ?? 0) + 1 + Math.floor(rand() * (p.price < 10000 ? 4 : 2)));
        }
        const total = [...picked].reduce((sum, [id, q]) => sum + products.find((p) => p.id === id).price * q, 0);
        const method = ['cash', 'cash', 'cash', 'qris', 'qris', 'transfer'][Math.floor(rand() * 6)];
        plan.push({ at: new Date(t).toISOString(), items: [...picked].map(([productId, quantity]) => ({ productId, quantity })), method, total });
      }
    }
    const made = [];
    for (const sale of plan) {
      const pay = sale.method === 'cash' ? Math.ceil(sale.total / 5000) * 5000 : sale.total;
      const tx = await call('createTransaction', { items: sale.items, discountAmount: 0, payments: [{ method: sale.method, amount: pay }] });
      made.push({ id: tx.id, at: sale.at });
    }
    const todayCount = plan.filter((p) => Date.parse(p.at) >= startOfToday).length;
    log(`${made.length} transaksi dibuat lewat kasir (${todayCount} di antaranya hari ini)`);
    await closeCashier();

    // --- move those sales (and the opening stock) back in time, in the cashier DB ---
    {
      const Database = require('better-sqlite3');
      const db = new Database(path.join(PROFILE, 'database', 'vyapara.db'));
      db.pragma('busy_timeout = 5000');
      const openingAt = new Date(startOfToday - 22 * 86_400_000 + 7 * 3_600_000).toISOString();
      const ymd = (iso) => {
        const d = new Date(iso);
        return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
      };
      const patchPayload = (json, fields) => JSON.stringify({ ...JSON.parse(json), ...fields });
      const getTx = db.prepare('SELECT transaction_number FROM transactions WHERE id = ?');
      const setTx = db.prepare('UPDATE transactions SET created_at = ?, transaction_number = ? WHERE id = ?');
      const setMoves = db.prepare("UPDATE stock_movements SET created_at = ?, notes = ? WHERE reference_type = 'transaction' AND reference_id = ?");
      const saleOutbox = db.prepare("SELECT id, payload FROM sync_outbox WHERE event_type = 'sale.created' AND aggregate_id = ?");
      const moveOutbox = db.prepare("SELECT id, payload FROM sync_outbox WHERE event_type = 'inventory.movement.recorded' AND json_extract(payload, '$.referenceId') = ?");
      const setOutbox = db.prepare('UPDATE sync_outbox SET created_at = ?, payload = ? WHERE id = ?');
      db.transaction(() => {
        // opening stock (product creation) happened "before" the history
        db.prepare("UPDATE stock_movements SET created_at = ? WHERE reference_type IS NOT 'transaction'").run(openingAt);
        const opening = db
          .prepare("SELECT id, payload FROM sync_outbox WHERE event_type = 'inventory.movement.recorded' AND json_extract(payload, '$.referenceType') IS NOT 'transaction'")
          .all();
        for (const row of opening) setOutbox.run(openingAt, patchPayload(row.payload, { createdAt: openingAt }), row.id);
        for (const { id, at } of made) {
          const old = getTx.get(id).transaction_number;
          const number = `INV-${ymd(at)}-${old.split('-').pop()}`;
          setTx.run(at, number, id);
          setMoves.run(at, `Penjualan ${number}`, id);
          for (const row of saleOutbox.all(id)) setOutbox.run(at, patchPayload(row.payload, { createdAt: at, transactionNumber: number }), row.id);
          for (const row of moveOutbox.all(id)) setOutbox.run(at, patchPayload(row.payload, { createdAt: at }), row.id);
        }
      })();
      db.close();
      log('Tanggal riwayat diatur mundur 3 minggu');
    }

    run('Dummy data untuk semua laporan & analitikΓÇª', path.join(ROOT, 'scripts/demo/seed-reports.cjs'), [
      '--db', path.join(PROFILE, 'database', 'vyapara.db'),
    ]);

    // --- reopen, connect to the sync server and send everything ---
    await openCashier();
    await page.waitForFunction(() => /omzet hari ini/i.test(document.body.innerText || ''), undefined, { timeout: 30000 });
    await call('syncEnroll', { apiBaseUrl: SYNC_URL, enrollmentSecret: state.enrollmentSecret, deviceName: 'Kasir Utama' });
    log('Kasir tersambung ke server sync, mengirim data…');
    await call('syncTrigger', {});
    let pending = -1;
    for (let i = 0; i < 240; i++) {
      const st = await call('syncGetStatus', {});
      pending = Number(st?.pendingCount ?? 0);
      if (i > 2 && pending === 0 && !st?.inProgress) break;
      if (i % 4 === 3) await call('syncTrigger', {}).catch(() => {});
      await new Promise((r) => setTimeout(r, 500));
    }
    if (pending !== 0) log(`Peringatan: masih ${pending} data belum terkirim`);
    const recaps = await call('reportShiftRecap', {
      token: '',
      startDate: startOfToday - 30 * 86400000,
      endDate: Date.now(),
    });
    const openShifts = recaps.filter((r) => r.status === 'open').length;
    log(`Rekap shift: ${recaps.length} shift (${openShifts} masih terbuka)`);
    if (!recaps.length) log('PERINGATAN: rekap shift kosong — jalankan prepare lagi');

    // --- Inventaris & Aset: fixed assets + one stock opname in progress ---
    // Runs after the sync on purpose: fixed assets are local only, and the opname is left
    // unfinalized, so stock (and therefore the owner dashboard) is not changed.
    {
      const ym = (n) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
      const day = (n) => `${ym(n)}-01`;
      const ymdLocal = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const todayIso = new Date().toISOString().slice(0, 10); // service validates against UTC
      await call('assetSetSettings', { openingDate: day(6) });
      const reg = (input) => call('assetRegister', input);
      const pc = await reg({ origin: 'OLD', name: 'Komputer Kasir Utama', categoryId: 'acat-elektronik', brand: 'Dell', model: 'OptiPlex 3080', serialNumber: 'DL3080-7781', location: 'Toko Utama', responsiblePerson: 'Rina', acquisitionDate: day(40), acquisitionCost: 9_800_000 });
      await reg({ origin: 'OLD', name: 'Meja Kasir Kayu Jati', categoryId: 'acat-furnitur', location: 'Toko Utama', responsiblePerson: 'Rina', acquisitionDate: day(30), acquisitionCost: 4_200_000 });
      await reg({ origin: 'OLD', name: 'Sepeda Motor Operasional', categoryId: 'acat-kendaraan', brand: 'Honda', model: 'Vario 125', serialNumber: 'MH1JM-221', location: 'Gudang', responsiblePerson: 'Agus', acquisitionDate: day(26), acquisitionCost: 22_500_000, residualValue: 4_500_000 });
      await reg({ origin: 'OLD', name: 'AC Split 1 PK', categoryId: 'acat-elektronik', brand: 'Daikin', location: 'Toko Utama', responsiblePerson: 'Rina', acquisitionDate: day(57), acquisitionCost: 5_600_000 });
      await reg({ origin: 'OLD', name: 'Rak Display Besi 5 Susun', categoryId: 'acat-toko', location: 'Toko Utama', acquisitionDate: day(20), acquisitionCost: 3_150_000 });
      const laptop = await reg({ origin: 'NEW', name: 'Laptop Admin Keuangan', categoryId: 'acat-elektronik', brand: 'Lenovo', model: 'ThinkPad E14', serialNumber: 'PF3K9Z', location: 'Kantor', responsiblePerson: 'Sari', acquisitionDate: day(5), acquisitionCost: 12_750_000, fundingSource: 'BANK', supplierName: 'PT Mitra Komputer', purchaseInvoiceNumber: 'INV-MK-0421', paymentReference: 'TRF-BCA-88231' });
      await reg({ origin: 'NEW', name: 'Printer Label Barcode', categoryId: 'acat-toko', brand: 'Zebra', model: 'ZD230', location: 'Gudang', responsiblePerson: 'Agus', acquisitionDate: day(3), acquisitionCost: 3_450_000, fundingSource: 'CASH' });
      await reg({ origin: 'NEW', name: 'Mesin Fotocopy A3', categoryId: 'acat-mesin', brand: 'Canon', model: 'iR 2625', location: 'Toko Utama', responsiblePerson: 'Rina', acquisitionDate: day(2), acquisitionCost: 28_500_000, residualValue: 2_500_000, fundingSource: 'PAYABLE', supplierName: 'CV Sinar Office', purchaseInvoiceNumber: 'SO-2026-118' });
      const scanner = await reg({ origin: 'NEW', name: 'Scanner Dokumen', categoryId: 'acat-elektronik', brand: 'Epson', location: 'Kantor', acquisitionDate: day(4), acquisitionCost: 2_300_000, fundingSource: 'CASH' });
      const run = await call('assetRunDepreciation', { period: ym(1) });
      await call('assetTransfer', { assetId: laptop.id, toLocation: 'Kantor Cabang 2', toPerson: 'Dimas', reason: 'Penugasan admin cabang' });
      await call('assetAddMaintenance', { assetId: pc.id, maintenanceDate: day(1), maintenanceType: 'PREVENTIVE', description: 'Pembersihan & ganti thermal paste', vendor: 'Servis Mandiri', cost: 150_000, nextDueDate: ymdLocal(new Date(Date.now() + 60 * 86_400_000)) });
      await call('assetDispose', { assetId: scanner.id, disposalDate: todayIso, disposalType: 'SALE', proceeds: 1_500_000, proceedsAccount: 'CASH', buyer: 'Toko Sebelah', reason: 'Diganti printer multifungsi' });

      const opname = await call('createStockOpname', { location: 'Toko Utama', notes: 'Opname bulanan' });
      await call('bulkAddOpnameItems', { opnameId: opname.id });
      const counted = products.filter((p) => p.history).slice(0, 3);
      const items = (await call('opnameValuation', { opnameId: opname.id })).items;
      const deltas = [-2, 3, -1];
      for (const [i, p] of counted.entries()) {
        const item = items.find((it) => it.productId === p.id);
        if (item) await call('saveOpnameItem', { opnameId: opname.id, productId: p.id, physicalStock: Math.max(0, item.systemStock + deltas[i]) });
      }
      const dash = await call('assetDashboard', {});
      log(`Aset tetap: 9 aset (5 lama, 4 baru), ${run.entriesPosted} periode penyusutan diposting, 1 aset dijual`);
      log(`Nilai buku aset Rp ${dash.kpis.totalBookValue.toLocaleString('id-ID')} • modal persediaan Rp ${dash.kpis.totalInventoryCapital.toLocaleString('id-ID')}`);
      log(`Stok opname ${opname.opnameNumber} sedang dihitung (3 produk berselisih, belum difinalisasi)`);
    }

    const text = await body();
    if (errors.length) log(`Peringatan: ${errors.length} error halaman: ${errors[0]}`);
    if (!/omzet/i.test(text)) log('Peringatan: dashboard kasir tidak terdeteksi');
    await closeCashier();

    // --- check both screens agree for today ---
    const cdb = new (require('better-sqlite3'))(path.join(PROFILE, 'database', 'vyapara.db'), { readonly: true });
    const local = cdb
      .prepare("SELECT COUNT(*) AS n, COALESCE(SUM(total_amount), 0) AS total FROM transactions WHERE status = 'completed' AND created_at >= ?")
      .get(new Date(startOfToday).toISOString());
    cdb.close();
    const login = await api('POST', '/v1/owner/login', { username: state.owner.username, password: state.owner.password });
    const today = new Date();
    const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const summary = await api('GET', `/v1/owner/summary?from=${iso(today)}&to=${iso(today)}&tz=${-today.getTimezoneOffset()}`, undefined, login.token);
    state.check = { todayTransactions: summary.totals.transactions, todayNetSales: summary.totals.netSales, lowStock: summary.lowStock.length, shiftRecaps: recaps.length };
    log(`Kasir hari ini: ${local.n} transaksi, Rp ${local.total.toLocaleString('id-ID')}`);
    log(`Dashboard hari ini: ${summary.totals.transactions} transaksi, Rp ${summary.totals.netSales.toLocaleString('id-ID')}, ${summary.lowStock.length} produk stok menipis`);
    if (local.n !== summary.totals.transactions || local.total !== summary.totals.grossSales) {
      log('PERINGATAN: angka kasir dan dashboard belum sama — jalankan prepare lagi');
    } else {
      log('Angka kasir dan dashboard sama ✓');
    }
  } finally {
    if (electronApp) await electronApp.close().catch(() => {});
    server.kill();
  }

  fs.writeFileSync(STATE, JSON.stringify(state, null, 2));
  fs.writeFileSync(
    path.join(DEMO, 'LOGIN-DEMO.txt'),
    [
      `VYAPARA demo — ${state.store}`,
      `Dibuat: ${new Date().toLocaleString('id-ID')}`,
      '',
      'APLIKASI KASIR',
      `  Email    : ${state.cashier.email}`,
      `  Password : ${state.cashier.password}`,
      '',
      `OWNER DASHBOARD  (http://localhost:${DASH_PORT})`,
      `  Username : ${state.owner.username}`,
      `  Password : ${state.owner.password}`,
      '',
      'Akun ini hanya ada di laptop ini untuk demo.',
    ].join(os.EOL),
  );
  log('Selesai. Login tersimpan di .demo/LOGIN-DEMO.txt');
  log('Saat demo jalankan: node scripts/demo/demo.mjs start');
}

// ---------------------------------------------------------------------------

function lanAddress() {
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list ?? []) if (a.family === 'IPv4' && !a.internal) return a.address;
  }
  return null;
}

async function start() {
  if (!fs.existsSync(STATE)) fail('Belum disiapkan. Jalankan dulu: node scripts/demo/demo.mjs prepare');
  const state = JSON.parse(fs.readFileSync(STATE, 'utf8'));
  for (const port of [SYNC_PORT, DASH_PORT]) {
    if (await portInUse(port)) fail(`Port ${port} sedang dipakai. Tutup demo yang masih jalan dulu.`);
  }
  const children = [];
  const stopAll = () => {
    for (const c of children) if (!c.killed) c.kill();
  };
  process.on('SIGINT', () => {
    stopAll();
    process.exit(0);
  });

  try {
    await launchAll(state, children);
  } catch (e) {
    stopAll();
    throw e;
  }
}

async function launchAll(state, children) {
  const stopAll = () => {
    for (const c of children) if (!c.killed) c.kill();
  };
  children.push(startServer(state));
  await waitFor(`${SYNC_URL}/v1/sync/health`);
  log('Server sync jalan');

  const lan = flag('lan');
  const preview = spawn(
    process.execPath,
    [path.join(ROOT, 'node_modules/vite/bin/vite.js'), 'preview', 'apps/web', '--port', String(DASH_PORT), '--strictPort', '--host', lan ? '0.0.0.0' : '127.0.0.1'],
    { cwd: ROOT, env: { ...process.env, SYNC_SERVER_URL: SYNC_URL }, stdio: ['ignore', 'pipe', 'pipe'] },
  );
  children.push(preview);
  await waitFor(`http://127.0.0.1:${DASH_PORT}/`);
  log(`Owner Dashboard: http://localhost:${DASH_PORT}`);
  const ip = lan ? lanAddress() : null;
  if (ip) log(`Dari HP (Wi-Fi yang sama): http://${ip}:${DASH_PORT}`);

  const cashier = spawn(ELECTRON, [`--user-data-dir=${PROFILE}`, DESKTOP_MAIN], {
    cwd: ROOT,
    env: { ...process.env, NODE_ENV: 'production', VYAPARA_FORCE_LICENSE: '1' },
    stdio: 'ignore',
  });
  children.push(cashier);
  log('Aplikasi kasir dibuka');

  if (!flag('no-browser') && process.platform === 'win32') {
    spawn('cmd', ['/c', 'start', '', `http://localhost:${DASH_PORT}`], { stdio: 'ignore', detached: true }).unref();
  }

  console.log('');
  console.log(fs.readFileSync(path.join(DEMO, 'LOGIN-DEMO.txt'), 'utf8'));
  console.log('');
  log('Demo berjalan. Tutup aplikasi kasir atau tekan Ctrl+C untuk berhenti.');

  cashier.on('exit', () => {
    log('Aplikasi kasir ditutup — menghentikan server dan dashboard.');
    stopAll();
    process.exit(0);
  });
}

if (command === 'prepare') {
  prepare().catch((e) => fail(e?.stack ?? String(e)));
} else if (command === 'start') {
  start().catch((e) => fail(e?.stack ?? String(e)));
} else {
  console.log('Pakai: node scripts/demo/demo.mjs prepare [--store "Nama Toko"]');
  console.log('       node scripts/demo/demo.mjs start [--lan] [--no-browser]');
  process.exit(command ? 1 : 0);
}
