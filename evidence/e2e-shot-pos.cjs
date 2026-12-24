const { _electron: electron } = require('playwright');
const path = require('path');
const os = require('os');
const fs = require('fs');

const root = process.cwd();
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'vyapara-shot-'));

(async () => {
  const app = await electron.launch({
    executablePath: path.join(root, 'node_modules', 'electron', 'dist', 'electron.exe'),
    args: ['--no-sandbox', `--user-data-dir=${profile}`, path.join(root, 'apps', 'desktop', 'out', 'main', 'main.js')],
    env: { ...process.env, NODE_ENV: 'production' },
    timeout: 45000,
  });
  const page = await app.firstWindow({ timeout: 45000 });

  await page.waitForTimeout(2200);
  await page.fill('#name', 'Shot Admin');
  await page.fill('#email', 'shot@e2e.test');
  await page.fill('#password', 'rahasia123456');
  await page.fill('#confirm', 'rahasia123456');
  await page.click('button[type="submit"]');
  await page.waitForFunction(() => /omzet hari ini/i.test(document.body.innerText || ''), undefined, { timeout: 15000 });

  // seed several products for a busiest-looking POS
  await page.evaluate(`(async () => {
    const items = [
      ['Kertas HVS A4', 50000, 30000, 100, '899000111001'],
      ['Pulpen Hitam', 5000, 2000, 200, '899000111002'],
      ['Buku Tulis 58 lbr', 8000, 4500, 150, '899000111003'],
      ['Fotocopy A4', 500, 200, 10000, '899000111004'],
      ['Laminating A4', 2500, 800, 200, '899000111005'],
      ['Jilid Spiral', 15000, 5000, 100, '899000111006'],
    ];
    for (const [name, price, cost, stock, barcode] of items) {
      await window.vyapara.createProduct({ name, barcode, sku: barcode, price, cost, stock });
    }
  })()`);
  await page.waitForTimeout(500);

  await page.locator('nav button', { hasText: 'Kasir (POS)' }).click();
  await page.waitForTimeout(1200);
  // click some products to build a cart with mixed categories
  await page.locator('button:has-text("Kertas HVS A4")').click();
  await page.locator('button:has-text("Pulpen Hitam")').click();
  await page.locator('button:has-text("Buku Tulis 58 lbr")').click();
  await page.locator('button:has-text("Laminating A4")').click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(root, 'evidence', 'upgrade-pos.png') });

  await page.locator('nav button', { hasText: 'Dashboard' }).click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(root, 'evidence', 'upgrade-dashboard.png') });

  await app.close();
  fs.rmSync(profile, { recursive: true, force: true });
  process.exit(0);
})().catch((e) => { console.error('ERR', e); process.exit(1); });
