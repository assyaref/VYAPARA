import { describe, expect, it } from 'vitest';
import { AppDatabase } from '../db/open';
import { createProduct } from './products';
import {
  addOpnameItem,
  bulkAddOpnameItems,
  cancelStockOpname,
  completeStockOpname,
  createStockOpname,
  getOpnameValuation,
  getStockValuation,
  listStockOpnames,
  removeOpnameItem,
  reviseCompletedOpnameItem,
  saveValuationSnapshot,
  getValuationSnapshot,
  updateStockOpname,
} from './inventory';
import { getAssetReport } from './asset-reports';

const USER = 'user-admin-1';

function setup() {
  const db = new AppDatabase(':memory:');
  db.sqlite
    .prepare('INSERT INTO users (id, name, email, password, role_id) VALUES (?, ?, ?, ?, ?)')
    .run(USER, 'Admin Toko', 'admin@vyapara.test', 'x', 'role-admin');
  const pen = createProduct(db, { name: 'Pulpen', barcode: '899100', sku: 'PLP-01', price: 5_000, cost: 3_000, stock: 100, userId: USER });
  const book = createProduct(db, { name: 'Buku Tulis', barcode: '899200', sku: 'BKU-01', price: 8_000, cost: 6_000, stock: 50, userId: USER });
  const ruler = createProduct(db, { name: 'Penggaris', barcode: '899300', sku: 'PGR-01', price: 4_000, cost: 2_500, stock: 20, userId: USER });
  return { db, pen, book, ruler };
}

const stockOf = (db: AppDatabase, id: string) => (db.sqlite.prepare('SELECT stock FROM products WHERE id = ?').get(id) as { stock: number }).stock;

describe('inventory valuation (HPP)', () => {
  it('values stock at HPP, never at selling price', () => {
    const { db } = setup();
    const valuation = getStockValuation(db);
    // 100×3.000 + 50×6.000 + 20×2.500
    expect(valuation.summary.totalInventoryValue).toBe(650_000);
    expect(valuation.summary.totalSku).toBe(3);
    expect(valuation.summary.totalQuantity).toBe(170);
    const pen = valuation.rows.find((r) => r.productName === 'Pulpen')!;
    expect(pen.unitCost).toBe(3_000);
    expect(pen.totalValue).toBe(300_000);
    expect(pen.productCode).toBe('PLP-01');
  });

  it('saves a valuation snapshot that does not move when costs change later', () => {
    const { db, pen } = setup();
    const snapshot = saveValuationSnapshot(db, { notes: 'Tutup buku', userId: USER });
    expect(snapshot.totalCostValue).toBe(650_000);
    db.sqlite.prepare('UPDATE products SET cost = 9999 WHERE id = ?').run(pen.id);
    const stored = getValuationSnapshot(db, snapshot.id);
    expect(stored.rows.find((r) => r.productId === pen.id)!.unitCost).toBe(3_000);
    expect(stored.rows.reduce((s, r) => s + r.totalValue, 0)).toBe(650_000);
  });
});

