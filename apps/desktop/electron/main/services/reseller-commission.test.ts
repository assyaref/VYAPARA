import Database from 'better-sqlite3';
import { describe, expect, it } from 'vitest';
import type { PaymentLine } from 'vyapara-shared';
import { AppDatabase, applyMigrations } from '../db/open';
import { createCustomer, getCustomerWindowDashboard, payCustomerCredit } from './customer';
import { createProduct } from './products';
import { createTransaction } from './transactions';
import { getSalesInvoiceByTransaction, updateSalesInvoice } from './sales-invoices';
import {
  LEDGER_ACCOUNTS,
  cancelCommission,
  cancelSettlement,
  createSettlement,
  ensureReseller,
  getCommissionDashboard,
  getLedgerBalanceCheck,
  getReconciliation,
  getResellerDetail,
  getResellerPerformance,
  getResellerProfitability,
  listCommissions,
  listJournalEntries,
  listRecentOrders,
  listResellers,
  listSettlements,
  postJournal,
} from './reseller-commission';

const USER = 'user-admin-1';
const TODAY = new Date().toISOString().slice(0, 10);

function setup() {
  const db = new AppDatabase(':memory:');
  db.sqlite
    .prepare('INSERT INTO users (id, name, email, password, role_id) VALUES (?, ?, ?, ?, ?)')
    .run(USER, 'Admin Toko', 'admin@vyapara.test', 'x', 'role-admin');
  const product = createProduct(db, {
    name: 'Kertas HVS',
    barcode: `BRG-${Math.random().toString(16).slice(2)}`,
    sku: `SKU-${Math.random().toString(16).slice(2)}`,
    price: 10_000,
    cost: 7_000,
    stock: 10_000,
    userId: USER,
  });
  return { db, product };
}

/** qty × Rp10.000 POS; invoice = POS + commission (Dual Value rule invoice − commission = POS). */
function sell(
  db: AppDatabase,
  productId: string,
  opts: { qty: number; commission?: number; reseller?: string; payments?: PaymentLine[]; customerId?: string },
) {
  const pos = opts.qty * 10_000;
  const commission = opts.commission ?? 0;
  return createTransaction(db, {
    userId: USER,
    items: [{ productId, quantity: opts.qty }],
    discountAmount: 0,
    invoiceAmount: pos + commission,
    resellerCommission: commission,
    resellerName: opts.reseller,
    customerId: opts.customerId,
    payments: opts.payments ?? [{ method: 'cash', amount: pos }],
  });
}

function commissionFor(db: AppDatabase, transactionId: string) {
  const row = listCommissions(db, { view: 'all' }).find((c) => c.transactionId === transactionId);
  if (!row) throw new Error('commission not found');
  return row;
}

function pay(db: AppDatabase, resellerId: string, items: { commissionId: string; amount: number }[], reference: string, extra: Partial<Parameters<typeof createSettlement>[1]> = {}) {
  return createSettlement(db, {
    resellerId,
    items,
    paymentMethod: 'transfer',
    paymentDate: TODAY,
    paymentReference: reference,
    userId: USER,
    ...extra,
  });
}

