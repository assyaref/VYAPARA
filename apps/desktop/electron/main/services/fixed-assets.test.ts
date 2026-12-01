import { describe, expect, it } from 'vitest';
import { PERMISSIONS, ROLE_PERMISSIONS } from 'vyapara-shared';
import { AppDatabase } from '../db/open';
import { createProduct } from './products';
import { getLedgerBalanceCheck, listJournalEntries } from './reseller-commission';
import { addMonths, currentPeriod, periodStartDate } from './depreciation';
import {
  ASSET_ACCOUNTS,
  addMaintenance,
  correctOpeningBalance,
  disposeAsset,
  getAsset,
  getAssetDashboard,
  getAssetDetail,
  listAssets,
  listDepreciationHistory,
  listPurchaseInvoiceLines,
  previewDepreciation,
  previewDisposal,
  registerAsset,
  runDepreciation,
  setAssetSettings,
  transferAsset,
  updateAsset,
} from './fixed-assets';
import { getAssetReport } from './asset-reports';
import { buildXlsx } from './xlsx';

const USER = 'user-admin-1';
const ELK = 'acat-elektronik';
const NOW = currentPeriod();
const LAST = addMonths(NOW, -1);

function setup() {
  const db = new AppDatabase(':memory:');
  db.sqlite
    .prepare('INSERT INTO users (id, name, email, password, role_id) VALUES (?, ?, ?, ?, ?)')
    .run(USER, 'Admin Toko', 'admin@vyapara.test', 'x', 'role-admin');
  return db;
}

/** First day of the month `n` months before the current month. */
function monthsAgo(n: number): string {
  return periodStartDate(addMonths(NOW, -n));
}

function newLaptop(db: AppDatabase, overrides: Partial<Parameters<typeof registerAsset>[1]> = {}) {
  return registerAsset(db, {
    origin: 'NEW',
    name: 'Laptop Kasir',
    categoryId: ELK,
    brand: 'Lenovo',
    model: 'ThinkPad E14',
    serialNumber: 'SN-001',
    location: 'Toko Utama',
    responsiblePerson: 'Budi',
    acquisitionDate: monthsAgo(24),
    acquisitionCost: 10_000_000,
    fundingSource: 'BANK',
    userId: USER,
    ...overrides,
  });
}

function journalsFor(db: AppDatabase, sourceId: string) {
  return listJournalEntries(db, { sourceId });
}

