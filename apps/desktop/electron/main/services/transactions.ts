import { randomBytes, randomUUID } from 'node:crypto';
import {
  calculateManualPrintingQuote,
  calculatePrintingQuote,
  evaluateDualValue,
  quoteSale,
  settlePayments,
  validatePrintingConfig,
  type PaymentLine,
  type ManualPrintingInput,
  type PrintingSpecification,
} from 'vyapara-shared';
import type { AppDatabase } from '../db/open';
import { AppError } from '../errors';
import { getSettings } from './settings';
import { recordStockMovement } from './inventory';
import { appendOutboxEvent } from './outbox';
import { ensureSalesInvoice } from './sales-invoices';

export type TransactionItemRecord = {
  id: string;
  productId: string | null;
  productName: string | null;
  quantity: number;
  price: number;
  discountAmount: number;
  subtotal: number;
  printingDetails: Record<string, unknown> | null;
};

export type TransactionRecord = {
  id: string;
  transactionNumber: string;
  posAmount: number;
  invoiceAmount: number;
  resellerCommission: number;
  netAmount: number;
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  totalAmount: number;
  paymentAmount: number;
  changeAmount: number;
  paymentMethod: string;
  payments: PaymentLine[];
  customerId: string | null;
  status: string;
  notes: string | null;
  createdAt: string;
  items: TransactionItemRecord[];
};

type TransactionRow = {
  id: string;
  transaction_number: string;
  pos_amount: number;
  invoice_amount: number;
  reseller_commission: number;
  net_amount: number;
  subtotal: number;
  discount_amount: number;
  tax_amount: number;
  total_amount: number;
  payment_amount: number;
  change_amount: number;
  payment_method: string;
  payments_json: string | null;
  customer_id: string | null;
  status: string;
  notes: string | null;
  created_at: string;
};

function assertQuantity(quantity: number): void {
  if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 1_000_000) {
    throw new AppError('VALIDATION', 'Jumlah barang tidak valid');
  }
  const scaled = Math.round(quantity * 1000);
  if (Math.abs(quantity * 1000 - scaled) > 1e-6) {
    throw new AppError('VALIDATION', 'Jumlah barang maksimal 3 angka desimal');
  }
}

function readTransaction(db: AppDatabase, id: string): TransactionRecord {
  const row = db.sqlite
    .prepare(
      `SELECT id, transaction_number, pos_amount, invoice_amount, reseller_commission, net_amount, subtotal, discount_amount, tax_amount, total_amount,
              payment_amount, change_amount, payment_method, payments_json, customer_id, status, notes, created_at
       FROM transactions WHERE id = ?`,
    )
    .get(id) as TransactionRow | undefined;
  if (!row) {
    throw new AppError('NOT_FOUND', 'Transaksi tidak ditemukan');
  }
  const items = db.sqlite
    .prepare(
      `SELECT id, product_id, product_name, quantity, price, discount_amount, subtotal
              , printing_details
       FROM transaction_items WHERE transaction_id = ? ORDER BY rowid`,
    )
    .all(id) as {
    id: string;
    product_id: string | null;
    product_name: string | null;
    quantity: number;
    price: number;
    discount_amount: number;
    subtotal: number;
    printing_details: string | null;
  }[];
  let payments: PaymentLine[] = [];
  if (row.payments_json) {
    payments = JSON.parse(row.payments_json) as PaymentLine[];
  }
  return {
    id: row.id,
    transactionNumber: row.transaction_number,
    posAmount: Math.round(row.pos_amount || row.total_amount),
    invoiceAmount: Math.round(row.invoice_amount || row.total_amount),
    resellerCommission: Math.round(row.reseller_commission || 0),
    netAmount: Math.round(row.net_amount || row.total_amount),
    subtotal: Math.round(row.subtotal),
    discountAmount: Math.round(row.discount_amount),
    taxAmount: Math.round(row.tax_amount),
    totalAmount: Math.round(row.total_amount),
    paymentAmount: Math.round(row.payment_amount),
    changeAmount: Math.round(row.change_amount),
    paymentMethod: row.payment_method,
    payments,
    customerId: row.customer_id,
    status: row.status,
    notes: row.notes,
    createdAt: row.created_at,
    items: items.map((item) => ({
      id: item.id,
      productId: item.product_id,
      productName: item.product_name,
      quantity: item.quantity,
      price: Math.round(item.price),
      discountAmount: Math.round(item.discount_amount ?? 0),
      subtotal: Math.round(item.subtotal),
      printingDetails: item.printing_details
        ? (() => {
            try {
              return JSON.parse(item.printing_details) as Record<string, unknown>;
            } catch {
              throw new AppError('INTERNAL', `Rincian cetakan item ${item.id} tidak dapat dibaca`);
            }
          })()
        : null,
    })),
  };
}