describe('reseller commission — Dual Value integration', () => {
  it('1. transaction without reseller creates no commission, no reseller and no journal', () => {
    const { db, product } = setup();
    const tx = sell(db, product.id, { qty: 3 });
    expect(tx.resellerCommission).toBe(0);
    expect(listCommissions(db, { view: 'all' })).toHaveLength(0);
    expect(listResellers(db)).toHaveLength(0);
    expect(listJournalEntries(db)).toHaveLength(0);
    const status = db.sqlite.prepare('SELECT status FROM reseller_commissions WHERE transaction_id = ?').get(tx.id) as { status: string };
    expect(status.status).toBe('NONE');
  });

  it('2. transaction with commission registers the reseller and recognises the payable', () => {
    const { db, product } = setup();
    const tx = sell(db, product.id, { qty: 60, commission: 100_000, reseller: 'Reseller Utama' });
    const commission = commissionFor(db, tx.id);
    expect(commission.resellerCode).toBe('RSL-0001');
    expect(commission.resellerName).toBe('Reseller Utama');
    expect(commission.commissionAmount).toBe(100_000);
    expect(commission.invoiceAmount).toBe(700_000);
    expect(commission.netAmount).toBe(600_000);

    const journals = listJournalEntries(db, { sourceId: commission.id });
    expect(journals).toHaveLength(1);
    expect(journals[0]!.lines).toEqual([
      expect.objectContaining({ accountCode: LEDGER_ACCOUNTS.COMMISSION_EXPENSE, debit: 100_000, credit: 0 }),
      expect.objectContaining({ accountCode: LEDGER_ACCOUNTS.COMMISSION_PAYABLE, debit: 0, credit: 100_000 }),
    ]);

    // Same reseller name (different case/spacing) maps to the same master record.
    sell(db, product.id, { qty: 1, commission: 5_000, reseller: '  reseller utama ' });
    expect(listResellers(db)).toHaveLength(1);
  });

  it('3. unpaid commission is PENDING and fully outstanding', () => {
    const { db, product } = setup();
    const tx = sell(db, product.id, { qty: 10, commission: 20_000, reseller: 'Budi' });
    const commission = commissionFor(db, tx.id);
    expect(commission.status).toBe('PENDING');
    expect(commission.paidAmount).toBe(0);
    expect(commission.outstandingAmount).toBe(20_000);
    expect(listCommissions(db, { view: 'unpaid' })).toHaveLength(1);
    expect(listCommissions(db, { view: 'paid' })).toHaveLength(0);
  });
});

