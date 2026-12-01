/**
 * Pembayaran Piutang Pelanggan — receive and void customer receivable payments.
 *
 * Every payment:
 *  - writes its balance movement through recordCustomerTransaction ('payment', −amount), so
 *    customers.balance, the customer ledger and the sync outbox behave exactly as before;
 *  - is allocated to the customer's outstanding invoices (explicit or oldest-first);
 *  - is recorded in the open cash drawer when paid in cash.
 * A void never deletes anything: it writes a reversing 'payment_void' ledger row (+amount).
 */
import { randomUUID } from 'node:crypto';
import type { AppDatabase } from '../db/open';
import { AppError } from '../errors';
import { logAudit } from './audit';
import { getCustomer, recordCustomerTransaction } from './customer';
import { computeInvoicePaymentStates } from './receivables';

export const CUSTOMER_PAYMENT_METHODS = ['cash', 'transfer', 'qris', 'debit', 'ewallet', 'other'] as const;
export type CustomerPaymentMethod = (typeof CUSTOMER_PAYMENT_METHODS)[number];

const DAY_MS = 86_400_000;
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

export type OutstandingInvoice = {
  invoiceId: string;
  invoiceNumber: string;
  transactionNumber: string;
  invoiceDate: number;
  invoiceAmount: number;
  creditAmount: number;
  paidAmount: number;
  outstanding: number;
};

export type CustomerReceivableSummary = {
  customer: { id: string; code: string; name: string; balance: number; status: string };
  invoices: OutstandingInvoice[];
  invoiceOutstandingTotal: number;
  /** Balance not tied to an invoice (opening balance / imported data). */
  unallocatedBalance: number;
};

export type CustomerPaymentRecord = {
  id: string;
  paymentNumber: string;
  customerId: string;
  customerCode: string;
  customerName: string;
  amount: number;
  paymentMethod: string;
  paymentDate: number;
  reference: string | null;
  notes: string | null;
  status: 'ACTIVE' | 'VOID';
  balanceAfter: number | null;
  createdAt: number;
  createdByName: string | null;
  voidedAt: number | null;
  voidReason: string | null;
  allocations: { invoiceId: string; invoiceNumber: string; transactionNumber: string; amount: number }[];
  unallocatedAmount: number;
};

function toMillis(value: string | number, endOfDay = false): number {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new AppError('VALIDATION', 'Tanggal tidak valid');
    return value;
  }
  const dateOnly = DATE_ONLY.test(value);
  const ms = new Date(dateOnly ? `${value}T00:00:00.000Z` : value).getTime();
  if (Number.isNaN(ms)) throw new AppError('VALIDATION', 'Tanggal tidak valid');
  return dateOnly && endOfDay ? ms + DAY_MS - 1 : ms;
}

function idr(value: number): string {
  return `Rp ${Math.round(value).toLocaleString('id-ID')}`;
}

export function getCustomerReceivableSummary(db: AppDatabase, customerId: string): CustomerReceivableSummary {
  const customer = getCustomer(db, customerId);
  if (!customer) throw new AppError('NOT_FOUND', 'Pelanggan tidak ditemukan');
  const invoices = [...computeInvoicePaymentStates(db, customerId).values()]
    .filter((state) => state.receivableOutstanding > 0)
    .map((state) => ({
      invoiceId: state.invoiceId,
      invoiceNumber: state.invoiceNumber,
      transactionNumber: state.transactionNumber,
      invoiceDate: state.invoiceDate,
      invoiceAmount: state.invoiceAmount,
      creditAmount: state.creditAmount,
      paidAmount: state.receivablePaid,
      outstanding: state.receivableOutstanding,
    }));
  const invoiceOutstandingTotal = invoices.reduce((sum, invoice) => sum + invoice.outstanding, 0);
  return {
    customer: { id: customer.id, code: customer.code, name: customer.name, balance: customer.balance, status: customer.status },
    invoices,
    invoiceOutstandingTotal,
    unallocatedBalance: Math.max(0, customer.balance - invoiceOutstandingTotal),
  };
}