export function listTransactions(db: AppDatabase, limit = 200): TransactionRecord[] {
  const rows = db.sqlite
    .prepare('SELECT id FROM transactions ORDER BY created_at DESC LIMIT ?')
    .all(limit) as { id: string }[];
  return rows.map((row) => readTransaction(db, row.id));
}

export function todaySummary(db: AppDatabase): { count: number; total: number } {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const row = db.sqlite
    .prepare(
      `SELECT COUNT(*) AS count, COALESCE(SUM(total_amount), 0) AS total
       FROM transactions
       WHERE status = 'completed' AND created_at >= ?`,
    )
    .get(start.toISOString()) as { count: number; total: number };
  return { count: row.count, total: Math.round(row.total) };
}

export type DailySalesRow = {
  /** Local calendar date 'YYYY-MM-DD' (the store's day, not UTC). */
  date: string;
  /** Σ Nilai Bersih (net_amount = Nilai Invoice − Komisi Reseller), falling back to the POS total when not set. */
  netAmount: number;
  /** Σ POS total (total_amount), for reference. */
  posAmount: number;
  transactions: number;
};

function localDateKey(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Dashboard omzet: completed sales per local day for the last `days` days (today included),
 * summed in the database so no transaction is left out. Omzet = Σ Nilai Bersih, using the same
 * fallback as the sales reports (net_amount when > 0, otherwise total_amount).
 */
export function dailySalesSummary(db: AppDatabase, days = 7, now: Date = new Date()): DailySalesRow[] {
  const count = Math.min(Math.max(Math.floor(days), 1), 92);
  const keys: string[] = [];
  for (let i = count - 1; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    keys.push(localDateKey(d.getTime()));
  }
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (count - 1)).getTime();
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
  const createdMs = `(CASE WHEN typeof(created_at) IN ('integer','real') THEN created_at ELSE CAST(ROUND((julianday(created_at) - 2440587.5) * 86400000) AS INTEGER) END)`;
  const rows = db.sqlite
    .prepare(
      `SELECT ${createdMs} AS ms,
              CASE WHEN net_amount > 0 THEN net_amount ELSE total_amount END AS net,
              total_amount AS pos
       FROM transactions
       WHERE status = 'completed' AND ${createdMs} >= ? AND ${createdMs} < ?`,
    )
    .all(start, end) as { ms: number; net: number; pos: number }[];
  const buckets = new Map(keys.map((key) => [key, { date: key, netAmount: 0, posAmount: 0, transactions: 0 }]));
  for (const row of rows) {
    const bucket = buckets.get(localDateKey(row.ms));
    if (!bucket) continue;
    bucket.netAmount += Number(row.net) || 0;
    bucket.posAmount += Number(row.pos) || 0;
    bucket.transactions += 1;
  }
  return keys.map((key) => {
    const b = buckets.get(key)!;
    return { ...b, netAmount: Math.round(b.netAmount), posAmount: Math.round(b.posAmount) };
  });
}

export type TransactionInput = {
  idempotencyKey?: string;
  items: { productId?: string; quantity: number; discountAmount?: number; printingSpecification?: PrintingSpecification; manualPrinting?: ManualPrintingInput }[];
  discountAmount: number;
  payments: PaymentLine[];
  customerId?: string;
  notes?: string;
  loyaltyPointsRedeemed?: number;
  invoiceAmount?: number;
  resellerCommission?: number;
  resellerName?: string;
  /** Optional cross-check sent by the POS: must equal invoiceAmount − resellerCommission. */
  netStoreAmount?: number;
};