describe('fixed assets — registration', () => {
  it('registers a new asset with defaults (straight line 20%, 5 years) and an acquisition journal', () => {
    const db = setup();
    const asset = newLaptop(db);
    expect(asset.assetCode).toMatch(/^FA-ELK-\d{4}-0001$/);
    expect(asset.origin).toBe('NEW');
    expect(asset.depreciationMethod).toBe('STRAIGHT_LINE');
    expect(asset.depreciationRatePercent).toBe(20);
    expect(asset.usefulLifeMonths).toBe(60);
    expect(asset.annualDepreciation).toBe(2_000_000);
    expect(asset.accumulatedDepreciation).toBe(0);
    expect(asset.bookValue).toBe(10_000_000);

    const [journal] = journalsFor(db, asset.id);
    expect(journal!.sourceType).toBe('ASSET_ACQUISITION');
    expect(journal!.lines.map((l) => [l.accountCode, l.debit, l.credit])).toEqual([
      [ASSET_ACCOUNTS.FIXED_ASSET, 10_000_000, 0],
      [ASSET_ACCOUNTS.BANK, 0, 10_000_000],
    ]);
    expect(getLedgerBalanceCheck(db).balanced).toBe(true);
  });

  it('generates unique sequential asset codes', () => {
    const db = setup();
    const a = newLaptop(db, { acquisitionDate: '2025-03-01' });
    const b = newLaptop(db, { acquisitionDate: '2025-04-01', serialNumber: 'SN-002' });
    expect(a.assetCode).toBe('FA-ELK-2025-0001');
    expect(b.assetCode).toBe('FA-ELK-2025-0002');
  });

  it('registers a backdated old asset with historical accumulated depreciation and an opening journal', () => {
    const db = setup();
    const opening = monthsAgo(0);
    const old = registerAsset(db, {
      origin: 'OLD',
      name: 'Komputer Kantor',
      categoryId: ELK,
      acquisitionDate: monthsAgo(36),
      acquisitionCost: 10_000_000,
      openingDate: opening,
      userId: USER,
    });
    // 36 months × 166.666,67 = 6.000.000 before the bookkeeping start date
    expect(old.openingPeriod).toBe(NOW);
    expect(old.openingAccumulatedDepreciation).toBe(6_000_000);
    expect(old.bookValue).toBe(4_000_000);
    expect(old.acquisitionDate).toBe(monthsAgo(36)); // not treated as bought on the registration date

    const [journal] = journalsFor(db, old.id);
    expect(journal!.sourceType).toBe('ASSET_OPENING');
    expect(journal!.lines.map((l) => [l.accountCode, l.debit, l.credit])).toEqual([
      [ASSET_ACCOUNTS.FIXED_ASSET, 10_000_000, 0],
      [ASSET_ACCOUNTS.ACCUMULATED_DEPRECIATION, 0, 6_000_000],
      [ASSET_ACCOUNTS.OPENING_EQUITY, 0, 4_000_000],
    ]);
    // no depreciation journals for the historical periods
    expect(previewDepreciation(db, { period: LAST }).entryCount).toBe(0);
  });

  it('uses the configured bookkeeping start date for old assets', () => {
    const db = setup();
    setAssetSettings(db, { openingDate: monthsAgo(12), userId: USER });
    const old = registerAsset(db, { origin: 'OLD', name: 'Meja Kasir', categoryId: 'acat-furnitur', acquisitionDate: monthsAgo(24), acquisitionCost: 2_400_000, userId: USER });
    expect(old.openingPeriod).toBe(addMonths(NOW, -12));
    expect(old.openingAccumulatedDepreciation).toBe(480_000); // 12 × 40.000
  });

  it('rejects an old asset acquired after the bookkeeping start date', () => {
    const db = setup();
    expect(() => registerAsset(db, { origin: 'OLD', name: 'AC', categoryId: ELK, acquisitionDate: monthsAgo(1), acquisitionCost: 5_000_000, openingDate: monthsAgo(3), userId: USER }))
      .toThrow(/sebelum tanggal mulai pembukuan/);
  });

  it('validates residual value and future dates', () => {
    const db = setup();
    expect(() => newLaptop(db, { residualValue: 10_000_000 })).toThrow(/residu/);
    expect(() => newLaptop(db, { acquisitionDate: '2999-01-01' })).toThrow(/masa depan/);
  });

  it('caps accumulated depreciation of an old, fully depreciated asset at the depreciable amount', () => {
    const db = setup();
    const old = registerAsset(db, { origin: 'OLD', name: 'Printer Lama', categoryId: ELK, acquisitionDate: monthsAgo(100), acquisitionCost: 3_000_000, residualValue: 300_000, openingDate: monthsAgo(0), userId: USER });
    expect(old.openingAccumulatedDepreciation).toBe(2_700_000);
    expect(old.bookValue).toBe(300_000);
    expect(old.fullyDepreciated).toBe(true);
  });
});

