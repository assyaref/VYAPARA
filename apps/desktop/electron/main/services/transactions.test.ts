import { describe, expect, it } from 'vitest';
import { AppDatabase } from '../db/open';
import { createProduct, listProducts, updateProduct } from './products';
import { createTransaction, dailySalesSummary } from './transactions';
import type { PaymentLine } from 'vyapara-shared';
import { getPrintingReport, listPrintingOrders } from './printing-orders';
import { createCustomer } from './customer';
import { receiveCustomerPayment } from './customer-payments';

function createDb(): AppDatabase {
  return new AppDatabase(':memory:');
}

function seedProductWithStock(db: AppDatabase, stock = 10, userId = 'user-kasir-1') {
  return createProduct(db, {
    name: 'Barang',
    barcode: 'BRG-' + Math.random().toString(16).slice(2),
    sku: 'SKU-' + Math.random().toString(16).slice(2),
    price: 10_000,
    cost: 7_000,
    stock,
    userId,
  });
}

const cashPayment: PaymentLine[] = [{ method: 'cash', amount: 20_000 }];

describe('sales transactions', () => {
  it('creates a transaction and deducts stock atomically', () => {
    const db = createDb();
    db.sqlite
      .prepare('INSERT INTO users (id, name, email, password, role_id) VALUES (?, ?, ?, ?, ?)')
      .run('user-kasir-1', 'Kasir', 'kasir@vyapara.com', 'x', 'role-cashier');
    const product = seedProductWithStock(db, 10, 'user-kasir-1');

    const result = createTransaction(db, {
      userId: 'user-kasir-1',
      items: [{ productId: product.id, quantity: 2 }],
      discountAmount: 0,
      payments: cashPayment,
    });

    expect(result.transactionNumber).toMatch(/^INV-\d{8}-[0-9A-F]{6}$/);
    expect(result.subtotal).toBe(20_000);
    expect(result.totalAmount).toBe(20_000);
    expect(result.paymentAmount).toBe(20_000);
    expect(result.changeAmount).toBe(0);
    expect(result.paymentMethod).toBe('cash');
    expect(result.items).toHaveLength(1);
    expect(result.items[0]!.productId).toBe(product.id);
    expect(result.items[0]!.quantity).toBe(2);

    const updated = listProducts(db, { includeInactive: true }, true).find((p) => p.id === product.id);
    expect(updated?.stock).toBe(8);
  });

  it('stores per-item discounts and includes them in the transaction total', () => {
    const db = createDb();
    db.sqlite
      .prepare('INSERT INTO users (id, name, email, password, role_id) VALUES (?, ?, ?, ?, ?)')
      .run('user-kasir-1', 'Kasir', 'kasir@vyapara.com', 'x', 'role-cashier');
    const product = seedProductWithStock(db, 10, 'user-kasir-1');

    const result = createTransaction(db, {
      userId: 'user-kasir-1',
      items: [{ productId: product.id, quantity: 2, discountAmount: 3_000 }],
      discountAmount: 2_000,
      payments: [{ method: 'cash', amount: 15_000 }],
    });

    expect(result.subtotal).toBe(20_000);
    expect(result.discountAmount).toBe(5_000);
    expect(result.totalAmount).toBe(15_000);
    expect(result.items[0]!.discountAmount).toBe(3_000);
  });

  it('separates POS, invoice and reseller commission values', () => {
    const db = createDb();
    db.sqlite
      .prepare('INSERT INTO users (id, name, email, password, role_id) VALUES (?, ?, ?, ?, ?)')
      .run('user-kasir-1', 'Kasir', 'kasir@vyapara.com', 'x', 'role-cashier');
    const product = seedProductWithStock(db, 100, 'user-kasir-1');

    const result = createTransaction(db, {
      userId: 'user-kasir-1',
      items: [{ productId: product.id, quantity: 60 }],
      discountAmount: 0,
      invoiceAmount: 700_000,
      resellerCommission: 100_000,
      resellerName: 'Reseller Utama',
      payments: [{ method: 'cash', amount: 600_000 }],
    });

    expect(result.posAmount).toBe(600_000);
    expect(result.invoiceAmount).toBe(700_000);
    expect(result.resellerCommission).toBe(100_000);
    expect(result.netAmount).toBe(600_000);
  });

  it('rejects an invoice and commission mismatch', () => {
    const db = createDb();
    db.sqlite
      .prepare('INSERT INTO users (id, name, email, password, role_id) VALUES (?, ?, ?, ?, ?)')
      .run('user-kasir-1', 'Kasir', 'kasir@vyapara.com', 'x', 'role-cashier');
    const product = seedProductWithStock(db, 100, 'user-kasir-1');

    expect(() => createTransaction(db, {
      userId: 'user-kasir-1',
      items: [{ productId: product.id, quantity: 60 }],
      discountAmount: 0,
      invoiceAmount: 750_000,
      resellerCommission: 100_000,
      payments: [{ method: 'cash', amount: 600_000 }],
    })).toThrow('Nilai invoice harus sama dengan Total POS');
  });

  it('deducts the commission from the invoice when the invoice equals the POS total (475k − 75k = 400k)', () => {
    const db = createDb();
    db.sqlite
      .prepare('INSERT INTO users (id, name, email, password, role_id) VALUES (?, ?, ?, ?, ?)')
      .run('user-kasir-1', 'Kasir', 'kasir@vyapara.com', 'x', 'role-cashier');
    const product = seedProductWithStock(db, 100, 'user-kasir-1');

    const result = createTransaction(db, {
      userId: 'user-kasir-1',
      items: [{ productId: product.id, quantity: 47.5 }],
      discountAmount: 0,
      invoiceAmount: 475_000,
      resellerCommission: 75_000,
      resellerName: 'Reseller Utama',
      netStoreAmount: 400_000,
      payments: [{ method: 'cash', amount: 475_000 }],
    });

    expect(result).toMatchObject({ subtotal: 475_000, totalAmount: 475_000, posAmount: 475_000, invoiceAmount: 475_000, resellerCommission: 75_000, netAmount: 400_000 });
    const stored = db.sqlite.prepare('SELECT invoice_amount, reseller_commission, net_amount FROM sales_invoices WHERE transaction_id = ?').get(result.id);
    expect(stored).toEqual({ invoice_amount: 475_000, reseller_commission: 75_000, net_amount: 400_000 });
  });

  it('rejects a net store amount that does not equal invoice − commission, and commission above invoice', () => {
    const db = createDb();
    db.sqlite
      .prepare('INSERT INTO users (id, name, email, password, role_id) VALUES (?, ?, ?, ?, ?)')
      .run('user-kasir-1', 'Kasir', 'kasir@vyapara.com', 'x', 'role-cashier');
    const product = seedProductWithStock(db, 100, 'user-kasir-1');
    const base = { userId: 'user-kasir-1', items: [{ productId: product.id, quantity: 10 }], discountAmount: 0, payments: [{ method: 'cash' as const, amount: 100_000 }] };

    expect(() => createTransaction(db, { ...base, invoiceAmount: 100_000, resellerCommission: 20_000, netStoreAmount: 100_000 }))
      .toThrow('Nilai bersih toko tidak sesuai');
    expect(() => createTransaction(db, { ...base, invoiceAmount: 100_000, resellerCommission: 100_001 }))
      .toThrow('Komisi reseller tidak boleh melebihi nilai invoice');
  });

  it('auto-calculates invoice amount for POS 380000 and commission 80000', () => {
    const db = createDb();
    db.sqlite
      .prepare('INSERT INTO users (id, name, email, password, role_id) VALUES (?, ?, ?, ?, ?)')
      .run('user-kasir-1', 'Kasir', 'kasir@vyapara.com', 'x', 'role-cashier');
    const product = seedProductWithStock(db, 100, 'user-kasir-1');

    const result = createTransaction(db, {
      userId: 'user-kasir-1',
      items: [{ productId: product.id, quantity: 38 }],
      discountAmount: 0,
      invoiceAmount: 460_000,
      resellerCommission: 80_000,
      payments: [{ method: 'cash', amount: 380_000 }],
    });

    expect(result.posAmount).toBe(380_000);
    expect(result.invoiceAmount).toBe(460_000);
    expect(result.resellerCommission).toBe(80_000);
    expect(result.netAmount).toBe(380_000);
  });

  it('supports manual matching invoice amount and zero commission', () => {
    const db = createDb();
    db.sqlite
      .prepare('INSERT INTO users (id, name, email, password, role_id) VALUES (?, ?, ?, ?, ?)')
      .run('user-kasir-1', 'Kasir', 'kasir@vyapara.com', 'x', 'role-cashier');
    const product = seedProductWithStock(db, 100, 'user-kasir-1');

    const normal = createTransaction(db, {
      userId: 'user-kasir-1',
      items: [{ productId: product.id, quantity: 20 }],
      discountAmount: 0,
      invoiceAmount: 200_000,
      resellerCommission: 0,
      payments: [{ method: 'cash', amount: 200_000 }],
    });
    expect(normal.posAmount).toBe(200_000);
    expect(normal.netAmount).toBe(200_000);

    const manual = createTransaction(db, {
      userId: 'user-kasir-1',
      items: [{ productId: product.id, quantity: 30 }],
      discountAmount: 0,
      invoiceAmount: 350_000,
      resellerCommission: 50_000,
      payments: [{ method: 'cash', amount: 300_000 }],
    });
    expect(manual.invoiceAmount).toBe(350_000);
    expect(manual.resellerCommission).toBe(50_000);
    expect(manual.netAmount).toBe(300_000);
  });

  it('rejects a per-item discount larger than the line subtotal', () => {
    const db = createDb();
    db.sqlite
      .prepare('INSERT INTO users (id, name, email, password, role_id) VALUES (?, ?, ?, ?, ?)')
      .run('user-kasir-1', 'Kasir', 'kasir@vyapara.com', 'x', 'role-cashier');
    const product = seedProductWithStock(db, 10, 'user-kasir-1');

    expect(() => createTransaction(db, {
      userId: 'user-kasir-1',
      items: [{ productId: product.id, quantity: 1, discountAmount: 11_000 }],
      discountAmount: 0,
      payments: [{ method: 'cash', amount: 1 }],
    })).toThrow('Potongan item melebihi subtotal item');
  });
});

