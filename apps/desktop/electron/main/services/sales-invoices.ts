import { randomUUID } from 'node:crypto';
import type { AppDatabase } from '../db/open';
import { AppError } from '../errors';
import { logAudit } from './audit';
import { assertCommissionEditable, syncCommissionLedger } from './reseller-commission';

export type SalesInvoiceRecord = {
  id: string;
  invoiceNumber: string;
  transactionId: string;
  customerId: string | null;
  posAmount: number;
  invoiceAmount: number;
  resellerCommission: number;
  netAmount: number;
  resellerName: string | null;
  status: string;
  createdAt: number;
  updatedAt: number;
};

function assertInvoiceValues(posAmount: number, invoiceAmount: number, commission: number): void {
  if (!Number.isInteger(invoiceAmount) || invoiceAmount < 0) {
    throw new AppError('VALIDATION', 'Nilai invoice tidak valid');
  }
  if (!Number.isInteger(commission) || commission < 0) {
    throw new AppError('VALIDATION', 'Komisi reseller tidak valid');
  }
  if (commission > invoiceAmount) {
    throw new AppError('VALIDATION', 'Komisi reseller tidak boleh melebihi nilai invoice');
  }
  const netAmount = invoiceAmount - commission;
  if (netAmount !== posAmount) {
    throw new AppError(
      'VALIDATION',
      `Nilai invoice dikurangi komisi reseller harus sama dengan total POS. Selisih: ${netAmount > posAmount ? 'kelebihan' : 'kekurangan'} Rp ${Math.abs(netAmount - posAmount).toLocaleString('id-ID')}.`,
    );
  }
}

function invoiceNumber(db: AppDatabase): string {
  const now = new Date();
  const prefix = `INV-${now.toISOString().slice(0, 10).replace(/-/g, '')}`;
  const row = db.sqlite
    .prepare('SELECT invoice_number FROM sales_invoices WHERE invoice_number LIKE ? ORDER BY invoice_number DESC LIMIT 1')
    .get(`${prefix}-%`) as { invoice_number: string } | undefined;
  const serial = row ? (Number(row.invoice_number.slice(-6)) || 0) + 1 : 1;
  return `${prefix}-${serial.toString().padStart(6, '0')}`;
}

