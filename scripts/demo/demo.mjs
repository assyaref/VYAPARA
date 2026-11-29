#!/usr/bin/env node
// VYAPARA client demo — runs everything locally on this laptop (no internet needed).
//
//   node scripts/demo/demo.mjs prepare [--store "Nama Toko"]   build + fresh demo data (run the day before)
//   node scripts/demo/demo.mjs start [--lan]                    start server, owner dashboard and the cashier app
//
// Everything lives in .demo/ (git-ignored): sync-server DB, cashier profile, logins.
// The cashier app uses its own profile, so your normal VYAPARA data is never touched.
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DEMO = path.join(ROOT, '.demo');
const STATE = path.join(DEMO, 'state.json');
const SERVER_BUNDLE = path.join(DEMO, 'sync-server.mjs');
const PROFILE = path.join(DEMO, 'cashier-profile');
const SYNC_PORT = 8787;
const DASH_PORT = 5180;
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
// demo catalogue (ATK / fotokopi shop). Low stock items are deliberate.

const PRODUCTS = [
  { name: 'Kertas HVS A4 70gr (rim)', sku: 'HVS-A4-70', price: 52000, cost: 44000, stock: 60 },
  { name: 'Kertas HVS F4 70gr (rim)', sku: 'HVS-F4-70', price: 56000, cost: 47500, stock: 35 },
  { name: 'Pulpen Standard AE7 Hitam', sku: 'PEN-AE7-H', price: 3000, cost: 1800, stock: 240 },
  { name: 'Pensil 2B Faber-Castell', sku: 'PSL-2B', price: 4000, cost: 2600, stock: 150 },
  { name: 'Buku Tulis 38 lbr', sku: 'BT-38', price: 4500, cost: 3100, stock: 300 },
  { name: 'Map Plastik Kancing', sku: 'MAP-KCG', price: 4000, cost: 2300, stock: 8 },
  { name: 'Spidol Whiteboard Snowman', sku: 'SPD-WB', price: 8500, cost: 5600, stock: 45 },
  { name: 'Lakban Bening 2 inch', sku: 'LKB-2IN', price: 12000, cost: 8500, stock: 5 },
  { name: 'Tip-Ex Kertas', sku: 'TPX-KRT', price: 9000, cost: 6000, stock: 40 },
  { name: 'Amplop Coklat F4', sku: 'AMP-F4', price: 1500, cost: 800, stock: 3 },
  { name: 'Stapler HD-10 + Isi', sku: 'STP-HD10', price: 18000, cost: 12500, stock: 20 },
  { name: 'Penggaris Besi 30 cm', sku: 'PGR-30', price: 7500, cost: 4800, stock: 30 },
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

    // --- cashier app: activate, set up admin, products, connect sync, sell ---
    const { _electron: electron } = require('playwright');
    electronApp = await electron.launch({
      executablePath: ELECTRON,
      args: ['--no-sandbox', `--user-data-dir=${PROFILE}`, DESKTOP_MAIN],
      env: { ...process.env, NODE_ENV: 'production', VYAPARA_FORCE_LICENSE: '1' },
      timeout: 60000,
    });
    const page = await electronApp.firstWindow({ timeout: 60000 });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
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

    const products = [];
    for (const p of PRODUCTS) {
      const created = await call('createProduct', { ...p, barcode: `899${String(products.length + 1).padStart(10, '0')}` });
      products.push({ id: created.id, name: created.name ?? p.name, price: p.price, cost: p.cost });
    }
    log(`${products.length} produk dibuat`);

    await call('syncEnroll', { apiBaseUrl: SYNC_URL, enrollmentSecret: state.enrollmentSecret, deviceName: 'Kasir Utama' });
    log('Kasir tersambung ke server sync');

    // A few sales "earlier today" so today's numbers are not empty.
    const todaySales = [
      { items: [[0, 2], [2, 5]], method: 'cash', pay: 120000 },
      { items: [[4, 10], [3, 4]], method: 'qris' },
      { items: [[6, 2], [8, 1]], method: 'cash', pay: 30000 },
      { items: [[1, 1], [10, 1]], method: 'transfer' },
      { items: [[5, 3], [11, 2]], method: 'cash', pay: 50000 },
      { items: [[0, 1]], method: 'qris' },
    ];
    for (const s of todaySales) {
      const items = s.items.map(([i, quantity]) => ({ productId: products[i].id, quantity }));
      const total = s.items.reduce((sum, [i, q]) => sum + products[i].price * q, 0);
      await call('createTransaction', { items, discountAmount: 0, payments: [{ method: s.method, amount: s.pay ?? total }] });
    }
    log(`${todaySales.length} transaksi hari ini dibuat`);

    await call('syncTrigger', {});
    for (let i = 0; i < 40; i++) {
      const st = await call('syncGetStatus', {});
      const pending = Number(st?.pendingCount ?? st?.pending ?? st?.counts?.pending ?? 0);
      if (i > 2 && pending === 0) break;
      await new Promise((r) => setTimeout(r, 500));
    }
    const text = await body();
    if (errors.length) log(`Peringatan: ${errors.length} error halaman: ${errors[0]}`);
    if (!/omzet/i.test(text)) log('Peringatan: dashboard kasir tidak terdeteksi');
    await electronApp.close();
    electronApp = undefined;

    // --- three weeks of history on the server, for the trend chart ---
    const archiveDevice = randomUUID();
    const reg = await api('POST', '/v1/sync/devices/register', {
      deviceId: archiveDevice, organizationId: state.organizationId, enrollmentSecret: state.enrollmentSecret, deviceName: 'Arsip data demo',
    });
    let seed = 7;
    const rand = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
    const events = [];
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    // Day 0 = today: only sales between 08:00 and ~15 minutes ago, so this morning looks realistic.
    const cutoff = now.getTime() - 15 * 60_000;
    for (let day = 21; day >= 0; day--) {
      const dayStart = startOfToday - day * 86_400_000;
      const weekend = [0, 6].includes(new Date(dayStart).getDay());
      const count = Math.round((weekend ? 6 : 12) + rand() * 10);
      for (let n = 0; n < count; n++) {
        const atMs = dayStart + (8 + rand() * 12) * 3_600_000;
        if (atMs > cutoff) continue;
        const at = new Date(atMs).toISOString();
        const lines = Array.from({ length: 1 + Math.floor(rand() * 3) }, () => {
          const p = products[Math.floor(rand() * products.length)];
          const quantity = 1 + Math.floor(rand() * (p.price < 10000 ? 6 : 2));
          return { productId: p.id, productName: p.name, quantity, unitPrice: p.price, unitCost: p.cost, subtotal: p.price * quantity };
        });
        const total = lines.reduce((s, l) => s + l.subtotal, 0);
        const method = ['cash', 'cash', 'cash', 'qris', 'qris', 'transfer'][Math.floor(rand() * 6)];
        const paid = method === 'cash' ? Math.ceil(total / 5000) * 5000 : total;
        const txId = randomUUID();
        events.push({
          eventType: 'sale.created', aggregateType: 'transaction', aggregateId: txId, createdAt: at,
          payload: {
            transactionId: txId, transactionNumber: `INV-${txId.slice(0, 6).toUpperCase()}`, userId: 'arsip', customerId: null,
            subtotal: total, discountAmount: 0, taxAmount: 0, totalAmount: total, paymentAmount: paid, changeAmount: paid - total,
            paymentMethod: method, payments: [{ method, amount: paid }], items: lines, createdAt: at,
          },
        });
      }
    }
    for (let i = 0; i < events.length; i += 100) {
      await api('POST', '/v1/sync/events/upload', {
        deviceId: archiveDevice,
        events: events.slice(i, i + 100).map((e) => {
          const eventId = randomUUID();
          return { eventId, deviceId: archiveDevice, idempotencyKey: `demo-${eventId}`, schemaVersion: 1, ...e };
        }),
      }, reg.deviceToken);
    }
    await api('POST', '/v1/sync/devices/revoke', { deviceId: archiveDevice, reason: 'demo history import' }, state.adminToken);
    log(`${events.length} transaksi riwayat 3 minggu dimasukkan`);

    // sanity check through the owner API
    const login = await api('POST', '/v1/owner/login', { username: state.owner.username, password: state.owner.password });
    const today = new Date();
    const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const summary = await api('GET', `/v1/owner/summary?from=${iso(today)}&to=${iso(today)}&tz=${-today.getTimezoneOffset()}`, undefined, login.token);
    state.check = { todayTransactions: summary.totals.transactions, todayNetSales: summary.totals.netSales, lowStock: summary.lowStock.length };
    log(`Cek dashboard: ${summary.totals.transactions} transaksi hari ini, ${summary.lowStock.length} produk stok menipis`);
    if (summary.totals.transactions < todaySales.length) log('Peringatan: tidak semua transaksi kasir sudah tersinkron');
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
