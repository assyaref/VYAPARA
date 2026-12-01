import { randomUUID } from 'node:crypto';
import type { AppDatabase } from '../db/open';
import { AppError } from '../errors';
import { appendOutboxEvent } from './outbox';
import { computeInvoicePaymentStates } from './receivables';

export type CustomerRecord = {
  id: string;
  code: string;
  name: string;
  loyaltyPoints: number;
  contactPerson: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  postalCode: string | null;
  country: string | null;
  taxId: string | null;
  balance: number;
  status: string;
  notes: string | null;
  createdAt: number;
  updatedAt: number;
  createdBy: string | null;
};

export type CustomerTransactionRecord = {
  id: string;
  customerId: string;
  transactionType: string;
  referenceType: string | null;
  referenceId: string | null;
  amount: number;
  balanceAfter: number;
  description: string | null;
  transactionDate: number;
  createdAt: number;
  createdBy: string | null;
  idempotencyKey?: string | null;
};

type CustomerRow = {
  id: string;
  code: string;
  name: string;
  contact_person: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  postal_code: string | null;
  country: string | null;
  tax_id: string | null;
  balance: number;
  loyalty_points: number;
  status: string;
  notes: string | null;
  created_at: number;
  updated_at: number;
  created_by: string | null;
};

type CustomerTxRow = {
  id: string;
  customer_id: string;
  transaction_type: string;
  reference_type: string | null;
  reference_id: string | null;
  amount: number;
  balance_after: number;
  description: string | null;
  transaction_date: number;
  created_at: number;
  created_by: string | null;
  idempotency_key: string | null;
};

function customerCode(db: AppDatabase): string {
  const row = db.sqlite
    .prepare("SELECT code FROM customers ORDER BY code DESC LIMIT 1")
    .get() as { code: string } | undefined;
  const lastCode = row?.code || 'CST0000';
  const num = parseInt(lastCode.replace('CST', ''), 10) + 1;
  return `CST${num.toString().padStart(4, '0')}`;
}

export function createCustomer(
  db: AppDatabase,
  input: {
    name: string;
    contactPerson?: string;
    phone?: string;
    email?: string;
    address?: string;
    city?: string;
    postalCode?: string;
    country?: string;
    taxId?: string;
    notes?: string;
    userId: string;
  },
): CustomerRecord {
  const now = Date.now();
  const code = customerCode(db);
  const id = randomUUID();

  db.sqlite
    .prepare(
      `INSERT INTO customers (
        id, code, name, contact_person, phone, email, address, city,
        postal_code, country, tax_id, balance, loyalty_points, status, notes, created_at, updated_at, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 'active', ?, ?, ?, ?)`,
    )
    .run(
      id,
      code,
      input.name,
      input.contactPerson ?? null,
      input.phone ?? null,
      input.email ?? null,
      input.address ?? null,
      input.city ?? null,
      input.postalCode ?? null,
      input.country ?? null,
      input.taxId ?? null,
      input.notes ?? null,
      now,
      now,
      input.userId,
    );

  return getCustomer(db, id)!;
}

export function getCustomer(db: AppDatabase, id: string): CustomerRecord | undefined {
  const row = db.sqlite
    .prepare(
      `SELECT id, code, name, contact_person, phone, email, address, city,
              postal_code, country, tax_id, balance, loyalty_points, status, notes,
              created_at, updated_at, created_by
       FROM customers WHERE id = ?`,
    )
    .get(id) as CustomerRow | undefined;
  if (!row) {
    return undefined;
  }
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    contactPerson: row.contact_person,
    phone: row.phone,
    email: row.email,
    address: row.address,
    city: row.city,
    postalCode: row.postal_code,
    country: row.country,
    taxId: row.tax_id,
    balance: row.balance,
    loyaltyPoints: row.loyalty_points ?? 0,
    status: row.status,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    createdBy: row.created_by,
  };
}

export function listCustomers(
  db: AppDatabase,
  filters: { status?: string; search?: string; limit?: number } = {},
): CustomerRecord[] {
  const clauses: string[] = [];
  const params: any[] = [];
  if (filters.status) {
    clauses.push('status = ?');
    params.push(filters.status);
  }
  if (filters.search) {
    clauses.push('name LIKE ?');
    params.push(`%${filters.search}%`);
  }
  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const limit = filters.limit ? `LIMIT ${filters.limit}` : '';

  const rows = db.sqlite
    .prepare(
      `SELECT id, code, name, contact_person, phone, email, address, city,
              postal_code, country, tax_id, balance, loyalty_points, status, notes,
              created_at, updated_at, created_by
       FROM customers ${where} ORDER BY name COLLATE NOCASE ${limit}`,
    )
    .all(...params) as CustomerRow[];

  return rows.map((row) => ({
    id: row.id,
    code: row.code,
    name: row.name,
    contactPerson: row.contact_person,
    phone: row.phone,
    email: row.email,
    address: row.address,
    city: row.city,
    postalCode: row.postal_code,
    country: row.country,
    taxId: row.tax_id,
    balance: row.balance,
    loyaltyPoints: row.loyalty_points ?? 0,
    status: row.status,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    createdBy: row.created_by,
  }));
}

