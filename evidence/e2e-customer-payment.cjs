/* E2E: Pembayaran Piutang Pelanggan in the real Electron app. Set VYAPARA_EXE to test the packaged build. */
const { _electron: electron } = require('playwright');
const path = require('path');
const os = require('os');
const fs = require('fs');

const root = process.cwd();
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'vyapara-custpay-'));
const shot = (name) => path.join(root, 'evidence', `customer-payment-${name}.png`);
const checks = [];
const check = (name, ok, detail = '') => {
  checks.push(ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
};

(async () => {
  const packagedExe = process.env.VYAPARA_EXE ? path.resolve(root, process.env.VYAPARA_EXE) : null;
  const app = await electron.launch({
    executablePath: packagedExe ?? path.join(root, 'node_modules', 'electron', 'dist', 'electron.exe'),
    args: packagedExe ? ['--no-sandbox', `--user-data-dir=${profile}`] : ['--no-sandbox', `--user-data-dir=${profile}`, path.join(root, 'apps', 'desktop', 'out', 'main', 'main.js')],
    env: { ...process.env, NODE_ENV: 'production' },
    timeout: 45000,
  });
  const page = await app.firstWindow({ timeout: 45000 });
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(String(e)));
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
    const p = await v.createProduct({ name: 'Kertas', barcode: '899000444001', sku: '899000444001', price: 10000, cost: 7000, stock: 100 });
    const sale = (qty) => v.createTransaction({ items: [{ productId: p.data.id, quantity: qty }], discountAmount: 0, customerId: c.data.id, payments: [{ method: 'credit', amount: qty * 10000 }] });
    const a = await sale(10);
    const b = await sale(5);
    const drawer = await v.openCashDrawer({ openingBalance: 50000 });
    return { ok: c.ok && p.ok && a.ok && b.ok && drawer.ok, err: drawer.error?.message };
  });
  check('seed: customer, 2 credit sales (150k), open cash drawer', seeded.ok, seeded.err ?? '');

  await page.locator('nav button', { hasText: 'Pelanggan' }).click();
  await page.waitForSelector('text=CV Berkah Sentosa');
  const row = page.locator('tr', { hasText: 'CV Berkah Sentosa' });
  check('row shows "Bayar Piutang" button', (await row.locator('button[title="Bayar Piutang"]').count()) === 1);

  // Guards in the dialog
  await row.locator('button[title="Bayar Piutang"]').click();
  await page.waitForSelector('text=Terima Pembayaran Piutang');
  await page.waitForSelector('text=Rp 150.000');
  const amount = page.locator('input[aria-label="Nominal pembayaran"]');
  await amount.fill('999999');
  check('overpay blocked (submit disabled)', await page.locator('button:has-text("Simpan Pembayaran")').isDisabled());
  await amount.fill('120000');
  await page.selectOption('section[role="dialog"] select', 'transfer');
  check('non-cash without reference blocked', await page.locator('button:has-text("Simpan Pembayaran")').isDisabled());
  await page.selectOption('section[role="dialog"] select', 'cash');
  const dialogText = await page.innerText('section[role="dialog"]');
  check('FIFO preview: Rp 100.000 + Rp 20.000', /Rp 100\.000/.test(dialogText) && /Rp 20\.000/.test(dialogText));
  await page.screenshot({ path: shot('1-dialog') });

  page.once('dialog', (d) => d.accept());
  await page.locator('button:has-text("Simpan Pembayaran")').click();
  await page.waitForSelector('text=Pratinjau Kuitansi', { timeout: 15000 });
  check('receipt preview opens', true);
  await page.screenshot({ path: shot('2-receipt') });
  await page.locator('button[aria-label="Tutup pratinjau"]').click();
  await page.waitForTimeout(800);
  const listText = await page.innerText('main');
  check('success banner + balance now 30.000', /PAY-\d{8}-\d{6}/.test(listText) && /\+30\.000/.test(listText));

  const backend = await page.evaluate(async () => {
    const v = window.vyapara;
    const customers = await v.getCustomers({});
    const c = customers.data.find((x) => x.name === 'CV Berkah Sentosa');
    const recap = await v.reportShiftRecap({});
    const pays = await v.listCustomerPayments({ customerId: c.id });
    return { balance: c.balance, receivableCash: recap.data[0]?.receivableCash, expected: recap.data[0]?.expectedCash, payments: pays.data.length };
  });
  check('cash payment in drawer: receivableCash 120k, expected 170k', backend.receivableCash === 120000 && backend.expected === 170000, JSON.stringify(backend));

  // Void from the customer window
  const popupPromise = app.waitForEvent('window', { timeout: 15000 });
  await row.locator('button[title="Transaksi & Piutang"]').click();
  const popup = await popupPromise;
  await popup.waitForSelector('text=Riwayat Pembayaran', { timeout: 15000 });
  await popup.waitForSelector('text=Terima Pembayaran');
  check('window: "Terima Pembayaran" button visible', true);
  check('window: payment listed with PAY number', /PAY-\d{8}-\d{6}/.test(await popup.innerText('body')));
  await popup.locator('tbody button:has-text("Batalkan")').first().click();
  await popup.waitForSelector('textarea[aria-label="Alasan pembatalan"]', { timeout: 10000 });
  check('void asks for a reason (in-app dialog, not window.prompt)', await popup.locator('button:has-text("Batalkan Pembayaran")').isDisabled());
  await popup.fill('textarea[aria-label="Alasan pembatalan"]', 'Salah input nominal');
  await popup.locator('button:has-text("Batalkan Pembayaran")').click();
  await popup.waitForSelector('text=Dibatalkan', { timeout: 15000 });
  const after = await popup.innerText('body');
  check('void: status Dibatalkan, outstanding back to Rp 150.000', /Dibatalkan/.test(after) && /Rp 150\.000/.test(after));
  await popup.screenshot({ path: shot('3-window-void'), fullPage: true });

  // Pay again from the window with manual allocation to the newer invoice
  await popup.locator('button:has-text("Terima Pembayaran")').click();
  await popup.waitForSelector('text=Terima Pembayaran Piutang');
  await popup.locator('button[role="radio"]:has-text("Pilih invoice")').click();
  await popup.locator('input[aria-label^="Pilih INV-"]').nth(1).check();
  await popup.fill('section[role="dialog"] input[placeholder="Opsional"]', 'KW-001');
  popup.once('dialog', (d) => d.accept());
  await popup.locator('button:has-text("Simpan Pembayaran")').click();
  await popup.waitForSelector('text=Pratinjau Kuitansi', { timeout: 15000 });
  await popup.locator('button[aria-label="Tutup pratinjau"]').click();
  await popup.waitForTimeout(900);
  const final = await page.evaluate(async () => {
    const v = window.vyapara;
    const c = (await v.getCustomers({})).data.find((x) => x.name === 'CV Berkah Sentosa');
    const r = await v.customerReceivables({ customerId: c.id });
    return { balance: c.balance, open: r.data.invoices.map((i) => i.outstanding) };
  });
  check('manual allocation paid newer invoice (50k): balance 100k, oldest still open', final.balance === 100000 && final.open.length === 1 && final.open[0] === 100000, JSON.stringify(final));

  check('no renderer page errors', pageErrors.length === 0, pageErrors.join(' | '));
  await app.close();
  fs.rmSync(profile, { recursive: true, force: true });
  const failed = checks.filter((ok) => !ok).length;
  console.log(`\n${checks.length - failed}/${checks.length} checks passed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error('ERR', e); process.exit(1); });
