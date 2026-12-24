// Second pass: after setup, capture dashboard / POS loyalty / piutang / superadmin portal
const { _electron: electron } = require('playwright');
const path = require('path');
const os = require('os');
const fs = require('fs');
const root = process.cwd();
(async () => {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'vyapara-manual2-'));
  const app = await electron.launch({
    executablePath: path.join(root, 'node_modules', 'electron', 'dist', 'electron.exe'),
    args: ['--no-sandbox', `--user-data-dir=${profile}`, path.join(root, 'apps', 'desktop', 'out', 'main', 'main.js')],
    env: { ...process.env, NODE_ENV: 'production' },
    timeout: 45000,
  });
  const page = await app.firstWindow({ timeout: 45000 });
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  await page.waitForTimeout(2500);
  await page.fill('#name', 'Manual Admin');
  await page.fill('#email', 'manual@screenshot.test');
  await page.fill('#password', 'rahasia123456');
  await page.fill('#confirm', 'rahasia123456');
  await page.click('button[type="submit"]');
  await page.waitForFunction(() => /omzet hari ini/i.test(document.body.innerText || ''), undefined, { timeout: 15000 });

  // seed product + customer via IPC
  await page.evaluate(async () => {
    await window.vyapara.createProduct({ token: '', name: 'Kertas HVS A4 80gsm', sku: 'KRT-A4-80', barcode: '8991001001', price: 55000, cost: 42000, stock: 100 });
    await window.vyapara.createProduct({ token: '', name: 'Pulpen Standard AE7', sku: 'PULP-AE7', barcode: '8991001002', price: 3500, cost: 1800, stock: 250 });
    await window.vyapara.createCustomer({ token: '', name: 'Budi Santoso', phone: '081234567890' });
  });

  const nav = async (label) => { await page.locator('nav button', { hasText: label, exact: true }).first().click(); await page.waitForTimeout(900); };

  // 2. dashboard active with data
  await nav('Kasir (POS)');
  await page.fill('input[placeholder="Cari produk atau layanan…"]', 'Kertas');
  await page.waitForTimeout(400);
  await page.locator('button:has-text("Kertas HVS A4")').first().click();
  await page.screenshot({ path: 'docs/manual/img-pos-loyalty.png' });

  // 3. superadmin portal
  await page.keyboard.press('F7');
  await page.waitForTimeout(700);
  await page.locator('input[type="email"]').last().fill('superadmin@assyaref.dev');
  await page.locator('input[type="password"]').last().fill(process.env.E2E_SUPERADMIN_PASSWORD || '@Resolusi75');
  await page.locator('button:has-text("Buka Portal")').click();
  await page.waitForTimeout(1200);
  await page.screenshot({ path: 'docs/manual/img-superadmin-branding.png' });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);

  // 4. piutang report
  await nav('Laporan & Analisis');
  await page.locator('button:has-text("Piutang")').first().click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: 'docs/manual/img-piutang.png' });

  await app.close();
  fs.rmSync(profile, { recursive: true, force: true });
  process.exit(0);
})().catch((e) => { console.error('ERR', e); process.exit(1); });
