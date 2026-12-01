import { describe, expect, it } from 'vitest';
import { AppDatabase } from '../db/open';
import { AppError } from '../errors';
import { setupAdmin } from './auth';
import { createProduct } from './products';
import { createSupplier } from './supplier';
import { createPurchaseOrder, updatePurchaseOrder } from './procurement';

function createContext() {
  const db = new AppDatabase(':memory:');
  const { user } = setupAdmin(db, {
    name: 'Administrator',
    email: 'admin@vyapara.com',
    password: 'rahasia123456',
  });
  const supplier = createSupplier(db, { name: 'Pemasok Utama', userId: user.id });
  const otherSupplier = createSupplier(db, { name: 'Pemasok Baru', userId: user.id });
  const product = createProduct(db, {
    name: 'Kertas A4',
    price: 10_000,
    cost: 8_000,
    stock: 0,
    userId: user.id,
  });
  const otherProduct = createProduct(db, {
    name: 'Pulpen',
    price: 5_000,
    cost: 2_000,
    stock: 0,
    userId: user.id,
  });
  return { db, user, supplier, otherSupplier, product, otherProduct };
}

describe('purchase order updates', () => {
  it('updates draft supplier, lines, notes, and calculated totals', () => {
    const { db, user, supplier, otherSupplier, product, otherProduct } = createContext();
    const po = createPurchaseOrder(db, {
      supplierId: supplier.id,
      items: [{ productId: product.id, quantity: 2, unitPrice: 10_000 }],
      userId: user.id,
    });

    expect(po.items[0]?.subtotal).toBe(20_000);

    const updated = updatePurchaseOrder(db, po.id, {
      supplierId: otherSupplier.id,
      items: [{ productId: otherProduct.id, quantity: 3, unitPrice: 5_000 }],
      notes: 'Pengiriman hari Jumat',
    });

    expect(updated).toMatchObject({
      supplierId: otherSupplier.id,
      supplierName: otherSupplier.name,
      subtotal: 15_000,
      taxAmount: 0,
      totalAmount: 15_000,
      notes: 'Pengiriman hari Jumat',
    });
    expect(updated?.items).toHaveLength(1);
    expect(updated?.items[0]).toMatchObject({
      productId: otherProduct.id,
      productName: otherProduct.name,
      quantityOrdered: 3,
      quantityReceived: 0,
      unitPrice: 5_000,
      subtotal: 15_000,
    });
  });

  it('only allows editing draft orders without received quantities', () => {
    const { db, user, supplier, product } = createContext();
    const po = createPurchaseOrder(db, {
      supplierId: supplier.id,
      items: [{ productId: product.id, quantity: 2, unitPrice: 10_000 }],
      userId: user.id,
    });
    const input = {
      supplierId: supplier.id,
      items: [{ productId: product.id, quantity: 4, unitPrice: 10_000 }],
    };

    db.sqlite.prepare("UPDATE purchase_orders SET status = 'partially_received' WHERE id = ?").run(po.id);
    expect(() => updatePurchaseOrder(db, po.id, input)).toThrow(AppError);

    db.sqlite.prepare("UPDATE purchase_orders SET status = 'draft' WHERE id = ?").run(po.id);
    db.sqlite.prepare('UPDATE purchase_order_items SET quantity_received = 1 WHERE purchase_order_id = ?').run(po.id);
    expect(() => updatePurchaseOrder(db, po.id, input)).toThrow(AppError);
  });

  it('returns undefined when the purchase order does not exist', () => {
    const { db, supplier, product } = createContext();
    expect(updatePurchaseOrder(db, 'missing-po', {
      supplierId: supplier.id,
      items: [{ productId: product.id, quantity: 1, unitPrice: 1_000 }],
    })).toBeUndefined();
  });
});