describe('fixed assets — depreciation runs', () => {
  it('posts monthly depreciation with journals: 2 years at 20% → book value 6.000.000', () => {
    const db = setup();
    const asset = newLaptop(db);
    const preview = previewDepreciation(db, { period: LAST });
    expect(preview.entryCount).toBe(24);
    expect(preview.total).toBe(4_000_000);

    const result = runDepreciation(db, { period: LAST, userId: USER });
    expect(result.entriesPosted).toBe(24);
    expect(result.totalAmount).toBe(4_000_000);
    const after = getAsset(db, asset.id);
    expect(after.accumulatedDepreciation).toBe(4_000_000);
    expect(after.bookValue).toBe(6_000_000);
    expect(after.lastDepreciationPeriod).toBe(LAST);

    const history = listDepreciationHistory(db, { assetId: asset.id });
    expect(history).toHaveLength(24);
    const journal = journalsFor(db, history[0]!.id)[0]!;
    expect(journal.sourceType).toBe('ASSET_DEPRECIATION');
    expect(journal.lines.map((l) => [l.accountCode, l.debit > 0 ? 'D' : 'C'])).toEqual([
      [ASSET_ACCOUNTS.DEPRECIATION_EXPENSE, 'D'],
      [ASSET_ACCOUNTS.ACCUMULATED_DEPRECIATION, 'C'],
    ]);
    expect(getLedgerBalanceCheck(db).balanced).toBe(true);
  });

  it('prevents double depreciation (idempotent run + database unique index)', () => {
    const db = setup();
    const asset = newLaptop(db);
    runDepreciation(db, { period: LAST, userId: USER });
    const second = runDepreciation(db, { period: LAST, userId: USER });
    expect(second.entriesPosted).toBe(0);
    expect(second.totalAmount).toBe(0);
    expect(() =>
      db.sqlite
        .prepare("INSERT INTO asset_depreciations (id, asset_id, period, amount, accumulated_after, book_value_after, status, created_at) VALUES ('dup', ?, ?, 1, 1, 1, 'POSTED', 0)")
        .run(asset.id, LAST),
    ).toThrow(/UNIQUE/);
    expect(getAsset(db, asset.id).accumulatedDepreciation).toBe(4_000_000);
  });

  it('refuses to post future periods', () => {
    const db = setup();
    newLaptop(db);
    expect(() => runDepreciation(db, { period: addMonths(NOW, 1), userId: USER })).toThrow(/akan datang/);
  });

  it('stops at the end of useful life and never below the residual value', () => {
    const db = setup();
    const asset = newLaptop(db, { acquisitionDate: monthsAgo(80), residualValue: 1_000_000 });
    const result = runDepreciation(db, { period: LAST, userId: USER });
    expect(result.entriesPosted).toBe(60);
    const after = getAsset(db, asset.id);
    expect(after.accumulatedDepreciation).toBe(9_000_000);
    expect(after.bookValue).toBe(1_000_000);
    expect(after.fullyDepreciated).toBe(true);
    expect(after.nextDepreciationPeriod).toBeNull();
    expect(runDepreciation(db, { period: NOW, userId: USER }).entriesPosted).toBe(0);
  });

  it('continues an old asset from its opening balance without re-posting history', () => {
    const db = setup();
    const old = registerAsset(db, { origin: 'OLD', name: 'Komputer', categoryId: ELK, acquisitionDate: monthsAgo(36), acquisitionCost: 10_000_000, openingDate: monthsAgo(2), userId: USER });
    expect(old.openingAccumulatedDepreciation).toBe(5_666_667); // 34 months
    const result = runDepreciation(db, { period: LAST, userId: USER });
    expect(result.entriesPosted).toBe(2);
    expect(getAsset(db, old.id).accumulatedDepreciation).toBe(6_000_000);
  });

  it('blocks financial edits after depreciation has been posted', () => {
    const db = setup();
    const asset = newLaptop(db);
    runDepreciation(db, { period: LAST, userId: USER });
    expect(() => updateAsset(db, { assetId: asset.id, acquisitionCost: 12_000_000, reason: 'salah input', userId: USER })).toThrow(/tidak dapat diubah/);
    // non-financial edits remain possible
    expect(updateAsset(db, { assetId: asset.id, serialNumber: 'SN-XYZ', userId: USER }).serialNumber).toBe('SN-XYZ');
  });

  it('revalues an asset before depreciation with a reversal + new journal and an audit trail', () => {
    const db = setup();
    const asset = newLaptop(db);
    expect(() => updateAsset(db, { assetId: asset.id, acquisitionCost: 12_000_000, userId: USER })).toThrow(/Alasan/);
    const updated = updateAsset(db, { assetId: asset.id, acquisitionCost: 12_000_000, reason: 'Harga faktur final', userId: USER });
    expect(updated.acquisitionCost).toBe(12_000_000);
    const journals = journalsFor(db, asset.id);
    expect(journals.map((j) => j.status)).toEqual(['REVERSED', 'POSTED', 'POSTED']);
    expect(getLedgerBalanceCheck(db).balanced).toBe(true);
    const audit = db.sqlite.prepare("SELECT action FROM audit_log WHERE entity_id = ? ORDER BY rowid").all(asset.id) as { action: string }[];
    expect(audit.map((a) => a.action)).toEqual(['asset.registered_new', 'asset.revalued']);
  });
});

