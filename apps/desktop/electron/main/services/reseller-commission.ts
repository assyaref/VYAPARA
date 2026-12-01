/**
 * Reseller Settlement & Commission Management.
 *
 * Builds on the existing Dual Value data (transactions / sales_invoices / reseller_commissions,
 * migration 017) without recalculating it: every commission amount shown or settled here is the
 * `commission_amount` stored when the sale was made. Migration 018 adds the reseller master,
 * settlement tables and a minimal double-entry ledger.
 *
 * Accounting:
 *   recognition  Dr 6-1400 Beban Komisi Reseller / Cr 2-1400 Utang Komisi Reseller
 *   settlement   Dr 2-1400 Utang Komisi Reseller / Cr 1-1100 Kas | 1-1200 Bank
 *   cancellation reversal journal of the original entry (never deleted or edited)
 */
import { randomUUID } from 'node:crypto';
import type { AppDatabase } from '../db/open';
import { AppError } from '../errors';
import { logAudit } from './audit';

export const COMMISSION_STATUSES = ['PENDING', 'PARTIALLY_PAID', 'PAID', 'CANCELLED', 'NONE'] as const;
export type CommissionStatus = (typeof COMMISSION_STATUSES)[number];

export const LEDGER_ACCOUNTS = {
  CASH: '1-1100',
  BANK: '1-1200',
  COMMISSION_PAYABLE: '2-1400',
  COMMISSION_EXPENSE: '6-1400',
} as const;

export const SETTLEMENT_PAYMENT_METHODS = ['cash', 'transfer', 'qris', 'ewallet', 'other'] as const;
export type SettlementPaymentMethod = (typeof SETTLEMENT_PAYMENT_METHODS)[number];

export const JOURNAL_SOURCE = {
  RECOGNITION: 'COMMISSION_RECOGNITION',
  SETTLEMENT: 'COMMISSION_SETTLEMENT',
} as const;

export type ReconciliationIndicator = 'MATCHED' | 'PARTIALLY_MATCHED' | 'UNMATCHED';

export type CommissionFilters = {
  startDate?: string;
  endDate?: string;
  resellerId?: string;
  search?: string;
};

const DAY_MS = 86_400_000;
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const DEFAULT_RESELLER_NAME = 'Reseller Umum';

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

/** Same convention as reports.ts: date-only strings are UTC day boundaries. */
function toMillis(value: string | number | undefined, endOfDay = false): number | undefined {
  if (value === undefined || value === '') return undefined;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new AppError('VALIDATION', 'Tanggal tidak valid');
    return value;
  }
  const dateOnly = DATE_ONLY.test(value);
  const parsed = new Date(dateOnly ? `${value}T00:00:00.000Z` : value).getTime();
  if (Number.isNaN(parsed)) throw new AppError('VALIDATION', 'Tanggal tidak valid');
  return dateOnly && endOfDay ? parsed + DAY_MS - 1 : parsed;
}

/** transactions.created_at is an ISO string, other tables use epoch ms. */
function msExpression(column: string): string {
  return `(CASE WHEN typeof(${column}) IN ('integer','real') THEN ${column} ELSE CAST(strftime('%s', ${column}) AS INTEGER) * 1000 END)`;
}

function toMs(value: string | number | null | undefined): number {
  if (typeof value === 'number') return value;
  const parsed = value ? Date.parse(value) : Number.NaN;
  return Number.isFinite(parsed) ? parsed : 0;
}

function int(value: unknown): number {
  return Math.round(Number(value) || 0);
}

function idr(value: number): string {
  return `Rp ${Math.round(value).toLocaleString('id-ID')}`;
}

/**
 * Mirrors SQLite's lower(trim(x)) used by migration 018 (ASCII-only lowercase, spaces-only trim)
 * so names backfilled in SQL and names created at runtime map to the same reseller.
 */
export function normalizeResellerName(name: string | null | undefined): { display: string; normalized: string } {
  const trimmed = (name ?? '').replace(/^ +| +$/g, '');
  const display = trimmed || DEFAULT_RESELLER_NAME;
  return { display, normalized: display.replace(/[A-Z]/g, (char) => char.toLowerCase()) };
}

export function deriveCommissionStatus(amount: number, paid: number, cancelled: boolean): CommissionStatus {
  if (cancelled) return 'CANCELLED';
  if (amount <= 0) return 'NONE';
  if (paid >= amount) return 'PAID';
  if (paid > 0) return 'PARTIALLY_PAID';
  return 'PENDING';
}

function periodKey(ms: number, granularity: 'day' | 'month'): string {
  const iso = new Date(ms).toISOString();
  return granularity === 'day' ? iso.slice(0, 10) : iso.slice(0, 7);
}

function chooseGranularity(start?: number, end?: number): 'day' | 'month' {
  if (start !== undefined && end !== undefined && end - start <= 62 * DAY_MS) return 'day';
  return 'month';
}

// ---------------------------------------------------------------------------
// resellers
// ---------------------------------------------------------------------------

function nextResellerCode(db: AppDatabase): string {
  const row = db.sqlite
    .prepare(
      `SELECT code FROM resellers WHERE code LIKE 'RSL-%'
       ORDER BY CAST(substr(code, 5) AS INTEGER) DESC LIMIT 1`,
    )
    .get() as { code: string } | undefined;
  const serial = row ? (Number(row.code.slice(4)) || 0) + 1 : 1;
  return `RSL-${serial.toString().padStart(4, '0')}`;
}

/** Returns the reseller id for a free-text reseller name, creating the master record if needed. */
export function ensureReseller(db: AppDatabase, name: string | null | undefined, userId?: string | null): string {
  const { display, normalized } = normalizeResellerName(name);
  const existing = db.sqlite
    .prepare('SELECT id FROM resellers WHERE normalized_name = ?')
    .get(normalized) as { id: string } | undefined;
  if (existing) return existing.id;
  const id = randomUUID();
  const now = Date.now();
  const code = nextResellerCode(db);
  db.sqlite
    .prepare(
      `INSERT INTO resellers (id, code, name, normalized_name, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'active', ?, ?)`,
    )
    .run(id, code, display, normalized, now, now);
  logAudit(db, { userId, action: 'reseller.created', entity: 'reseller', entityId: id, detail: JSON.stringify({ code, name: display }) });
  return id;
}

export type ResellerRecord = { id: string; code: string; name: string; status: string; createdAt: number };

export function listResellers(db: AppDatabase, search?: string): ResellerRecord[] {
  const query = search?.trim();
  const rows = db.sqlite
    .prepare(
      `SELECT id, code, name, status, created_at FROM resellers
       ${query ? 'WHERE name LIKE ? OR code LIKE ?' : ''}
       ORDER BY name COLLATE NOCASE`,
    )
    .all(...(query ? [`%${query}%`, `%${query}%`] : [])) as { id: string; code: string; name: string; status: string; created_at: number }[];
  return rows.map((row) => ({ id: row.id, code: row.code, name: row.name, status: row.status, createdAt: row.created_at }));
}

// ---------------------------------------------------------------------------
// ledger
// ---------------------------------------------------------------------------

export type JournalLineInput = { accountCode: string; debit?: number; credit?: number; memo?: string };

export type JournalEntryRecord = {
  id: string;
  entryNumber: string;
  entryDate: number;
  description: string;
  sourceType: string;
  sourceId: string;
  status: 'POSTED' | 'REVERSED';
  reversalOfId: string | null;
  totalDebit: number;
  totalCredit: number;
  createdAt: number;
  lines: { lineNo: number; accountCode: string; accountName: string; debit: number; credit: number; memo: string | null }[];
};

function nextEntryNumber(db: AppDatabase, at: number): string {
  const prefix = `JE-${new Date(at).toISOString().slice(0, 10).replace(/-/g, '')}`;
  const row = db.sqlite
    .prepare('SELECT entry_number FROM journal_entries WHERE entry_number LIKE ? ORDER BY entry_number DESC LIMIT 1')
    .get(`${prefix}-%`) as { entry_number: string } | undefined;
  const serial = row ? (Number(row.entry_number.slice(-6)) || 0) + 1 : 1;
  return `${prefix}-${serial.toString().padStart(6, '0')}`;
}

