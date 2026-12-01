import { describe, expect, it } from 'vitest';
import type { PaymentLine } from 'vyapara-shared';
import { AppDatabase } from '../db/open';
import { createCustomer, getCustomer, getCustomerStats, getCustomerWindowDashboard, payCustomerCredit, recordCustomerTransaction } from './customer';
import { getCustomerReceivableSummary, listCustomerPayments, receiveCustomerPayment, voidCustomerPayment } from './customer-payments';
import { openCashDrawer } from './finance';
import { createProduct } from './products';
import { getReconciliation } from './reseller-commission';
import { getShiftRecap } from './reports';
import { createTransaction } from './transactions';

const USER = 'user-admin-1';
const TODAY = new Date().toISOString().slice(0, 10);

function setup() {
  const db = new AppDatabase(':memory:');
  db.sqlite
    .prepare('INSERT INTO users (id, name, email, password, role_id) VALUES (?, ?, ?, ?, ?)')
    .run(USER, 'Admin Toko', 'admin@vyapara.test', 'x', 'role-admin');
  const product = createProduct(db, {
    name: 'Kertas HVS', barcode: `B-${Math.random().toString(16).slice(2)}`, sku: `S-${Math.random().toString(16).slice(2)}`,
    price: 10_000, cost: 7_000, stock: 10_000, userId: USER,
  });
  const customer = createCustomer(db, { name: 'PT Klien', userId: USER });
  return { db, product, customer };
}

/** Credit sale of qty × Rp10.000, optionally with a reseller commission on top of the invoice. */
function creditSale(db: AppDatabase, productId: string, customerId: string, qty: number, opts: { commission?: number; cash?: number } = {}) {
  const pos = qty * 10_000;
  const cash = opts.cash ?? 0;
  const payments: PaymentLine[] = cash > 0 ? [{ method: 'cash', amount: cash }, { method: 'credit', amount: pos - cash }] : [{ method: 'credit', amount: pos }];
  return createTransaction(db, {
    userId: USER,
    items: [{ productId, quantity: qty }],
    discountAmount: 0,
    customerId,
    invoiceAmount: pos + (opts.commission ?? 0),
    resellerCommission: opts.commission ?? 0,
    resellerName: opts.commission ? 'Reseller A' : undefined,
    payments,
  });
}

const receive = (db: AppDatabase, customerId: string, amount: number, extra: Partial<Parameters<typeof receiveCustomerPayment>[1]> = {}) =>
  receiveCustomerPayment(db, { customerId, amount, paymentMethod: 'cash', paymentDate: TODAY, userId: USER, ...extra });