describe('fixed assets — opening correction, transfer, maintenance', () => {
  it('corrects an old asset opening balance with reason, reversal journal and movement history', () => {
    const db = setup();
    const old = registerAsset(db, { origin: 'OLD', name: 'Kendaraan', categoryId: 'acat-kendaraan', acquisitionDate: monthsAgo(36), acquisitionCost: 120_000_000, openingDate: monthsAgo(0), userId: USER });
    expect(() => correctOpeningBalance(db, { assetId: old.id, openingAccumulatedDepreciation: 50_000_000, reason: 'x', userId: USER })).toThrow(/Alasan/);
    expect(() => correctOpeningBalance(db, { assetId: old.id, openingAccumulatedDepreciation: 130_000_000, reason: 'koreksi auditor', userId: USER })).toThrow(/melebihi/);
    const corrected = correctOpeningBalance(db, { assetId: old.id, openingAccumulatedDepreciation: 50_000_000, reason: 'Koreksi sesuai laporan auditor', userId: USER });
    expect(corrected.openingAccumulatedDepreciation).toBe(50_000_000);
    expect(corrected.bookValue).toBe(70_000_000);
    const detail = getAssetDetail(db, old.id);
    expect(detail.movements.map((m) => m.movementType)).toContain('OPENING_CORRECTION');
    expect(getLedgerBalanceCheck(db).balanced).toBe(true);
  });

  it('transfers location / responsible person and records maintenance history', () => {
    const db = setup();
    const asset = newLaptop(db);
    const moved = transferAsset(db, { assetId: asset.id, toLocation: 'Gudang', toPerson: 'Sari', reason: 'Pindah gudang', userId: USER });
    expect(moved.location).toBe('Gudang');
    addMaintenance(db, { assetId: asset.id, maintenanceDate: monthsAgo(0), maintenanceType: 'PREVENTIVE', description: 'Ganti thermal paste', cost: 150_000, userId: USER });
    const detail = getAssetDetail(db, asset.id);
    expect(detail.maintenance).toHaveLength(1);
    const transfer = detail.movements.find((m) => m.movementType === 'TRANSFER')!;
    expect([transfer.fromLocation, transfer.toLocation, transfer.fromPerson, transfer.toPerson]).toEqual(['Toko Utama', 'Gudang', 'Budi', 'Sari']);
    // maintenance cost is informational only (no extra journal)
    expect(journalsFor(db, asset.id)).toHaveLength(1);
  });
});