describe('reseller commission — settlement', () => {
  it('4. full payment marks PAID and posts Dr Utang Komisi / Cr Bank', () => {
    const { db, product } = setup();
    const tx = sell(db, product.id, { qty: 60, commission: 100_000, reseller: 'Reseller Utama' });
    const commission = commissionFor(db, tx.id);
    const settlement = pay(db, commission.resellerId, [{ commissionId: commission.id, amount: 100_000 }], 'TRF-001');

    expect(settlement.settlementNumber).toMatch(/^STL-\d{8}-\d{6}$/);
    expect(settlement.totalAmount).toBe(100_000);
    expect(settlement.journalEntryNumber).toMatch(/^JE-/);
    expect(commissionFor(db, tx.id).status).toBe('PAID');
    expect(commissionFor(db, tx.id).outstandingAmount).toBe(0);

    const [journal] = listJournalEntries(db, { sourceId: settlement.id });
    expect(journal!.lines).toEqual([
      expect.objectContaining({ accountCode: LEDGER_ACCOUNTS.COMMISSION_PAYABLE, debit: 100_000 }),
      expect.objectContaining({ accountCode: LEDGER_ACCOUNTS.BANK, credit: 100_000 }),
    ]);
    const ledger = getLedgerBalanceCheck(db);
    expect(ledger.balanced).toBe(true);
    expect(ledger.commissionPayableBalance).toBe(0);

    const audit = db.sqlite.prepare("SELECT COUNT(*) AS c FROM audit_log WHERE action = 'commission_settlement.created' AND entity_id = ?").get(settlement.id) as { c: number };
    expect(audit.c).toBe(1);
  });

  it('5. partial payment marks PARTIALLY_PAID, cash uses the Kas account, then settles the rest', () => {
    const { db, product } = setup();
    const tx = sell(db, product.id, { qty: 10, commission: 50_000, reseller: 'Sari' });
    const commission = commissionFor(db, tx.id);
    const first = pay(db, commission.resellerId, [{ commissionId: commission.id, amount: 20_000 }], 'KAS-1', { paymentMethod: 'cash' });
    let row = commissionFor(db, tx.id);
    expect(row.status).toBe('PARTIALLY_PAID');
    expect(row.paidAmount).toBe(20_000);
    expect(row.outstandingAmount).toBe(30_000);
    expect(listJournalEntries(db, { sourceId: first.id })[0]!.lines[1]!.accountCode).toBe(LEDGER_ACCOUNTS.CASH);

    pay(db, commission.resellerId, [{ commissionId: commission.id, amount: 30_000 }], 'KAS-2', { paymentMethod: 'cash' });
    row = commissionFor(db, tx.id);
    expect(row.status).toBe('PAID');
    expect(getLedgerBalanceCheck(db).commissionPayableBalance).toBe(0);
  });

  it('6. rejects payment above the outstanding commission and leaves no trace', () => {
    const { db, product } = setup();
    const tx = sell(db, product.id, { qty: 10, commission: 50_000, reseller: 'Sari' });
    const commission = commissionFor(db, tx.id);
    pay(db, commission.resellerId, [{ commissionId: commission.id, amount: 40_000 }], 'A-1');
    expect(() => pay(db, commission.resellerId, [{ commissionId: commission.id, amount: 10_001 }], 'A-2'))
      .toThrow(/melebihi komisi outstanding/);
    expect(listSettlements(db)).toHaveLength(1);
    expect(listJournalEntries(db, { sourceType: 'COMMISSION_SETTLEMENT' })).toHaveLength(1);
    expect(commissionFor(db, tx.id).paidAmount).toBe(40_000);
  });

  it('7. prevents duplicate settlement (idempotency key, reference reuse, already paid, repeated rows)', () => {
    const { db, product } = setup();
    const tx = sell(db, product.id, { qty: 10, commission: 50_000, reseller: 'Sari' });
    const commission = commissionFor(db, tx.id);
    const item = [{ commissionId: commission.id, amount: 10_000 }];

    const first = pay(db, commission.resellerId, item, 'REF-1', { idempotencyKey: 'click-1' });
    const replay = pay(db, commission.resellerId, item, 'REF-1', { idempotencyKey: 'click-1' });
    expect(replay.id).toBe(first.id);
    expect(commissionFor(db, tx.id).paidAmount).toBe(10_000);

    expect(() => pay(db, commission.resellerId, item, ' ref-1 ')).toThrow(/sudah dipakai/);
    expect(() => pay(db, commission.resellerId, [...item, ...item], 'REF-2')).toThrow(/lebih dari sekali/);
    expect(() => pay(db, commission.resellerId, item, '   ')).toThrow(/referensi pembayaran wajib/);

    pay(db, commission.resellerId, [{ commissionId: commission.id, amount: 40_000 }], 'REF-3');
    expect(() => pay(db, commission.resellerId, item, 'REF-4')).toThrow(/sudah lunas/);
    expect(listSettlements(db)).toHaveLength(2);
  });

  it('rejects settling another reseller\'s commission', () => {
    const { db, product } = setup();
    const a = commissionFor(db, sell(db, product.id, { qty: 1, commission: 1_000, reseller: 'A' }).id);
    const b = commissionFor(db, sell(db, product.id, { qty: 1, commission: 1_000, reseller: 'B' }).id);
    expect(() => pay(db, a.resellerId, [{ commissionId: b.id, amount: 1_000 }], 'X-1')).toThrow(/bukan milik reseller/);
  });

  it('8. cancelling a settlement posts a reversal journal and reopens the commission', () => {
    const { db, product } = setup();
    const tx = sell(db, product.id, { qty: 10, commission: 50_000, reseller: 'Sari' });
    const commission = commissionFor(db, tx.id);
    const settlement = pay(db, commission.resellerId, [{ commissionId: commission.id, amount: 50_000 }], 'REF-9');

    const cancelled = cancelSettlement(db, { settlementId: settlement.id, reason: 'Salah transfer', userId: USER });
    expect(cancelled.status).toBe('CANCELLED');
    expect(cancelled.reversalJournalEntryNumber).toMatch(/^JE-/);
    expect(commissionFor(db, tx.id).status).toBe('PENDING');
    expect(commissionFor(db, tx.id).outstandingAmount).toBe(50_000);

    const journals = listJournalEntries(db, { sourceId: settlement.id });
    expect(journals.map((j) => j.status)).toEqual(['REVERSED', 'POSTED']);
    expect(journals[1]!.reversalOfId).toBe(journals[0]!.id);
    expect(journals[1]!.lines).toEqual([
      expect.objectContaining({ accountCode: LEDGER_ACCOUNTS.COMMISSION_PAYABLE, credit: 50_000 }),
      expect.objectContaining({ accountCode: LEDGER_ACCOUNTS.BANK, debit: 50_000 }),
    ]);
    expect(getLedgerBalanceCheck(db)).toMatchObject({ balanced: true, commissionPayableBalance: 50_000 });

    expect(() => cancelSettlement(db, { settlementId: settlement.id, reason: 'lagi', userId: USER })).toThrow(/sudah dibatalkan/);
    // The reference becomes reusable once the earlier settlement is cancelled.
    expect(pay(db, commission.resellerId, [{ commissionId: commission.id, amount: 50_000 }], 'REF-9').status).toBe('ACTIVE');
  });

  it('cancels an unpaid commission with a reversal journal, but not a paid one', () => {
    const { db, product } = setup();
    const unpaid = commissionFor(db, sell(db, product.id, { qty: 1, commission: 2_000, reseller: 'Sari' }).id);
    const paid = commissionFor(db, sell(db, product.id, { qty: 1, commission: 3_000, reseller: 'Sari' }).id);
    pay(db, paid.resellerId, [{ commissionId: paid.id, amount: 1_000 }], 'P-1');

    expect(() => cancelCommission(db, { commissionId: paid.id, reason: 'batal', userId: USER })).toThrow(/Batalkan settlement/);
    const result = cancelCommission(db, { commissionId: unpaid.id, reason: 'Order dibatalkan', userId: USER });
    expect(result.status).toBe('CANCELLED');
    expect(result.outstandingAmount).toBe(0);
    expect(listJournalEntries(db, { sourceId: unpaid.id }).map((j) => j.status)).toEqual(['REVERSED', 'POSTED']);
    expect(getLedgerBalanceCheck(db).commissionPayableBalance).toBe(2_000);
    expect(() => pay(db, unpaid.resellerId, [{ commissionId: unpaid.id, amount: 1 }], 'P-2')).toThrow(/dibatalkan/);
  });
});