export function updateCustomer(
  db: AppDatabase,
  input: {
    id: string;
    name?: string;
    contactPerson?: string | null;
    phone?: string | null;
    email?: string | null;
    address?: string | null;
    city?: string | null;
    notes?: string | null;
  },
): CustomerRecord {
  const customer = getCustomer(db, input.id);
  if (!customer) {
    throw new AppError('NOT_FOUND', 'Pelanggan tidak ditemukan');
  }

  const now = Date.now();
  const assignments: string[] = [];
  const params: any[] = [];

  const set = (column: string, value: any) => {
    assignments.push(`${column} = ?`);
    params.push(value);
  };

  if (input.name !== undefined) set('name', input.name);
  if (input.contactPerson !== undefined) set('contact_person', input.contactPerson);
  if (input.phone !== undefined) set('phone', input.phone);
  if (input.email !== undefined) set('email', input.email);
  if (input.address !== undefined) set('address', input.address);
  if (input.city !== undefined) set('city', input.city);
  if (input.notes !== undefined) set('notes', input.notes);
  set('updated_at', now);
  params.push(input.id);

  db.sqlite.prepare(`UPDATE customers SET ${assignments.join(', ')} WHERE id = ?`).run(...params);

  return getCustomer(db, input.id)!;
}

export function deactivateCustomer(db: AppDatabase, id: string): void {
  const customer = getCustomer(db, id);
  if (!customer) {
    throw new AppError('NOT_FOUND', 'Pelanggan tidak ditemukan');
  }
  db.sqlite
    .prepare("UPDATE customers SET status = 'inactive', updated_at = ? WHERE id = ?")
    .run(Date.now(), id);
}