describe('fixed assets — disposal', () => {
  it('sells an asset: catches up depreciation, computes gain/loss, posts a balanced disposal journal and stops depreciation', () => {
    const db = setup();
    const asset = newLaptop(db);
    runDepreciation(db, { period: addMonths(NOW, -6), userId: USER }); // posted through 6 months ago
    const disposalDate = monthsAgo(0);
    const preview = previewDisposal(db, { assetId: asset.id, disposalDate, proceeds: 5_000_000 });
    expect(preview.catchUpPeriods).toBe(5);
    expect(preview.accumulatedDepreciation).toBe(4_000_000);
    expect(preview.bookValue).toBe(6_000_000);
    expect(preview.gainLoss).toBe(-1_000_000);

    const disposal = disposeAsset(db, { assetId: asset.id, disposalDate, disposalType: 'SALE', proceeds: 5_000_000, proceedsAccount: 'CASH', buyer: 'Toko Sebelah', reason: 'Upgrade perangkat', userId: USER });
    expect(disposal.bookValue).toBe(6_000_000);
    expect(disposal.gainLoss).toBe(-1_000_000);
    const journal = journalsFor(db, disposal.id)[0]!;
    expect(journal.lines.map((l) => [l.accountCode, l.debit, l.credit])).toEqual([
      [ASSET_ACCOUNTS.CASH, 5_000_000, 0],
      [ASSET_ACCOUNTS.ACCUMULATED_DEPRECIATION, 4_000_000, 0],
      [ASSET_ACCOUNTS.DISPOSAL_LOSS, 1_000_000, 0],
      [ASSET_ACCOUNTS.FIXED_ASSET, 0, 10_000_000],
    ]);
    expect(getAsset(db, asset.id).status).toBe('DISPOSED');
    // a disposed asset is never depreciated again
    expect(runDepreciation(db, { period: NOW, userId: USER }).entriesPosted).toBe(0);
    expect(() => disposeAsset(db, { assetId: asset.id, disposalDate, disposalType: 'WRITE_OFF', reason: 'lagi', userId: USER })).toThrow(/dilepas/);
    expect(getLedgerBalanceCheck(db).balanced).toBe(true);
  });

  it('records a gain when proceeds exceed book value, and retirement writes off the book value', () => {
    const db = setup();
    const a = newLaptop(db, { acquisitionDate: monthsAgo(70) });
    const sold = disposeAsset(db, { assetId: a.id, disposalDate: monthsAgo(0), disposalType: 'SALE', proceeds: 1_500_000, reason: 'Dijual bekas', userId: USER });
    expect(sold.bookValue).toBe(0);
    expect(sold.gainLoss).toBe(1_500_000);
    expect(journalsFor(db, sold.id)[0]!.lines.some((l) => l.accountCode === ASSET_ACCOUNTS.DISPOSAL_GAIN && l.credit === 1_500_000)).toBe(true);

    const b = newLaptop(db, { serialNumber: 'SN-B' });
    const retired = disposeAsset(db, { assetId: b.id, disposalDate: monthsAgo(0), disposalType: 'RETIREMENT', reason: 'Rusak total', userId: USER });
    expect(retired.proceeds).toBe(0);
    expect(retired.gainLoss).toBe(-retired.bookValue);
    expect(getAsset(db, b.id).status).toBe('RETIRED');
    expect(getLedgerBalanceCheck(db).balanced).toBe(true);
  });
});