describe('reseller commission — ledger integrity', () => {
  it('rejects unbalanced journals and a second live journal for the same source', () => {
    const { db } = setup();
    expect(() => postJournal(db, {
      entryDate: Date.now(),
      description: 'x',
      sourceType: 'TEST',
      sourceId: 's1',
      lines: [
        { accountCode: LEDGER_ACCOUNTS.CASH, debit: 100 },
        { accountCode: LEDGER_ACCOUNTS.BANK, credit: 90 },
      ],
    })).toThrow(/tidak seimbang/);
    const lines = [
      { accountCode: LEDGER_ACCOUNTS.CASH, debit: 100 },
      { accountCode: LEDGER_ACCOUNTS.BANK, credit: 100 },
    ];
    postJournal(db, { entryDate: Date.now(), description: 'x', sourceType: 'TEST', sourceId: 's1', lines });
    expect(() => postJournal(db, { entryDate: Date.now(), description: 'x', sourceType: 'TEST', sourceId: 's1', lines })).toThrow(/sudah tercatat/);
    expect(() => postJournal(db, {
      entryDate: Date.now(), description: 'x', sourceType: 'TEST', sourceId: 's2',
      lines: [{ accountCode: '9-9999', debit: 1 }, { accountCode: LEDGER_ACCOUNTS.BANK, credit: 1 }],
    })).toThrow(/bagan akun/);
  });

  it('re-recognises on invoice edit via reversal, and blocks edits that would orphan payments', () => {
    const { db, product } = setup();
    const tx = sell(db, product.id, { qty: 10, commission: 20_000, reseller: 'Sari' });
    const invoice = getSalesInvoiceByTransaction(db, tx.id)!;
    updateSalesInvoice(db, { invoiceId: invoice.id, invoiceAmount: 130_000, resellerCommission: 30_000, resellerName: 'Sari', userId: USER });
    const commission = commissionFor(db, tx.id);
    expect(commission.commissionAmount).toBe(30_000);
    const journals = listJournalEntries(db, { sourceId: commission.id });
    expect(journals.map((j) => [j.status, j.totalDebit])).toEqual([['REVERSED', 20_000], ['POSTED', 20_000], ['POSTED', 30_000]]);
    expect(getLedgerBalanceCheck(db).commissionPayableBalance).toBe(30_000);

    // Idempotent: re-saving the same values posts nothing new.
    updateSalesInvoice(db, { invoiceId: invoice.id, invoiceAmount: 130_000, resellerCommission: 30_000, resellerName: 'Sari', userId: USER });
    expect(listJournalEntries(db, { sourceId: commission.id })).toHaveLength(3);

    pay(db, commission.resellerId, [{ commissionId: commission.id, amount: 25_000 }], 'E-1');
    expect(() => updateSalesInvoice(db, { invoiceId: invoice.id, invoiceAmount: 120_000, resellerCommission: 20_000, resellerName: 'Sari', userId: USER }))
      .toThrow(/lebih kecil dari komisi yang sudah dibayar/);
    expect(() => updateSalesInvoice(db, { invoiceId: invoice.id, invoiceAmount: 130_000, resellerCommission: 30_000, resellerName: 'Andi', userId: USER }))
      .toThrow(/tidak dapat diganti/);
    expect(commissionFor(db, tx.id)).toMatchObject({ status: 'PARTIALLY_PAID', commissionAmount: 30_000, resellerName: 'Sari' });
  });
});