function nextPaymentNumber(db: AppDatabase, at: number): string {
  const prefix = `PAY-${new Date(at).toISOString().slice(0, 10).replace(/-/g, '')}`;
  const row = db.sqlite
    .prepare('SELECT payment_number FROM customer_payments WHERE payment_number LIKE ? ORDER BY payment_number DESC LIMIT 1')
    .get(`${prefix}-%`) as { payment_number: string } | undefined;
  const serial = row ? (Number(row.payment_number.slice(-6)) || 0) + 1 : 1;
  return `${prefix}-${serial.toString().padStart(6, '0')}`;
}

export type ReceivePaymentInput = {
  customerId: string;
  amount: number;
  paymentMethod: CustomerPaymentMethod;
  paymentDate: string | number;
  reference?: string;
  notes?: string;
  /** Optional explicit allocation. Any remainder is applied oldest-first. */
  allocations?: { invoiceId: string; amount: number }[];
  idempotencyKey?: string;
  userId: string;
};

export function receiveCustomerPayment(db: AppDatabase, input: ReceivePaymentInput): CustomerPaymentRecord {
  if (!CUSTOMER_PAYMENT_METHODS.includes(input.paymentMethod)) {
    throw new AppError('VALIDATION', 'Metode pembayaran tidak valid');
  }
  if (!Number.isInteger(input.amount) || input.amount <= 0) {
    throw new AppError('VALIDATION', 'Nominal pembayaran harus bilangan bulat lebih dari 0');
  }
  const reference = input.reference?.trim() || null;
  if (reference && reference.length > 100) throw new AppError('VALIDATION', 'Nomor referensi maksimal 100 karakter');
  if (!reference && input.paymentMethod !== 'cash') {
    throw new AppError('VALIDATION', 'Nomor referensi wajib diisi untuk pembayaran non-tunai');
  }
  const paymentDate = toMillis(input.paymentDate);
  if (paymentDate > Date.now() + DAY_MS) throw new AppError('VALIDATION', 'Tanggal pembayaran tidak boleh di masa depan');
  const notes = input.notes?.trim() || null;
  const requested = input.allocations ?? [];
  const seen = new Set<string>();
  for (const allocation of requested) {
    if (seen.has(allocation.invoiceId)) throw new AppError('VALIDATION', 'Invoice yang sama dipilih lebih dari sekali');
    seen.add(allocation.invoiceId);
    if (!Number.isInteger(allocation.amount) || allocation.amount <= 0) {
      throw new AppError('VALIDATION', 'Nominal alokasi harus bilangan bulat lebih dari 0');
    }
  }

  const paymentId = db.sqlite.transaction((): string => {
    if (input.idempotencyKey) {
      const replay = db.sqlite
        .prepare('SELECT id FROM customer_payments WHERE idempotency_key = ?')
        .get(input.idempotencyKey) as { id: string } | undefined;
      if (replay) return replay.id;
    }
    const customer = getCustomer(db, input.customerId);
    if (!customer) throw new AppError('NOT_FOUND', 'Pelanggan tidak ditemukan');
    // Balance is re-read inside the IMMEDIATE transaction, so two quick submits cannot overpay.
    if (input.amount > customer.balance) {
      throw new AppError('VALIDATION', `Pembayaran (${idr(input.amount)}) melebihi sisa piutang (${idr(Math.max(0, customer.balance))})`);
    }
    if (reference) {
      const duplicate = db.sqlite
        .prepare(
          `SELECT payment_number FROM customer_payments
           WHERE customer_id = ? AND status = 'ACTIVE' AND lower(trim(reference)) = lower(?)`,
        )
        .get(input.customerId, reference) as { payment_number: string } | undefined;
      if (duplicate) {
        throw new AppError('CONFLICT', `Nomor referensi "${reference}" sudah dipakai pada pembayaran ${duplicate.payment_number}`);
      }
    }

    // Allocation: explicit first, then oldest-first for the remainder.
    const open = [...computeInvoicePaymentStates(db, input.customerId).values()].filter((s) => s.receivableOutstanding > 0);
    const outstanding = new Map(open.map((s) => [s.invoiceId, s.receivableOutstanding]));
    const plan = new Map<string, number>();
    let remaining = input.amount;
    for (const allocation of requested) {
      const left = outstanding.get(allocation.invoiceId);
      if (left === undefined) {
        throw new AppError('VALIDATION', 'Invoice tidak ditemukan, bukan milik pelanggan ini, atau sudah lunas');
      }
      if (allocation.amount > left) {
        const label = open.find((s) => s.invoiceId === allocation.invoiceId)?.invoiceNumber ?? allocation.invoiceId;
        throw new AppError('VALIDATION', `Alokasi invoice ${label} (${idr(allocation.amount)}) melebihi sisa piutang invoice (${idr(left)})`);
      }
      if (allocation.amount > remaining) {
        throw new AppError('VALIDATION', 'Total alokasi melebihi nominal pembayaran');
      }
      plan.set(allocation.invoiceId, allocation.amount);
      outstanding.set(allocation.invoiceId, left - allocation.amount);
      remaining -= allocation.amount;
    }
    for (const state of open) {
      if (remaining <= 0) break;
      const left = outstanding.get(state.invoiceId) ?? 0;
      if (left <= 0) continue;
      const take = Math.min(left, remaining);
      plan.set(state.invoiceId, (plan.get(state.invoiceId) ?? 0) + take);
      remaining -= take;
    }

    const id = randomUUID();
    const now = Date.now();
    const number = nextPaymentNumber(db, paymentDate);
    const ledger = recordCustomerTransaction(db, {
      customerId: input.customerId,
      transactionType: 'payment',
      amount: -input.amount,
      referenceType: 'customer_payment',
      referenceId: id,
      description: `Pembayaran piutang ${number}${reference ? ` (ref ${reference})` : ''}`,
      userId: input.userId,
      idempotencyKey: input.idempotencyKey ? `customer_payment:${input.idempotencyKey}` : undefined,
    });

    let drawerId: string | null = null;
    if (input.paymentMethod === 'cash') {
      const drawer = db.sqlite
        .prepare("SELECT id FROM cash_drawers WHERE status = 'open' ORDER BY opened_at DESC LIMIT 1")
        .get() as { id: string } | undefined;
      if (drawer) {
        drawerId = drawer.id;
        db.sqlite
          .prepare(
            `INSERT INTO cash_movements (id, cash_drawer_id, movement_type, amount, reference_type, reference_id, description, created_at, created_by)
             VALUES (?, ?, 'receivable_payment', ?, 'customer_payment', ?, ?, ?, ?)`,
          )
          .run(randomUUID(), drawer.id, input.amount, id, `Pembayaran piutang ${number} — ${customer.name}`, now, input.userId);
      }
    }

    db.sqlite
      .prepare(
        `INSERT INTO customer_payments (
           id, payment_number, customer_id, customer_transaction_id, amount, payment_method, payment_date,
           reference, notes, status, idempotency_key, cash_drawer_id, created_at, created_by
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?, ?, ?)`,
      )
      .run(id, number, input.customerId, ledger.id, input.amount, input.paymentMethod, paymentDate, reference, notes, input.idempotencyKey ?? null, drawerId, now, input.userId);
    const insertAllocation = db.sqlite.prepare(
      'INSERT INTO customer_payment_allocations (id, payment_id, invoice_id, amount, created_at) VALUES (?, ?, ?, ?, ?)',
    );
    for (const [invoiceId, amount] of plan) insertAllocation.run(randomUUID(), id, invoiceId, amount, now);

    logAudit(db, {
      userId: input.userId,
      action: 'customer_payment.received',
      entity: 'customer_payment',
      entityId: id,
      detail: JSON.stringify({
        paymentNumber: number,
        customerId: input.customerId,
        amount: input.amount,
        paymentMethod: input.paymentMethod,
        reference,
        allocations: Object.fromEntries(plan),
        unallocated: remaining,
        balanceAfter: ledger.balanceAfter,
        cashDrawerId: drawerId,
      }),
    });
    return id;
  }).immediate();

  return getCustomerPayment(db, paymentId);
}

