/**
 * Single source of truth for "how much of each sales invoice has been paid".
 *
 * Used by the customer receivables window, the customer payment dialog and the reseller
 * reconciliation, so all three always agree.
 *
 *   creditAmount          receivable the sale created (credit tender lines, capped at invoice amount);
 *                         this is exactly what raised customers.balance at checkout
 *   directPaid            non-credit tender at POS (capped at invoice amount)
 *   allocatedPaid         explicit allocations of ACTIVE customer_payments (migration 019)
 *   pooledPaid            unallocated payments (legacy payments before 019, plus any remainder of a
 *                         new payment) applied to the customer's invoices oldest-first
 *   receivableOutstanding creditAmount − allocatedPaid − pooledPaid
 *   companyPaid           directPaid + receivable paid, capped at invoice amount
 *
 * Voided payments contribute nothing. Commission payments to resellers never enter these figures.
 */
import type { AppDatabase } from '../db/open';

export type InvoicePaymentState = {
  invoiceId: string;
  invoiceNumber: string;
  transactionId: string;
  transactionNumber: string;
  customerId: string | null;
  invoiceDate: number;
  invoiceAmount: number;
  directPaid: number;
  creditAmount: number;
  allocatedPaid: number;
  pooledPaid: number;
  receivablePaid: number;
  receivableOutstanding: number;
  companyPaid: number;
  companyOutstanding: number;
};

function tenderSplit(paymentsJson: string | null): { direct: number; credit: number } {
  try {
    const lines = paymentsJson ? JSON.parse(paymentsJson) : [];
    if (!Array.isArray(lines)) return { direct: 0, credit: 0 };
    let direct = 0;
    let credit = 0;
    for (const line of lines) {
      const amount = Math.max(0, Math.round(Number(line?.amount) || 0));
      if (String(line?.method).toLowerCase() === 'credit') credit += amount;
      else direct += amount;
    }
    return { direct, credit };
  } catch {
    return { direct: 0, credit: 0 };
  }
}

/** Unallocated payment pool per customer: legacy payment ledger rows + unallocated remainder of active payments. */
function unallocatedPool(db: AppDatabase, customerId?: string): Map<string, number> {
  const pool = new Map<string, number>();
  const add = (id: string, value: number) => pool.set(id, (pool.get(id) ?? 0) + Math.max(0, Math.round(value)));
  const where = customerId ? 'AND ct.customer_id = ?' : '';
  const legacy = db.sqlite
    .prepare(
      `SELECT ct.customer_id, COALESCE(SUM(ABS(ct.amount)), 0) AS total
       FROM customer_transactions ct
       WHERE ct.transaction_type = 'payment'
         AND NOT EXISTS (SELECT 1 FROM customer_payments cp WHERE cp.customer_transaction_id = ct.id)
         ${where}
       GROUP BY ct.customer_id`,
    )
    .all(...(customerId ? [customerId] : [])) as { customer_id: string; total: number }[];
  for (const row of legacy) add(row.customer_id, row.total);
  const remainder = db.sqlite
    .prepare(
      `SELECT cp.customer_id, SUM(cp.amount - COALESCE((SELECT SUM(a.amount) FROM customer_payment_allocations a WHERE a.payment_id = cp.id), 0)) AS total
       FROM customer_payments cp
       WHERE cp.status = 'ACTIVE' ${customerId ? 'AND cp.customer_id = ?' : ''}
       GROUP BY cp.customer_id`,
    )
    .all(...(customerId ? [customerId] : [])) as { customer_id: string; total: number }[];
  for (const row of remainder) add(row.customer_id, row.total);
  return pool;
}

export function computeInvoicePaymentStates(db: AppDatabase, customerId?: string): Map<string, InvoicePaymentState> {
  const invoices = db.sqlite
    .prepare(
      `SELECT si.id, si.invoice_number, si.transaction_id, si.customer_id, si.invoice_amount, si.created_at,
              t.transaction_number, t.payments_json,
              COALESCE((
                SELECT SUM(a.amount) FROM customer_payment_allocations a
                JOIN customer_payments cp ON cp.id = a.payment_id
                WHERE a.invoice_id = si.id AND cp.status = 'ACTIVE'
              ), 0) AS allocated
       FROM sales_invoices si
       JOIN transactions t ON t.id = si.transaction_id
       ${customerId ? 'WHERE si.customer_id = ?' : ''}
       ORDER BY si.created_at ASC, si.invoice_number ASC`,
    )
    .all(...(customerId ? [customerId] : [])) as {
    id: string;
    invoice_number: string;
    transaction_id: string;
    customer_id: string | null;
    invoice_amount: number;
    created_at: number;
    transaction_number: string;
    payments_json: string | null;
    allocated: number;
  }[];

  const pool = unallocatedPool(db, customerId);
  const states = new Map<string, InvoicePaymentState>();
  for (const row of invoices) {
    const invoiceAmount = Math.round(row.invoice_amount);
    const split = tenderSplit(row.payments_json);
    const directPaid = Math.min(invoiceAmount, split.direct);
    const creditAmount = Math.min(Math.max(0, invoiceAmount - directPaid), split.credit);
    const allocatedPaid = Math.min(creditAmount, Math.round(row.allocated));
    let pooledPaid = 0;
    if (row.customer_id) {
      const available = pool.get(row.customer_id) ?? 0;
      pooledPaid = Math.min(creditAmount - allocatedPaid, available);
      pool.set(row.customer_id, available - pooledPaid);
    }
    const receivablePaid = allocatedPaid + pooledPaid;
    const companyPaid = Math.min(invoiceAmount, directPaid + receivablePaid);
    states.set(row.id, {
      invoiceId: row.id,
      invoiceNumber: row.invoice_number,
      transactionId: row.transaction_id,
      transactionNumber: row.transaction_number,
      customerId: row.customer_id,
      invoiceDate: row.created_at,
      invoiceAmount,
      directPaid,
      creditAmount,
      allocatedPaid,
      pooledPaid,
      receivablePaid,
      receivableOutstanding: creditAmount - receivablePaid,
      companyPaid,
      companyOutstanding: invoiceAmount - companyPaid,
    });
  }
  return states;
}