/** Posts a balanced journal entry. Must be called inside the caller's database transaction. */
export function postJournal(
  db: AppDatabase,
  input: {
    entryDate: number;
    description: string;
    sourceType: string;
    sourceId: string;
    lines: JournalLineInput[];
    userId?: string | null;
    reversalOfId?: string;
  },
): string {
  if (input.lines.length < 2) throw new AppError('VALIDATION', 'Jurnal minimal memiliki dua baris');
  const findAccount = db.sqlite.prepare('SELECT code FROM chart_of_accounts WHERE code = ? AND is_active = 1');
  let totalDebit = 0;
  let totalCredit = 0;
  const lines = input.lines.map((line) => {
    const debit = Math.round(line.debit ?? 0);
    const credit = Math.round(line.credit ?? 0);
    if (debit < 0 || credit < 0 || (debit > 0) === (credit > 0)) {
      throw new AppError('VALIDATION', 'Setiap baris jurnal harus berisi debit atau kredit saja');
    }
    if (!findAccount.get(line.accountCode)) {
      throw new AppError('VALIDATION', `Akun ${line.accountCode} tidak ada di bagan akun`);
    }
    totalDebit += debit;
    totalCredit += credit;
    return { ...line, debit, credit };
  });
  if (totalDebit !== totalCredit || totalDebit <= 0) {
    throw new AppError('VALIDATION', 'Jurnal tidak seimbang');
  }
  const id = randomUUID();
  const now = Date.now();
  try {
    db.sqlite
      .prepare(
        `INSERT INTO journal_entries (
           id, entry_number, entry_date, description, source_type, source_id, status,
           reversal_of_id, total_debit, total_credit, created_at, created_by
         ) VALUES (?, ?, ?, ?, ?, ?, 'POSTED', ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        nextEntryNumber(db, input.entryDate),
        input.entryDate,
        input.description,
        input.sourceType,
        input.sourceId,
        input.reversalOfId ?? null,
        totalDebit,
        totalCredit,
        now,
        input.userId ?? null,
      );
  } catch (error) {
    if (error instanceof Error && error.message.includes('UNIQUE')) {
      throw new AppError('CONFLICT', 'Jurnal untuk dokumen ini sudah tercatat');
    }
    throw error;
  }
  const insertLine = db.sqlite.prepare(
    `INSERT INTO journal_lines (id, entry_id, line_no, account_code, debit, credit, memo)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  );
  lines.forEach((line, index) => {
    insertLine.run(randomUUID(), id, index + 1, line.accountCode, line.debit, line.credit, line.memo ?? null);
  });
  return id;
}

/** Posts the mirror image of an entry and marks the original REVERSED. Never edits amounts. */
export function reverseJournal(
  db: AppDatabase,
  entryId: string,
  input: { description: string; userId?: string | null; entryDate?: number },
): string {
  const entry = db.sqlite
    .prepare('SELECT id, source_type, source_id, status, reversal_of_id FROM journal_entries WHERE id = ?')
    .get(entryId) as { id: string; source_type: string; source_id: string; status: string; reversal_of_id: string | null } | undefined;
  if (!entry) throw new AppError('NOT_FOUND', 'Jurnal tidak ditemukan');
  if (entry.reversal_of_id) throw new AppError('VALIDATION', 'Jurnal pembalik tidak dapat dibalik lagi');
  const flipped = db.sqlite
    .prepare("UPDATE journal_entries SET status = 'REVERSED' WHERE id = ? AND status = 'POSTED'")
    .run(entryId);
  if (flipped.changes !== 1) throw new AppError('CONFLICT', 'Jurnal sudah dibalik sebelumnya');
  const lines = db.sqlite
    .prepare('SELECT account_code, debit, credit FROM journal_lines WHERE entry_id = ? ORDER BY line_no')
    .all(entryId) as { account_code: string; debit: number; credit: number }[];
  return postJournal(db, {
    entryDate: input.entryDate ?? Date.now(),
    description: input.description,
    sourceType: entry.source_type,
    sourceId: entry.source_id,
    reversalOfId: entry.id,
    userId: input.userId,
    lines: lines.map((line) => ({ accountCode: line.account_code, debit: line.credit, credit: line.debit, memo: 'Pembalikan' })),
  });
}

function liveJournal(db: AppDatabase, sourceType: string, sourceId: string): { id: string; total_debit: number } | undefined {
  return db.sqlite
    .prepare(
      `SELECT id, total_debit FROM journal_entries
       WHERE source_type = ? AND source_id = ? AND status = 'POSTED' AND reversal_of_id IS NULL`,
    )
    .get(sourceType, sourceId) as { id: string; total_debit: number } | undefined;
}

export function listJournalEntries(db: AppDatabase, filter: { sourceId?: string; sourceType?: string; limit?: number } = {}): JournalEntryRecord[] {
  const clauses: string[] = [];
  const params: (string | number)[] = [];
  if (filter.sourceId) {
    clauses.push('source_id = ?');
    params.push(filter.sourceId);
  }
  if (filter.sourceType) {
    clauses.push('source_type = ?');
    params.push(filter.sourceType);
  }
  const rows = db.sqlite
    .prepare(
      `SELECT * FROM journal_entries ${clauses.length ? `WHERE ${clauses.join(' AND ')}` : ''}
       ORDER BY created_at, entry_number LIMIT ?`,
    )
    .all(...params, Math.min(Math.max(filter.limit ?? 500, 1), 5000)) as any[];
  const linesFor = db.sqlite.prepare(
    `SELECT jl.line_no, jl.account_code, coa.name AS account_name, jl.debit, jl.credit, jl.memo
     FROM journal_lines jl JOIN chart_of_accounts coa ON coa.code = jl.account_code
     WHERE jl.entry_id = ? ORDER BY jl.line_no`,
  );
  return rows.map((row) => ({
    id: row.id,
    entryNumber: row.entry_number,
    entryDate: row.entry_date,
    description: row.description,
    sourceType: row.source_type,
    sourceId: row.source_id,
    status: row.status,
    reversalOfId: row.reversal_of_id,
    totalDebit: row.total_debit,
    totalCredit: row.total_credit,
    createdAt: row.created_at,
    lines: (linesFor.all(row.id) as any[]).map((line) => ({
      lineNo: line.line_no,
      accountCode: line.account_code,
      accountName: line.account_name,
      debit: line.debit,
      credit: line.credit,
      memo: line.memo,
    })),
  }));
}

/** Integrity check used by tests and the reconciliation screen: every entry and the ledger as a whole balance. */
export function getLedgerBalanceCheck(db: AppDatabase): { balanced: boolean; totalDebit: number; totalCredit: number; unbalancedEntries: string[]; commissionPayableBalance: number } {
  const totals = db.sqlite
    .prepare('SELECT COALESCE(SUM(debit), 0) AS d, COALESCE(SUM(credit), 0) AS c FROM journal_lines')
    .get() as { d: number; c: number };
  const unbalanced = db.sqlite
    .prepare(
      `SELECT je.entry_number FROM journal_entries je
       JOIN journal_lines jl ON jl.entry_id = je.id
       GROUP BY je.id
       HAVING SUM(jl.debit) <> SUM(jl.credit) OR SUM(jl.debit) <> je.total_debit`,
    )
    .all() as { entry_number: string }[];
  const payable = db.sqlite
    .prepare('SELECT COALESCE(SUM(credit) - SUM(debit), 0) AS balance FROM journal_lines WHERE account_code = ?')
    .get(LEDGER_ACCOUNTS.COMMISSION_PAYABLE) as { balance: number };
  return {
    balanced: totals.d === totals.c && unbalanced.length === 0,
    totalDebit: totals.d,
    totalCredit: totals.c,
    unbalancedEntries: unbalanced.map((row) => row.entry_number),
    commissionPayableBalance: payable.balance,
  };
}

// ---------------------------------------------------------------------------
// commissions (write side)
// ---------------------------------------------------------------------------

type CommissionRow = {
  id: string;
  invoice_id: string;
  transaction_id: string;
  reseller_id: string | null;
  reseller_name: string | null;
  commission_amount: number;
  status: string;
  cancelled_at: number | null;
  created_at: number;
};

function commissionByInvoice(db: AppDatabase, invoiceId: string): CommissionRow | undefined {
  return db.sqlite
    .prepare('SELECT * FROM reseller_commissions WHERE invoice_id = ?')
    .get(invoiceId) as CommissionRow | undefined;
}

function commissionById(db: AppDatabase, id: string): CommissionRow | undefined {
  return db.sqlite.prepare('SELECT * FROM reseller_commissions WHERE id = ?').get(id) as CommissionRow | undefined;
}

export function commissionPaidAmount(db: AppDatabase, commissionId: string): number {
  const row = db.sqlite
    .prepare(
      `SELECT COALESCE(SUM(i.amount), 0) AS paid
       FROM commission_settlement_items i
       JOIN commission_settlements s ON s.id = i.settlement_id
       WHERE i.commission_id = ? AND s.status = 'ACTIVE'`,
    )
    .get(commissionId) as { paid: number };
  return row.paid;
}

function refreshCommissionStatus(db: AppDatabase, commissionId: string): CommissionStatus {
  const row = commissionById(db, commissionId);
  if (!row) throw new AppError('NOT_FOUND', 'Komisi tidak ditemukan');
  const status = deriveCommissionStatus(row.commission_amount, commissionPaidAmount(db, commissionId), row.cancelled_at !== null);
  db.sqlite
    .prepare(
      `UPDATE reseller_commissions
       SET status = ?, paid_at = CASE WHEN ? = 'PAID' THEN COALESCE(paid_at, ?) ELSE NULL END, updated_at = ?
       WHERE id = ?`,
    )
    .run(status, status, Date.now(), Date.now(), commissionId);
  return status;
}

/**
 * Guard for editing an existing Dual Value invoice: once a commission has been (partly) paid
 * or cancelled, the amount/reseller can no longer change in a way that would orphan payments.
 * Called by ensureSalesInvoice before it writes.
 */
export function assertCommissionEditable(
  db: AppDatabase,
  invoiceId: string,
  next: { commission: number; resellerName?: string | null },
): void {
  const current = commissionByInvoice(db, invoiceId);
  if (!current) return;
  const sameAmount = current.commission_amount === next.commission;
  const sameReseller = normalizeResellerName(current.reseller_name).normalized === normalizeResellerName(next.resellerName).normalized;
  if (current.cancelled_at !== null) {
    if (!sameAmount || !sameReseller) {
      throw new AppError('VALIDATION', 'Komisi reseller untuk invoice ini sudah dibatalkan dan tidak dapat diubah');
    }
    return;
  }
  const paid = commissionPaidAmount(db, current.id);
  if (paid > 0) {
    if (next.commission < paid) {
      throw new AppError('VALIDATION', `Komisi baru (${idr(next.commission)}) lebih kecil dari komisi yang sudah dibayar (${idr(paid)})`);
    }
    if (!sameReseller) {
      throw new AppError('VALIDATION', 'Reseller tidak dapat diganti karena komisi sudah dibayar');
    }
  }
}

/**
 * Keeps the reseller link, commission status and recognition journal in step with the invoice.
 * Idempotent: called after every ensureSalesInvoice write, inside the same DB transaction.
 */
export function syncCommissionLedger(db: AppDatabase, input: { invoiceId: string; userId?: string | null }): void {
  const commission = commissionByInvoice(db, input.invoiceId);
  if (!commission) return;
  const amount = commission.commission_amount;
  const resellerId = amount > 0 ? ensureReseller(db, commission.reseller_name, input.userId) : null;
  if (resellerId !== commission.reseller_id) {
    db.sqlite.prepare('UPDATE reseller_commissions SET reseller_id = ? WHERE id = ?').run(resellerId, commission.id);
  }
  refreshCommissionStatus(db, commission.id);

  const target = commission.cancelled_at !== null ? 0 : amount;
  const live = liveJournal(db, JOURNAL_SOURCE.RECOGNITION, commission.id);
  if (live && live.total_debit === target) return;
  const invoice = db.sqlite
    .prepare('SELECT invoice_number FROM sales_invoices WHERE id = ?')
    .get(input.invoiceId) as { invoice_number: string } | undefined;
  const label = invoice?.invoice_number ?? commission.transaction_id;
  if (live) {
    reverseJournal(db, live.id, { description: `Koreksi pengakuan komisi ${label}`, userId: input.userId });
  }
  if (target > 0) {
    postJournal(db, {
      entryDate: live ? Date.now() : commission.created_at,
      description: `Pengakuan komisi reseller ${label}`,
      sourceType: JOURNAL_SOURCE.RECOGNITION,
      sourceId: commission.id,
      userId: input.userId,
      lines: [
        { accountCode: LEDGER_ACCOUNTS.COMMISSION_EXPENSE, debit: target, memo: 'Beban komisi reseller' },
        { accountCode: LEDGER_ACCOUNTS.COMMISSION_PAYABLE, credit: target, memo: 'Utang komisi reseller' },
      ],
    });
  }
}

export function cancelCommission(
  db: AppDatabase,
  input: { commissionId: string; reason: string; userId: string },
): CommissionListRow {
  const reason = input.reason.trim();
  if (reason.length < 3) throw new AppError('VALIDATION', 'Alasan pembatalan wajib diisi (minimal 3 karakter)');
  db.sqlite.transaction(() => {
    const commission = commissionById(db, input.commissionId);
    if (!commission) throw new AppError('NOT_FOUND', 'Komisi tidak ditemukan');
    if (commission.cancelled_at !== null) throw new AppError('CONFLICT', 'Komisi sudah dibatalkan');
    if (commission.commission_amount <= 0) throw new AppError('VALIDATION', 'Transaksi ini tidak memiliki komisi reseller');
    const paid = commissionPaidAmount(db, commission.id);
    if (paid > 0) {
      throw new AppError('VALIDATION', 'Komisi sudah dibayar. Batalkan settlement terkait terlebih dahulu.');
    }
    const now = Date.now();
    db.sqlite
      .prepare(
        `UPDATE reseller_commissions
         SET cancelled_at = ?, cancelled_by = ?, cancel_reason = ?, status = 'CANCELLED', updated_at = ?
         WHERE id = ? AND cancelled_at IS NULL`,
      )
      .run(now, input.userId, reason, now, commission.id);
    const live = liveJournal(db, JOURNAL_SOURCE.RECOGNITION, commission.id);
    if (live) {
      reverseJournal(db, live.id, { description: `Pembatalan komisi reseller (${reason})`, userId: input.userId });
    }
    logAudit(db, {
      userId: input.userId,
      action: 'reseller_commission.cancelled',
      entity: 'reseller_commission',
      entityId: commission.id,
      detail: JSON.stringify({ amount: commission.commission_amount, reason, reversedJournalId: live?.id ?? null }),
    });
  }).immediate();
  const row = listCommissions(db, { commissionId: input.commissionId, view: 'all' })[0];
  if (!row) throw new AppError('NOT_FOUND', 'Komisi tidak ditemukan');
  return row;
}

// ---------------------------------------------------------------------------
// settlements
// ---------------------------------------------------------------------------

export type SettlementInput = {
  resellerId: string;
  items: { commissionId: string; amount: number }[];
  paymentMethod: SettlementPaymentMethod;
  paymentDate: string | number;
  paymentReference: string;
  notes?: string;
  idempotencyKey?: string;
  userId: string;
};

export type SettlementRecord = {
  id: string;
  settlementNumber: string;
  resellerId: string;
  resellerCode: string;
  resellerName: string;
  settlementDate: number;
  paymentMethod: string;
  paymentReference: string;
  totalAmount: number;
  notes: string | null;
  status: 'ACTIVE' | 'CANCELLED';
  journalEntryId: string | null;
  journalEntryNumber: string | null;
  reversalJournalEntryId: string | null;
  reversalJournalEntryNumber: string | null;
  createdAt: number;
  createdByName: string | null;
  cancelledAt: number | null;
  cancelReason: string | null;
  items: {
    commissionId: string;
    invoiceNumber: string;
    transactionNumber: string;
    transactionDate: number;
    commissionAmount: number;
    amount: number;
  }[];
};

function nextSettlementNumber(db: AppDatabase, at: number): string {
  const prefix = `STL-${new Date(at).toISOString().slice(0, 10).replace(/-/g, '')}`;
  const row = db.sqlite
    .prepare('SELECT settlement_number FROM commission_settlements WHERE settlement_number LIKE ? ORDER BY settlement_number DESC LIMIT 1')
    .get(`${prefix}-%`) as { settlement_number: string } | undefined;
  const serial = row ? (Number(row.settlement_number.slice(-6)) || 0) + 1 : 1;
  return `${prefix}-${serial.toString().padStart(6, '0')}`;
}

function cashAccountFor(method: string): string {
  return method === 'cash' ? LEDGER_ACCOUNTS.CASH : LEDGER_ACCOUNTS.BANK;
}

export function createSettlement(db: AppDatabase, input: SettlementInput): SettlementRecord {
  if (!SETTLEMENT_PAYMENT_METHODS.includes(input.paymentMethod)) {
    throw new AppError('VALIDATION', 'Metode pembayaran tidak valid');
  }
  const reference = input.paymentReference.trim();
  if (!reference) throw new AppError('VALIDATION', 'Nomor referensi pembayaran wajib diisi');
  if (reference.length > 100) throw new AppError('VALIDATION', 'Nomor referensi maksimal 100 karakter');
  if (input.items.length === 0) throw new AppError('VALIDATION', 'Pilih minimal satu transaksi untuk diselesaikan');
  const seen = new Set<string>();
  for (const item of input.items) {
    if (seen.has(item.commissionId)) throw new AppError('VALIDATION', 'Transaksi yang sama dipilih lebih dari sekali');
    seen.add(item.commissionId);
    if (!Number.isInteger(item.amount) || item.amount <= 0) {
      throw new AppError('VALIDATION', 'Nominal pembayaran harus bilangan bulat lebih dari 0');
    }
  }
  const paymentDate = toMillis(input.paymentDate);
  if (paymentDate === undefined) throw new AppError('VALIDATION', 'Tanggal pembayaran wajib diisi');
  if (paymentDate > Date.now() + DAY_MS) throw new AppError('VALIDATION', 'Tanggal pembayaran tidak boleh di masa depan');
  const notes = input.notes?.trim() || null;

  const settlementId = db.sqlite.transaction((): string => {
    if (input.idempotencyKey) {
      const replay = db.sqlite
        .prepare('SELECT id FROM commission_settlements WHERE idempotency_key = ?')
        .get(input.idempotencyKey) as { id: string } | undefined;
      if (replay) return replay.id;
    }
    const reseller = db.sqlite.prepare('SELECT id, name FROM resellers WHERE id = ?').get(input.resellerId) as { id: string; name: string } | undefined;
    if (!reseller) throw new AppError('NOT_FOUND', 'Reseller tidak ditemukan');
    const duplicate = db.sqlite
      .prepare(
        `SELECT settlement_number FROM commission_settlements
         WHERE status = 'ACTIVE' AND lower(trim(payment_reference)) = lower(?)`,
      )
      .get(reference) as { settlement_number: string } | undefined;
    if (duplicate) {
      throw new AppError('CONFLICT', `Nomor referensi "${reference}" sudah dipakai pada settlement ${duplicate.settlement_number}`);
    }

    let total = 0;
    const invoiceOf = db.sqlite.prepare('SELECT invoice_number FROM sales_invoices WHERE id = ?');
    for (const item of input.items) {
      const commission = commissionById(db, item.commissionId);
      if (!commission) throw new AppError('NOT_FOUND', 'Komisi tidak ditemukan');
      const label = (invoiceOf.get(commission.invoice_id) as { invoice_number: string } | undefined)?.invoice_number ?? commission.transaction_id;
      if (commission.reseller_id !== input.resellerId) {
        throw new AppError('VALIDATION', `Invoice ${label} bukan milik reseller ${reseller.name}`);
      }
      if (commission.cancelled_at !== null) throw new AppError('VALIDATION', `Komisi invoice ${label} sudah dibatalkan`);
      const outstanding = commission.commission_amount - commissionPaidAmount(db, commission.id);
      if (outstanding <= 0) throw new AppError('CONFLICT', `Komisi invoice ${label} sudah lunas`);
      if (item.amount > outstanding) {
        throw new AppError('VALIDATION', `Pembayaran invoice ${label} (${idr(item.amount)}) melebihi komisi outstanding (${idr(outstanding)})`);
      }
      total += item.amount;
    }

    const id = randomUUID();
    const now = Date.now();
    const number = nextSettlementNumber(db, paymentDate);
    db.sqlite
      .prepare(
        `INSERT INTO commission_settlements (
           id, settlement_number, reseller_id, settlement_date, payment_method, payment_reference,
           total_amount, notes, status, idempotency_key, created_at, created_by
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?, ?)`,
      )
      .run(id, number, input.resellerId, paymentDate, input.paymentMethod, reference, total, notes, input.idempotencyKey ?? null, now, input.userId);
    const insertItem = db.sqlite.prepare(
      'INSERT INTO commission_settlement_items (id, settlement_id, commission_id, amount, created_at) VALUES (?, ?, ?, ?, ?)',
    );
    for (const item of input.items) {
      insertItem.run(randomUUID(), id, item.commissionId, item.amount, now);
      refreshCommissionStatus(db, item.commissionId);
    }
    const journalId = postJournal(db, {
      entryDate: paymentDate,
      description: `Pembayaran komisi ${reseller.name} ${number} (ref ${reference})`,
      sourceType: JOURNAL_SOURCE.SETTLEMENT,
      sourceId: id,
      userId: input.userId,
      lines: [
        { accountCode: LEDGER_ACCOUNTS.COMMISSION_PAYABLE, debit: total, memo: 'Pelunasan utang komisi' },
        { accountCode: cashAccountFor(input.paymentMethod), credit: total, memo: `Pembayaran ${input.paymentMethod}` },
      ],
    });
    db.sqlite.prepare('UPDATE commission_settlements SET journal_entry_id = ? WHERE id = ?').run(journalId, id);
    logAudit(db, {
      userId: input.userId,
      action: 'commission_settlement.created',
      entity: 'commission_settlement',
      entityId: id,
      detail: JSON.stringify({
        settlementNumber: number,
        resellerId: input.resellerId,
        total,
        paymentMethod: input.paymentMethod,
        paymentReference: reference,
        items: input.items,
        journalId,
      }),
    });
    return id;
  }).immediate();

  return getSettlement(db, settlementId);
}

export function cancelSettlement(db: AppDatabase, input: { settlementId: string; reason: string; userId: string }): SettlementRecord {
  const reason = input.reason.trim();
  if (reason.length < 3) throw new AppError('VALIDATION', 'Alasan pembatalan wajib diisi (minimal 3 karakter)');
  db.sqlite.transaction(() => {
    const settlement = db.sqlite
      .prepare('SELECT id, settlement_number, status, journal_entry_id, total_amount FROM commission_settlements WHERE id = ?')
      .get(input.settlementId) as { id: string; settlement_number: string; status: string; journal_entry_id: string | null; total_amount: number } | undefined;
    if (!settlement) throw new AppError('NOT_FOUND', 'Settlement tidak ditemukan');
    if (settlement.status !== 'ACTIVE') throw new AppError('CONFLICT', 'Settlement sudah dibatalkan');
    const now = Date.now();
    const updated = db.sqlite
      .prepare(
        `UPDATE commission_settlements
         SET status = 'CANCELLED', cancelled_at = ?, cancelled_by = ?, cancel_reason = ?
         WHERE id = ? AND status = 'ACTIVE'`,
      )
      .run(now, input.userId, reason, settlement.id);
    if (updated.changes !== 1) throw new AppError('CONFLICT', 'Settlement sudah dibatalkan');
    let reversalId: string | null = null;
    if (settlement.journal_entry_id) {
      reversalId = reverseJournal(db, settlement.journal_entry_id, {
        description: `Pembatalan settlement ${settlement.settlement_number} (${reason})`,
        userId: input.userId,
      });
      db.sqlite.prepare('UPDATE commission_settlements SET reversal_journal_entry_id = ? WHERE id = ?').run(reversalId, settlement.id);
    }
    const commissionIds = db.sqlite
      .prepare('SELECT commission_id FROM commission_settlement_items WHERE settlement_id = ?')
      .all(settlement.id) as { commission_id: string }[];
    for (const row of commissionIds) refreshCommissionStatus(db, row.commission_id);
    logAudit(db, {
      userId: input.userId,
      action: 'commission_settlement.cancelled',
      entity: 'commission_settlement',
      entityId: settlement.id,
      detail: JSON.stringify({ settlementNumber: settlement.settlement_number, total: settlement.total_amount, reason, reversalJournalId: reversalId }),
    });
  }).immediate();
  return getSettlement(db, input.settlementId);
}

export function getSettlement(db: AppDatabase, id: string): SettlementRecord {
  const row = db.sqlite
    .prepare(
      `SELECT s.*, r.code AS reseller_code, r.name AS reseller_name, u.name AS created_by_name,
              je.entry_number AS journal_number, rje.entry_number AS reversal_number
       FROM commission_settlements s
       JOIN resellers r ON r.id = s.reseller_id
       LEFT JOIN users u ON u.id = s.created_by
       LEFT JOIN journal_entries je ON je.id = s.journal_entry_id
       LEFT JOIN journal_entries rje ON rje.id = s.reversal_journal_entry_id
       WHERE s.id = ?`,
    )
    .get(id) as any;
  if (!row) throw new AppError('NOT_FOUND', 'Settlement tidak ditemukan');
  const items = db.sqlite
    .prepare(
      `SELECT i.commission_id, i.amount, rc.commission_amount, si.invoice_number, t.transaction_number, t.created_at AS transaction_date
       FROM commission_settlement_items i
       JOIN reseller_commissions rc ON rc.id = i.commission_id
       JOIN sales_invoices si ON si.id = rc.invoice_id
       JOIN transactions t ON t.id = rc.transaction_id
       WHERE i.settlement_id = ?
       ORDER BY t.created_at`,
    )
    .all(id) as any[];
  return {
    id: row.id,
    settlementNumber: row.settlement_number,
    resellerId: row.reseller_id,
    resellerCode: row.reseller_code,
    resellerName: row.reseller_name,
    settlementDate: row.settlement_date,
    paymentMethod: row.payment_method,
    paymentReference: row.payment_reference,
    totalAmount: row.total_amount,
    notes: row.notes,
    status: row.status,
    journalEntryId: row.journal_entry_id,
    journalEntryNumber: row.journal_number ?? null,
    reversalJournalEntryId: row.reversal_journal_entry_id,
    reversalJournalEntryNumber: row.reversal_number ?? null,
    createdAt: row.created_at,
    createdByName: row.created_by_name ?? null,
    cancelledAt: row.cancelled_at,
    cancelReason: row.cancel_reason,
    items: items.map((item) => ({
      commissionId: item.commission_id,
      invoiceNumber: item.invoice_number,
      transactionNumber: item.transaction_number,
      transactionDate: toMs(item.transaction_date),
      commissionAmount: item.commission_amount,
      amount: item.amount,
    })),
  };
}

export type SettlementListRow = Omit<SettlementRecord, 'items'> & { itemCount: number };

export function listSettlements(
  db: AppDatabase,
  filters: CommissionFilters & { status?: 'ACTIVE' | 'CANCELLED' } = {},
): SettlementListRow[] {
  const clauses: string[] = [];
  const params: (string | number)[] = [];
  const start = toMillis(filters.startDate);
  const end = toMillis(filters.endDate, true);
  if (start !== undefined) {
    clauses.push('s.settlement_date >= ?');
    params.push(start);
  }
  if (end !== undefined) {
    clauses.push('s.settlement_date <= ?');
    params.push(end);
  }
  if (filters.resellerId) {
    clauses.push('s.reseller_id = ?');
    params.push(filters.resellerId);
  }
  if (filters.status) {
    clauses.push('s.status = ?');
    params.push(filters.status);
  }
  const search = filters.search?.trim();
  if (search) {
    clauses.push('(r.name LIKE ? OR r.code LIKE ? OR s.settlement_number LIKE ? OR s.payment_reference LIKE ?)');
    params.push(`%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`);
  }
  const rows = db.sqlite
    .prepare(
      `SELECT s.*, r.code AS reseller_code, r.name AS reseller_name, u.name AS created_by_name,
              je.entry_number AS journal_number, rje.entry_number AS reversal_number,
              (SELECT COUNT(*) FROM commission_settlement_items i WHERE i.settlement_id = s.id) AS item_count
       FROM commission_settlements s
       JOIN resellers r ON r.id = s.reseller_id
       LEFT JOIN users u ON u.id = s.created_by
       LEFT JOIN journal_entries je ON je.id = s.journal_entry_id
       LEFT JOIN journal_entries rje ON rje.id = s.reversal_journal_entry_id
       ${clauses.length ? `WHERE ${clauses.join(' AND ')}` : ''}
       ORDER BY s.settlement_date DESC, s.created_at DESC
       LIMIT 1000`,
    )
    .all(...params) as any[];
  return rows.map((row) => ({
    id: row.id,
    settlementNumber: row.settlement_number,
    resellerId: row.reseller_id,
    resellerCode: row.reseller_code,
    resellerName: row.reseller_name,
    settlementDate: row.settlement_date,
    paymentMethod: row.payment_method,
    paymentReference: row.payment_reference,
    totalAmount: row.total_amount,
    notes: row.notes,
    status: row.status,
    journalEntryId: row.journal_entry_id,
    journalEntryNumber: row.journal_number ?? null,
    reversalJournalEntryId: row.reversal_journal_entry_id,
    reversalJournalEntryNumber: row.reversal_number ?? null,
    createdAt: row.created_at,
    createdByName: row.created_by_name ?? null,
    cancelledAt: row.cancelled_at,
    cancelReason: row.cancel_reason,
    itemCount: row.item_count,
  }));
}

// ---------------------------------------------------------------------------
// read models
// ---------------------------------------------------------------------------

type CommissionJoinedRow = {
  id: string;
  invoice_id: string;
  transaction_id: string;
  reseller_id: string;
  reseller_code: string;
  reseller_name: string;
  commission_amount: number;
  status: string;
  cancelled_at: number | null;
  cancel_reason: string | null;
  invoice_number: string;
  invoice_amount: number;
  net_amount: number;
  transaction_number: string;
  transaction_date: string;
  pos_amount: number;
  total_amount: number;
  payment_method: string;
  customer_id: string | null;
  customer_name: string | null;
  paid_amount: number;
};

function queryCommissionRows(db: AppDatabase, filters: CommissionFilters & { commissionId?: string }): CommissionJoinedRow[] {
  const clauses = ['rc.commission_amount > 0', "t.status = 'completed'"];
  const params: (string | number)[] = [];
  const start = toMillis(filters.startDate);
  const end = toMillis(filters.endDate, true);
  if (start !== undefined) {
    clauses.push(`${msExpression('t.created_at')} >= ?`);
    params.push(start);
  }
  if (end !== undefined) {
    clauses.push(`${msExpression('t.created_at')} <= ?`);
    params.push(end);
  }
  if (filters.resellerId) {
    clauses.push('rc.reseller_id = ?');
    params.push(filters.resellerId);
  }
  if (filters.commissionId) {
    clauses.push('rc.id = ?');
    params.push(filters.commissionId);
  }
  const search = filters.search?.trim();
  if (search) {
    clauses.push('(r.name LIKE ? OR r.code LIKE ? OR si.invoice_number LIKE ? OR t.transaction_number LIKE ?)');
    params.push(`%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`);
  }
  return db.sqlite
    .prepare(
      `SELECT rc.id, rc.invoice_id, rc.transaction_id, rc.reseller_id, r.code AS reseller_code, r.name AS reseller_name,
              rc.commission_amount, rc.status, rc.cancelled_at, rc.cancel_reason,
              si.invoice_number, si.invoice_amount, si.net_amount,
              t.transaction_number, t.created_at AS transaction_date, t.pos_amount, t.total_amount, t.payment_method,
              t.customer_id, c.name AS customer_name,
              COALESCE((
                SELECT SUM(i.amount) FROM commission_settlement_items i
                JOIN commission_settlements s ON s.id = i.settlement_id
                WHERE i.commission_id = rc.id AND s.status = 'ACTIVE'
              ), 0) AS paid_amount
       FROM reseller_commissions rc
       JOIN resellers r ON r.id = rc.reseller_id
       JOIN sales_invoices si ON si.id = rc.invoice_id
       JOIN transactions t ON t.id = rc.transaction_id
       LEFT JOIN customers c ON c.id = t.customer_id
       WHERE ${clauses.join(' AND ')}
       ORDER BY t.created_at DESC`,
    )
    .all(...params) as CommissionJoinedRow[];
}

/** Commission that is still owed: zero for cancelled commissions. */
function effectiveCommission(row: { commission_amount: number; cancelled_at: number | null }): number {
  return row.cancelled_at !== null ? 0 : row.commission_amount;
}

export type CommissionListRow = {
  id: string;
  invoiceId: string;
  invoiceNumber: string;
  transactionId: string;
  transactionNumber: string;
  transactionDate: number;
  resellerId: string;
  resellerCode: string;
  resellerName: string;
  customerName: string | null;
  posAmount: number;
  invoiceAmount: number;
  netAmount: number;
  commissionAmount: number;
  paidAmount: number;
  outstandingAmount: number;
  status: CommissionStatus;
  cancelReason: string | null;
};

function toCommissionListRow(row: CommissionJoinedRow): CommissionListRow {
  const owed = effectiveCommission(row);
  const paid = int(row.paid_amount);
  return {
    id: row.id,
    invoiceId: row.invoice_id,
    invoiceNumber: row.invoice_number,
    transactionId: row.transaction_id,
    transactionNumber: row.transaction_number,
    transactionDate: toMs(row.transaction_date),
    resellerId: row.reseller_id,
    resellerCode: row.reseller_code,
    resellerName: row.reseller_name,
    customerName: row.customer_name,
    posAmount: int(row.pos_amount || row.total_amount),
    invoiceAmount: int(row.invoice_amount),
    netAmount: int(row.net_amount),
    commissionAmount: int(row.commission_amount),
    paidAmount: paid,
    outstandingAmount: Math.max(0, owed - paid),
    status: deriveCommissionStatus(row.commission_amount, paid, row.cancelled_at !== null),
    cancelReason: row.cancel_reason,
  };
}

export function listCommissions(
  db: AppDatabase,
  filters: CommissionFilters & { view?: 'unpaid' | 'paid' | 'all'; commissionId?: string } = {},
): CommissionListRow[] {
  const rows = queryCommissionRows(db, filters).map(toCommissionListRow);
  if (filters.view === 'unpaid') return rows.filter((row) => row.status === 'PENDING' || row.status === 'PARTIALLY_PAID');
  if (filters.view === 'paid') return rows.filter((row) => row.status === 'PAID');
  return rows;
}

export type ResellerPerformanceRow = {
  resellerId: string;
  resellerCode: string;
  resellerName: string;
  transactionCount: number;
  totalPosAmount: number;
  totalInvoiceAmount: number;
  totalCommission: number;
  paidCommission: number;
  outstandingCommission: number;
  netStoreAmount: number;
  salesSharePct: number;
  rank: number;
};

function aggregateByReseller(rows: CommissionListRow[]): ResellerPerformanceRow[] {
  const map = new Map<string, ResellerPerformanceRow>();
  for (const row of rows) {
    let agg = map.get(row.resellerId);
    if (!agg) {
      agg = {
        resellerId: row.resellerId,
        resellerCode: row.resellerCode,
        resellerName: row.resellerName,
        transactionCount: 0,
        totalPosAmount: 0,
        totalInvoiceAmount: 0,
        totalCommission: 0,
        paidCommission: 0,
        outstandingCommission: 0,
        netStoreAmount: 0,
        salesSharePct: 0,
        rank: 0,
      };
      map.set(row.resellerId, agg);
    }
    agg.transactionCount += 1;
    agg.totalPosAmount += row.posAmount;
    agg.totalInvoiceAmount += row.invoiceAmount;
    agg.totalCommission += row.status === 'CANCELLED' ? 0 : row.commissionAmount;
    agg.paidCommission += row.paidAmount;
    agg.outstandingCommission += row.outstandingAmount;
    agg.netStoreAmount += row.netAmount;
  }
  const result = [...map.values()].sort((a, b) => b.totalInvoiceAmount - a.totalInvoiceAmount);
  const grand = result.reduce((sum, row) => sum + row.totalInvoiceAmount, 0);
  result.forEach((row, index) => {
    row.rank = index + 1;
    row.salesSharePct = grand > 0 ? Math.round((row.totalInvoiceAmount / grand) * 1000) / 10 : 0;
  });
  return result;
}

export function getResellerPerformance(db: AppDatabase, filters: CommissionFilters = {}): ResellerPerformanceRow[] {
  return aggregateByReseller(listCommissions(db, { ...filters, view: 'all' }));
}

export type CommissionDashboard = {
  kpis: {
    totalResellerSales: number;
    totalPosAmount: number;
    totalInvoices: number;
    totalCommission: number;
    outstandingCommission: number;
    paidCommission: number;
    totalNetStoreAmount: number;
    resellerCount: number;
  };
  granularity: 'day' | 'month';
  salesByReseller: { resellerId: string; resellerCode: string; resellerName: string; invoiceAmount: number; commission: number }[];
  commissionByPeriod: { period: string; commission: number; paid: number }[];
  commissionPayments: { period: string; amount: number; count: number }[];
};

export function getCommissionDashboard(db: AppDatabase, filters: CommissionFilters = {}): CommissionDashboard {
  const rows = listCommissions(db, { ...filters, view: 'all' });
  const perReseller = aggregateByReseller(rows);
  const start = toMillis(filters.startDate);
  const end = toMillis(filters.endDate, true);
  const granularity = chooseGranularity(start, end);

  const byPeriod = new Map<string, { commission: number; paid: number }>();
  for (const row of rows) {
    const key = periodKey(row.transactionDate, granularity);
    const bucket = byPeriod.get(key) ?? { commission: 0, paid: 0 };
    bucket.commission += row.status === 'CANCELLED' ? 0 : row.commissionAmount;
    bucket.paid += row.paidAmount;
    byPeriod.set(key, bucket);
  }

  const settlements = listSettlements(db, { startDate: filters.startDate, endDate: filters.endDate, resellerId: filters.resellerId, search: filters.search, status: 'ACTIVE' });
  const payments = new Map<string, { amount: number; count: number }>();
  for (const settlement of settlements) {
    const key = periodKey(settlement.settlementDate, granularity);
    const bucket = payments.get(key) ?? { amount: 0, count: 0 };
    bucket.amount += settlement.totalAmount;
    bucket.count += 1;
    payments.set(key, bucket);
  }

  const totalCommission = perReseller.reduce((sum, row) => sum + row.totalCommission, 0);
  const paidCommission = perReseller.reduce((sum, row) => sum + row.paidCommission, 0);
  return {
    kpis: {
      totalResellerSales: perReseller.reduce((sum, row) => sum + row.totalInvoiceAmount, 0),
      totalPosAmount: perReseller.reduce((sum, row) => sum + row.totalPosAmount, 0),
      totalInvoices: rows.length,
      totalCommission,
      outstandingCommission: perReseller.reduce((sum, row) => sum + row.outstandingCommission, 0),
      paidCommission,
      totalNetStoreAmount: perReseller.reduce((sum, row) => sum + row.netStoreAmount, 0),
      resellerCount: perReseller.length,
    },
    granularity,
    salesByReseller: perReseller.slice(0, 10).map((row) => ({
      resellerId: row.resellerId,
      resellerCode: row.resellerCode,
      resellerName: row.resellerName,
      invoiceAmount: row.totalInvoiceAmount,
      commission: row.totalCommission,
    })),
    commissionByPeriod: [...byPeriod.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([period, value]) => ({ period, ...value })),
    commissionPayments: [...payments.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([period, value]) => ({ period, ...value })),
  };
}

export type ResellerDetail = {
  reseller: ResellerRecord;
  summary: ResellerPerformanceRow | null;
  transactions: CommissionListRow[];
  commissionHistory: {
    settlementId: string;
    settlementNumber: string;
    settlementDate: number;
    paymentMethod: string;
    paymentReference: string;
    status: 'ACTIVE' | 'CANCELLED';
    invoiceNumber: string;
    amount: number;
  }[];
};

export function getResellerDetail(db: AppDatabase, resellerId: string, filters: CommissionFilters = {}): ResellerDetail {
  const reseller = db.sqlite.prepare('SELECT id, code, name, status, created_at FROM resellers WHERE id = ?').get(resellerId) as
    | { id: string; code: string; name: string; status: string; created_at: number }
    | undefined;
  if (!reseller) throw new AppError('NOT_FOUND', 'Reseller tidak ditemukan');
  const transactions = listCommissions(db, { ...filters, resellerId, view: 'all', search: undefined });
  const history = db.sqlite
    .prepare(
      `SELECT s.id, s.settlement_number, s.settlement_date, s.payment_method, s.payment_reference, s.status,
              si.invoice_number, i.amount
       FROM commission_settlement_items i
       JOIN commission_settlements s ON s.id = i.settlement_id
       JOIN reseller_commissions rc ON rc.id = i.commission_id
       JOIN sales_invoices si ON si.id = rc.invoice_id
       WHERE s.reseller_id = ?
       ORDER BY s.settlement_date DESC, s.settlement_number DESC`,
    )
    .all(resellerId) as any[];
  return {
    reseller: { id: reseller.id, code: reseller.code, name: reseller.name, status: reseller.status, createdAt: reseller.created_at },
    summary: aggregateByReseller(transactions)[0] ?? null,
    transactions,
    commissionHistory: history.map((row) => ({
      settlementId: row.id,
      settlementNumber: row.settlement_number,
      settlementDate: row.settlement_date,
      paymentMethod: row.payment_method,
      paymentReference: row.payment_reference,
      status: row.status,
      invoiceNumber: row.invoice_number,
      amount: row.amount,
    })),
  };
}

// ---------------------------------------------------------------------------
// reconciliation
// ---------------------------------------------------------------------------

function nonCreditPaid(paymentsJson: string | null): number {
  try {
    const payments = paymentsJson ? JSON.parse(paymentsJson) : [];
    return Array.isArray(payments)
      ? payments
          .filter((payment: any) => String(payment.method).toLowerCase() !== 'credit')
          .reduce((sum: number, payment: any) => sum + Math.max(0, Math.round(Number(payment.amount) || 0)), 0)
      : 0;
  } catch {
    return 0;
  }
}

/**
 * Company (customer) payment per sales invoice. Uses exactly the rule of the customer
 * receivables window (customer.ts getCustomerWindowDashboard) so both screens agree:
 * non-credit tender lines at POS, plus the customer's recorded payments allocated over
 * that customer's invoices newest-first. Commission payments never enter this figure.
 */
function companyPaidByInvoice(db: AppDatabase): Map<string, number> {
  const invoices = db.sqlite
    .prepare(
      `SELECT si.id, si.customer_id, si.invoice_amount, t.payments_json
       FROM sales_invoices si JOIN transactions t ON t.id = si.transaction_id
       ORDER BY si.created_at DESC`,
    )
    .all() as { id: string; customer_id: string | null; invoice_amount: number; payments_json: string | null }[];
  const manualByCustomer = new Map<string, number>();
  for (const row of db.sqlite
    .prepare(
      `SELECT customer_id, COALESCE(SUM(ABS(amount)), 0) AS total
       FROM customer_transactions WHERE transaction_type = 'payment' GROUP BY customer_id`,
    )
    .all() as { customer_id: string; total: number }[]) {
    manualByCustomer.set(row.customer_id, Math.max(0, Math.round(row.total)));
  }
  const paid = new Map<string, number>();
  for (const invoice of invoices) {
    const invoiceAmount = Math.round(invoice.invoice_amount);
    const direct = Math.min(invoiceAmount, nonCreditPaid(invoice.payments_json));
    let manual = 0;
    if (invoice.customer_id) {
      const remaining = manualByCustomer.get(invoice.customer_id) ?? 0;
      manual = Math.min(Math.max(0, invoiceAmount - direct), remaining);
      manualByCustomer.set(invoice.customer_id, remaining - manual);
    }
    paid.set(invoice.id, Math.min(invoiceAmount, direct + manual));
  }
  return paid;
}

export function reconciliationIndicator(input: {
  companyOutstanding: number;
  companyPaid: number;
  commissionOutstanding: number;
  commissionPaid: number;
}): ReconciliationIndicator {
  if (input.companyOutstanding === 0 && input.commissionOutstanding === 0) return 'MATCHED';
  if (input.companyPaid > 0 || input.commissionPaid > 0) return 'PARTIALLY_MATCHED';
  return 'UNMATCHED';
}

export type ReconciliationRow = {
  invoiceId: string;
  invoiceNumber: string;
  transactionNumber: string;
  transactionDate: number;
  customerName: string | null;
  resellerId: string | null;
  resellerCode: string | null;
  resellerName: string | null;
  invoiceAmount: number;
  companyPaid: number;
  companyOutstanding: number;
  companyStatus: 'PAID' | 'PARTIAL' | 'UNPAID';
  commissionAmount: number;
  commissionPaid: number;
  commissionOutstanding: number;
  commissionStatus: CommissionStatus;
  netStoreAmount: number;
  valueConsistent: boolean;
  indicator: ReconciliationIndicator;
};

export type ReconciliationReport = {
  rows: ReconciliationRow[];
  summary: Record<ReconciliationIndicator, number> & {
    invoiceTotal: number;
    companyPaidTotal: number;
    commissionTotal: number;
    commissionPaidTotal: number;
    commissionOutstandingTotal: number;
    netStoreTotal: number;
    inconsistentCount: number;
  };
  ledger: ReturnType<typeof getLedgerBalanceCheck>;
};

export function getReconciliation(
  db: AppDatabase,
  filters: CommissionFilters & { indicator?: ReconciliationIndicator; resellerOnly?: boolean } = {},
): ReconciliationReport {
  const clauses = ["t.status = 'completed'"];
  const params: (string | number)[] = [];
  const start = toMillis(filters.startDate);
  const end = toMillis(filters.endDate, true);
  if (start !== undefined) {
    clauses.push(`${msExpression('t.created_at')} >= ?`);
    params.push(start);
  }
  if (end !== undefined) {
    clauses.push(`${msExpression('t.created_at')} <= ?`);
    params.push(end);
  }
  if (filters.resellerId) {
    clauses.push('rc.reseller_id = ?');
    params.push(filters.resellerId);
  }
  if (filters.resellerOnly) clauses.push('rc.commission_amount > 0');
  const search = filters.search?.trim();
  if (search) {
    clauses.push('(si.invoice_number LIKE ? OR t.transaction_number LIKE ? OR r.name LIKE ? OR r.code LIKE ? OR c.name LIKE ?)');
    params.push(`%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`);
  }
  const raw = db.sqlite
    .prepare(
      `SELECT si.id AS invoice_id, si.invoice_number, si.invoice_amount, si.net_amount,
              t.transaction_number, t.created_at AS transaction_date,
              c.name AS customer_name,
              rc.reseller_id, r.code AS reseller_code, r.name AS reseller_name,
              COALESCE(rc.commission_amount, 0) AS commission_amount, rc.cancelled_at,
              COALESCE((
                SELECT SUM(i.amount) FROM commission_settlement_items i
                JOIN commission_settlements s ON s.id = i.settlement_id
                WHERE i.commission_id = rc.id AND s.status = 'ACTIVE'
              ), 0) AS commission_paid
       FROM sales_invoices si
       JOIN transactions t ON t.id = si.transaction_id
       LEFT JOIN customers c ON c.id = t.customer_id
       LEFT JOIN reseller_commissions rc ON rc.invoice_id = si.id
       LEFT JOIN resellers r ON r.id = rc.reseller_id
       WHERE ${clauses.join(' AND ')}
       ORDER BY t.created_at DESC
       LIMIT 5000`,
    )
    .all(...params) as any[];

  const companyPaid = companyPaidByInvoice(db);
  const rows: ReconciliationRow[] = raw.map((row) => {
    const invoiceAmount = int(row.invoice_amount);
    const paidCompany = companyPaid.get(row.invoice_id) ?? 0;
    const companyOutstanding = Math.max(0, invoiceAmount - paidCompany);
    const commissionAmount = int(row.commission_amount);
    const cancelled = row.cancelled_at !== null && row.cancelled_at !== undefined;
    const commissionPaid = int(row.commission_paid);
    const commissionOutstanding = Math.max(0, (cancelled ? 0 : commissionAmount) - commissionPaid);
    const netStoreAmount = int(row.net_amount);
    return {
      invoiceId: row.invoice_id,
      invoiceNumber: row.invoice_number,
      transactionNumber: row.transaction_number,
      transactionDate: toMs(row.transaction_date),
      customerName: row.customer_name ?? null,
      resellerId: commissionAmount > 0 ? row.reseller_id : null,
      resellerCode: commissionAmount > 0 ? row.reseller_code : null,
      resellerName: commissionAmount > 0 ? row.reseller_name : null,
      invoiceAmount,
      companyPaid: paidCompany,
      companyOutstanding,
      companyStatus: companyOutstanding === 0 ? 'PAID' : paidCompany > 0 ? 'PARTIAL' : 'UNPAID',
      commissionAmount,
      commissionPaid,
      commissionOutstanding,
      commissionStatus: deriveCommissionStatus(commissionAmount, commissionPaid, cancelled),
      netStoreAmount,
      valueConsistent: invoiceAmount - commissionAmount === netStoreAmount,
      indicator: reconciliationIndicator({ companyOutstanding, companyPaid: paidCompany, commissionOutstanding, commissionPaid }),
    };
  });
  const filtered = filters.indicator ? rows.filter((row) => row.indicator === filters.indicator) : rows;
  const summary = {
    MATCHED: 0,
    PARTIALLY_MATCHED: 0,
    UNMATCHED: 0,
    invoiceTotal: 0,
    companyPaidTotal: 0,
    commissionTotal: 0,
    commissionPaidTotal: 0,
    commissionOutstandingTotal: 0,
    netStoreTotal: 0,
    inconsistentCount: 0,
  };
  for (const row of rows) {
    summary[row.indicator] += 1;
    summary.invoiceTotal += row.invoiceAmount;
    summary.companyPaidTotal += row.companyPaid;
    summary.commissionTotal += row.commissionStatus === 'CANCELLED' ? 0 : row.commissionAmount;
    summary.commissionPaidTotal += row.commissionPaid;
    summary.commissionOutstandingTotal += row.commissionOutstanding;
    summary.netStoreTotal += row.netStoreAmount;
    if (!row.valueConsistent) summary.inconsistentCount += 1;
  }
  return { rows: filtered, summary, ledger: getLedgerBalanceCheck(db) };
}

// ---------------------------------------------------------------------------
// profitability
// ---------------------------------------------------------------------------

export type ProfitabilityRow = {
  resellerId: string;
  resellerCode: string;
  resellerName: string;
  transactionCount: number;
  grossInvoiceSales: number;
  posAmount: number;
  resellerCommission: number;
  /** null when any sold item has no recorded cost (HPP) — profit is then reported as N/A. */
  cogs: number | null;
  grossProfitBeforeCommission: number | null;
  grossProfitAfterCommission: number | null;
  profitMarginPct: number | null;
  missingCostItems: number;
};

function profitFields(invoice: number, commission: number, cogs: number | null) {
  if (cogs === null) {
    return { grossProfitBeforeCommission: null, grossProfitAfterCommission: null, profitMarginPct: null };
  }
  const before = invoice - cogs;
  const after = before - commission;
  return {
    grossProfitBeforeCommission: before,
    grossProfitAfterCommission: after,
    profitMarginPct: invoice > 0 ? Math.round((after / invoice) * 1000) / 10 : null,
  };
}

export function getResellerProfitability(db: AppDatabase, filters: CommissionFilters = {}): { rows: ProfitabilityRow[]; totals: Omit<ProfitabilityRow, 'resellerId' | 'resellerCode' | 'resellerName'> } {
  const commissions = listCommissions(db, { ...filters, view: 'all' });
  // Historical COGS captured per sale line (transaction_items.cost, migration 007).
  const cogsByTransaction = new Map<string, { cogs: number; missing: number }>();
  const cogsQuery = db.sqlite.prepare(
    `SELECT COALESCE(SUM(CASE WHEN cost > 0 THEN cost * quantity ELSE 0 END), 0) AS cogs,
            SUM(CASE WHEN cost IS NULL OR cost <= 0 THEN 1 ELSE 0 END) AS missing,
            COUNT(*) AS lines
     FROM transaction_items WHERE transaction_id = ?`,
  );
  for (const row of commissions) {
    if (cogsByTransaction.has(row.transactionId)) continue;
    const result = cogsQuery.get(row.transactionId) as { cogs: number; missing: number | null; lines: number };
    cogsByTransaction.set(row.transactionId, {
      cogs: Math.round(result.cogs),
      missing: result.lines === 0 ? 1 : int(result.missing),
    });
  }
  const map = new Map<string, ProfitabilityRow & { cogsSum: number }>();
  for (const row of commissions) {
    let agg = map.get(row.resellerId);
    if (!agg) {
      agg = {
        resellerId: row.resellerId,
        resellerCode: row.resellerCode,
        resellerName: row.resellerName,
        transactionCount: 0,
        grossInvoiceSales: 0,
        posAmount: 0,
        resellerCommission: 0,
        cogs: null,
        grossProfitBeforeCommission: null,
        grossProfitAfterCommission: null,
        profitMarginPct: null,
        missingCostItems: 0,
        cogsSum: 0,
      };
      map.set(row.resellerId, agg);
    }
    const cost = cogsByTransaction.get(row.transactionId)!;
    agg.transactionCount += 1;
    agg.grossInvoiceSales += row.invoiceAmount;
    agg.posAmount += row.posAmount;
    agg.resellerCommission += row.status === 'CANCELLED' ? 0 : row.commissionAmount;
    agg.missingCostItems += cost.missing;
    agg.cogsSum += cost.cogs;
  }
  const rows: ProfitabilityRow[] = [...map.values()]
    .map(({ cogsSum, ...row }) => {
      const cogs = row.missingCostItems > 0 ? null : cogsSum;
      return { ...row, cogs, ...profitFields(row.grossInvoiceSales, row.resellerCommission, cogs) };
    })
    .sort((a, b) => b.grossInvoiceSales - a.grossInvoiceSales);

  const grossInvoiceSales = rows.reduce((sum, row) => sum + row.grossInvoiceSales, 0);
  const resellerCommission = rows.reduce((sum, row) => sum + row.resellerCommission, 0);
  const missingCostItems = rows.reduce((sum, row) => sum + row.missingCostItems, 0);
  const cogs = missingCostItems > 0 ? null : rows.reduce((sum, row) => sum + (row.cogs ?? 0), 0);
  return {
    rows,
    totals: {
      transactionCount: rows.reduce((sum, row) => sum + row.transactionCount, 0),
      grossInvoiceSales,
      posAmount: rows.reduce((sum, row) => sum + row.posAmount, 0),
      resellerCommission,
      cogs,
      missingCostItems,
      ...profitFields(grossInvoiceSales, resellerCommission, cogs),
    },
  };
}

// ---------------------------------------------------------------------------
// dashboard recent orders
// ---------------------------------------------------------------------------

export type RecentOrderRow = {
  transactionId: string;
  transactionNumber: string;
  invoiceNumber: string | null;
  createdAt: string;
  paymentMethod: string;
  status: string;
  posAmount: number;
  invoiceAmount: number;
  /** null when the sale has no reseller (rendered as "-"). Read from the stored Dual Value figure, never recomputed. */
  resellerCommission: number | null;
  resellerName: string | null;
  commissionStatus: CommissionStatus | null;
};

export function listRecentOrders(db: AppDatabase, limit = 10): RecentOrderRow[] {
  const rows = db.sqlite
    .prepare(
      `SELECT t.id, t.transaction_number, t.created_at, t.payment_method, t.status, t.total_amount,
              t.pos_amount, t.invoice_amount, t.reseller_commission,
              si.invoice_number, rc.commission_amount, rc.status AS commission_status, r.name AS reseller_name
       FROM transactions t
       LEFT JOIN sales_invoices si ON si.transaction_id = t.id
       LEFT JOIN reseller_commissions rc ON rc.invoice_id = si.id
       LEFT JOIN resellers r ON r.id = rc.reseller_id
       ORDER BY t.created_at DESC
       LIMIT ?`,
    )
    .all(Math.min(Math.max(Math.round(limit), 1), 100)) as any[];
  return rows.map((row) => {
    const hasReseller = int(row.reseller_commission) > 0 && !!row.reseller_name;
    return {
      transactionId: row.id,
      transactionNumber: row.transaction_number,
      invoiceNumber: row.invoice_number ?? null,
      createdAt: row.created_at,
      paymentMethod: row.payment_method,
      status: row.status,
      posAmount: int(row.pos_amount || row.total_amount),
      invoiceAmount: int(row.invoice_amount || row.total_amount),
      resellerCommission: hasReseller ? int(row.reseller_commission) : null,
      resellerName: hasReseller ? row.reseller_name : null,
      commissionStatus: hasReseller ? (row.commission_status as CommissionStatus) : null,
    };
  });
}
