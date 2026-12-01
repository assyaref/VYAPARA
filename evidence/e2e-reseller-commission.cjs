/* E2E: Reseller Settlement & Commission against the built Electron app (apps/desktop/out). */
const { _electron: electron } = require('playwright');
const path = require('path');
const os = require('os');
const fs = require('fs');

const root = process.cwd();
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'vyapara-reseller-'));
const shot = (name) => path.join(root, 'evidence', `reseller-${name}.png`);
const checks = [];
const check = (name, ok, detail = '') => {
  checks.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
};

(async () => {
  // VYAPARA_EXE=apps/desktop/release/win-unpacked/VYAPARA.exe runs the same checks against the packaged app.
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
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.setViewportSize({ width: 1366, height: 860 }).catch(() => {});

  await page.waitForTimeout(2200);
  await page.fill('#name', 'Pemilik Toko');
  await page.fill('#email', 'owner@e2e.test');
  await page.fill('#password', 'rahasia123456');
  await page.fill('#confirm', 'rahasia123456');
  await page.click('button[type="submit"]');
  await page.waitForFunction(() => /omzet hari ini/i.test(document.body.innerText || ''), undefined, { timeout: 15000 });

  // Real sales through the cashier service (Dual Value): spec example + a second reseller + a plain sale.
  const seeded = await page.evaluate(async () => {
    const v = window.vyapara;
    const p = await v.createProduct({ name: 'Kertas HVS A4', barcode: '899000222001', sku: '899000222001', price: 10000, cost: 7000, stock: 1000 });
    const productId = p.data.id;
    const sale = (qty, commission, resellerName, cash) => v.createTransaction({
      items: [{ productId, quantity: qty }], discountAmount: 0,
      invoiceAmount: qty * 10000 + commission, resellerCommission: commission, resellerName,
      payments: [{ method: 'cash', amount: cash ?? qty * 10000 }],
    });
    const a = await sale(60, 100000, 'Reseller Utama', 700000);
    const b = await sale(10, 20000, 'Sari Reseller');
    const c = await sale(3, 0, undefined);
    return [a, b, c].map((r) => ({ ok: r.ok, err: r.error?.message }));
  });
  check('seed 3 sales via cashier service', seeded.every((s) => s.ok), JSON.stringify(seeded));

  // Phase 1 — Dashboard recent orders
  await page.locator('nav button', { hasText: 'Dashboard' }).click();
  await page.locator('button', { hasText: 'Refresh' }).click();
  await page.waitForTimeout(1200);
  const recentText = await page.locator('h2:has-text("Pesanan Terbaru")').locator('xpath=../..').innerText();
  check('dashboard: Komisi Reseller column', /KOMISI RESELLER/i.test(recentText));
  check('dashboard: Nomor Invoice column with INV number', /NOMOR INVOICE/i.test(recentText) && /INV-\d{8}-\d{6}/.test(recentText));
  check('dashboard: stored commission Rp 100.000 shown', /Rp 100\.000/.test(recentText));
  check('dashboard: "-" for sale without reseller', /\n-\n|\t-\t|\s-\s/.test(recentText));
  await page.screenshot({ path: shot('1-dashboard') });

  // Phase 2 — Finance > Komisi Reseller
  await page.locator('nav button', { hasText: 'Keuangan' }).click();
  await page.locator('button', { hasText: 'Komisi Reseller' }).click();
  await page.waitForSelector('text=Reseller Settlement & Commission Management');
  await page.waitForTimeout(1200);
  const dash = await page.innerText('main');
  check('KPI Total Reseller Sales = Rp 820.000', /Rp 820\.000/.test(dash));
  check('KPI Total Commission = Rp 120.000', /Rp 120\.000/.test(dash));
  check('KPI Net Store = Rp 700.000', /Rp 700\.000/.test(dash));
  check('charts rendered', (await page.locator('svg[aria-label="Grafik komisi per periode"]').count()) === 1);
  await page.screenshot({ path: shot('2-commission-dashboard'), fullPage: true });

  // Phase 3 — Sales by reseller
  await page.locator('nav[aria-label="Sub menu komisi reseller"] button', { hasText: 'Penjualan per Reseller' }).click();
  await page.waitForTimeout(900);
  const perf = await page.innerText('main');
  check('performance table lists RSL-0001 and RSL-0002', /RSL-0001/.test(perf) && /RSL-0002/.test(perf));
  await page.screenshot({ path: shot('3-performance'), fullPage: true });

  // Detail window (separate BrowserWindow)
  const popupPromise = app.waitForEvent('window', { timeout: 15000 });
  await page.locator('tr', { hasText: 'Reseller Utama' }).locator('button', { hasText: 'Transaksi' }).click();
  const popup = await popupPromise;
  await popup.waitForSelector('text=Transaksi Reseller', { timeout: 15000 });
  const popupText = await popup.innerText('body');
  check('detail window opens with reseller transactions', /Reseller Utama/.test(popupText) && /Rp 700\.000/.test(popupText));
  await popup.screenshot({ path: shot('4-detail-window') });
  await popup.close();

  // Phase 4 — Settlement: partial payment through the UI
  await page.locator('nav[aria-label="Sub menu komisi reseller"] button', { hasText: 'Settlement Komisi' }).click();
  await page.waitForTimeout(800);
  const resellerSelect = page.locator('form select').first();
  const utamaValue = await resellerSelect.locator('option', { hasText: 'Reseller Utama' }).getAttribute('value');
  await resellerSelect.selectOption(utamaValue);
  await page.waitForTimeout(900);
  await page.locator('input[type="checkbox"][aria-label^="Pilih INV-"]').first().check();
  const amountInput = page.locator('input[aria-label^="Nominal bayar"]').first();

  // Overpayment is blocked client-side (button disabled) …
  await amountInput.fill('150000');
  check('overpay: submit disabled', await page.locator('form button[type="submit"]').isDisabled());
  // … and server-side.
  const serverOverpay = await page.evaluate(async (resellerId) => {
    const v = window.vyapara;
    const list = await v.commissionList({ resellerId, view: 'unpaid' });
    const c = list.data[0];
    const res = await v.commissionCreateSettlement({ resellerId, items: [{ commissionId: c.id, amount: c.outstandingAmount + 1 }], paymentMethod: 'transfer', paymentDate: new Date().toISOString().slice(0, 10), paymentReference: 'OVERPAY-1' });
    return res.ok ? 'accepted' : res.error.message;
  }, utamaValue);
  check('overpay: server rejects', /melebihi komisi outstanding/.test(serverOverpay), serverOverpay);

  await amountInput.fill('40000');
  await page.fill('input[placeholder="No. transfer / kuitansi"]', 'TRF-E2E-001');
  page.once('dialog', (d) => d.accept());
  await page.locator('form button[type="submit"]').click();
  await page.waitForSelector('text=Pratinjau Bukti Pembayaran Komisi', { timeout: 15000 });
  check('receipt preview opens after payment', true);
  await page.screenshot({ path: shot('5-receipt-preview') });
  await page.locator('button[aria-label="Tutup pratinjau"]').click();
  await page.waitForTimeout(800);
  const afterPay = await page.innerText('main');
  check('partial payment: status Dibayar Sebagian', /Dibayar Sebagian/i.test(afterPay));
  check('settlement history shows STL number + journal', /STL-\d{8}-\d{6}/.test(afterPay) && /JE-\d{8}-\d{6}/.test(afterPay));

  // Duplicate reference rejected
  const dup = await page.evaluate(async (resellerId) => {
    const v = window.vyapara;
    const c = (await v.commissionList({ resellerId, view: 'unpaid' })).data[0];
    const res = await v.commissionCreateSettlement({ resellerId, items: [{ commissionId: c.id, amount: 1000 }], paymentMethod: 'cash', paymentDate: new Date().toISOString().slice(0, 10), paymentReference: 'trf-e2e-001' });
    return res.ok ? 'accepted' : res.error.message;
  }, utamaValue);
  check('duplicate reference rejected', /sudah dipakai/.test(dup), dup);
  await page.screenshot({ path: shot('6-settlement'), fullPage: true });

  // Phase 5 — Reconciliation
  await page.locator('nav[aria-label="Sub menu komisi reseller"] button', { hasText: 'Rekonsiliasi' }).click();
  await page.waitForTimeout(1000);
  const recon = await page.innerText('main');
  check('reconciliation: ledger balanced', /Jurnal seimbang/.test(recon));
  check('reconciliation: GL payable = Rp 80.000 (120k − 40k)', /Rp 80\.000/.test(recon));
  check('reconciliation: indicators shown', /Partially Matched/i.test(recon));
  await page.screenshot({ path: shot('7-reconciliation'), fullPage: true });

  // Phase 6 — Profitability
  await page.locator('nav[aria-label="Sub menu komisi reseller"] button', { hasText: 'Profitabilitas' }).click();
  await page.waitForTimeout(1000);
  const profit = await page.innerText('main');
  // Reseller Utama: invoice 700k, COGS 60×7000 = 420k, before 280k, after 180k
  check('profitability: Reseller Utama 280k / 180k', /Rp 280\.000/.test(profit) && /Rp 180\.000/.test(profit));
  await page.screenshot({ path: shot('8-profitability'), fullPage: true });

  // Cancel settlement through the UI (reason dialog) → reversal journal
  await page.locator('nav[aria-label="Sub menu komisi reseller"] button', { hasText: 'Settlement Komisi' }).click();
  await page.waitForSelector('text=Riwayat Settlement');
  await page.waitForTimeout(800);
  await page.locator('tr', { hasText: 'TRF-E2E-001' }).locator('button:has-text("Batalkan")').click();
  await page.waitForSelector('textarea[aria-label="Alasan pembatalan"]', { timeout: 10000 });
  await page.fill('textarea[aria-label="Alasan pembatalan"]', 'Uji pembatalan E2E');
  await page.locator('button:has-text("Batalkan Settlement")').click();
  await page.waitForSelector('text=dibatalkan. Jurnal pembalik', { timeout: 15000 });
  const cancel = await page.evaluate(async () => {
    const v = window.vyapara;
    const s = (await v.commissionSettlements({})).data[0];
    const recon = await v.commissionReconciliation({});
    return { status: s.status, reversal: s.reversalJournalEntryNumber, payable: recon.data.ledger.commissionPayableBalance, balanced: recon.data.ledger.balanced };
  });
  check('cancel settlement via UI → reversal journal, payable back to 120k', cancel.status === 'CANCELLED' && /^JE-/.test(cancel.reversal) && cancel.payable === 120000 && cancel.balanced, JSON.stringify(cancel));

  check('no renderer page errors', errors.length === 0, errors.join(' | '));
  await app.close();
  fs.rmSync(profile, { recursive: true, force: true });
  const failed = checks.filter((c) => !c.ok);
  console.log(`\n${checks.length - failed.length}/${checks.length} checks passed`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error('ERR', e); process.exit(1); });
