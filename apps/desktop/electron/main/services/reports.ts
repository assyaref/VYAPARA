import type { AppDatabase } from '../db/open';
import { AppError } from '../errors';

export type SalesReportRow = {
  date: string;
  count: number;
  total: number;
  posAmount: number;
  invoiceAmount: number;
  resellerCommission: number;
  netAmount: number;
};

export type BestSellingRow = {
  productId: string;
  productName: string;
  quantity: number;
  revenue: number;
};

export type SlowMovingRow = {
  productId: string;
  productName: string;
  stock: number;
  lastSold: string | null;
};

export type GrossProfitRow = {
  period: string;
  revenue: number;
  cogs: number;
  grossProfit: number;
  posAmount: number;
  invoiceAmount: number;
  resellerCommission: number;
  netAmount: number;
};

export type InventoryValuationRow = {
  productId: string;
  productName: string;
  quantity: number;
  unitCost: number;
  costValue: number;
  unitRetail: number;
  retailValue: number;
};

export type PurchaseReportRow = {
  date: string;
  poNumber: string;
  supplierName: string;
  totalAmount: number;
};

export type ExpenseReportRow = {
  date: string;
  category: string;
  amount: number;
};

export type CashierPerformanceRow = {
  userId: string;
  userName: string;
  count: number;
  total: number;
};

export type TransactionReportRow = {
  id: string;
  transactionNumber: string;
  userName: string;
  totalAmount: number;
  posAmount: number;
  invoiceAmount: number;
  resellerCommission: number;
  netAmount: number;
  paymentMethod: string;
  createdAt: string;
};

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 24 * 60 * 60 * 1000;

function toMillis(value: string | number, endOfDay = false): number {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      throw new AppError('VALIDATION', 'Tanggal tidak valid');
    }
    return value;
  }
  const dateOnly = DATE_ONLY.test(value);
  const d = new Date(dateOnly ? `${value}T00:00:00.000Z` : value);
  if (Number.isNaN(d.getTime())) {
    throw new AppError('VALIDATION', 'Tanggal tidak valid');
  }
  const ms = d.getTime();
  return dateOnly && endOfDay ? ms + DAY_MS - 1 : ms;
}

function parseStart(value: string | number | undefined): number | undefined {
  if (value === undefined || value === '') {
    return undefined;
  }
  return toMillis(value);
}

function parseEnd(value: string | number | undefined): number | undefined {
  if (value === undefined || value === '') {
    return undefined;
  }
  return toMillis(value, true);
}

function msExpression(column: string): string {
  return `(CASE WHEN typeof(${column}) IN ('integer','real') THEN ${column} ELSE CAST(strftime('%s', ${column}) AS INTEGER) * 1000 END)`;
}

function dateExpression(column: string, format = '%Y-%m-%d'): string {
  return `strftime('${format}', ${msExpression(column)} / 1000, 'unixepoch')`;
}

export function getSalesReport(
  db: AppDatabase,
  startDate?: string,
  endDate?: string,
  groupBy: 'day' | 'week' | 'month' | 'year' = 'day',
): SalesReportRow[] {
  const start = parseStart(startDate);
  const end = parseEnd(endDate);

  let dateExpr: string;
  switch (groupBy) {
    case 'week':
      dateExpr = dateExpression('created_at', '%Y-%W');
      break;
    case 'month':
      dateExpr = dateExpression('created_at', '%Y-%m');
      break;
    case 'year':
      dateExpr = dateExpression('created_at', '%Y');
      break;
    default:
      dateExpr = dateExpression('created_at');
  }

  const clauses: string[] = ["status = 'completed'"];
  const params: (string | number)[] = [];
  if (start !== undefined) {
    clauses.push(`${msExpression('created_at')} >= ?`);
    params.push(start);
  }
  if (end !== undefined) {
    clauses.push(`${msExpression('created_at')} <= ?`);
    params.push(end);
  }
  const where = clauses.join(' AND ');

  const rows = db.sqlite
    .prepare(
      `SELECT ${dateExpr} AS date, COUNT(*) AS count,
              COALESCE(SUM(total_amount), 0) AS total,
              COALESCE(SUM(CASE WHEN pos_amount > 0 THEN pos_amount ELSE total_amount END), 0) AS pos_amount,
              COALESCE(SUM(CASE WHEN invoice_amount > 0 THEN invoice_amount ELSE total_amount END), 0) AS invoice_amount,
              COALESCE(SUM(reseller_commission), 0) AS reseller_commission,
              COALESCE(SUM(CASE WHEN net_amount > 0 THEN net_amount ELSE total_amount END), 0) AS net_amount
       FROM transactions
       WHERE ${where}
       GROUP BY date
       ORDER BY date ASC`,
    )
    .all(...params) as { date: string; count: number; total: number; pos_amount: number; invoice_amount: number; reseller_commission: number; net_amount: number }[];

  return rows.map((row) => ({
    date: row.date,
    count: row.count,
    total: Math.round(row.pos_amount),
    posAmount: Math.round(row.pos_amount),
    invoiceAmount: Math.round(row.invoice_amount),
    resellerCommission: Math.round(row.reseller_commission),
    netAmount: Math.round(row.net_amount),
  }));
}