describe('fixed assets — purchase invoice integration', () => {
  it('prefills from a supplier invoice line and prevents registering the same line twice', () => {
    const db = setup();
    const now = Date.now();
    db.sqlite.prepare("INSERT INTO suppliers (id, code, name, created_at, updated_at) VALUES ('sup-1', 'SUP-1', 'PT Komputer Jaya', ?, ?)").run(now, now);
    db.sqlite.prepare("INSERT INTO supplier_invoices (id, invoice_number, supplier_id, invoice_date, subtotal, total_amount, created_at, updated_at) VALUES ('inv-1', 'FB-001', 'sup-1', ?, 8000000, 8000000, ?, ?)").run(now, now, now);
    db.sqlite.prepare("INSERT INTO supplier_invoice_items (id, supplier_invoice_id, description, quantity, unit_price, subtotal) VALUES ('item-1', 'inv-1', 'Printer Epson L3210', 1, 8000000, 8000000)").run();

    expect(listPurchaseInvoiceLines(db).map((l) => l.itemId)).toEqual(['item-1']);
    const asset = newLaptop(db, { name: 'Printer Epson', acquisitionCost: 8_000_000, fundingSource: 'PAYABLE', supplierInvoiceId: 'inv-1', supplierInvoiceItemId: 'item-1' });
    expect(asset.purchaseInvoiceNumber).toBe('FB-001');
    expect(asset.supplierName).toBe('PT Komputer Jaya');
    expect(journalsFor(db, asset.id)[0]!.lines[1]!.accountCode).toBe(ASSET_ACCOUNTS.ACCOUNTS_PAYABLE);
    expect(listPurchaseInvoiceLines(db)).toHaveLength(0);
    expect(() => newLaptop(db, { supplierInvoiceId: 'inv-1', supplierInvoiceItemId: 'item-1' })).toThrow(/input ganda/);
  });
});

