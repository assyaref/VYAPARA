/* E2E regression: Pelanggan → "Transaksi & Piutang" ($) button opens the customer window without
 * "Invalid input: expected string, received undefined". Set VYAPARA_EXE to test the packaged app. */
const { _electron: electron } = require('playwright');
const path = require('path');
const os = require('os');
const fs = require('fs');

const root = process.cwd();
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'vyapara-custwin-'));
const checks = [];
const check = (name, ok, detail = '') => {
  checks.push(ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
};

(async () => {
  const packagedExe = process.env.VYAPARA_EXE ? path.resolve(root, process.env.VYAPARA_EXE) : null;
  const app = await electron.launch({
    executablePath: packagedExe ?? path.join(root, 'node_modules', 'electron', 'dist', 'electron.exe'),
    args: packagedExe
      ? ['--no-sandbox', `--user-data-dir=${profile}`]
      : ['--no-sandbox', `--user-data-dir=${profile}`, path.join(root, 'apps', 'desktop', 'out', 'main', 'main.js')],
    env: { ...process.env, NODE_ENV: 'production' },
    timeout: 45000,
  });
  const page = await app.firstWindow({ timeout: 45000 });
  await page.waitForTimeout(2200);
  await page.fill('#name', 'Admin Toko');
  await page.fill('#email', 'admin@e2e.test');
  await page.fill('#password', 'rahasia123456');
  await page.fill('#confirm', 'rahasia123456');
  await page.click('button[type="submit"]');
  await page.waitForFunction(() => /omzet hari ini/i.test(document.body.innerText || ''), undefined, { timeout: 15000 });

  const seeded = await page.evaluate(async () => {
    const v = window.vyapara;
    const c = await v.createCustomer({ name: 'CV Berkah Sentosa' });
    const p = await v.createProduct({ name: 'Kertas', barcode: '899000333001', sku: '899000333001', price: 10000, cost: 7000, stock: 100 });
    const t = await v.createTransaction({ items: [{ productId: p.data.id, quantity: 76 }], discountAmount: 0, customerId: c.data.id, payments: [{ method: 'credit', amount: 760000 }] });
    // Old payload shape ({ customerId }) must keep working as well as the canonical { id }.
    const legacy = await v.getCustomerWindowDashboard({ customerId: c.data.id });
    const canonical = await v.getCustomerWindowDashboard({ id: c.data.id });
    return { ok: c.ok && p.ok && t.ok, legacy: legacy.ok, canonical: canonical.ok, legacyErr: legacy.error?.message };
  });
  check('seed customer + credit sale', seeded.ok);
  check('IPC accepts { customerId } and { id }', seeded.legacy && seeded.canonical, seeded.legacyErr ?? '');

  await page.locator('nav button', { hasText: 'Pelanggan' }).click();
  await page.waitForSelector('text=CV Berkah Sentosa', { timeout: 10000 });
  const popupPromise = app.waitForEvent('window', { timeout: 15000 });
  await page.locator('tr', { hasText: 'CV Berkah Sentosa' }).locator('button[title="Transaksi & Piutang"]').click();
  const popup = await popupPromise.catch(() => null);
  await page.waitForTimeout(600);
  const mainText = await page.innerText('main');
  check('no validation error banner on Pelanggan', !/expected string, received undefined/i.test(mainText));
  check('customer window opened', !!popup);
  if (popup) {
    await popup.waitForFunction(() => /CV Berkah Sentosa/.test(document.body.innerText || ''), undefined, { timeout: 15000 }).catch(() => {});
    const popupText = await popup.innerText('body');
    check('customer window shows customer + receivable', /CV Berkah Sentosa/.test(popupText) && /760\.000/.test(popupText));
    check('customer window has no error', !/expected string|tidak valid|Gagal memuat/i.test(popupText));
    await popup.screenshot({ path: path.join(root, 'evidence', 'customer-window-fixed.png') });
  }

  await app.close();
  fs.rmSync(profile, { recursive: true, force: true });
  const failed = checks.filter((ok) => !ok).length;
  console.log(`\n${checks.length - failed}/${checks.length} checks passed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error('ERR', e); process.exit(1); });