export function voidCustomerPayment(db: AppDatabase, input: { paymentId: string; reason: string; userId: string }): CustomerPaymentRecord {
  const reason = input.reason.trim();
  if (reason.length < 3) throw new AppError('VALIDATION', 'Alasan pembatalan wajib diisi (minimal 3 karakter)');
  db.sqlite.transaction(() => {
    const payment = db.sqlite
      .prepare('SELECT id, payment_number, customer_id, amount, status, cash_drawer_id FROM customer_payments WHERE id = ?')
      .get(input.paymentId) as { id: string; payment_number: string; customer_id: string; amount: number; status: string; cash_drawer_id: string | null } | undefined;
    if (!payment) throw new AppError('NOT_FOUND', 'Pembayaran tidak ditemukan');
    if (payment.status !== 'ACTIVE') throw new AppError('CONFLICT', 'Pembayaran sudah dibatalkan');
    const now = Date.now();
    const flipped = db.sqlite
      .prepare("UPDATE customer_payments SET status = 'VOID', voided_at = ?, voided_by = ?, void_reason = ? WHERE id = ? AND status = 'ACTIVE'")
      .run(now, input.userId, reason, payment.id);
    if (flipped.changes !== 1) throw new AppError('CONFLICT', 'Pembayaran sudah dibatalkan');
    const reversal = recordCustomerTransaction(db, {
      customerId: payment.customer_id,
      transactionType: 'payment_void',
      amount: payment.amount,
      referenceType: 'customer_payment_void',
      referenceId: payment.id,
      description: `Pembatalan pembayaran ${payment.payment_number} (${reason})`,
      userId: input.userId,
    });
    db.sqlite.prepare('UPDATE customer_payments SET void_customer_transaction_id = ? WHERE id = ?').run(reversal.id, payment.id);
    let drawerReversed = false;
    if (payment.cash_drawer_id) {
      const drawer = db.sqlite.prepare("SELECT id FROM cash_drawers WHERE id = ? AND status = 'open'").get(payment.cash_drawer_id) as { id: string } | undefined;
      if (drawer) {
        db.sqlite
          .prepare(
            `INSERT INTO cash_movements (id, cash_drawer_id, movement_type, amount, reference_type, reference_id, description, created_at, created_by)
             VALUES (?, ?, 'receivable_payment_void', ?, 'customer_payment', ?, ?, ?, ?)`,
          )
          .run(randomUUID(), drawer.id, payment.amount, payment.id, `Pembatalan ${payment.payment_number}`, now, input.userId);
        drawerReversed = true;
      }
    }
    logAudit(db, {
      userId: input.userId,
      action: 'customer_payment.voided',
      entity: 'customer_payment',
      entityId: payment.id,
      detail: JSON.stringify({ paymentNumber: payment.payment_number, amount: payment.amount, reason, balanceAfter: reversal.balanceAfter, drawerReversed }),
    });
  }).immediate();
  return getCustomerPayment(db, input.paymentId);
}