export function getBestSellingProducts(
  db: AppDatabase,
  startDate?: string,
  endDate?: string,
  limit = 20,
): BestSellingRow[] {
  const start = parseStart(startDate);
  const end = parseEnd(endDate);

  const clauses: string[] = ["t.status = 'completed'"];
  const params: (string | number)[] = [];
  if (start !== undefined) {
    clauses.push(`${msExpression('t.created_at')} >= ?`);
    params.push(start);
  }
  if (end !== undefined) {
    clauses.push(`${msExpression('t.created_at')} <= ?`);
    params.push(end);
  }
  const where = clauses.join(' AND ');

  const rows = db.sqlite
    .prepare(
      `SELECT ti.product_id AS productId, p.name AS productName,
              COALESCE(SUM(ti.quantity), 0) AS quantity,
              COALESCE(SUM(ti.subtotal), 0) AS revenue
       FROM transaction_items ti
       JOIN transactions t ON t.id = ti.transaction_id
       LEFT JOIN products p ON p.id = ti.product_id
       WHERE ${where} AND ti.product_id IS NOT NULL
       GROUP BY ti.product_id
       ORDER BY quantity DESC
       LIMIT ?`,
    )
    .all(...params, limit) as {
      productId: string;
      productName: string | null;
      quantity: number;
      revenue: number;
    }[];

  return rows.map((row) => ({
    productId: row.productId,
    productName: row.productName ?? 'Produk tidak diketahui',
    quantity: Math.round(row.quantity),
    revenue: Math.round(row.revenue),
  }));
}

export function getSlowMovingProducts(
  db: AppDatabase,
  days = 90,
): SlowMovingRow[] {
  const cutoff = Date.now() - days * DAY_MS;

  const rows = db.sqlite
    .prepare(
      `SELECT p.id AS productId, p.name AS productName, p.stock AS stock,
              MAX(${msExpression('t.created_at')}) AS lastSoldMillis
       FROM products p
       LEFT JOIN transaction_items ti ON ti.product_id = p.id
       LEFT JOIN transactions t ON t.id = ti.transaction_id AND t.status = 'completed'
       WHERE p.is_active = 1
       GROUP BY p.id
       HAVING lastSoldMillis IS NULL OR lastSoldMillis < ?
       ORDER BY p.stock DESC`,
    )
    .all(cutoff) as {
      productId: string;
      productName: string;
      stock: number;
      lastSoldMillis: number | null;
    }[];

  return rows.map((row) => ({
    productId: row.productId,
    productName: row.productName,
    stock: row.stock,
    lastSold:
      row.lastSoldMillis === null ? null : new Date(row.lastSoldMillis).toISOString(),
  }));
}