export function recordCustomerTransaction(
  db: AppDatabase,
  input: {
    customerId: string;
    transactionType: 'sale' | 'payment' | 'return' | 'payment_void';
    amount: number;
    referenceType?: string;
    referenceId?: string;
    description?: string;
    userId: string;
    idempotencyKey?: string;
  },
): CustomerTransactionRecord {
  const customer = getCustomer(db, input.customerId);
  if (!customer) {
    throw new AppError('NOT_FOUND', 'Pelanggan tidak ditemukan');
  }

  const tx = db.sqlite.transaction(() => {
    if (input.idempotencyKey) {
      const existing = db.sqlite
        .prepare('SELECT id FROM customer_transactions WHERE idempotency_key = ?')
        .get(input.idempotencyKey) as { id: string } | undefined;
      if (existing) {
        return existing.id;
      }
    }

    // Re-read customer inside transaction for consistent balance
    const current = db.sqlite
      .prepare('SELECT balance FROM customers WHERE id = ?')
      .get(input.customerId) as { balance: number } | undefined;
    if (!current) {
      throw new AppError('NOT_FOUND', 'Pelanggan tidak ditemukan');
    }
    const newBalance = current.balance + input.amount;
    const id = randomUUID();
    const now = Date.now();

    db.sqlite
      .prepare(
        `INSERT INTO customer_transactions (
          id, customer_id, transaction_type, reference_type, reference_id,
          amount, balance_after, description, transaction_date, idempotency_key, created_at, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        input.customerId,
        input.transactionType,
        input.referenceType ?? null,
        input.referenceId ?? null,
        input.amount,
        newBalance,
        input.description ?? null,
        now,
        input.idempotencyKey ?? null,
        now,
        input.userId,
      );

    db.sqlite
      .prepare('UPDATE customers SET balance = ?, updated_at = ? WHERE id = ?')
      .run(newBalance, now, input.customerId);

    if (input.transactionType === 'payment') {
      appendOutboxEvent(db, {
        eventType: 'customer.payment.recorded',
        aggregateType: 'customer_transaction',
        aggregateId: id,
        idempotencyKey: input.idempotencyKey ? `customer_payment:${input.idempotencyKey}` : `customer_payment:${id}`,
        payload: {
          customerTransactionId: id,
          customerId: input.customerId,
          amount: input.amount,
          balanceAfter: newBalance,
          referenceType: input.referenceType ?? null,
          referenceId: input.referenceId ?? null,
          description: input.description ?? null,
          transactionDate: now,
          userId: input.userId,
        },
        createdAt: new Date(now).toISOString(),
      });
    }

    return id;
  });

  const id = tx();
  return getCustomerTransaction(db, id)!;
}

export function getCustomerTransaction(db: AppDatabase, id: string): CustomerTransactionRecord | undefined {
  const row = db.sqlite
    .prepare(
      `SELECT id, customer_id, transaction_type, reference_type, reference_id,
              amount, balance_after, description, transaction_date, created_at, created_by, idempotency_key
       FROM customer_transactions WHERE id = ?`,
    )
    .get(id) as CustomerTxRow | undefined;
  if (!row) {
    return undefined;
  }
  return {
    id: row.id,
    customerId: row.customer_id,
    transactionType: row.transaction_type,
    referenceType: row.reference_type,
    referenceId: row.reference_id,
    amount: row.amount,
    balanceAfter: row.balance_after,
    description: row.description,
    transactionDate: row.transaction_date,
    createdAt: row.created_at,
    createdBy: row.created_by,
    idempotencyKey: row.idempotency_key,
  };
}

export function listCustomerTransactions(
  db: AppDatabase,
  filters: { customerId?: string; transactionType?: string; startDate?: number; endDate?: number; limit?: number } = {},
): CustomerTransactionRecord[] {
  const clauses: string[] = [];
  const params: any[] = [];
  if (filters.customerId) {
    clauses.push('customer_id = ?');
    params.push(filters.customerId);
  }
  if (filters.transactionType) {
    clauses.push('transaction_type = ?');
    params.push(filters.transactionType);
  }
  if (filters.startDate !== undefined) {
    clauses.push('transaction_date >= ?');
    params.push(filters.startDate);
  }
  if (filters.endDate !== undefined) {
    clauses.push('transaction_date <= ?');
    params.push(filters.endDate);
  }
  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const limit = filters.limit ? `LIMIT ${filters.limit}` : '';

  const rows = db.sqlite
    .prepare(
      `SELECT id, customer_id, transaction_type, reference_type, reference_id,
              amount, balance_after, description, transaction_date, created_at, created_by, idempotency_key
       FROM customer_transactions ${where} ORDER BY transaction_date DESC ${limit}`,
    )
    .all(...params) as CustomerTxRow[];

  return rows.map((row) => ({
    id: row.id,
    customerId: row.customer_id,
    transactionType: row.transaction_type,
    referenceType: row.reference_type,
    referenceId: row.reference_id,
    amount: row.amount,
    balanceAfter: row.balance_after,
    description: row.description,
    transactionDate: row.transaction_date,
    createdAt: row.created_at,
    createdBy: row.created_by,
    idempotencyKey: row.idempotency_key,
  }));
}

export function getCustomerReceivables(db: AppDatabase, customerId: string): { balance: number; overdue: number } {
  const customer = getCustomer(db, customerId);
  if (!customer) {
    throw new AppError('NOT_FOUND', 'Pelanggan tidak ditemukan');
  }
  return { balance: customer.balance, overdue: customer.balance > 0 ? customer.balance : 0 };
}

export function payCustomerCredit(
  db: AppDatabase,
  input: { customerId: string; amount: number; description?: string; userId: string; idempotencyKey?: string },
): CustomerRecord {
  if (input.idempotencyKey) {
    const existing = db.sqlite
      .prepare('SELECT id FROM customer_transactions WHERE idempotency_key = ?')
      .get(input.idempotencyKey) as { id: string } | undefined;
    if (existing) {
      return getCustomer(db, input.customerId)!;
    }
  }

  if (!Number.isInteger(input.amount) || input.amount <= 0) {
    throw new AppError('VALIDATION', 'Nominal pembayaran tidak valid');
  }

  // Balance check and write share one IMMEDIATE transaction so concurrent submits cannot overpay.
  db.sqlite.transaction(() => {
    const customer = getCustomer(db, input.customerId);
    if (!customer) {
      throw new AppError('NOT_FOUND', 'Pelanggan tidak ditemukan');
    }
    if (input.amount > customer.balance) {
      throw new AppError('VALIDATION', 'Pembayaran melebihi saldo piutang');
    }
    recordCustomerTransaction(db, {
      customerId: input.customerId,
      transactionType: 'payment',
      amount: -input.amount,
      referenceType: 'manual_payment',
      description: input.description ?? 'Pembayaran piutang',
      userId: input.userId,
      idempotencyKey: input.idempotencyKey,
    });
  }).immediate();
  return getCustomer(db, input.customerId)!;
}

export function getCustomerStats(
  db: AppDatabase,
  customerId: string,
): { transactionCount: number; totalSpent: number; totalPaid: number; outstanding: number; lastTransactionAt: number | null } {
  const customer = getCustomer(db, customerId);
  if (!customer) {
    throw new AppError('NOT_FOUND', 'Pelanggan tidak ditemukan');
  }
  const sales = db.sqlite
    .prepare(
      `SELECT COUNT(*) AS count, COALESCE(SUM(total_amount), 0) AS total, MAX(created_at) AS last_at
       FROM transactions WHERE customer_id = ? AND status = 'completed'`,
    )
    .get(customerId) as { count: number; total: number; last_at: string | null };
  // Payments are negative ledger rows; voids (+amount) cancel them out.
  const paid = db.sqlite
    .prepare(
      `SELECT COALESCE(SUM(-amount), 0) AS total
       FROM customer_transactions
       WHERE customer_id = ? AND transaction_type IN ('payment', 'payment_void')`,
    )
    .get(customerId) as { total: number };
  const lastAt = sales.last_at ? Date.parse(sales.last_at) : null;
  return {
    transactionCount: sales.count,
    totalSpent: Math.round(sales.total),
    totalPaid: Math.max(0, paid.total),
    outstanding: customer.balance,
    lastTransactionAt: Number.isFinite(lastAt) ? lastAt : null,
  };
}

export type CustomerWindowDashboard = {
  customer: CustomerRecord & { receivables: { balance: number; overdue: number } };
  summary: {
    transactionCount: number;
    totalInvoice: number;
    totalPaid: number;
    outstanding: number;
  };
  transactions: Array<{
    id: string;
    transactionNumber: string;
    transactionDate: string;
    posAmount: number;
    invoiceAmount: number;
    resellerCommission: number;
    netAmount: number;
    paymentStatus: 'Lunas' | 'Belum Lunas';
  }>;
  invoices: Array<{
    id: string;
    transactionId: string;
    invoiceNumber: string;
    invoiceDate: number;
    dueDate: number | null;
    invoiceAmount: number;
    paidAmount: number;
    remainingBalance: number;
    /** Receivable (credit) still owed on this invoice — what a customer payment can settle. */
    receivableOutstanding: number;
    status: 'lunas' | 'sebagian' | 'belum_lunas';
  }>;
  payments: Array<{
    id: string;
    /** customer_payments id (null for payments recorded before migration 019). */
    paymentId: string | null;
    paymentNumber: string | null;
    paymentDate: number;
    paymentReference: string;
    paymentMethod: string;
    paymentAmount: number;
    status: 'ACTIVE' | 'VOID';
  }>;
};

export function getCustomerWindowDashboard(db: AppDatabase, customerId: string): CustomerWindowDashboard {
  const customer = getCustomer(db, customerId);
  if (!customer) {
    throw new AppError('NOT_FOUND', 'Pelanggan tidak ditemukan');
  }
  const receivables = getCustomerReceivables(db, customerId);

  const txRows = db.sqlite
    .prepare(
      `SELECT id, transaction_number, created_at, pos_amount, invoice_amount,
              reseller_commission, net_amount, total_amount, payments_json, status
       FROM transactions
       WHERE customer_id = ? AND status = 'completed'
       ORDER BY created_at DESC`,
    )
    .all(customerId) as Array<{
      id: string;
      transaction_number: string;
      created_at: string;
      pos_amount: number;
      invoice_amount: number;
      reseller_commission: number;
      net_amount: number;
      total_amount: number;
      payments_json: string | null;
      status: string;
    }>;

  const states = computeInvoicePaymentStates(db, customerId);
  const stateByTransaction = new Map([...states.values()].map((state) => [state.transactionId, state]));

  const transactions = txRows.map((row) => {
    const state = stateByTransaction.get(row.id);
    let creditAmount = 0;
    if (!state) {
      try {
        const payments = row.payments_json ? JSON.parse(row.payments_json) : [];
        creditAmount = Array.isArray(payments)
          ? payments
              .filter((payment: any) => String(payment.method).toLowerCase() === 'credit')
              .reduce((sum: number, payment: any) => sum + Math.max(0, Math.round(Number(payment.amount) || 0)), 0)
          : 0;
      } catch {
        creditAmount = 0;
      }
    }
    const outstanding = state ? state.receivableOutstanding : creditAmount;
    const posAmount = Math.round(row.pos_amount || row.total_amount);
    return {
      id: row.id,
      transactionNumber: row.transaction_number,
      transactionDate: row.created_at,
      posAmount,
      invoiceAmount: Math.round(row.invoice_amount || posAmount),
      resellerCommission: Math.round(row.reseller_commission || 0),
      netAmount: Math.round(row.net_amount || posAmount),
      paymentStatus: outstanding > 0 ? 'Belum Lunas' as const : 'Lunas' as const,
    };
  });

  const invoices = [...states.values()]
    .sort((a, b) => b.invoiceDate - a.invoiceDate)
    .map((state) => {
      const remainingBalance = state.companyOutstanding;
      const status: 'lunas' | 'sebagian' | 'belum_lunas' =
        remainingBalance === 0 ? 'lunas' : state.companyPaid > 0 ? 'sebagian' : 'belum_lunas';
      return {
        id: state.invoiceId,
        transactionId: state.transactionId,
        invoiceNumber: state.invoiceNumber,
        invoiceDate: state.invoiceDate,
        dueDate: null,
        invoiceAmount: state.invoiceAmount,
        paidAmount: state.companyPaid,
        remainingBalance,
        receivableOutstanding: state.receivableOutstanding,
        status,
      };
    });

  // Payment history: recorded payments (with method/reference) plus legacy ledger-only payments.
  const paymentRows = db.sqlite
    .prepare(
      `SELECT ct.id AS ledger_id, ct.transaction_date, ct.amount, ct.reference_id,
              cp.id AS payment_id, cp.payment_number, cp.payment_method, cp.payment_date, cp.reference, cp.status
       FROM customer_transactions ct
       LEFT JOIN customer_payments cp ON cp.customer_transaction_id = ct.id
       WHERE ct.customer_id = ? AND ct.transaction_type = 'payment'
       ORDER BY COALESCE(cp.payment_date, ct.transaction_date) DESC
       LIMIT 1000`,
    )
    .all(customerId) as Array<{
      ledger_id: string;
      transaction_date: number;
      amount: number;
      reference_id: string | null;
      payment_id: string | null;
      payment_number: string | null;
      payment_method: string | null;
      payment_date: number | null;
      reference: string | null;
      status: 'ACTIVE' | 'VOID' | null;
    }>;
  const methodLabel: Record<string, string> = { cash: 'Tunai', transfer: 'Transfer Bank', qris: 'QRIS', debit: 'Kartu Debit', ewallet: 'E-Wallet', other: 'Lainnya' };
  const payments = paymentRows.map((row) => ({
    id: row.payment_id ?? row.ledger_id,
    paymentId: row.payment_id,
    paymentNumber: row.payment_number,
    paymentDate: row.payment_date ?? row.transaction_date,
    paymentReference: row.payment_id ? (row.reference || row.payment_number || '-') : (row.reference_id || row.ledger_id),
    paymentMethod: row.payment_method ? (methodLabel[row.payment_method] ?? row.payment_method) : 'Tunai / Piutang',
    paymentAmount: Math.abs(row.amount),
    status: row.status ?? 'ACTIVE',
  }));

  const netReceivablePaid = payments.filter((p) => p.status !== 'VOID').reduce((sum, p) => sum + p.paymentAmount, 0);
  const totalInvoice = invoices.reduce((sum, invoice) => sum + invoice.invoiceAmount, 0);
  const totalPaid = [...states.values()].reduce((sum, state) => sum + state.directPaid, 0) + netReceivablePaid;

  return {
    customer: { ...customer, receivables },
    summary: {
      transactionCount: transactions.length,
      totalInvoice,
      totalPaid,
      outstanding: receivables.balance,
    },
    transactions,
    invoices,
    payments,
  };
}

export function getLoyaltyConfig(db: AppDatabase): { earnAmount: number; redeemAmount: number } {
  const read = (key: string, fallback: number): number => {
    const row = db.sqlite.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined;
    const n = Number(row?.value);
    return Number.isFinite(n) && n >= 0 ? n : fallback;
  };
  return {
    earnAmount: read('loyalty_earn_amount', 10_000),
    redeemAmount: read('loyalty_redeem_amount', 100),
  };
}

export function getCustomerLoyalty(db: AppDatabase, id: string): { loyaltyPoints: number } | undefined {
  const row = db.sqlite.prepare('SELECT loyalty_points FROM customers WHERE id = ?').get(id) as { loyalty_points: number } | undefined;
  if (!row) return undefined;
  return { loyaltyPoints: Math.max(0, Math.round(row.loyalty_points ?? 0)) };
}

