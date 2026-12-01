// E2E — Pembelian: buat PO via UI → terima barang via UI → stok & status terverifikasi
const { _electron: electron } = require('playwright');
const path = require('path');
const os = require('os');
const fs = require('fs');
const root = process.cwd();
const results = [];
const check = (name, ok) => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'} | ${name}`); };

(async () => {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'vyapara-e2e-proc-'));
  const app = await electron.launch({
    executablePath: path.join(root, 'node_modules', 'electron', 'dist', 'electron.exe'),
    args: ['--no-sandbox', `--user-data-dir=${profile}`, path.join(root, 'apps', 'desktop', 'out', 'main', 'main.js')],
    env: { ...process.env, NODE_ENV: 'production', VYAPARA_DEV_SEED_SUPERADMIN: '1' },
    timeout: 45000,
  });
  const page = await app.firstWindow({ timeout: 45000 });
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  const bodyText = () => page.evaluate(() => document.body.innerText || '');
  const nav = async (label) => { await page.locator('nav button', { hasText: label, exact: true }).first().click(); await page.waitForTimeout(900); };

  // setup admin
  await page.waitForTimeout(2000);
  await page.fill('#name', 'Proc Admin');
  await page.fill('#email', 'proc@e2e.test');
  await page.fill('#password', 'rahasia123456');
  await page.fill('#confirm', 'rahasia123456');
  await page.getByRole('button', { name: 'Tampilkan kata sandi' }).first().click();
  check('Setup password show toggle reveals the value', await page.locator('#password').getAttribute('type') === 'text');
  await page.getByRole('button', { name: 'Sembunyikan kata sandi' }).first().click();
  check('Setup password toggle hides the value again', await page.locator('#password').getAttribute('type') === 'password');
  await page.getByRole('button', { name: 'Tampilkan kata sandi' }).last().click();
  check('Confirmation password has its own visibility toggle', await page.locator('#confirm').getAttribute('type') === 'text');
  await page.click('button[type="submit"]');
  await page.waitForFunction(() => /omzet hari ini/i.test(document.body.innerText || ''), undefined, { timeout: 15000 });
  check('Admin setup completes', true);
  const dashboardCardsAreSeparate = await page.evaluate(() => {
    const headings = [...document.querySelectorAll('h2')];
    const stockHeading = headings.find((node) => node.textContent?.trim() === 'Stok Menipis');
    const compositionHeading = headings.find((node) => node.textContent?.trim() === 'Komposisi Pendapatan');
    const stockCard = stockHeading?.closest('section');
    const compositionCard = compositionHeading?.closest('section');
    if (!stockCard || !compositionCard || stockCard === compositionCard) return false;
    const stock = stockCard.getBoundingClientRect();
    const composition = compositionCard.getBoundingClientRect();
    return stock.bottom <= composition.top || composition.bottom <= stock.top;
  });
  check('Dashboard stock and revenue cards are separate and do not overlap', dashboardCardsAreSeparate);

  // seed product + supplier via IPC
  const seeded = await page.evaluate(async () => {
    const p = await window.vyapara.createProduct({
      token: '', name: 'PO Uji Kertas', sku: 'PO-UJI-001', barcode: 'PO-UJI-001',
      price: 30000, cost: 20000, stock: 0,
    });
    const s = await window.vyapara.createSupplier({ token: '', name: 'PT PO Uji Supplies', contactPerson: 'Budi', phone: '08123' });
    return { productId: p?.data?.id, supplierId: s?.data?.id };
  });
  check('Seed product + supplier created', !!seeded.productId && !!seeded.supplierId);

  await nav('Pembelian');
  await page.locator('button:has-text("Tambah Purchase Order")').click();
  await page.waitForTimeout(600);
  await page.locator('select').first().selectOption(seeded.supplierId);
  // first item row
  const itemSelects = page.locator('select').filter({ hasText: 'Pilih produk' });
  await itemSelects.first().selectOption(seeded.productId);
  const qtyInput = page.locator('input[placeholder="Qty"]').first();
  await qtyInput.fill('6');
  const priceInput = page.locator('input[placeholder="Harga"]').first();
  await priceInput.fill('20000');
  await page.locator('button:has-text("Simpan Purchase Order")').click();
  await page.waitForTimeout(1500);
  let txt = await bodyText();
  console.log('AFTER_SAVE', JSON.stringify(txt.slice(-600)));
  check('Purchase order created and listed', /PO\d{8}-\d{4}/.test(txt) && /PT PO Uji Supplies/.test(txt));

  await page.locator('button[title="Edit PO"]').first().click();
  await page.waitForTimeout(500);
  await page.locator('input[placeholder="Qty"]').first().fill('7');
  await page.locator('input[placeholder="Harga"]').first().fill('21000');
  await page.locator('textarea').first().fill('Pengiriman hari Jumat');
  await page.locator('button:has-text("Simpan Perubahan")').click();
  await page.waitForTimeout(1200);
  txt = await bodyText();
  check('Draft purchase order changes are saved', /147\.000/.test(txt));

  await page.locator('button[title="Lihat detail PO"]').first().click();
  await page.waitForTimeout(600);
  txt = await bodyText();
  check('Purchase order detail shows edited lines and notes', /PO Uji Kertas/.test(txt) && /Pengiriman hari Jumat/.test(txt) && /147\.000/.test(txt));

  // stock before receive
  const before = await page.evaluate(async () => (await window.vyapara.getProducts({ token: '', includeInactive: false })).data.find((p) => p.sku === 'PO-UJI-001')?.stock);

  // Receive the updated order from its detail view.
  await page.locator('button:has-text("Konfirmasi Penerimaan")').click();
  await page.waitForTimeout(1500);
  txt = await bodyText();
  console.log('AFTER_RECEIVE', JSON.stringify(txt.slice(-700)));
  check('PO status moved to fully received', /Selesai Diterima/.test(txt));

  const after = await page.evaluate(async () => (await window.vyapara.getProducts({ token: '', includeInactive: false })).data.find((p) => p.sku === 'PO-UJI-001')?.stock);
  check('Stock increased from 0 to 7 after receiving goods', before === 0 && after === 7, `before=${before} after=${after}`);

  await nav('Kasir (POS)');
  await page.locator('button:has-text("PO Uji Kertas")').first().click();
  const customerName = `Pelanggan E2E ${Date.now()}`;
  const customerInput = page.locator('input[placeholder^="Ketik nama / kode"]');
  await customerInput.fill(customerName);
  await customerInput.press('Tab');
  await page.locator('input[placeholder="0"]').last().fill('30000');
  await page.waitForTimeout(1200);
  txt = await bodyText();
  console.log('CUSTOMER_STATUS', JSON.stringify(txt.slice(-900)));
  check('Typed checkout customer save status is visible', txt.includes(`${customerName} tersimpan otomatis`));
  const customerSaved = await page.evaluate(async (name) => {
    const result = await window.vyapara.getCustomers({ token: '', limit: 1000 });
    return result?.ok && result.data.some((customer) => customer.name === name);
  }, customerName);
  check('Typed checkout customer is added to the customer list', customerSaved);

  await page.locator('button:has-text("Periksa Pesanan")').click();
  await page.waitForTimeout(300);
  check('Checkout review shows the cart before payment', /Periksa Pesanan/.test(await bodyText()) && /PO Uji Kertas/.test(await bodyText()));
  await page.locator('button:has-text("Kembali ke Keranjang")').click();
  check('Back returns to the editable cart', await page.locator('[role="dialog"]').count() === 0 && /KOSONGKAN \(1\)/i.test(await bodyText()));

  await page.locator('button:has-text("Periksa Pesanan")').click();
  page.once('dialog', (d) => d.accept());
  await page.locator('button:has-text("Batalkan Pesanan")').click();
  await page.waitForTimeout(300);
  check('Cancel clears the draft cart', await page.locator('[role="dialog"]').count() === 0 && /KOSONGKAN \(0\)/i.test(await bodyText()));

  const pass = results.filter((r) => r.ok).length;
  const fail = results.length - pass;
  console.log(`SUMMARY ${pass} PASS / ${fail} FAIL (${results.length} checks)`);
  await app.close();
  fs.rmSync(profile, { recursive: true, force: true });
  process.exit(fail === 0 ? 0 : 1);
})().catch((e) => { console.error('E2E-PROC ERROR:', e); process.exit(1); });