export function getGrossProfit(
  db: AppDatabase,
  startDate?: string,
  endDate?: string,
): GrossProfitRow[] {
  const start = parseStart(startDate);
  const end = parseEnd(endDate);

  const clauses: string[] = ["t.status = 'completed'"];
  const params: (string | number)[] = [];
  if (start !== undefined) {
    clauses.push(`${msExpression('t.created_at')} >= ?`);
    params.push(start);
  }
  if (end !== undefined) {
    clauses.push(`${msExpression('t.created_at')} <= ?`);
    params.push(end);
  }
  const where = clauses.join(' AND ');

const rows = db.sqlite
    .prepare(
      `WITH sold AS (
          SELECT ti.transaction_id AS transaction_id,
                 SUM(ti.quantity * COALESCE(ti.cost, 0)) AS cogs
          FROM transaction_items ti
          GROUP BY ti.transaction_id
        )
        SELECT ${dateExpression('t.created_at')} AS period,
               COALESCE(SUM(t.total_amount), 0) AS revenue,
               COALESCE(SUM(COALESCE(sold.cogs, 0)), 0) AS cogs,
               COALESCE(SUM(t.total_amount), 0) - COALESCE(SUM(COALESCE(sold.cogs, 0)), 0) AS gross_profit,
               COALESCE(SUM(CASE WHEN t.pos_amount > 0 THEN t.pos_amount ELSE t.total_amount END), 0) AS pos_amount,
               COALESCE(SUM(CASE WHEN t.invoice_amount > 0 THEN t.invoice_amount ELSE t.total_amount END), 0) AS invoice_amount,
               COALESCE(SUM(t.reseller_commission), 0) AS reseller_commission,
               COALESCE(SUM(CASE WHEN t.net_amount > 0 THEN t.net_amount ELSE t.total_amount END), 0) AS net_amount
        FROM transactions t
        LEFT JOIN sold ON sold.transaction_id = t.id
        WHERE ${where}
        GROUP BY period
        ORDER BY period ASC`,
    )
    .all(...params) as {
      period: string;
      revenue: number;
      cogs: number;
      gross_profit: number;
      pos_amount: number;
      invoice_amount: number;
      reseller_commission: number;
      net_amount: number;
    }[];

  return rows.map((row) => ({
    period: row.period,
    revenue: Math.round(row.revenue),
    cogs: Math.round(row.cogs),
    grossProfit: Math.round(row.gross_profit),
    posAmount: Math.round(row.pos_amount),
    invoiceAmount: Math.round(row.invoice_amount),
    resellerCommission: Math.round(row.reseller_commission),
    netAmount: Math.round(row.net_amount),
  }));
}

export function getInventoryValuation(db: AppDatabase): InventoryValuationRow[] {
  const rows = db.sqlite
    .prepare(
      `SELECT p.id AS productId, p.name AS productName, p.stock AS quantity,
              p.cost AS unitCost, p.stock * p.cost AS costValue,
              p.price AS unitRetail, p.stock * p.price AS retailValue
       FROM products p
       WHERE p.is_active = 1
       ORDER BY p.name COLLATE NOCASE`,
    )
    .all() as {
      productId: string;
      productName: string;
      quantity: number;
      unitCost: number;
      costValue: number;
      unitRetail: number;
      retailValue: number;
    }[];

  return rows.map((row) => ({
    productId: row.productId,
    productName: row.productName,
    quantity: Math.round(row.quantity),
    unitCost: Math.round(row.unitCost),
    costValue: Math.round(row.costValue),
    unitRetail: Math.round(row.unitRetail),
    retailValue: Math.round(row.retailValue),
  }));
}

export function getPurchaseReport(
  db: AppDatabase,
  startDate?: string,
  endDate?: string,
): PurchaseReportRow[] {
  const start = parseStart(startDate);
  const end = parseEnd(endDate);

  const clauses: string[] = [];
  const params: (string | number)[] = [];
  if (start !== undefined) {
    clauses.push(`${msExpression('po.created_at')} >= ?`);
    params.push(start);
  }
  if (end !== undefined) {
    clauses.push(`${msExpression('po.created_at')} <= ?`);
    params.push(end);
  }
  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';

  const rows = db.sqlite
    .prepare(
      `SELECT ${dateExpression('po.created_at')} AS date, po.po_number AS poNumber,
              s.name AS supplierName, po.total_amount AS totalAmount
       FROM purchase_orders po
       JOIN suppliers s ON s.id = po.supplier_id
       ${where}
       ORDER BY ${msExpression('po.created_at')} DESC`,
    )
    .all(...params) as {
      date: string;
      poNumber: string;
      supplierName: string;
      totalAmount: number;
    }[];

  return rows;
}

export function getExpenseReport(
  db: AppDatabase,
  startDate?: string,
  endDate?: string,
): ExpenseReportRow[] {
  const start = parseStart(startDate);
  const end = parseEnd(endDate);

  const clauses: string[] = [];
  const params: (string | number)[] = [];
  if (start !== undefined) {
    clauses.push(`${msExpression('created_at')} >= ?`);
    params.push(start);
  }
  if (end !== undefined) {
    clauses.push(`${msExpression('created_at')} <= ?`);
    params.push(end);
  }
  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';

  const rows = db.sqlite
    .prepare(
      `SELECT ${dateExpression('created_at')} AS date, category, COALESCE(SUM(amount), 0) AS amount
       FROM expense_records
       ${where}
       GROUP BY date, category
       ORDER BY date DESC`,
    )
    .all(...params) as {
      date: string;
      category: string;
      amount: number;
    }[];

  return rows;
}

