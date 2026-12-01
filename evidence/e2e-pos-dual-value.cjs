/* E2E: POS "Periksa Pesanan" → Nilai Invoice & Reseller. Set VYAPARA_EXE to test a packaged build. */
const { _electron: electron } = require('playwright');
const path = require('path');
const os = require('os');
const fs = require('fs');

const root = process.cwd();
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'vyapara-dualvalue-'));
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
  await page.evaluate(async () => {
    await window.vyapara.createProduct({ name: 'Paket ATK Kantor', barcode: '899000555001', sku: '899000555001', price: 475000, cost: 300000, stock: 50 });
    await window.vyapara.createProduct({ name: 'Paket ATK Hemat', barcode: '899000555002', sku: '899000555002', price: 400000, cost: 300000, stock: 50 });
  });

  const text = (id) => page.locator(`[data-testid="${id}"]`).innerText();
  const startOrder = async (product, pay) => {
    await page.locator('nav button', { hasText: 'Kasir (POS)' }).click();
    await page.waitForTimeout(700);
    await page.locator(`button:has-text("${product}")`).first().click();
    await page.locator('input[aria-label="Jumlah bayar"]').fill(String(pay));
    await page.locator('button:has-text("Periksa Pesanan")').first().click();
    await page.waitForSelector('#checkout-review-heading');
  };
  const lastTx = () => page.evaluate(async () => (await window.vyapara.getTransactions({ limit: 1 })).data[0]);

  // 1. Cart at normal price 475k, type commission 75k → net card 400k, invoice stays 475k.
  await startOrder('Paket ATK Kantor', 475000);
  await page.fill('input[aria-label="Komisi reseller"]', '75000');
  await page.fill('section[role="dialog"] input[placeholder="Opsional"]', 'Reseller Utama');
  const inv1 = await text('dv-invoice'); const com1 = await text('dv-commission'); const net1 = await text('dv-net');
  check('scenario 1: invoice stays Rp 475.000 (not pushed to 550.000)', /475\.000/.test(inv1), inv1);
  check('scenario 1: KOMISI card shows − Rp 75.000', /−\s*Rp\s*75\.000/.test(com1), com1);
  check('scenario 1: NILAI BERSIH TOKO updates to Rp 400.000', /400\.000/.test(net1), net1);
  const confirm = page.locator('button:has-text("Konfirmasi & Bayar")');
  check('scenario 1: Konfirmasi & Bayar enabled', await confirm.isEnabled());
  await page.screenshot({ path: path.join(root, 'evidence', 'pos-dual-value-modal.png') });
  await confirm.click();
  await page.waitForSelector('#checkout-review-heading', { state: 'detached', timeout: 15000 });
  const t1 = await lastTx();
  check('scenario 1 saved: subtotal/POS 475k, invoice 475k, komisi 75k, bersih 400k',
    t1.subtotal === 475000 && t1.posAmount === 475000 && t1.invoiceAmount === 475000 && t1.resellerCommission === 75000 && t1.netAmount === 400000,
    JSON.stringify({ subtotal: t1.subtotal, pos: t1.posAmount, inv: t1.invoiceAmount, com: t1.resellerCommission, net: t1.netAmount }));
  const reseller = await page.evaluate(async () => (await window.vyapara.commissionList({ view: 'all' })).data[0]);
  check('scenario 1 saved: reseller name + commission recorded for settlement', reseller?.resellerName === 'Reseller Utama' && reseller?.commissionAmount === 75000, JSON.stringify(reseller && { name: reseller.resellerName, amount: reseller.commissionAmount }));
  await page.locator('button:has-text("Selesai")').click();

  // 2. Type Nilai Bersih Toko first → komisi = invoice − bersih.
  await startOrder('Paket ATK Kantor', 475000);
  await page.fill('input[aria-label="Nilai bersih toko"]', '400000');
  const com2 = await page.inputValue('input[aria-label="Komisi reseller"]');
  check('scenario 2: typing net 400.000 fills komisi 75.000', com2.replace(/\D/g, '') === '75000', com2);

  // 3. Commission above invoice → blocked with a clear message; empty input falls back to 0.
  await page.fill('input[aria-label="Komisi reseller"]', '500000');
  check('scenario 3: komisi > invoice blocks Konfirmasi', await confirm.isDisabled());
  check('scenario 3: shows validation message', /tidak boleh melebihi nilai invoice/.test(await page.innerText('section[role="dialog"]')));
  await page.fill('input[aria-label="Komisi reseller"]', '');
  check('scenario 3: empty komisi → 0, net back to 475.000, enabled', /475\.000/.test(await text('dv-net')) && (await confirm.isEnabled()));
  page.once('dialog', (d) => d.accept());
  await page.locator('button:has-text("Batalkan Pesanan")').click();
  await page.waitForSelector('#checkout-review-heading', { state: 'detached', timeout: 10000 });

  // 4. Original mode still works: cart 400k, invoice 475k typed manually, komisi 75k.
  await startOrder('Paket ATK Hemat', 400000);
  const posTotal = await page.locator('section[role="dialog"]').innerText();
  await page.fill('input[aria-label="Nilai invoice perusahaan"]', '475000');
  await page.fill('input[aria-label="Komisi reseller"]', '75000');
  const net4 = await text('dv-net');
  const modeText = await page.innerText('section[role="dialog"]');
  check('scenario 4 cart reset after cancel (Total POS 400.000 only)', !/Paket ATK Kantor/.test(posTotal));
  check('scenario 4 (komisi ditambahkan): net 400.000, enabled, mode label shown', /400\.000/.test(net4) && (await confirm.isEnabled()) && /Komisi ditambahkan ke invoice/.test(modeText), net4);
  await confirm.click();
  await page.waitForSelector('#checkout-review-heading', { state: 'detached', timeout: 15000 });
  const t4 = await lastTx();
  check('scenario 4 saved: POS 400k, invoice 475k, komisi 75k, bersih 400k',
    t4.posAmount === 400000 && t4.invoiceAmount === 475000 && t4.resellerCommission === 75000 && t4.netAmount === 400000,
    JSON.stringify({ pos: t4.posAmount, inv: t4.invoiceAmount, com: t4.resellerCommission, net: t4.netAmount }));

  check('no renderer page errors', pageErrors.length === 0, pageErrors.join(' | '));
  await app.close();
  fs.rmSync(profile, { recursive: true, force: true });
  const failed = checks.filter((ok) => !ok).length;
  console.log(`\n${checks.length - failed}/${checks.length} checks passed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error('ERR', e); process.exit(1); });