type PaymentRow = {
  id: string;
  payment_number: string;
  customer_id: string;
  customer_code: string;
  customer_name: string;
  amount: number;
  payment_method: string;
  payment_date: number;
  reference: string | null;
  notes: string | null;
  status: 'ACTIVE' | 'VOID';
  balance_after: number | null;
  created_at: number;
  created_by_name: string | null;
  voided_at: number | null;
  void_reason: string | null;
};

const PAYMENT_SELECT = `
  SELECT cp.id, cp.payment_number, cp.customer_id, c.code AS customer_code, c.name AS customer_name,
         cp.amount, cp.payment_method, cp.payment_date, cp.reference, cp.notes, cp.status,
         ct.balance_after, cp.created_at, u.name AS created_by_name, cp.voided_at, cp.void_reason
  FROM customer_payments cp
  JOIN customers c ON c.id = cp.customer_id
  LEFT JOIN customer_transactions ct ON ct.id = cp.customer_transaction_id
  LEFT JOIN users u ON u.id = cp.created_by`;

function toRecord(db: AppDatabase, row: PaymentRow): CustomerPaymentRecord {
  const allocations = db.sqlite
    .prepare(
      `SELECT a.invoice_id, a.amount, si.invoice_number, t.transaction_number
       FROM customer_payment_allocations a
       JOIN sales_invoices si ON si.id = a.invoice_id
       JOIN transactions t ON t.id = si.transaction_id
       WHERE a.payment_id = ?
       ORDER BY si.created_at`,
    )
    .all(row.id) as { invoice_id: string; amount: number; invoice_number: string; transaction_number: string }[];
  const allocated = allocations.reduce((sum, a) => sum + a.amount, 0);
  return {
    id: row.id,
    paymentNumber: row.payment_number,
    customerId: row.customer_id,
    customerCode: row.customer_code,
    customerName: row.customer_name,
    amount: row.amount,
    paymentMethod: row.payment_method,
    paymentDate: row.payment_date,
    reference: row.reference,
    notes: row.notes,
    status: row.status,
    balanceAfter: row.balance_after,
    createdAt: row.created_at,
    createdByName: row.created_by_name,
    voidedAt: row.voided_at,
    voidReason: row.void_reason,
    allocations: allocations.map((a) => ({ invoiceId: a.invoice_id, invoiceNumber: a.invoice_number, transactionNumber: a.transaction_number, amount: a.amount })),
    unallocatedAmount: row.amount - allocated,
  };
}

