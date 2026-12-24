const { _electron: electron } = require('playwright');
const path = require('path');
const os = require('os');
const fs = require('fs');

const root = process.cwd();
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'vyapara-debug-pos-'));

(async () => {
  const app = await electron.launch({
    executablePath: path.join(root, 'node_modules', 'electron', 'dist', 'electron.exe'),
    args: ['--no-sandbox', `--user-data-dir=${profile}`, path.join(root, 'apps', 'desktop', 'out', 'main', 'main.js')],
    env: { ...process.env, NODE_ENV: 'production' },
    timeout: 45000,
  });
  const page = await app.firstWindow({ timeout: 45000 });
  page.on('console', (m) => console.log('[console:' + m.type() + ']', m.text().slice(0, 200)));
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));

  const bodyText = () => page.evaluate(() => document.body.innerText || '');
  await page.waitForTimeout(2500);
  await page.fill('#name', 'Debug Admin');
  await page.fill('#email', 'debug@e2e.test');
  await page.fill('#password', 'rahasia123456');
  await page.fill('#confirm', 'rahasia123456');
  await page.click('button[type="submit"]');
  await page.waitForFunction(() => /omzet hari ini/i.test(document.body.innerText || ''), undefined, { timeout: 15000 });

  const seed = await page.evaluate(`(async () => {
    const a = await window.vyapara.createProduct({ name: 'Kertas HVS A4', barcode: 'DBG2A', sku: 'DBG2A', price: 50000, cost: 30000, stock: 100 });
    return a;
  })()`);
  console.log('SEED', JSON.stringify(seed));

  await page.locator('nav button', { hasText: 'Kasir (POS)' }).click();
  await page.waitForTimeout(1500);
  await page.fill('input[placeholder="Cari produk atau layanan…"]', 'Kertas');
  await page.waitForTimeout(400);
  const matchCount = await page.locator('button:has-text("Kertas HVS A4")').count();
  console.log('PROD_MATCH_COUNT', matchCount);
  await page.locator('button:has-text("Kertas HVS A4")').first().click();
  await page.waitForTimeout(300);
  await page.locator('button:has-text("Kertas HVS A4")').first().click();
  await page.waitForTimeout(300);
  const payCount = await page.locator('button:has-text("Bayar")').count();
  console.log('BAYAR_MATCH_COUNT', payCount);
  await page.fill('xpath=//label[contains(.,"Jumlah Bayar")]/following-sibling::input[1]', '150000');
  const bayarDisabled = await page.locator('button:has-text("Bayar")').first().isDisabled().catch(() => 'n/a');
  console.log('BAYAR_DISABLED', bayarDisabled);
  await page.locator('button:has-text("Bayar")').first().click();
  await page.waitForTimeout(2500);
  console.log('AFTER_CLICK_TEXT', (await bodyText()).slice(0, 1500).replace(/\n/g, ' | '));
  const receiptVisible = await page.locator('text=Struk Pembelian').count();
  console.log('RECEIPT_COUNT', receiptVisible);
  await app.close();
  fs.rmSync(profile, { recursive: true, force: true });
  process.exit(0);
})().catch((e) => { console.error('ERR', e); process.exit(1); });