export function getCashierPerformance(
  db: AppDatabase,
  startDate?: string,
  endDate?: string,
): CashierPerformanceRow[] {
  const start = parseStart(startDate);
  const end = parseEnd(endDate);

  const clauses: string[] = ["t.status = 'completed'"];
  const params: (string | number)[] = [];
  if (start !== undefined) {
    clauses.push(`${msExpression('t.created_at')} >= ?`);
    params.push(start);
  }
  if (end !== undefined) {
    clauses.push(`${msExpression('t.created_at')} <= ?`);
    params.push(end);
  }
  const where = clauses.join(' AND ');

  const rows = db.sqlite
    .prepare(
      `SELECT t.user_id AS userId, u.name AS userName, COUNT(*) AS count,
              COALESCE(SUM(t.total_amount), 0) AS total
       FROM transactions t
       JOIN users u ON u.id = t.user_id
       WHERE ${where}
       GROUP BY t.user_id
       ORDER BY total DESC`,
    )
    .all(...params) as {
      userId: string;
      userName: string;
      count: number;
      total: number;
    }[];

  return rows.map((row) => ({
    userId: row.userId,
    userName: row.userName,
    count: row.count,
    total: Math.round(row.total),
  }));
}

export function getTransactionReport(
  db: AppDatabase,
  startDate?: string,
  endDate?: string,
  limit = 200,
): TransactionReportRow[] {
  const start = parseStart(startDate);
  const end = parseEnd(endDate);

  const clauses: string[] = ["t.status = 'completed'"];
  const params: (string | number)[] = [];
  if (start !== undefined) {
    clauses.push(`${msExpression('t.created_at')} >= ?`);
    params.push(start);
  }
  if (end !== undefined) {
    clauses.push(`${msExpression('t.created_at')} <= ?`);
    params.push(end);
  }
  const where = clauses.join(' AND ');

  const rows = db.sqlite
    .prepare(
      `SELECT t.id, t.transaction_number AS transactionNumber, u.name AS userName,
              t.total_amount AS totalAmount, t.payment_method AS paymentMethod,
              t.pos_amount AS posAmount, t.invoice_amount AS invoiceAmount,
              t.reseller_commission AS resellerCommission, t.net_amount AS netAmount,
              t.created_at AS createdAt
       FROM transactions t
       JOIN users u ON u.id = t.user_id
       WHERE ${where}
       ORDER BY t.created_at DESC
       LIMIT ?`,
    )
    .all(...params, limit) as {
      id: string;
      transactionNumber: string;
      userName: string;
      totalAmount: number;
      posAmount: number;
      invoiceAmount: number;
      resellerCommission: number;
      netAmount: number;
      paymentMethod: string;
      createdAt: string;
    }[];

  return rows;
}

export type ShiftRecapRow = {
  id: string;
  userName: string;
  openedAt: number;
  closedAt: number | null;
  status: string;
  openingBalance: number;
  closingBalance: number | null;
  cashSales: number;
  /** Cash receivable payments taken into this drawer, net of voids (migration 019). */
  receivableCash: number;
  transactionCount: number;
  expectedCash: number;
  variance: number | null;
};