describe('customer receivable payments', () => {
  it('pays oldest invoice first, supports partial payment and reduces the balance', () => {
    const { db, product, customer } = setup();
    const first = creditSale(db, product.id, customer.id, 10); // 100k
    creditSale(db, product.id, customer.id, 5); // 50k
    expect(getCustomer(db, customer.id)!.balance).toBe(150_000);

    const payment = receive(db, customer.id, 120_000);
    expect(payment.paymentNumber).toMatch(/^PAY-\d{8}-\d{6}$/);
    expect(payment.balanceAfter).toBe(30_000);
    expect(payment.allocations.map((a) => [a.transactionNumber, a.amount])).toEqual([[first.transactionNumber, 100_000], [expect.any(String), 20_000]]);
    expect(getCustomer(db, customer.id)!.balance).toBe(30_000);

    const summary = getCustomerReceivableSummary(db, customer.id);
    expect(summary.invoices).toHaveLength(1);
    expect(summary.invoices[0]).toMatchObject({ creditAmount: 50_000, paidAmount: 20_000, outstanding: 30_000 });
    expect(summary.unallocatedBalance).toBe(0);

    const window = getCustomerWindowDashboard(db, customer.id);
    expect(window.transactions.find((t) => t.id === first.id)!.paymentStatus).toBe('Lunas');
    expect(window.payments[0]).toMatchObject({ paymentNumber: payment.paymentNumber, paymentMethod: 'Tunai', paymentAmount: 120_000, status: 'ACTIVE' });
    const audit = db.sqlite.prepare("SELECT COUNT(*) AS c FROM audit_log WHERE action = 'customer_payment.received'").get() as { c: number };
    expect(audit.c).toBe(1);
  });

  it('honours an explicit allocation and applies the remainder oldest-first', () => {
    const { db, product, customer } = setup();
    const older = creditSale(db, product.id, customer.id, 10);
    const newer = creditSale(db, product.id, customer.id, 5);
    const newerInvoice = getCustomerReceivableSummary(db, customer.id).invoices.find((i) => i.transactionNumber === newer.transactionNumber)!;
    const payment = receive(db, customer.id, 70_000, { allocations: [{ invoiceId: newerInvoice.invoiceId, amount: 50_000 }] });
    expect(Object.fromEntries(payment.allocations.map((a) => [a.transactionNumber, a.amount]))).toEqual({
      [newer.transactionNumber]: 50_000,
      [older.transactionNumber]: 20_000,
    });
  });

  it('rejects overpayment, over-allocation, foreign invoices and missing non-cash reference', () => {
    const { db, product, customer } = setup();
    creditSale(db, product.id, customer.id, 10);
    const other = createCustomer(db, { name: 'CV Lain', userId: USER });
    creditSale(db, product.id, other.id, 3);
    const otherInvoice = getCustomerReceivableSummary(db, other.id).invoices[0]!;
    const ownInvoice = getCustomerReceivableSummary(db, customer.id).invoices[0]!;

    expect(() => receive(db, customer.id, 100_001)).toThrow(/melebihi sisa piutang/);
    expect(() => receive(db, customer.id, 50_000, { allocations: [{ invoiceId: ownInvoice.invoiceId, amount: 100_001 }] })).toThrow(/melebihi/);
    expect(() => receive(db, customer.id, 10_000, { allocations: [{ invoiceId: otherInvoice.invoiceId, amount: 10_000 }] })).toThrow(/bukan milik pelanggan/);
    expect(() => receive(db, customer.id, 10_000, { paymentMethod: 'transfer' })).toThrow(/referensi wajib/);
    expect(() => receive(db, customer.id, 0)).toThrow(/lebih dari 0/);
    expect(getCustomer(db, customer.id)!.balance).toBe(100_000);
    expect(listCustomerPayments(db, { customerId: customer.id })).toHaveLength(0);
  });

  it('prevents duplicate payments (idempotency key, reused reference)', () => {
    const { db, product, customer } = setup();
    creditSale(db, product.id, customer.id, 10);
    const a = receive(db, customer.id, 30_000, { paymentMethod: 'transfer', reference: 'TRF-1', idempotencyKey: 'click-0001' });
    const replay = receive(db, customer.id, 30_000, { paymentMethod: 'transfer', reference: 'TRF-1', idempotencyKey: 'click-0001' });
    expect(replay.id).toBe(a.id);
    expect(getCustomer(db, customer.id)!.balance).toBe(70_000);
    expect(() => receive(db, customer.id, 10_000, { paymentMethod: 'transfer', reference: ' trf-1 ' })).toThrow(/sudah dipakai/);
    const ledgerRows = db.sqlite.prepare("SELECT COUNT(*) AS c FROM customer_transactions WHERE transaction_type = 'payment'").get() as { c: number };
    expect(ledgerRows.c).toBe(1);
  });

  it('void restores the balance through a reversing ledger row and frees the reference', () => {
    const { db, product, customer } = setup();
    creditSale(db, product.id, customer.id, 10);
    const payment = receive(db, customer.id, 40_000, { paymentMethod: 'transfer', reference: 'TRF-9' });
    expect(getCustomerStats(db, customer.id).totalPaid).toBe(40_000);

    const voided = voidCustomerPayment(db, { paymentId: payment.id, reason: 'Salah input', userId: USER });
    expect(voided.status).toBe('VOID');
    expect(getCustomer(db, customer.id)!.balance).toBe(100_000);
    expect(getCustomerStats(db, customer.id).totalPaid).toBe(0);
    expect(getCustomerReceivableSummary(db, customer.id).invoices[0]!.outstanding).toBe(100_000);
    const rows = db.sqlite.prepare('SELECT transaction_type, amount FROM customer_transactions WHERE customer_id = ? ORDER BY created_at, rowid').all(customer.id);
    expect(rows).toEqual([
      { transaction_type: 'sale', amount: 100_000 },
      { transaction_type: 'payment', amount: -40_000 },
      { transaction_type: 'payment_void', amount: 40_000 },
    ]);
    expect(getCustomerWindowDashboard(db, customer.id).payments[0]!.status).toBe('VOID');
    expect(() => voidCustomerPayment(db, { paymentId: payment.id, reason: 'lagi', userId: USER })).toThrow(/sudah dibatalkan/);
    expect(receive(db, customer.id, 40_000, { paymentMethod: 'transfer', reference: 'TRF-9' }).status).toBe('ACTIVE');
  });

  it('cash payments enter the open drawer and the shift recap; voids reverse them', () => {
    const { db, product, customer } = setup();
    creditSale(db, product.id, customer.id, 10);
    openCashDrawer(db, { userId: USER, openingBalance: 50_000 });
    const payment = receive(db, customer.id, 60_000);
    let recap = getShiftRecap(db)[0]!;
    expect(recap.receivableCash).toBe(60_000);
    expect(recap.expectedCash).toBe(110_000);
    voidCustomerPayment(db, { paymentId: payment.id, reason: 'Batal', userId: USER });
    recap = getShiftRecap(db)[0]!;
    expect(recap.receivableCash).toBe(0);
    expect(recap.expectedCash).toBe(50_000);
  });

  it('keeps legacy payments and non-invoice balances consistent across window and reconciliation', () => {
    const { db, product, customer } = setup();
    const sale = creditSale(db, product.id, customer.id, 10, { commission: 20_000 }); // invoice 120k, receivable 100k
    recordCustomerTransaction(db, { customerId: customer.id, transactionType: 'sale', amount: 25_000, description: 'Saldo awal', userId: USER });
    payCustomerCredit(db, { customerId: customer.id, amount: 30_000, userId: USER }); // legacy, unallocated

    let summary = getCustomerReceivableSummary(db, customer.id);
    expect(summary.customer.balance).toBe(95_000);
    expect(summary.invoices[0]).toMatchObject({ creditAmount: 100_000, paidAmount: 30_000, outstanding: 70_000 });
    expect(summary.unallocatedBalance).toBe(25_000);

    receive(db, customer.id, 95_000); // settles invoice (70k) + opening balance (25k unallocated)
    summary = getCustomerReceivableSummary(db, customer.id);
    expect(summary.customer.balance).toBe(0);
    expect(summary.invoices).toHaveLength(0);

    const windowInvoice = getCustomerWindowDashboard(db, customer.id).invoices.find((i) => i.transactionId === sale.id)!;
    const reconRow = getReconciliation(db).rows.find((r) => r.transactionNumber === sale.transactionNumber)!;
    expect(windowInvoice.receivableOutstanding).toBe(0);
    expect(reconRow.companyPaid).toBe(windowInvoice.paidAmount);
    expect(reconRow.companyPaid).toBe(100_000); // commission part of the invoice is not a customer receivable
  });

  it('counts mixed cash + credit sales: only the credit part is receivable', () => {
    const { db, product, customer } = setup();
    creditSale(db, product.id, customer.id, 10, { cash: 40_000 });
    const summary = getCustomerReceivableSummary(db, customer.id);
    expect(summary.customer.balance).toBe(60_000);
    expect(summary.invoices[0]).toMatchObject({ creditAmount: 60_000, outstanding: 60_000 });
    receive(db, customer.id, 60_000);
    expect(getCustomerWindowDashboard(db, customer.id).invoices[0]).toMatchObject({ paidAmount: 100_000, remainingBalance: 0, status: 'lunas' });
  });
});
