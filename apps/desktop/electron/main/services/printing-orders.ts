import type { AppDatabase } from '../db/open';
import { AppError } from '../errors';
import type { PrintingCategory } from 'vyapara-shared';
import { computeInvoicePaymentStates } from './receivables';

export const PRINTING_ORDER_STATUSES = [
  'Menunggu Pembayaran',
  'Menunggu Desain',
  'Menunggu Persetujuan Desain',
  'Dalam Proses Produksi',
  'Siap Diambil',
  'Selesai',
  'Dibatalkan',
] as const;

export type PrintingOrderStatus = (typeof PRINTING_ORDER_STATUSES)[number];

export function isPrintingOrderStatus(value: unknown): value is PrintingOrderStatus {
  return typeof value === 'string' && (PRINTING_ORDER_STATUSES as readonly string[]).includes(value);
}

export type PrintingOrderRecord = {
  id: string;
  transactionId: string;
  transactionNumber: string;
  transactionItemId: string;
  productId: string;
  productName: string;
  customerId: string | null;
  customerName: string | null;
  category: PrintingCategory;
  status: PrintingOrderStatus;
  specification: Record<string, unknown>;
  productionCost: number;
  saleAmount: number;
  initialPayment: number;
  remainingBalance: number;
  createdAt: string;
  updatedAt: string;
};

type PrintingOrderRow = {
  id: string;
  transaction_id: string;
  transaction_number: string;
  transaction_total: number;
  transaction_item_id: string;
  product_id: string;
  product_name: string;
  customer_id: string | null;
  customer_name: string | null;
  category: PrintingCategory;
  status: PrintingOrderStatus;
  specification_json: string;
  production_cost: number;
  sale_amount: number;
  initial_payment: number;
  created_at: string;
  updated_at: string;
  current_receivable?: number;
};