export function createTransaction(
  db: AppDatabase,
  userId: string,
  input: TransactionInput,
): TransactionRecord;
export function createTransaction(
  db: AppDatabase,
  input: TransactionInput & { userId: string },
): TransactionRecord;
export function createTransaction(
  db: AppDatabase,
  userIdOrInput: string | (TransactionInput & { userId: string }),
  maybeInput?: TransactionInput,
): TransactionRecord {
  const userId = typeof userIdOrInput === 'string' ? userIdOrInput : userIdOrInput.userId;
  const input: TransactionInput =
    typeof userIdOrInput === 'string' ? (maybeInput as TransactionInput) : userIdOrInput;
  const idempotencyKey = input.idempotencyKey ?? randomUUID();

  for (const item of input.items) {
    assertQuantity(item.quantity);
    const itemDiscount = item.discountAmount ?? 0;
    if (!Number.isInteger(itemDiscount) || itemDiscount < 0) {
      throw new AppError('VALIDATION', 'Potongan item tidak valid');
    }
  }
  const settings = getSettings(db);
  const now = new Date().toISOString();

  const execute = db.sqlite.transaction(() => {
    const existing = db.sqlite
      .prepare('SELECT id FROM transactions WHERE idempotency_key = ?')
      .get(idempotencyKey) as { id: string } | undefined;
    if (existing) {
      return existing.id;
    }

    const creditAmount = input.payments
      .filter((payment) => payment.method === 'credit')
      .reduce((sum, payment) => sum + Math.round(payment.amount), 0);
    const customer = input.customerId
      ? (db.sqlite
          .prepare('SELECT id, name, balance, status FROM customers WHERE id = ?')
          .get(input.customerId) as
          | { id: string; name: string; balance: number; status: string }
          | undefined)
      : undefined;
    if (creditAmount > 0) {
      if (!customer) {
        throw new AppError('VALIDATION', 'Pelanggan wajib dipilih untuk penjualan kredit');
      }
      if (customer.status !== 'active') {
        throw new AppError('VALIDATION', 'Pelanggan tidak aktif');
      }
    }

const productStmt = db.sqlite.prepare(
  'SELECT id, name, price, cost, is_active, wholesale_price, wholesale_min_qty, print_config FROM products WHERE id = ?',
);
const priced: {
  productId: string | null;
  name: string;
  quantity: number;
  unitPrice: number;
  unitCost: number;
  discountAmount: number;
  subtotal: number;
  printingSpecification?: PrintingSpecification;
  printingDetails?: string;
  printingCategory?: 'banner' | 'sticker' | 'invoice';
}[] = [];
    for (const item of input.items) {
      if (item.manualPrinting) {
        const manual = item.manualPrinting;
        let quote;
        try {
          quote = calculateManualPrintingQuote(manual);
        } catch (error) {
          throw new AppError('VALIDATION', error instanceof Error ? error.message : 'Input cetakan manual tidak valid');
        }
        if (item.quantity !== quote.quantity) {
          throw new AppError('VALIDATION', 'Jumlah barang tidak sesuai dengan input cetakan manual');
        }
        const now = new Date().toISOString();
        const syntheticProductId = `manual-print-${randomUUID()}`;
        db.sqlite.prepare(
          `INSERT INTO products (id, name, description, price, cost, stock, wholesale_price, wholesale_min_qty, print_config, is_active, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 0, 0, 0, NULL, 0, ?, ?)`,
        ).run(syntheticProductId, manual.productName.trim(), 'Input manual cetakan', quote.total, quote.productionCost, now, now);
        const specification = manual.category === 'banner'
          ? { category: 'banner', widthCm: Math.round(manual.widthM * 100), heightCm: Math.round(manual.heightM * 100), quantity: quote.quantity }
          : manual.category === 'sticker'
            ? {
                category: 'sticker',
                method: manual.method,
                ...(manual.method === 'area' ? { widthCm: Math.round((manual.widthM ?? 0) * 100), heightCm: Math.round((manual.heightM ?? 0) * 100) } : {}),
                quantity: quote.quantity,
              }
            : { category: 'invoice', quantity: quote.quantity };
        const printingDetails = JSON.stringify({
          category: manual.category,
          manual: true,
          configuration: manual,
          specification,
          quote,
        });
        priced.push({
          productId: syntheticProductId,
          name: manual.productName.trim(),
          quantity: 1,
          unitPrice: quote.total,
          unitCost: quote.productionCost,
          discountAmount: Math.round(item.discountAmount ?? 0),
          subtotal: quote.total,
          printingSpecification: specification as PrintingSpecification,
          printingDetails,
          printingCategory: manual.category,
        });
        continue;
      }
      if (!item.productId) throw new AppError('VALIDATION', 'Produk wajib dipilih');
      const product = productStmt.get(item.productId) as
        | { id: string; name: string; price: number; cost: number; is_active: number; wholesale_price: number; wholesale_min_qty: number; print_config: string | null }
        | undefined;
      if (!product || product.is_active !== 1) {
        throw new AppError('VALIDATION', 'Produk tidak tersedia');
      }
      if (product.print_config && !item.printingSpecification) {
        throw new AppError('VALIDATION', `Spesifikasi cetakan untuk ${product.name} wajib diisi`);
      }
      if (!product.print_config && item.printingSpecification) {
        throw new AppError('VALIDATION', `Produk ${product.name} bukan produk cetakan`);
      }
      const wholesaleEligible = Number(product.wholesale_price) > 0 && item.quantity >= Number(product.wholesale_min_qty ?? 10);
      let unitPrice = Math.round(wholesaleEligible ? product.wholesale_price : product.price);
      let unitCost = Math.round(product.cost);
      let printingDetails: string | undefined;
      let printingCategory: 'banner' | 'sticker' | 'invoice' | undefined;
      if (product.print_config && item.printingSpecification) {
        let config;
        try {
          config = validatePrintingConfig(JSON.parse(product.print_config));
          const quote = calculatePrintingQuote(config, item.printingSpecification);
          if (item.quantity !== item.printingSpecification.quantity) {
            throw new Error('Jumlah barang tidak sesuai dengan spesifikasi cetakan');
          }
          unitPrice = quote.unitPrice;
          unitCost = quote.productionCost / quote.quantity;
          printingCategory = quote.category;
          printingDetails = JSON.stringify({
            category: quote.category,
            configuration: config,
            specification: item.printingSpecification,
            quote,
          });
        } catch (error) {
          throw new AppError('VALIDATION', error instanceof Error ? error.message : 'Spesifikasi cetakan tidak valid');
        }
      }
      const subtotal = Math.round(item.quantity * unitPrice);
      const itemDiscount = Math.round(item.discountAmount ?? 0);
      if (itemDiscount > subtotal) {
        throw new AppError('VALIDATION', 'Potongan item melebihi subtotal item');
      }
      priced.push({
        productId: product.id,
        name: product.name,
        quantity: item.quantity,
        unitPrice,
        unitCost,
        discountAmount: itemDiscount,
        subtotal,
        printingSpecification: item.printingSpecification,
        printingDetails,
        printingCategory,
      });
    }

    const itemDiscountAmount = priced.reduce((sum, line) => sum + line.discountAmount, 0);

    let settlement;
    try {
      const quote = quoteSale({
        lines: priced.map((line) => ({ quantity: line.quantity, unitPrice: line.unitPrice })),
        discountAmount: input.discountAmount + itemDiscountAmount,
        taxRateBps: settings.taxRateBps,
      });
      settlement = settlePayments(quote, input.payments);
    } catch (error) {
      throw new AppError('VALIDATION', error instanceof Error ? error.message : 'Perhitungan tidak valid');
    }

    const transactionId = randomUUID();
    const transactionNumber = `INV-${now.slice(0, 10).replace(/-/g, '')}-${randomBytes(3).toString('hex').toUpperCase()}`;
    const posAmount = Math.round(settlement.total);
    const invoiceAmount = Math.round(input.invoiceAmount ?? posAmount);
    const resellerCommission = Math.round(input.resellerCommission ?? 0);
    if (!Number.isInteger(invoiceAmount) || invoiceAmount < 0) {
      throw new AppError('VALIDATION', 'Nilai invoice tidak valid');
    }
    if (!Number.isInteger(resellerCommission) || resellerCommission < 0) {
      throw new AppError('VALIDATION', 'Komisi reseller tidak valid');
    }
    // Same rule as the POS "Periksa Pesanan" modal (vyapara-shared evaluateDualValue).
    const dualValue = evaluateDualValue({ posTotal: posAmount, invoiceAmount, commission: resellerCommission });
    if (!dualValue.valid) {
      throw new AppError('VALIDATION', dualValue.error ?? 'Nilai invoice dan komisi reseller tidak valid');
    }
    const netAmount = dualValue.netStoreAmount;
    if (input.netStoreAmount !== undefined && Math.round(input.netStoreAmount) !== netAmount) {
      throw new AppError('VALIDATION', `Nilai bersih toko tidak sesuai: seharusnya Rp ${netAmount.toLocaleString('id-ID')} (nilai invoice − komisi)`);
    }
    db.sqlite
      .prepare(
        `INSERT INTO transactions (
          id, transaction_number, user_id, pos_amount, invoice_amount, reseller_commission, net_amount, subtotal, discount_amount, tax_amount, total_amount,
          payment_amount, change_amount, payment_method, payments_json, status, notes,
          idempotency_key, customer_id, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'completed', ?, ?, ?, ?)`,
      )
      .run(
        transactionId,
        transactionNumber,
        userId,
        posAmount,
        invoiceAmount,
        resellerCommission,
        netAmount,
        settlement.subtotal,
        settlement.discountAmount,
        settlement.taxAmount,
        settlement.total,
        settlement.paidAmount,
        settlement.changeAmount,
        settlement.paymentMethod,
        JSON.stringify(input.payments),
        input.notes ?? null,
        idempotencyKey,
        customer?.id ?? null,
        now,
      );

    ensureSalesInvoice(db, {
      transactionId,
      invoiceAmount,
      resellerCommission,
      resellerName: input.resellerName,
      userId,
    });

const insertItem = db.sqlite.prepare(
      `INSERT INTO transaction_items (
    id, transaction_id, product_id, product_name, quantity, price, cost, discount_amount, subtotal, printing_details
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
const lineBaseTotal = priced.reduce((sum, line) => sum + line.subtotal - line.discountAmount, 0);
const actualPayment = Math.max(
  0,
  input.payments.filter((payment) => payment.method !== 'credit').reduce((sum, payment) => sum + Math.round(payment.amount), 0) -
    settlement.changeAmount,
);
let allocatedSaleAmount = 0;
let allocatedPayment = 0;
for (let index = 0; index < priced.length; index += 1) {
  const line = priced[index]!;
  const transactionItemId = randomUUID();
  insertItem.run(transactionItemId, transactionId, line.productId, line.name, line.quantity, line.unitPrice, line.unitCost, line.discountAmount, line.subtotal, line.printingDetails ?? null);
  const base = line.subtotal - line.discountAmount;
  const saleAmount = index === priced.length - 1
    ? settlement.total - allocatedSaleAmount
    : lineBaseTotal > 0
      ? Math.round(settlement.total * base / lineBaseTotal)
      : 0;
  const linePayment = index === priced.length - 1
    ? Math.min(saleAmount, Math.max(0, actualPayment - allocatedPayment))
    : settlement.total > 0
      ? Math.min(saleAmount, Math.round(actualPayment * saleAmount / settlement.total))
      : 0;
  allocatedSaleAmount += saleAmount;
  allocatedPayment += linePayment;
  if (line.printingCategory && line.printingDetails) {
    db.sqlite.prepare(
      `INSERT INTO printing_orders (
        id, transaction_id, transaction_item_id, product_id, customer_id, category, status,
        specification_json, production_cost, sale_amount, initial_payment, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      randomUUID(),
      transactionId,
      transactionItemId,
      line.productId,
      customer?.id ?? null,
      line.printingCategory,
      linePayment < saleAmount ? 'Menunggu Pembayaran' : 'Menunggu Desain',
      line.printingDetails,
      Math.round(line.unitCost * line.quantity),
      saleAmount,
      linePayment,
      now,
      now,
    );
  } else {
    if (!line.productId || line.printingSpecification) continue;
    recordStockMovement(db, {
      productId: line.productId,
      movementType: 'sale',
      quantityChange: -line.quantity,
      referenceType: 'transaction',
      referenceId: transactionId,
      notes: `Penjualan ${transactionNumber}`,
      userId,
    });
  }
    }

    if (customer) {
      const redeemed = Math.max(0, Math.round(input.loyaltyPointsRedeemed ?? 0));
      const earnRow = db.sqlite.prepare('SELECT value FROM settings WHERE key = ?').get('loyalty_earn_amount') as { value: string } | undefined;
      const earnAmount = Math.max(1, Math.round(Number(earnRow?.value) || 10_000));
      const earned = Math.floor(settlement.total / earnAmount);
      const cur = db.sqlite.prepare('SELECT loyalty_points FROM customers WHERE id = ?').get(customer.id) as { loyalty_points: number } | undefined;
      const current = Math.max(0, Math.round(cur?.loyalty_points ?? 0));
      const appliedRedeem = Math.min(current, redeemed);
      const nextPoints = Math.max(0, current - appliedRedeem + earned);
      if (nextPoints !== current) {
        db.sqlite.prepare('UPDATE customers SET loyalty_points = ?, updated_at = ? WHERE id = ?').run(nextPoints, Date.now(), customer.id);
      }
    }

    if (customer && creditAmount > 0) {
      const newBalance = customer.balance + creditAmount;
      db.sqlite
        .prepare('UPDATE customers SET balance = ?, updated_at = ? WHERE id = ?')
        .run(newBalance, Date.now(), customer.id);
      db.sqlite
        .prepare(
          `INSERT INTO customer_transactions (
            id, customer_id, transaction_type, reference_type, reference_id, amount,
            balance_after, description, transaction_date, created_at, created_by
          ) VALUES (?, ?, 'sale', 'transaction', ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          randomUUID(),
          customer.id,
          transactionId,
          creditAmount,
          newBalance,
          `Penjualan kredit ${transactionNumber}`,
          Date.now(),
          Date.now(),
          userId,
        );
    }

    const cashPortion = input.payments
      .filter((payment) => payment.method !== 'credit')
      .reduce((sum, payment) => sum + Math.round(payment.amount), 0);
    if (cashPortion > 0) {
      const drawer = db.sqlite
        .prepare("SELECT id FROM cash_drawers WHERE status = 'open' ORDER BY opened_at DESC LIMIT 1")
        .get() as { id: string } | undefined;
      if (drawer) {
        db.sqlite
          .prepare(
            `INSERT INTO cash_movements (
              id, cash_drawer_id, movement_type, amount, reference_type, reference_id,
              description, created_at, created_by
            ) VALUES (?, ?, 'sale', ?, 'transaction', ?, ?, ?, ?)`,
          )
          .run(
            randomUUID(),
            drawer.id,
            cashPortion,
            transactionId,
            `Penjualan ${transactionNumber}`,
            Date.now(),
            userId,
          );
      }
    }

    appendOutboxEvent(db, {
      eventType: 'sale.created',
      aggregateType: 'transaction',
      aggregateId: transactionId,
      idempotencyKey,
      payload: {
        transactionId,
        transactionNumber,
        userId,
        customerId: customer?.id ?? null,
        subtotal: settlement.subtotal,
        discountAmount: settlement.discountAmount,
        taxAmount: settlement.taxAmount,
        totalAmount: settlement.total,
        posAmount,
        invoiceAmount,
        resellerCommission,
        netAmount,
        paymentAmount: settlement.paidAmount,
        changeAmount: settlement.changeAmount,
        paymentMethod: settlement.paymentMethod,
        payments: input.payments,
        items: priced.map((line) => ({
          productId: line.productId,
          productName: line.name,
          quantity: line.quantity,
          unitPrice: line.unitPrice,
          unitCost: line.unitCost,
          discountAmount: line.discountAmount,
          subtotal: line.subtotal,
          printingDetails: line.printingDetails ?? null,
        })),
        createdAt: now,
      },
      createdAt: now,
    });

    return transactionId;
  });

  return readTransaction(db, execute());
}