describe('reseller commission — reconciliation', () => {
  it('9. spec example: invoice 700k paid, commission 100k paid → MATCHED, net store 600k', () => {
    const { db, product } = setup();
    const tx = sell(db, product.id, { qty: 60, commission: 100_000, reseller: 'Reseller Utama', payments: [{ method: 'cash', amount: 700_000 }] });
    let row = getReconciliation(db).rows.find((r) => r.transactionNumber === tx.transactionNumber)!;
    expect(row).toMatchObject({
      invoiceAmount: 700_000,
      companyPaid: 700_000,
      companyStatus: 'PAID',
      commissionAmount: 100_000,
      commissionPaid: 0,
      commissionOutstanding: 100_000,
      netStoreAmount: 600_000,
      valueConsistent: true,
      indicator: 'PARTIALLY_MATCHED',
    });

    const customerPaymentsBefore = db.sqlite.prepare('SELECT COUNT(*) AS c FROM customer_transactions').get() as { c: number };
    const commission = commissionFor(db, tx.id);
    pay(db, commission.resellerId, [{ commissionId: commission.id, amount: 100_000 }], 'TRF-700');
    row = getReconciliation(db).rows.find((r) => r.transactionNumber === tx.transactionNumber)!;
    expect(row).toMatchObject({ companyPaid: 700_000, commissionPaid: 100_000, commissionOutstanding: 0, netStoreAmount: 600_000, indicator: 'MATCHED' });

    // Commission payments are never recorded as company invoice payments.
    const customerPaymentsAfter = db.sqlite.prepare('SELECT COUNT(*) AS c FROM customer_transactions').get() as { c: number };
    expect(customerPaymentsAfter.c).toBe(customerPaymentsBefore.c);
  });

  it('credit invoice: UNMATCHED until paid, company status follows the receivables window', () => {
    const { db, product } = setup();
    const customer = createCustomer(db, { name: 'PT Klien', userId: USER });
    const tx = sell(db, product.id, { qty: 10, commission: 20_000, reseller: 'Sari', customerId: customer.id, payments: [{ method: 'credit', amount: 100_000 }] });
    const find = () => getReconciliation(db).rows.find((r) => r.transactionNumber === tx.transactionNumber)!;
    expect(find()).toMatchObject({ companyPaid: 0, companyStatus: 'UNPAID', indicator: 'UNMATCHED' });

    payCustomerCredit(db, { customerId: customer.id, amount: 100_000, userId: USER });
    const row = find();
    const windowInvoice = getCustomerWindowDashboard(db, customer.id).invoices.find((i) => i.transactionId === tx.id)!;
    expect(row.companyPaid).toBe(windowInvoice.paidAmount);
    expect(row).toMatchObject({ companyStatus: 'PARTIAL', indicator: 'PARTIALLY_MATCHED' });
    expect(getReconciliation(db, { indicator: 'MATCHED' }).rows).toHaveLength(0);
  });
});