export function getCustomerPayment(db: AppDatabase, id: string): CustomerPaymentRecord {
  const row = db.sqlite.prepare(`${PAYMENT_SELECT} WHERE cp.id = ?`).get(id) as PaymentRow | undefined;
  if (!row) throw new AppError('NOT_FOUND', 'Pembayaran tidak ditemukan');
  return toRecord(db, row);
}

export function listCustomerPayments(
  db: AppDatabase,
  filters: { customerId?: string; startDate?: string; endDate?: string; status?: 'ACTIVE' | 'VOID'; search?: string; limit?: number } = {},
): CustomerPaymentRecord[] {
  const clauses: string[] = [];
  const params: (string | number)[] = [];
  if (filters.customerId) {
    clauses.push('cp.customer_id = ?');
    params.push(filters.customerId);
  }
  if (filters.startDate) {
    clauses.push('cp.payment_date >= ?');
    params.push(toMillis(filters.startDate));
  }
  if (filters.endDate) {
    clauses.push('cp.payment_date <= ?');
    params.push(toMillis(filters.endDate, true));
  }
  if (filters.status) {
    clauses.push('cp.status = ?');
    params.push(filters.status);
  }
  const search = filters.search?.trim();
  if (search) {
    clauses.push('(cp.payment_number LIKE ? OR cp.reference LIKE ? OR c.name LIKE ? OR c.code LIKE ?)');
    params.push(`%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`);
  }
  const rows = db.sqlite
    .prepare(`${PAYMENT_SELECT} ${clauses.length ? `WHERE ${clauses.join(' AND ')}` : ''} ORDER BY cp.payment_date DESC, cp.created_at DESC LIMIT ?`)
    .all(...params, Math.min(Math.max(filters.limit ?? 500, 1), 5000)) as PaymentRow[];
  return rows.map((row) => toRecord(db, row));
}