function readInvoice(db: AppDatabase, id: string): SalesInvoiceRecord | undefined {
  const row = db.sqlite
    .prepare(
      `SELECT si.id, si.invoice_number, si.transaction_id, si.customer_id,
              si.invoice_amount, si.reseller_commission, si.net_amount,
              si.reseller_name, si.status, si.created_at, si.updated_at,
              t.pos_amount
       FROM sales_invoices si
       JOIN transactions t ON t.id = si.transaction_id
       WHERE si.id = ?`,
    )
    .get(id) as any;
  if (!row) return undefined;
  return {
    id: row.id,
    invoiceNumber: row.invoice_number,
    transactionId: row.transaction_id,
    customerId: row.customer_id,
    posAmount: Math.round(row.pos_amount),
    invoiceAmount: Math.round(row.invoice_amount),
    resellerCommission: Math.round(row.reseller_commission),
    netAmount: Math.round(row.net_amount),
    resellerName: row.reseller_name,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function ensureSalesInvoice(
  db: AppDatabase,
  input: {
    transactionId: string;
    invoiceAmount?: number;
    resellerCommission?: number;
    resellerName?: string;
    userId: string;
  },
): SalesInvoiceRecord {
  const tx = db.sqlite
    .prepare('SELECT id, customer_id, pos_amount, total_amount FROM transactions WHERE id = ?')
    .get(input.transactionId) as
    | { id: string; customer_id: string | null; pos_amount: number; total_amount: number }
    | undefined;
  if (!tx) throw new AppError('NOT_FOUND', 'Transaksi POS tidak ditemukan');

  const posAmount = Math.round(tx.pos_amount || tx.total_amount);
  const invoiceAmount = Math.round(input.invoiceAmount ?? posAmount);
  const commission = Math.round(input.resellerCommission ?? 0);
  assertInvoiceValues(posAmount, invoiceAmount, commission);

  const netAmount = invoiceAmount - commission;
  const now = Date.now();
  const existing = db.sqlite
    .prepare('SELECT id FROM sales_invoices WHERE transaction_id = ?')
    .get(input.transactionId) as { id: string } | undefined;

  return db.sqlite.transaction(() => {
    let id: string;
    if (existing) {
      id = existing.id;
      const before = readInvoice(db, id);
      assertCommissionEditable(db, id, { commission, resellerName: input.resellerName });
      db.sqlite
        .prepare(
          `UPDATE sales_invoices
           SET invoice_amount = ?, reseller_commission = ?, net_amount = ?, reseller_name = ?, customer_id = ?, updated_at = ?, updated_by = ?
           WHERE id = ?`,
        )
        .run(invoiceAmount, commission, netAmount, input.resellerName?.trim() || null, tx.customer_id, now, input.userId, id);
      db.sqlite
        .prepare(
          `INSERT INTO reseller_commissions (
             id, invoice_id, transaction_id, reseller_name, commission_amount,
             status, created_at, updated_at, created_by
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(invoice_id) DO UPDATE SET
             reseller_name = excluded.reseller_name,
             commission_amount = excluded.commission_amount,
             updated_at = excluded.updated_at`,
        )
        .run(
          randomUUID(),
          id,
          input.transactionId,
          input.resellerName?.trim() || null,
          commission,
          commission > 0 ? 'PENDING' : 'NONE',
          now,
          now,
          input.userId,
        );
      db.sqlite
        .prepare('UPDATE transactions SET invoice_amount = ?, reseller_commission = ?, net_amount = ? WHERE id = ?')
        .run(invoiceAmount, commission, netAmount, input.transactionId);
      logAudit(db, {
        userId: input.userId,
        action: 'sales_invoice.updated',
        entity: 'sales_invoice',
        entityId: id,
        detail: JSON.stringify({
          before: before ? { invoiceAmount: before.invoiceAmount, resellerCommission: before.resellerCommission, netAmount: before.netAmount } : null,
          after: { invoiceAmount, resellerCommission: commission, netAmount },
          posAmount,
        }),
      });
    } else {
      id = randomUUID();
      const number = invoiceNumber(db);
      db.sqlite
        .prepare(
          `INSERT INTO sales_invoices (
             id, invoice_number, transaction_id, customer_id, invoice_amount,
             reseller_commission, net_amount, reseller_name, status,
             created_at, updated_at, created_by, updated_by
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'issued', ?, ?, ?, ?)`,
        )
        .run(id, number, input.transactionId, tx.customer_id, invoiceAmount, commission, netAmount, input.resellerName?.trim() || null, now, now, input.userId, input.userId);
      db.sqlite
        .prepare(
          `INSERT INTO reseller_commissions (
             id, invoice_id, transaction_id, reseller_name, commission_amount,
             status, created_at, updated_at, created_by
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          randomUUID(),
          id,
          input.transactionId,
          input.resellerName?.trim() || null,
          commission,
          commission > 0 ? 'PENDING' : 'NONE',
          now,
          now,
          input.userId,
        );
      db.sqlite
        .prepare('UPDATE transactions SET pos_amount = ?, invoice_amount = ?, reseller_commission = ?, net_amount = ? WHERE id = ?')
        .run(posAmount, invoiceAmount, commission, netAmount, input.transactionId);
      logAudit(db, {
        userId: input.userId,
        action: 'sales_invoice.created',
        entity: 'sales_invoice',
        entityId: id,
        detail: JSON.stringify({ posAmount, invoiceAmount, resellerCommission: commission, netAmount }),
      });
    }
    // Reseller link, commission status and recognition journal (Dr Beban / Cr Utang Komisi).
    syncCommissionLedger(db, { invoiceId: id, userId: input.userId });
    return readInvoice(db, id)!;
  })();
}

export function getSalesInvoiceByTransaction(db: AppDatabase, transactionId: string): SalesInvoiceRecord | undefined {
  const row = db.sqlite
    .prepare('SELECT id FROM sales_invoices WHERE transaction_id = ?')
    .get(transactionId) as { id: string } | undefined;
  return row ? readInvoice(db, row.id) : undefined;
}

export function updateSalesInvoice(
  db: AppDatabase,
  input: {
    invoiceId: string;
    invoiceAmount: number;
    resellerCommission: number;
    resellerName?: string;
    userId: string;
  },
): SalesInvoiceRecord {
  const row = db.sqlite
    .prepare('SELECT transaction_id FROM sales_invoices WHERE id = ?')
    .get(input.invoiceId) as { transaction_id: string } | undefined;
  if (!row) throw new AppError('NOT_FOUND', 'Invoice penjualan tidak ditemukan');
  return ensureSalesInvoice(db, {
    transactionId: row.transaction_id,
    invoiceAmount: input.invoiceAmount,
    resellerCommission: input.resellerCommission,
    resellerName: input.resellerName,
    userId: input.userId,
  });
}

export function listSalesInvoices(db: AppDatabase, limit = 200): SalesInvoiceRecord[] {
  const rows = db.sqlite
    .prepare(
      `SELECT si.id
       FROM sales_invoices si
       ORDER BY si.created_at DESC
       LIMIT ?`,
    )
    .all(Math.min(Math.max(limit, 1), 1000)) as { id: string }[];
  return rows.map((row) => readInvoice(db, row.id)).filter((row): row is SalesInvoiceRecord => !!row);
}