describe('reseller commission — reporting', () => {
  it('10. profitability uses recorded COGS and reports N/A when cost is missing', () => {
    const { db, product } = setup();
    sell(db, product.id, { qty: 10, commission: 20_000, reseller: 'Sari' });
    const report = getResellerProfitability(db);
    expect(report.rows[0]).toMatchObject({
      grossInvoiceSales: 120_000,
      posAmount: 100_000,
      resellerCommission: 20_000,
      cogs: 70_000,
      grossProfitBeforeCommission: 50_000,
      grossProfitAfterCommission: 30_000,
      profitMarginPct: 25,
    });

    const noCost = createProduct(db, { name: 'Jasa', barcode: 'JASA-1', sku: 'JASA-1', price: 10_000, cost: 0, stock: 100, userId: USER });
    sell(db, noCost.id, { qty: 1, commission: 1_000, reseller: 'Andi' });
    const andi = getResellerProfitability(db).rows.find((r) => r.resellerName === 'Andi')!;
    expect(andi).toMatchObject({ cogs: null, grossProfitBeforeCommission: null, grossProfitAfterCommission: null, profitMarginPct: null, missingCostItems: 1 });
    expect(getResellerProfitability(db).totals.cogs).toBeNull();
  });

  it('dashboard KPIs, performance and detail come from stored values', () => {
    const { db, product } = setup();
    const t1 = sell(db, product.id, { qty: 60, commission: 100_000, reseller: 'Reseller Utama' });
    sell(db, product.id, { qty: 10, commission: 20_000, reseller: 'Sari' });
    sell(db, product.id, { qty: 5 });
    const c1 = commissionFor(db, t1.id);
    pay(db, c1.resellerId, [{ commissionId: c1.id, amount: 40_000 }], 'K-1');

    const dashboard = getCommissionDashboard(db, { startDate: TODAY, endDate: TODAY });
    expect(dashboard.kpis).toEqual({
      totalResellerSales: 820_000,
      totalPosAmount: 700_000,
      totalInvoices: 2,
      totalCommission: 120_000,
      outstandingCommission: 80_000,
      paidCommission: 40_000,
      totalNetStoreAmount: 700_000,
      resellerCount: 2,
    });
    expect(dashboard.granularity).toBe('day');
    expect(dashboard.commissionPayments).toEqual([{ period: TODAY, amount: 40_000, count: 1 }]);
    expect(dashboard.salesByReseller[0]).toMatchObject({ resellerName: 'Reseller Utama', invoiceAmount: 700_000 });

    const performance = getResellerPerformance(db, { search: 'sari' });
    expect(performance).toHaveLength(1);
    expect(performance[0]).toMatchObject({ resellerCode: 'RSL-0002', transactionCount: 1, totalPosAmount: 100_000, totalInvoiceAmount: 120_000, outstandingCommission: 20_000, salesSharePct: 100 });

    const detail = getResellerDetail(db, c1.resellerId);
    expect(detail.transactions).toHaveLength(1);
    expect(detail.commissionHistory).toEqual([expect.objectContaining({ paymentReference: 'K-1', amount: 40_000, status: 'ACTIVE' })]);
    expect(getCommissionDashboard(db, { startDate: '2000-01-01', endDate: '2000-01-31' }).kpis.totalInvoices).toBe(0);
  });

  it('11. recent orders expose invoice number and stored commission, "-" (null) without reseller', () => {
    const { db, product } = setup();
    const plain = sell(db, product.id, { qty: 2 });
    const withReseller = sell(db, product.id, { qty: 60, commission: 100_000, reseller: 'Reseller Utama' });
    // Tamper with the invoice row to prove the dashboard reads the stored transaction figure, not a recalculation.
    db.sqlite.prepare('UPDATE sales_invoices SET reseller_commission = 1 WHERE transaction_id = ?').run(withReseller.id);
    const rows = listRecentOrders(db, 10);
    const a = rows.find((r) => r.transactionId === plain.id)!;
    const b = rows.find((r) => r.transactionId === withReseller.id)!;
    expect(a).toMatchObject({ resellerCommission: null, resellerName: null, invoiceAmount: 20_000, netAmount: 20_000 });
    expect(a.invoiceNumber).toMatch(/^INV-\d{8}-\d{6}$/);
    expect(b).toMatchObject({ resellerCommission: 100_000, resellerName: 'Reseller Utama', invoiceAmount: 700_000, posAmount: 600_000, netAmount: 600_000, commissionStatus: 'PENDING' });
  });

  it('12. Dual Value regression: amounts, validation and invoice record unchanged', () => {
    const { db, product } = setup();
    const tx = sell(db, product.id, { qty: 38, commission: 80_000, reseller: 'Reseller Utama' });
    expect(tx).toMatchObject({ posAmount: 380_000, invoiceAmount: 460_000, resellerCommission: 80_000, netAmount: 380_000, totalAmount: 380_000 });
    const invoice = getSalesInvoiceByTransaction(db, tx.id)!;
    expect(invoice).toMatchObject({ posAmount: 380_000, invoiceAmount: 460_000, resellerCommission: 80_000, netAmount: 380_000, resellerName: 'Reseller Utama' });
    expect(() => createTransaction(db, {
      userId: USER,
      items: [{ productId: product.id, quantity: 60 }],
      discountAmount: 0,
      invoiceAmount: 750_000,
      resellerCommission: 100_000,
      payments: [{ method: 'cash', amount: 600_000 }],
    })).toThrow('Nilai invoice harus sama dengan Total POS');
  });
});

