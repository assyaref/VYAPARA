// Screenshot evidence for Inventory Valuation & Fixed Asset Management.
// Runs the BUILT app (apps/desktop/out) against a throwaway user-data profile, enters sample
// data through the real IPC API and captures every new screen. Never touches a real profile.
const { _electron: electron } = require('playwright');
const path = require('path');
const os = require('os');
const fs = require('fs');

const root = process.cwd();
const outDir = path.join(root, 'evidence', 'fixed-assets');
fs.mkdirSync(outDir, { recursive: true });
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'vyapara-assets-shot-'));
const shot = (page, name) => page.screenshot({ path: path.join(outDir, `${name}.png`) });

(async () => {
  const app = await electron.launch({
    executablePath: path.join(root, 'node_modules', 'electron', 'dist', 'electron.exe'),
    args: ['--no-sandbox', `--user-data-dir=${profile}`, path.join(root, 'apps', 'desktop', 'out', 'main', 'main.js')],
    env: { ...process.env, NODE_ENV: 'production' },
    timeout: 45000,
  });
  const page = await app.firstWindow({ timeout: 45000 });
  await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; w.setSize(1600, 1000); w.center(); });

  await page.waitForTimeout(2200);
  await page.fill('#name', 'Admin Aset');
  await page.fill('#email', 'aset@e2e.test');
  await page.fill('#password', 'rahasia123456');
  await page.fill('#confirm', 'rahasia123456');
  await page.click('button[type="submit"]');
  await page.waitForFunction(() => /omzet hari ini/i.test(document.body.innerText || ''), undefined, { timeout: 15000 });

  const seed = await page.evaluate(`(async () => {
    const v = window.vyapara;
    const must = async (p) => { const r = await p; if (!r || !r.ok) throw new Error(JSON.stringify(r && r.error)); return r.data; };
    const ym = (n) => { const d = new Date(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - n); return d.toISOString().slice(0, 7); };
    const day = (n) => ym(n) + '-01';
    const cats = (await v.getCategories()).data || [];
    const products = [
      ['Kertas HVS A4 70gr', 52000, 41000, 120, '899000200001'],
      ['Pulpen Gel Hitam', 5000, 2600, 340, '899000200002'],
      ['Buku Tulis 58 lbr', 8000, 4800, 210, '899000200003'],
      ['Map Plastik Kancing', 4000, 2200, 150, '899000200004'],
      ['Tinta Printer 70ml', 45000, 31000, 40, '899000200005'],
      ['Spidol Whiteboard', 9500, 6200, 85, '899000200006'],
      ['Amplop Coklat F4', 1500, 700, 600, '899000200007'],
      ['Lakban Bening 2"', 12000, 8300, 64, '899000200008'],
    ];
    const created = [];
    for (const [i, [name, price, cost, stock, barcode]] of products.entries()) {
      created.push(await must(v.createProduct({ name, barcode, sku: 'ATK-' + String(i + 1).padStart(3, '0'), price, cost, stock, categoryId: cats[i % Math.max(cats.length, 1)]?.id })));
    }
    await must(v.assetSetSettings({ openingDate: day(6) }));
    const reg = (x) => must(v.assetRegister(x));
    const pc = await reg({ origin: 'OLD', name: 'Komputer Kasir Utama', categoryId: 'acat-elektronik', brand: 'Dell', model: 'OptiPlex 3080', serialNumber: 'DL3080-7781', location: 'Toko Utama', responsiblePerson: 'Rina', acquisitionDate: day(40), acquisitionCost: 9800000 });
    await reg({ origin: 'OLD', name: 'Meja Kasir Kayu Jati', categoryId: 'acat-furnitur', location: 'Toko Utama', responsiblePerson: 'Rina', acquisitionDate: day(30), acquisitionCost: 4200000 });
    await reg({ origin: 'OLD', name: 'Sepeda Motor Operasional', categoryId: 'acat-kendaraan', brand: 'Honda', model: 'Vario 125', serialNumber: 'MH1JM-221', location: 'Gudang', responsiblePerson: 'Agus', acquisitionDate: day(26), acquisitionCost: 22500000, residualValue: 4500000 });
    await reg({ origin: 'OLD', name: 'AC Split 1 PK', categoryId: 'acat-elektronik', brand: 'Daikin', location: 'Toko Utama', responsiblePerson: 'Rina', acquisitionDate: day(57), acquisitionCost: 5600000 });
    await reg({ origin: 'OLD', name: 'Rak Display Besi 5 Susun', categoryId: 'acat-toko', location: 'Toko Utama', acquisitionDate: day(20), acquisitionCost: 3150000 });
    const laptop = await reg({ origin: 'NEW', name: 'Laptop Admin Keuangan', categoryId: 'acat-elektronik', brand: 'Lenovo', model: 'ThinkPad E14', serialNumber: 'PF3K9Z', location: 'Kantor', responsiblePerson: 'Sari', acquisitionDate: day(5), acquisitionCost: 12750000, fundingSource: 'BANK', supplierName: 'PT Mitra Komputer', purchaseInvoiceNumber: 'INV-MK-0421', paymentReference: 'TRF-BCA-88231' });
    await reg({ origin: 'NEW', name: 'Printer Label Barcode', categoryId: 'acat-toko', brand: 'Zebra', model: 'ZD230', location: 'Gudang', responsiblePerson: 'Agus', acquisitionDate: day(3), acquisitionCost: 3450000, fundingSource: 'CASH' });
    await reg({ origin: 'NEW', name: 'Mesin Fotocopy A3', categoryId: 'acat-mesin', brand: 'Canon', model: 'iR 2625', location: 'Toko Utama', responsiblePerson: 'Rina', acquisitionDate: day(2), acquisitionCost: 28500000, residualValue: 2500000, fundingSource: 'PAYABLE', supplierName: 'CV Sinar Office', purchaseInvoiceNumber: 'SO-2026-118' });
    const scanner = await reg({ origin: 'NEW', name: 'Scanner Dokumen', categoryId: 'acat-elektronik', brand: 'Epson', location: 'Kantor', acquisitionDate: day(4), acquisitionCost: 2300000, fundingSource: 'CASH' });
    await must(v.assetRunDepreciation({ period: ym(1) }));
    await must(v.assetTransfer({ assetId: laptop.id, toLocation: 'Kantor Cabang 2', toPerson: 'Dimas', reason: 'Penugasan admin cabang' }));
    await must(v.assetAddMaintenance({ assetId: pc.id, maintenanceDate: day(1), maintenanceType: 'PREVENTIVE', description: 'Pembersihan & ganti thermal paste', vendor: 'Servis Mandiri', cost: 150000, nextDueDate: new Date(Date.now() + 1000 * 3600 * 24 * 60).toISOString().slice(0, 10) }));
    await must(v.assetDispose({ assetId: scanner.id, disposalDate: new Date().toISOString().slice(0, 10), disposalType: 'SALE', proceeds: 1500000, proceedsAccount: 'CASH', buyer: 'Toko Sebelah', reason: 'Diganti printer multifungsi' }));
    // stock opname: one finalized, one in progress
    const done = await must(v.createStockOpname({ location: 'Gudang', notes: 'Opname akhir bulan lalu' }));
    await must(v.bulkAddOpnameItems({ opnameId: done.id }));
    await must(v.saveOpnameItem({ opnameId: done.id, productId: created[1].id, physicalStock: 334 }));
    await must(v.completeStockOpname({ opnameId: done.id }));
    const open = await must(v.createStockOpname({ location: 'Toko Utama', notes: 'Opname bulanan' }));
    await must(v.bulkAddOpnameItems({ opnameId: open.id }));
    await must(v.saveOpnameItem({ opnameId: open.id, productId: created[0].id, physicalStock: 118 }));
    await must(v.saveOpnameItem({ opnameId: open.id, productId: created[2].id, physicalStock: 213 }));
    await must(v.saveOpnameItem({ opnameId: open.id, productId: created[6].id, physicalStock: 585 }));
    return { pc: pc.id, open: open.id };
  })()`);

  const nav = async (label) => { await page.locator('nav button', { hasText: label }).first().click(); await page.waitForTimeout(1100); };

  await nav('Asset Dashboard'); await shot(page, '01-asset-dashboard');
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await page.waitForTimeout(400); await shot(page, '02-asset-dashboard-lists');
  await page.evaluate(() => window.scrollTo(0, 0));
  await nav('Stok Opname');
  await page.locator('button', { hasText: /^Buka$/ }).first().click(); await page.waitForTimeout(900);
  await shot(page, '03-stock-opname-session');
  await page.locator('button', { hasText: 'Riwayat Opname' }).click(); await page.waitForTimeout(700); await shot(page, '04-stock-opname-history');
  await nav('Inventory Valuation'); await shot(page, '05-inventory-valuation');
  await nav('Inventaris Lama'); await shot(page, '06-inventaris-lama');
  await page.locator('button', { hasText: '+ Daftarkan Inventaris Lama' }).click(); await page.waitForTimeout(500);
  await page.fill('input[placeholder="mis. Laptop Kasir"]', 'Lemari Arsip Besi');
  await page.locator('[role="dialog"] input[type="date"]').first().fill(new Date(Date.now() - 1000 * 3600 * 24 * 365 * 3).toISOString().slice(0, 10));
  await page.locator('[role="dialog"] input[inputmode="numeric"]').first().fill('6000000');
  await page.waitForTimeout(300); await shot(page, '07-form-inventaris-lama');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await nav('Inventaris Baru'); await shot(page, '08-inventaris-baru');
  await nav('Penyusutan'); await shot(page, '09-depreciation');
  await nav('Pemeliharaan Aset'); await shot(page, '10-maintenance');
  await nav('Pelepasan Aset'); await shot(page, '11-disposal');
  await nav('Laporan Aset');
  await page.locator('select').first().selectOption('fixed-asset-register'); await page.waitForTimeout(200);
  await page.locator('button', { hasText: 'Tampilkan' }).click(); await page.waitForTimeout(900); await shot(page, '12-report-fixed-asset-register');
  await page.locator('select').first().selectOption('book-value'); await page.locator('button', { hasText: 'Tampilkan' }).click(); await page.waitForTimeout(900); await shot(page, '13-report-book-value');

  // detail window (separate BrowserWindow)
  const popupPromise = app.waitForEvent('window', { timeout: 15000 });
  await page.evaluate((id) => window.vyapara.assetOpenWindow({ assetId: id }), seed.pc);
  const popup = await popupPromise;
  await popup.waitForLoadState('domcontentloaded');
  await popup.waitForFunction(() => /KOMPUTER KASIR UTAMA|Komputer Kasir Utama/.test(document.body.innerText || ''), undefined, { timeout: 15000 });
  await popup.waitForTimeout(600);
  await popup.screenshot({ path: path.join(outDir, '14-asset-detail-window.png') });
  await popup.locator('button[role="tab"]', { hasText: 'Penyusutan' }).click(); await popup.waitForTimeout(400);
  await popup.screenshot({ path: path.join(outDir, '15-asset-detail-schedule.png') });
  await popup.locator('button[role="tab"]', { hasText: 'Jurnal' }).click(); await popup.waitForTimeout(400);
  await popup.screenshot({ path: path.join(outDir, '16-asset-detail-journals.png') });
  await popup.locator('button', { hasText: 'Cetak Kartu Aset' }).click(); await popup.waitForTimeout(1200);
  await popup.screenshot({ path: path.join(outDir, '17-asset-card-preview.png') });

  await app.close();
  fs.rmSync(profile, { recursive: true, force: true });
  console.log('screenshots saved to', outDir);
  process.exit(0);
})().catch((e) => { console.error('ERR', e); process.exit(1); });