describe('dashboard omzet (dailySalesSummary)', () => {
  it('sums Nilai Bersih per local day, includes every sale and respects the local midnight', () => {
    const db = createDb();
    db.sqlite
      .prepare('INSERT INTO users (id, name, email, password, role_id) VALUES (?, ?, ?, ?, ?)')
      .run('user-kasir-1', 'Kasir', 'kasir@vyapara.com', 'x', 'role-cashier');
    const product = seedProductWithStock(db, 10_000, 'user-kasir-1');
    const sell = (qty: number, extra: Record<string, unknown> = {}) =>
      createTransaction(db, { userId: 'user-kasir-1', items: [{ productId: product.id, quantity: qty }], discountAmount: 0, payments: [{ method: 'cash', amount: qty * 10_000 }], ...extra });
    const setAt = (id: string, at: Date) => db.sqlite.prepare('UPDATE transactions SET created_at = ? WHERE id = ?').run(at.toISOString(), id);

    const now = new Date(2026, 11, 1, 15, 0, 0); // 1 Dec 2026 15:00 local
    // today: plain sale (net = POS) + reseller sale (POS 475.000, commission 75.000 → net 400.000)
    setAt(sell(2).id, new Date(2026, 11, 1, 9, 0));
    setAt(sell(47.5, { invoiceAmount: 475_000, resellerCommission: 75_000, resellerName: 'R', netStoreAmount: 400_000, payments: [{ method: 'cash', amount: 475_000 }] }).id, new Date(2026, 11, 1, 10, 0));
    // just after local midnight belongs to today, just before belongs to yesterday
    setAt(sell(1).id, new Date(2026, 11, 1, 0, 30));
    setAt(sell(3).id, new Date(2026, 10, 30, 23, 30));
    // 250 older sales 3 days ago (more than the old 200-row list limit)
    for (let i = 0; i < 250; i++) setAt(sell(1).id, new Date(2026, 10, 28, 12, 0, i));
    // outside the 7-day window
    setAt(sell(5).id, new Date(2026, 10, 20, 12, 0));

    const rows = dailySalesSummary(db, 7, now);
    expect(rows.map((r) => r.date)).toEqual(['2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29', '2026-11-30', '2026-12-01']);
    const today = rows[6]!;
    expect(today.transactions).toBe(3);
    expect(today.posAmount).toBe(20_000 + 475_000 + 10_000);
    expect(today.netAmount).toBe(20_000 + 400_000 + 10_000);
    expect(rows[5]).toMatchObject({ transactions: 1, netAmount: 30_000 });
    expect(rows[3]).toMatchObject({ transactions: 250, netAmount: 2_500_000 });
    expect(rows.reduce((s, r) => s + r.transactions, 0)).toBe(254);
  });

  describe('transaksi produk cetakan', () => {
    const bannerConfig = {
      category: 'banner' as const,
      materialType: 'Flexi China',
      materialCostPerSqm: 20_000,
      printCostPerSqm: 10_000,
      finishingCost: 5_000,
      additionalCost: 2_000,
      profitPercent: 30,
    };

    function preparePrintSale(db: AppDatabase) {
      db.sqlite
        .prepare('INSERT INTO users (id, name, email, password, role_id) VALUES (?, ?, ?, ?, ?)')
        .run('user-kasir-1', 'Kasir', 'kasir-cetakan@vyapara.com', 'x', 'role-cashier');
      return createProduct(db, {
        name: 'Banner Flexi China',
        price: 37_000,
        cost: 0,
        stock: 0,
        printConfig: bannerConfig,
        userId: 'user-kasir-1',
      });
    }

    it('menyimpan pesanan cetakan manual tanpa produk master', () => {
      const db = createDb();
      db.sqlite
        .prepare('INSERT INTO users (id, name, email, password, role_id) VALUES (?, ?, ?, ?, ?)')
        .run('user-kasir-1', 'Kasir', 'kasir-cetakan-manual@vyapara.com', 'x', 'role-cashier');
      const result = createTransaction(db, {
        userId: 'user-kasir-1',
        items: [{
          quantity: 3,
          manualPrinting: {
            category: 'banner',
            productName: 'Banner Buka Cabang',
            widthM: 2,
            heightM: 1.5,
            quantity: 3,
            pricePerSqm: 40_000,
            finishingCost: 10_000,
            designCost: 25_000,
            additionalCost: 5_000,
            salePrice: 500_000,
            notes: 'Mata ayam',
          },
        }],
        discountAmount: 0,
        payments: [{ method: 'cash', amount: 500_000 }],
      });

      expect(result.totalAmount).toBe(500_000);
      expect(result.items[0]?.productId).toMatch(/^manual-print-/);
      expect(result.items[0]?.printingDetails).toMatchObject({
        category: 'banner',
        manual: true,
        quote: { areaSqm: 3, productionCost: 480_000, total: 500_000 },
      });
      expect(listPrintingOrders(db)[0]).toMatchObject({
        productName: 'Banner Buka Cabang',
        category: 'banner',
        saleAmount: 500_000,
        productionCost: 480_000,
      });
    });

    it('menghitung ulang biaya di server, menyimpan snapshot, dan tidak mengurangi stok', () => {
      const db = createDb();
      const product = preparePrintSale(db);
      const result = createTransaction(db, {
        userId: 'user-kasir-1',
        items: [{
          productId: product.id,
          quantity: 2,
          printingSpecification: { category: 'banner', widthCm: 100, heightCm: 100, quantity: 2 },
        }],
        discountAmount: 0,
        payments: [{ method: 'cash', amount: 96_200 }],
      });

      expect(result.totalAmount).toBe(96_200);
      expect(result.items[0]?.price).toBe(48_100);
      expect(result.items[0]?.printingDetails).toMatchObject({
        category: 'banner',
        quote: { productionCost: 74_000, profit: 22_200, total: 96_200 },
      });
      expect(db.sqlite.prepare('SELECT stock FROM products WHERE id = ?').get(product.id)).toEqual({ stock: 0 });

      const savedDetails = result.items[0]?.printingDetails;
      updateProduct(db, {
        id: product.id,
        printConfig: { ...bannerConfig, materialCostPerSqm: 80_000 },
        userId: 'user-kasir-1',
      });
      const stored = db.sqlite.prepare('SELECT printing_details FROM transaction_items WHERE transaction_id = ?').get(result.id) as { printing_details: string };
      expect(JSON.parse(stored.printing_details)).toEqual(savedDetails);
      expect(getPrintingReport(db)).toMatchObject({
        totalSales: 96_200,
        productionCost: 74_000,
        profit: 22_200,
        bannerSales: 96_200,
        unfinishedOrders: 1,
        customerReceivables: 0,
      });
    });

    it('mencatat DP sebagai piutang dan mengenali pelunasan dari alur pelanggan yang sudah ada', () => {
      const db = createDb();
      const product = preparePrintSale(db);
      const customer = createCustomer(db, { name: 'Pelanggan Cetakan', userId: 'user-kasir-1' });
      createTransaction(db, {
        userId: 'user-kasir-1',
        customerId: customer.id,
        items: [{
          productId: product.id,
          quantity: 2,
          printingSpecification: { category: 'banner', widthCm: 100, heightCm: 100, quantity: 2 },
        }],
        discountAmount: 0,
        payments: [{ method: 'cash', amount: 20_000 }, { method: 'credit', amount: 76_200 }],
      });

      expect(listPrintingOrders(db)[0]).toMatchObject({
        status: 'Menunggu Pembayaran',
        initialPayment: 20_000,
        remainingBalance: 76_200,
      });
      expect(getPrintingReport(db).customerReceivables).toBe(76_200);

      receiveCustomerPayment(db, {
        customerId: customer.id,
        amount: 76_200,
        paymentMethod: 'cash',
        paymentDate: Date.now(),
        userId: 'user-kasir-1',
      });
      expect(listPrintingOrders(db)[0]?.status).toBe('Menunggu Desain');
      expect(getPrintingReport(db).customerReceivables).toBe(0);
    });

    it('menolak transaksi cetakan tanpa spesifikasi yang sah', () => {
      const db = createDb();
      const product = preparePrintSale(db);
      expect(() => createTransaction(db, {
        userId: 'user-kasir-1',
        items: [{ productId: product.id, quantity: 1 }],
        discountAmount: 0,
        payments: [{ method: 'cash', amount: 1 }],
      })).toThrow(/spesifikasi cetakan/i);
      expect(() => createTransaction(db, {
        userId: 'user-kasir-1',
        items: [{
          productId: product.id,
          quantity: 1,
          printingSpecification: { category: 'banner', widthCm: 0, heightCm: 100, quantity: 1 },
        }],
        discountAmount: 0,
        payments: [{ method: 'cash', amount: 1 }],
      })).toThrow(/lebar/i);
    });
  });
});