describe('migration 018', () => {
  it('backfills resellers, statuses and recognition journals from legacy Dual Value rows', () => {
    const sqlite = new Database(':memory:');
    sqlite.pragma('foreign_keys = ON');
    sqlite.exec(`CREATE TABLE _migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE, applied_at DATETIME DEFAULT CURRENT_TIMESTAMP)`);
    sqlite.prepare('INSERT INTO _migrations (name) VALUES (?)').run('018-reseller-settlement');
    applyMigrations(sqlite); // schema up to 017

    sqlite.prepare("INSERT INTO users (id, name, email, password, role_id) VALUES ('u', 'U', 'u@x', 'x', 'role-admin')").run();
    const legacy = [
      { id: 't1', commission: 100_000, name: 'Reseller Utama' },
      { id: 't2', commission: 50_000, name: 'reseller utama' },
      { id: 't3', commission: 10_000, name: '' },
      { id: 't4', commission: 0, name: null },
    ];
    for (const [index, row] of legacy.entries()) {
      sqlite.prepare(
        `INSERT INTO transactions (id, transaction_number, user_id, total_amount, pos_amount, invoice_amount, reseller_commission, net_amount, payment_method, status, created_at)
         VALUES (?, ?, 'u', 100000, 100000, ?, ?, 100000, 'cash', 'completed', ?)`,
      ).run(row.id, `TX-${row.id}`, 100_000 + row.commission, row.commission, new Date().toISOString());
      sqlite.prepare(
        `INSERT INTO sales_invoices (id, invoice_number, transaction_id, invoice_amount, reseller_commission, net_amount, reseller_name, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 100000, ?, 'issued', ?, ?)`,
      ).run(`si-${row.id}`, `INV-LEGACY-${index}`, row.id, 100_000 + row.commission, row.commission, row.name, 1_000 + index, 1_000 + index);
      sqlite.prepare(
        `INSERT INTO reseller_commissions (id, invoice_id, transaction_id, reseller_name, commission_amount, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(`rc-${row.id}`, `si-${row.id}`, row.id, row.name, row.commission, row.commission > 0 ? 'unpaid' : 'closed', 1_000 + index, 1_000 + index);
    }

    sqlite.prepare('DELETE FROM _migrations WHERE name = ?').run('018-reseller-settlement');
    applyMigrations(sqlite); // runs 018 only
    applyMigrations(sqlite); // idempotent re-run is a no-op

    const resellers = sqlite.prepare('SELECT code, name FROM resellers ORDER BY code').all();
    expect(resellers).toEqual([
      { code: 'RSL-0001', name: 'Reseller Utama' },
      { code: 'RSL-0002', name: 'Reseller Umum' },
    ]);
    const statuses = sqlite.prepare('SELECT id, status, reseller_id IS NOT NULL AS linked FROM reseller_commissions ORDER BY id').all();
    expect(statuses).toEqual([
      { id: 'rc-t1', status: 'PENDING', linked: 1 },
      { id: 'rc-t2', status: 'PENDING', linked: 1 },
      { id: 'rc-t3', status: 'PENDING', linked: 1 },
      { id: 'rc-t4', status: 'NONE', linked: 0 },
    ]);
    const ledger = sqlite.prepare(
      `SELECT COUNT(DISTINCT je.id) AS entries, SUM(jl.debit) AS debit, SUM(jl.credit) AS credit
       FROM journal_entries je JOIN journal_lines jl ON jl.entry_id = je.id`,
    ).get();
    expect(ledger).toEqual({ entries: 3, debit: 160_000, credit: 160_000 });
    const fkProblems = sqlite.prepare('PRAGMA foreign_key_check').all();
    expect(fkProblems).toEqual([]);

    // Runtime name resolution (TS normalisation) agrees with the SQL backfill, and new codes continue the sequence.
    const db = Object.assign(Object.create(AppDatabase.prototype), { sqlite }) as AppDatabase;
    const existing = sqlite.prepare("SELECT id FROM resellers WHERE code = 'RSL-0001'").get() as { id: string };
    expect(ensureReseller(db, ' RESELLER UTAMA ')).toBe(existing.id);
    ensureReseller(db, 'Reseller Baru');
    expect(listResellers(db).map((r) => r.code)).toEqual(['RSL-0003', 'RSL-0002', 'RSL-0001']);
    sqlite.close();
  });
});