export function getShiftRecap(db: AppDatabase, startDate?: string | number, endDate?: string | number): ShiftRecapRow[] {
  const start = parseStart(startDate);
  const end = parseEnd(endDate);
  const clauses: string[] = [];
  const params: (string | number)[] = [];
  if (start !== undefined) {
    clauses.push('cd.opened_at >= ?');
    params.push(start);
  }
  if (end !== undefined) {
    clauses.push('cd.opened_at <= ?');
    params.push(end);
  }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = db.sqlite
    .prepare(
      `SELECT cd.id, u.name AS user_name, cd.opened_at, cd.closed_at, cd.status,
              cd.opening_balance, cd.closing_balance,
              (SELECT COALESCE(SUM(t.total_amount), 0) FROM transactions t
                WHERE t.status = 'completed' AND t.payment_method = 'cash'
                  AND ${msExpression('t.created_at')} >= cd.opened_at
                  AND (cd.closed_at IS NULL OR ${msExpression('t.created_at')} <= cd.closed_at)) AS cash_sales,
              (SELECT COUNT(*) FROM transactions t
                WHERE t.status = 'completed' AND t.payment_method = 'cash'
                  AND ${msExpression('t.created_at')} >= cd.opened_at
                  AND (cd.closed_at IS NULL OR ${msExpression('t.created_at')} <= cd.closed_at)) AS tx_count,
              (SELECT COALESCE(SUM(CASE WHEN cm.movement_type = 'receivable_payment' THEN cm.amount ELSE -cm.amount END), 0)
                 FROM cash_movements cm
                WHERE cm.cash_drawer_id = cd.id
                  AND cm.movement_type IN ('receivable_payment', 'receivable_payment_void')) AS receivable_cash
       FROM cash_drawers cd
       JOIN users u ON u.id = cd.user_id
       ${where}
       ORDER BY cd.opened_at DESC`,
    )
    .all(...params) as any[];
  return rows.map((r) => {
    const opening = Math.round(r.opening_balance ?? 0);
    const cashSales = Math.round(r.cash_sales ?? 0);
    const receivableCash = Math.round(r.receivable_cash ?? 0);
    const expected = opening + cashSales + receivableCash;
    const closing = r.closing_balance === null ? null : Math.round(r.closing_balance);
    return {
      id: r.id,
      userName: r.user_name,
      openedAt: r.opened_at,
      closedAt: r.closed_at,
      status: r.status,
      openingBalance: opening,
      closingBalance: closing,
      cashSales,
      receivableCash,
      transactionCount: Number(r.tx_count ?? 0),
      expectedCash: expected,
      variance: closing === null ? null : closing - expected,
    };
  });
}

export type ReceivablesRow = {
  id: string;
  code: string;
  name: string;
  balance: number;
  oldestSaleDate: number | null;
  daysOutstanding: number;
  bucket: '0-30' | '31-60' | '61-90' | '>90';
  lastActivity: number | null;
};

export function getReceivablesAging(db: AppDatabase): ReceivablesRow[] {
  const now = Date.now();
  const rows = db.sqlite
    .prepare(
      `SELECT c.id, c.code, c.name, c.balance,
              (SELECT MIN(transaction_date) FROM customer_transactions ct WHERE ct.customer_id = c.id AND ct.transaction_type = 'sale') AS oldest_sale,
              (SELECT MAX(transaction_date) FROM customer_transactions ct WHERE ct.customer_id = c.id) AS last_activity
       FROM customers c
       WHERE c.balance > 0
       ORDER BY c.balance DESC`,
    )
    .all() as any[];
  return rows.map((r) => {
    const oldestSale = r.oldest_sale ? Number(r.oldest_sale) : null;
    const daysOutstanding = oldestSale ? Math.floor((now - oldestSale) / 86_400_000) : 0;
    const bucket: ReceivablesRow['bucket'] = daysOutstanding <= 30 ? '0-30' : daysOutstanding <= 60 ? '31-60' : daysOutstanding <= 90 ? '61-90' : '>90';
    return {
      id: r.id,
      code: r.code,
      name: r.name,
      balance: Math.round(r.balance),
      oldestSaleDate: oldestSale,
      daysOutstanding,
      bucket,
      lastActivity: r.last_activity ? Number(r.last_activity) : null,
    };
  });
}

export type ReportTransactionDetail = {
  id: string;
  transactionNumber: string;
  createdAt: string;
  cashier: string;
  customerName: string | null;
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  posAmount: number;
  invoiceAmount: number;
  resellerCommission: number;
  netAmount: number;
  paymentMethod: string;
  payments: { method: string; amount: number }[];
  change: number;
  notes: string | null;
  items: { productName: string; quantity: number; unitPrice: number; subtotal: number }[];
};