function mapOrder(row: PrintingOrderRow): PrintingOrderRecord {
  let specification: Record<string, unknown>;
  try {
    specification = JSON.parse(row.specification_json) as Record<string, unknown>;
  } catch {
    throw new AppError('INTERNAL', `Rincian pesanan cetakan ${row.id} tidak dapat dibaca`);
  }
  return {
    id: row.id,
    transactionId: row.transaction_id,
    transactionNumber: row.transaction_number,
    transactionItemId: row.transaction_item_id,
    productId: row.product_id,
    productName: row.product_name,
    customerId: row.customer_id,
    customerName: row.customer_name,
    category: row.category,
    status: row.status === 'Menunggu Pembayaran' && row.current_receivable === 0
      ? 'Menunggu Desain'
      : row.status,
    specification,
    productionCost: Math.round(row.production_cost),
    saleAmount: Math.round(row.sale_amount),
    initialPayment: Math.round(row.initial_payment),
    remainingBalance: Math.max(0, Math.round(row.current_receivable ?? 0)),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const ORDER_SELECT = `
  SELECT po.id, po.transaction_id, t.transaction_number, t.total_amount AS transaction_total,
         po.transaction_item_id, po.product_id, ti.product_name,
         po.customer_id, c.name AS customer_name, po.category, po.status,
         po.specification_json, po.production_cost, po.sale_amount,
         po.initial_payment, po.created_at, po.updated_at
  FROM printing_orders po
  JOIN transactions t ON t.id = po.transaction_id
  JOIN transaction_items ti ON ti.id = po.transaction_item_id
  LEFT JOIN customers c ON c.id = po.customer_id
`;

export function listPrintingOrders(db: AppDatabase, limit = 500): PrintingOrderRecord[] {
  const rows = db.sqlite.prepare(
    `${ORDER_SELECT} ORDER BY po.created_at DESC LIMIT ?`,
  ).all(Math.min(Math.max(Math.floor(limit), 1), 100_000)) as PrintingOrderRow[];
  const receivableByTransaction = new Map(
    [...computeInvoicePaymentStates(db).values()].map((state) => [state.transactionId, state.receivableOutstanding]),
  );
  const groups = new Map<string, PrintingOrderRow[]>();
  for (const row of rows) {
    const group = groups.get(row.transaction_id) ?? [];
    group.push(row);
    groups.set(row.transaction_id, group);
  }
  const currentReceivableByOrder = new Map<string, number>();
  for (const [transactionId, group] of groups) {
    const printTotal = group.reduce((sum, row) => sum + row.sale_amount, 0);
    const transactionTotal = Math.max(0, group[0]?.transaction_total ?? 0);
    const receivable = receivableByTransaction.get(transactionId) ?? 0;
    const printReceivable = Math.min(printTotal, transactionTotal > 0 ? Math.round(receivable * printTotal / transactionTotal) : 0);
    let allocated = 0;
    group.forEach((row, index) => {
      const amount = index === group.length - 1
        ? printReceivable - allocated
        : printTotal > 0
          ? Math.round(printReceivable * row.sale_amount / printTotal)
          : 0;
      allocated += amount;
      currentReceivableByOrder.set(row.id, Math.min(row.sale_amount, Math.max(0, amount)));
    });
  }
  return rows.map((row) => mapOrder({ ...row, current_receivable: currentReceivableByOrder.get(row.id) ?? 0 }));
}

export function updatePrintingOrderStatus(
  db: AppDatabase,
  orderId: string,
  status: unknown,
): PrintingOrderRecord {
  if (!isPrintingOrderStatus(status)) {
    throw new AppError('VALIDATION', 'Status pesanan cetakan tidak valid');
  }
  const result = db.sqlite
    .prepare('UPDATE printing_orders SET status = ?, updated_at = ? WHERE id = ?')
    .run(status, new Date().toISOString(), orderId);
  if (result.changes === 0) throw new AppError('NOT_FOUND', 'Pesanan cetakan tidak ditemukan');
  const updated = listPrintingOrders(db, 100_000).find((order) => order.id === orderId);
  if (!updated) throw new AppError('INTERNAL', 'Pesanan cetakan tidak dapat dibaca setelah diperbarui');
  return updated;
}

export type PrintingReport = {
  totalSales: number;
  productionCost: number;
  profit: number;
  bannerSales: number;
  stickerSales: number;
  invoiceSales: number;
  unfinishedOrders: number;
  customerReceivables: number;
};

export function getPrintingReport(db: AppDatabase, startDate?: string, endDate?: string): PrintingReport {
  const clauses = ["t.status = 'completed'", "po.status <> 'Dibatalkan'"];
  const params: string[] = [];
  if (startDate) {
    clauses.push('po.created_at >= ?');
    params.push(startDate);
  }
  if (endDate) {
    clauses.push('po.created_at <= ?');
    params.push(endDate);
  }
  const row = db.sqlite.prepare(
    `SELECT
       COALESCE(SUM(po.sale_amount), 0) AS total_sales,
       COALESCE(SUM(po.production_cost), 0) AS production_cost,
       COALESCE(SUM(po.sale_amount - po.production_cost), 0) AS profit,
       COALESCE(SUM(CASE WHEN po.category = 'banner' THEN po.sale_amount ELSE 0 END), 0) AS banner_sales,
       COALESCE(SUM(CASE WHEN po.category = 'sticker' THEN po.sale_amount ELSE 0 END), 0) AS sticker_sales,
       COALESCE(SUM(CASE WHEN po.category = 'invoice' THEN po.sale_amount ELSE 0 END), 0) AS invoice_sales,
       SUM(CASE WHEN po.status NOT IN ('Selesai', 'Dibatalkan') THEN 1 ELSE 0 END) AS unfinished_orders,
       0 AS customer_receivables
     FROM printing_orders po
     JOIN transactions t ON t.id = po.transaction_id
     WHERE ${clauses.join(' AND ')}`,
  ).get(...params) as {
    total_sales: number;
    production_cost: number;
    profit: number;
    banner_sales: number;
    sticker_sales: number;
    invoice_sales: number;
    unfinished_orders: number;
    customer_receivables: number;
  };
  const allOrders = listPrintingOrders(db, 100_000);
  const orderStart = startDate ? allOrders.filter((order) => order.createdAt >= startDate) : allOrders;
  const scopedOrders = endDate ? orderStart.filter((order) => order.createdAt <= endDate) : orderStart;
  return {
    totalSales: Math.round(row.total_sales),
    productionCost: Math.round(row.production_cost),
    profit: Math.round(row.profit),
    bannerSales: Math.round(row.banner_sales),
    stickerSales: Math.round(row.sticker_sales),
    invoiceSales: Math.round(row.invoice_sales),
    unfinishedOrders: scopedOrders.filter((order) => !['Selesai', 'Dibatalkan'].includes(order.status)).length,
    customerReceivables: scopedOrders
      .filter((order) => order.status !== 'Dibatalkan')
      .reduce((sum, order) => sum + order.remainingBalance, 0),
  };
}