describe('stock opname', () => {
  it('opname with matching stock: no stock movement, all items "sesuai"', () => {
    const { db, pen, book } = setup();
    const opname = createStockOpname(db, { userId: USER });
    addOpnameItem(db, { opnameId: opname.id, productId: pen.id, physicalStock: 100, userId: USER });
    addOpnameItem(db, { opnameId: opname.id, productId: book.id, physicalStock: 50, userId: USER });
    const valuation = getOpnameValuation(db, opname.id);
    expect(valuation.summary).toMatchObject({ matchCount: 2, overCount: 0, shortCount: 0, totalInventoryValue: 600_000, totalDifferenceValue: 0 });
    completeStockOpname(db, { opnameId: opname.id, userId: USER });
    const movements = db.sqlite.prepare("SELECT COUNT(*) AS c FROM stock_movements WHERE reference_type = 'opname'").get() as { c: number };
    expect(movements.c).toBe(0);
    expect(stockOf(db, pen.id)).toBe(100);
  });

  it('opname with differences on several products completes and applies every difference (regression: shared movement id)', () => {
    const { db, pen, book, ruler } = setup();
    const opname = createStockOpname(db, { location: 'Toko', userId: USER });
    addOpnameItem(db, { opnameId: opname.id, productId: pen.id, physicalStock: 95, userId: USER }); // −5
    addOpnameItem(db, { opnameId: opname.id, productId: book.id, physicalStock: 53, userId: USER }); // +3
    addOpnameItem(db, { opnameId: opname.id, productId: ruler.id, physicalStock: 20, userId: USER }); // 0

    const draft = getOpnameValuation(db, opname.id);
    expect(draft.summary).toMatchObject({ overCount: 1, shortCount: 1, matchCount: 1 });
    // Total Inventory Value = Physical × HPP
    expect(draft.summary.totalInventoryValue).toBe(95 * 3_000 + 53 * 6_000 + 20 * 2_500);
    expect(draft.summary.totalDifferenceValue).toBe(-5 * 3_000 + 3 * 6_000);

    const done = completeStockOpname(db, { opnameId: opname.id, userId: USER });
    expect(done.status).toBe('completed');
    expect(done.completedAt).toBeTruthy();
    expect(stockOf(db, pen.id)).toBe(95);
    expect(stockOf(db, book.id)).toBe(53);
    const movements = db.sqlite.prepare("SELECT product_id, quantity_change FROM stock_movements WHERE reference_id = ? ORDER BY quantity_change").all(opname.id) as { product_id: string; quantity_change: number }[];
    expect(movements.map((m) => m.quantity_change)).toEqual([-5, 3]);
  });

  it('freezes the HPP snapshot at finalization; later cost changes do not alter the opname value', () => {
    const { db, pen } = setup();
    const opname = createStockOpname(db, { userId: USER });
    addOpnameItem(db, { opnameId: opname.id, productId: pen.id, physicalStock: 10, userId: USER });
    completeStockOpname(db, { opnameId: opname.id, userId: USER });
    db.sqlite.prepare('UPDATE products SET cost = 7000 WHERE id = ?').run(pen.id);
    const valuation = getOpnameValuation(db, opname.id);
    expect(valuation.items[0]!.unitCost).toBe(3_000);
    expect(valuation.summary.totalInventoryValue).toBe(30_000);
    expect(listStockOpnames(db)[0]!.totalValue).toBe(30_000);
  });

  it('cannot be edited after finalization', () => {
    const { db, pen, book } = setup();
    const opname = createStockOpname(db, { userId: USER });
    const item = addOpnameItem(db, { opnameId: opname.id, productId: pen.id, physicalStock: 99, userId: USER });
    completeStockOpname(db, { opnameId: opname.id, userId: USER });
    expect(() => addOpnameItem(db, { opnameId: opname.id, productId: book.id, physicalStock: 1, userId: USER })).toThrow(/tidak dapat diubah/);
    expect(() => removeOpnameItem(db, { itemId: item.id, userId: USER })).toThrow(/tidak dapat diubah/);
    expect(() => completeStockOpname(db, { opnameId: opname.id, userId: USER })).toThrow();
  });

  it('completed opname: header can be edited, cancelled cannot', () => {
    const { db, pen } = setup();
    const opname = createStockOpname(db, { location: 'Toko', userId: USER });
    addOpnameItem(db, { opnameId: opname.id, productId: pen.id, physicalStock: 99, userId: USER });
    completeStockOpname(db, { opnameId: opname.id, userId: USER });
    const updated = updateStockOpname(db, { opnameId: opname.id, location: 'Gudang', notes: 'Akhir bulan', userId: USER });
    expect(updated).toMatchObject({ location: 'Gudang', notes: 'Akhir bulan', status: 'completed' });

    const other = createStockOpname(db, { userId: USER });
    cancelStockOpname(db, { opnameId: other.id, reason: 'Salah sesi', userId: USER });
    expect(() => updateStockOpname(db, { opnameId: other.id, notes: 'x', userId: USER })).toThrow(/dibatalkan/);
  });

  it('revises a completed opname item by applying only the correction delta to stock', () => {
    const { db, pen } = setup();
    const opname = createStockOpname(db, { userId: USER });
    const item = addOpnameItem(db, { opnameId: opname.id, productId: pen.id, physicalStock: 95, userId: USER }); // −5
    completeStockOpname(db, { opnameId: opname.id, userId: USER });
    expect(stockOf(db, pen.id)).toBe(95);
    db.sqlite.prepare('UPDATE products SET cost = 9000 WHERE id = ?').run(pen.id);

    // Not open, so normal edits stay blocked; revision requires a reason.
    expect(() => reviseCompletedOpnameItem(db, { itemId: item.id, physicalStock: 97, reason: '', userId: USER })).toThrow(/Alasan/);

    const revised = reviseCompletedOpnameItem(db, { itemId: item.id, physicalStock: 97, reason: 'Salah hitung rak 2', userId: USER });
    expect(revised.physicalStock).toBe(97);
    expect(revised.systemStock).toBe(100);
    expect(revised.unitCost).toBe(3_000); // HPP snapshot stays frozen
    expect(stockOf(db, pen.id)).toBe(97);

    reviseCompletedOpnameItem(db, { itemId: item.id, physicalStock: 90, reason: 'Hitung ulang', userId: USER });
    expect(stockOf(db, pen.id)).toBe(90);

    const changes = (db.sqlite.prepare('SELECT quantity_change FROM stock_movements WHERE reference_id = ? ORDER BY created_at, rowid').all(opname.id) as { quantity_change: number }[]).map((m) => m.quantity_change);
    expect(changes).toEqual([-5, 2, -7]);
    expect(listStockOpnames(db)[0]!.totalItemsDifference).toBe(10);
    const audit = db.sqlite.prepare("SELECT COUNT(*) AS c FROM audit_log WHERE action = 'stock_opname.item_revised'").get() as { c: number };
    expect(audit.c).toBe(2);
  });

  it('rejects revising an opname that is not completed', () => {
    const { db, pen } = setup();
    const opname = createStockOpname(db, { userId: USER });
    const item = addOpnameItem(db, { opnameId: opname.id, productId: pen.id, physicalStock: 95, userId: USER });
    expect(() => reviseCompletedOpnameItem(db, { itemId: item.id, physicalStock: 90, reason: 'Revisi', userId: USER })).toThrow(/Final/);
  });

  it('supports edit, remove, bulk add and cancel before finalization with an audit trail', () => {
    const { db, pen } = setup();
    const opname = createStockOpname(db, { userId: USER });
    expect(bulkAddOpnameItems(db, { opnameId: opname.id, userId: USER }).added).toBe(3);
    const items = getOpnameValuation(db, opname.id).items;
    expect(items.every((i) => i.difference === 0)).toBe(true);
    const penItem = items.find((i) => i.productId === pen.id)!;
    addOpnameItem(db, { opnameId: opname.id, productId: pen.id, physicalStock: 90, userId: USER }); // edit
    expect(getOpnameValuation(db, opname.id).summary.shortCount).toBe(1);
    removeOpnameItem(db, { itemId: penItem.id, userId: USER });
    expect(getOpnameValuation(db, opname.id).items).toHaveLength(2);
    expect(() => cancelStockOpname(db, { opnameId: opname.id, reason: '', userId: USER })).toThrow(/Alasan/);
    expect(cancelStockOpname(db, { opnameId: opname.id, reason: 'Salah sesi', userId: USER }).status).toBe('cancelled');
    const actions = (db.sqlite.prepare("SELECT action FROM audit_log WHERE entity = 'stock_opname' ORDER BY rowid").all() as { action: string }[]).map((r) => r.action);
    expect(actions).toEqual(['stock_opname.created', 'stock_opname.bulk_added', 'stock_opname.item_updated', 'stock_opname.item_removed', 'stock_opname.cancelled']);
  });

  it('rejects negative physical stock', () => {
    const { db, pen } = setup();
    const opname = createStockOpname(db, { userId: USER });
    expect(() => addOpnameItem(db, { opnameId: opname.id, productId: pen.id, physicalStock: -1, userId: USER })).toThrow(/≥ 0/);
  });

  it('filters opname history by date and reports a legacy opname without cost snapshot as unknown value', () => {
    const { db, pen } = setup();
    const opname = createStockOpname(db, { userId: USER });
    addOpnameItem(db, { opnameId: opname.id, productId: pen.id, physicalStock: 100, userId: USER });
    completeStockOpname(db, { opnameId: opname.id, userId: USER });
    db.sqlite.prepare('UPDATE stock_opname_items SET unit_cost = NULL WHERE opname_id = ?').run(opname.id); // simulate pre-020 data
    expect(listStockOpnames(db, { startDate: '2000-01-01', endDate: '2999-12-31' })[0]!.totalValue).toBeNull();
    expect(listStockOpnames(db, { startDate: '2999-01-01' })).toHaveLength(0);
    expect(getOpnameValuation(db, opname.id).summary.hasCostSnapshot).toBe(false);
  });

  it('produces the stock valuation and stock opname reports', () => {
    const { db, pen } = setup();
    expect(getAssetReport(db, 'stock-valuation').totals.totalValue).toBe(650_000);
    const opname = createStockOpname(db, { userId: USER });
    addOpnameItem(db, { opnameId: opname.id, productId: pen.id, physicalStock: 98, userId: USER });
    const report = getAssetReport(db, 'stock-opname', { opnameId: opname.id });
    expect(report.rows).toHaveLength(1);
    expect(report.totals.differenceValue).toBe(-6_000);
    expect(getAssetReport(db, 'stock-opname').rows).toHaveLength(1);
  });
});