export function getReportTransactionDetail(db: AppDatabase, id: string): ReportTransactionDetail | null {
  const row = db.sqlite
    .prepare(
      `SELECT t.id, t.transaction_number, t.created_at, t.subtotal, t.discount_amount, t.tax_amount,
              t.pos_amount, t.invoice_amount, t.reseller_commission, t.net_amount,
              t.total_amount, t.payment_method, t.payments_json, t.notes,
              u.name AS cashier, c.name AS customer_name
       FROM transactions t
       JOIN users u ON u.id = t.user_id
       LEFT JOIN customers c ON c.id = t.customer_id
       WHERE t.id = ?`,
    )
    .get(id) as any;
  if (!row) return null;

  const items = db.sqlite
    .prepare('SELECT product_name, quantity, price, subtotal FROM transaction_items WHERE transaction_id = ? ORDER BY rowid')
    .all(id) as { product_name: string | null; quantity: number; price: number; subtotal: number }[];

  let payments: { method: string; amount: number }[] = [];
  try {
    const parsed = row.payments_json ? JSON.parse(row.payments_json) : [];
    if (Array.isArray(parsed)) {
      payments = parsed.map((entry: any) => ({ method: String(entry?.method ?? 'cash'), amount: Math.round(Number(entry?.amount) || 0) }));
    }
  } catch {
    payments = [];
  }
  if (payments.length === 0) {
    payments = [{ method: String(row.payment_method ?? 'cash'), amount: Math.round(Number(row.total_amount) || 0) }];
  }

  return {
    id: row.id,
    transactionNumber: row.transaction_number,
    createdAt: row.created_at,
    cashier: row.cashier,
    customerName: row.customer_name ?? null,
    subtotal: Math.round(Number(row.subtotal) || 0),
    discount: Math.round(Number(row.discount_amount) || 0),
    tax: Math.round(Number(row.tax_amount) || 0),
    total: Math.round(Number(row.total_amount) || 0),
    posAmount: Math.round(Number(row.pos_amount) || Number(row.total_amount) || 0),
    invoiceAmount: Math.round(Number(row.invoice_amount) || Number(row.total_amount) || 0),
    resellerCommission: Math.round(Number(row.reseller_commission) || 0),
    netAmount: Math.round(Number(row.net_amount) || Number(row.total_amount) || 0),
    paymentMethod: String(row.payment_method ?? 'cash'),
    payments,
    change: Math.round(Number(row.change_amount) || 0),
    notes: row.notes ?? null,
    items: items.map((item) => ({
      productName: String(item.product_name ?? 'Produk'),
      quantity: Number(item.quantity) || 0,
      unitPrice: Math.round(Number(item.price) || 0),
      subtotal: Math.round(Number(item.subtotal) || 0),
    })),
  };
}

export type ReportReceivableDetail = {
  id: string;
  code: string;
  name: string;
  phone: string | null;
  address: string | null;
  balance: number;
  oldestSaleDate: number | null;
  daysOutstanding: number;
  bucket: ReceivablesRow['bucket'];
  lastActivity: number | null;
  transactions: {
    id: string;
    transactionType: string;
    referenceType: string | null;
    referenceId: string | null;
    amount: number;
    balanceAfter: number;
    description: string | null;
    date: number;
  }[];
};

export function getReportReceivableDetail(db: AppDatabase, id: string): ReportReceivableDetail | null {
  const customer = db.sqlite
    .prepare('SELECT id, code, name, phone, address, balance FROM customers WHERE id = ?')
    .get(id) as { id: string; code: string; name: string; phone: string | null; address: string | null; balance: number } | undefined;
  if (!customer) return null;

  const summary = getReceivablesAging(db).find((row) => row.id === id);
  const rows = db.sqlite
    .prepare(
      `SELECT id, transaction_type, reference_type, reference_id, amount, balance_after, description, transaction_date
       FROM customer_transactions WHERE customer_id = ? ORDER BY transaction_date DESC LIMIT 100`,
    )
    .all(id) as {
    id: string;
    transaction_type: string;
    reference_type: string | null;
    reference_id: string | null;
    amount: number;
    balance_after: number;
    description: string | null;
    transaction_date: number;
  }[];

  return {
    id: customer.id,
    code: customer.code,
    name: customer.name,
    phone: customer.phone ?? null,
    address: customer.address ?? null,
    balance: Math.round(Number(customer.balance) || 0),
    oldestSaleDate: summary?.oldestSaleDate ?? null,
    daysOutstanding: summary?.daysOutstanding ?? 0,
    bucket: summary?.bucket ?? '0-30',
    lastActivity: summary?.lastActivity ?? null,
    transactions: rows.map((row) => ({
      id: row.id,
      transactionType: row.transaction_type,
      referenceType: row.reference_type ?? null,
      referenceId: row.reference_id ?? null,
      amount: Math.round(Number(row.amount) || 0),
      balanceAfter: Math.round(Number(row.balance_after) || 0),
      description: row.description ?? null,
      date: Number(row.transaction_date) || 0,
    })),
  };
}