describe('fixed assets — permissions, audit, dashboard and reports', () => {
  it('grants asset permissions by role (admin all, viewer read-only, cashier none)', () => {
    expect(PERMISSIONS).toContain('asset:read');
    expect(PERMISSIONS).toContain('asset:write');
    expect(ROLE_PERMISSIONS.admin).toContain('asset:write');
    expect(ROLE_PERMISSIONS.viewer).toContain('asset:read');
    expect(ROLE_PERMISSIONS.viewer).not.toContain('asset:write');
    expect(ROLE_PERMISSIONS.cashier).not.toContain('asset:write');
    const db = setup();
    const grants = (role: string) => (db.sqlite
      .prepare('SELECT p.name FROM role_permissions rp JOIN permissions p ON p.id = rp.permission_id WHERE rp.role_id = ?')
      .all(role) as { name: string }[]).map((r) => r.name);
    expect(grants('role-admin')).toEqual(expect.arrayContaining(['asset:read', 'asset:write']));
    expect(grants('role-viewer')).toContain('asset:read');
    expect(grants('role-viewer')).not.toContain('asset:write');
  });

  it('writes an audit trail for every asset change', () => {
    const db = setup();
    const asset = newLaptop(db);
    runDepreciation(db, { period: LAST, userId: USER });
    transferAsset(db, { assetId: asset.id, toLocation: 'Cabang 2', reason: 'Mutasi cabang', userId: USER });
    disposeAsset(db, { assetId: asset.id, disposalDate: monthsAgo(0), disposalType: 'WRITE_OFF', reason: 'Hilang', userId: USER });
    const actions = (db.sqlite.prepare("SELECT action FROM audit_log WHERE action LIKE 'asset.%' ORDER BY rowid").all() as { action: string }[]).map((a) => a.action);
    expect(actions).toEqual(['asset.registered_new', 'asset.depreciation_run', 'asset.transferred', 'asset.disposed']);
  });

  it('builds the dashboard from real data and keeps inventory capital separate from fixed assets', () => {
    const db = setup();
    createProduct(db, { name: 'Kertas A4', barcode: 'B-1', sku: 'S-1', price: 50_000, cost: 40_000, stock: 10, userId: USER });
    newLaptop(db);
    registerAsset(db, { origin: 'OLD', name: 'Meja', categoryId: 'acat-furnitur', acquisitionDate: monthsAgo(12), acquisitionCost: 2_000_000, openingDate: monthsAgo(0), userId: USER });
    runDepreciation(db, { period: LAST, userId: USER });
    const dash = getAssetDashboard(db);
    expect(dash.kpis.totalInventoryCapital).toBe(400_000); // 10 × HPP 40.000 (not the 50.000 price)
    expect(dash.kpis.totalAcquisitionCost).toBe(12_000_000);
    expect(dash.kpis.totalAccumulatedDepreciation).toBe(4_000_000 + 400_000);
    expect(dash.kpis.totalBookValue).toBe(12_000_000 - 4_400_000);
    expect(dash.kpis.oldAssets).toBe(1);
    expect(dash.kpis.newAssets).toBe(1);
    expect(dash.byCategory).toHaveLength(2);
    expect(dash.composition.find((c) => c.origin === 'OLD')!.count).toBe(1);
    expect(dash.bookValueTrend).toHaveLength(12);
  });

  it('produces registers, book value, schedule, movement and disposal reports that export to xlsx', () => {
    const db = setup();
    const a = newLaptop(db);
    registerAsset(db, { origin: 'OLD', name: 'Lemari', categoryId: 'acat-furnitur', acquisitionDate: monthsAgo(12), acquisitionCost: 3_000_000, openingDate: monthsAgo(0), userId: USER });
    runDepreciation(db, { period: LAST, userId: USER });
    disposeAsset(db, { assetId: a.id, disposalDate: monthsAgo(0), disposalType: 'SALE', proceeds: 7_000_000, reason: 'Dijual', userId: USER });

    const register = getAssetReport(db, 'fixed-asset-register');
    expect(register.rows).toHaveLength(2);
    expect(register.totals.acquisitionCost).toBe(13_000_000);
    expect(getAssetReport(db, 'old-asset-register').rows).toHaveLength(1);
    expect(getAssetReport(db, 'new-asset-register').rows).toHaveLength(1);
    const bookValue = getAssetReport(db, 'book-value');
    expect(bookValue.rows).toHaveLength(1); // the sold asset is no longer on the books
    expect(bookValue.totals.bookValue).toBe(3_000_000 - 600_000);
    const asOfLastYear = getAssetReport(db, 'accumulated-depreciation', { endDate: periodStartDate(addMonths(NOW, -13)) });
    expect(asOfLastYear.rows).toHaveLength(1); // only the laptop existed then
    const schedule = getAssetReport(db, 'depreciation-schedule', { startDate: monthsAgo(24), endDate: monthsAgo(0) });
    // 24 posted laptop periods + this month's projection for the cabinet (3.000.000 × 20% / 12)
    expect(schedule.rows.filter((r) => r.state === 'Diposting').reduce((s, r) => s + (r.amount as number), 0)).toBe(4_000_000);
    expect(schedule.rows.filter((r) => r.state === 'Proyeksi').map((r) => r.amount)).toEqual([50_000]);
    expect(schedule.totals.amount).toBe(4_050_000);
    expect(getAssetReport(db, 'asset-movement').rows.length).toBeGreaterThanOrEqual(3);
    const disposal = getAssetReport(db, 'asset-disposal');
    expect(disposal.totals.gainLoss).toBe(1_000_000);

    const file = buildXlsx({ sheetName: register.title, headers: register.columns.map((c) => c.label), rows: register.rows.map((r) => register.columns.map((c) => r[c.key] ?? null)) });
    expect(file.subarray(0, 2).toString()).toBe('PK');
    expect(file.toString('utf8')).toContain('Laptop Kasir');
  });

  it('lists assets with filters', () => {
    const db = setup();
    newLaptop(db);
    registerAsset(db, { origin: 'OLD', name: 'Kursi', categoryId: 'acat-furnitur', acquisitionDate: monthsAgo(12), acquisitionCost: 900_000, location: 'Gudang', openingDate: monthsAgo(0), userId: USER });
    expect(listAssets(db, { origin: 'OLD' })).toHaveLength(1);
    expect(listAssets(db, { categoryId: ELK })).toHaveLength(1);
    expect(listAssets(db, { location: 'Gudang' })).toHaveLength(1);
    expect(listAssets(db, { search: 'laptop' })).toHaveLength(1);
    expect(listAssets(db, { status: 'INACTIVE' })).toHaveLength(0);
  });
});
