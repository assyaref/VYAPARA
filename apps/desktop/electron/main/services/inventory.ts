import { randomUUID } from 'node:crypto';
import type { AppDatabase } from '../db/open';
import { AppError } from '../errors';
import { logAudit } from './audit';
import { appendOutboxEvent } from './outbox';

export type StockMovementRecord = {
  id: string;
  productId: string;
  productName: string;
  movementType: string;
  quantityBefore: number;
  quantityChange: number;
  quantityAfter: number;
  referenceType: string | null;
  referenceId: string | null;
  notes: string | null;
  userId: string;
  userName: string;
  createdAt: string;
};

export type StockAdjustmentRecord = {
  id: string;
  productId: string;
  productName: string;
  adjustmentType: string;
  quantity: number;
  reason: string | null;
  referenceNumber: string | null;
  userId: string;
  userName: string;
  approvedById: string | null;
  approvedByName: string | null;
  status: string;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
};

export type StockOpnameRecord = {
  id: string;
  opnameNumber: string;
  opnameDate: string;
  location: string | null;
  status: string;
  totalItemsCounted: number;
  totalItemsDifference: number;
  userId: string;
  userName: string;
  approvedById: string | null;
  approvedByName: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  completedAt?: string | null;
  cancelReason?: string | null;
  /** Σ physical × HPP snapshot. null for legacy opnames completed before cost snapshots existed. */
  totalValue?: number | null;
};

export type StockOpnameItemRecord = {
  id: string;
  opnameId: string;
  productId: string;
  productName: string;
  systemStock: number;
  physicalStock: number;
  difference: number;
  unitId: string | null;
  unitName: string | null;
  notes: string | null;
  productCode?: string | null;
  categoryId?: string | null;
  categoryName?: string | null;
  /** HPP per unit: live product cost while draft, frozen snapshot once completed (null = legacy). */
  unitCost?: number | null;
  /** Physical stock × HPP. */
  totalValue?: number | null;
  /** Difference × HPP. */
  differenceValue?: number | null;
  updatedAt?: string | null;
};

export type ProductInventorySettingsRecord = {
  productId: string;
  productName: string;
  minimumStock: number;
  maximumStock: number | null;
  reorderPoint: number | null;
  isLowStockAlertEnabled: boolean;
  lastRestockDate: string | null;
};

export type LowStockAlert = {
  productId: string;
  productName: string;
  currentStock: number;
  minimumStock: number;
  unitName: string | null;
};

const MOVEMENT_TYPES = ['stock_in', 'stock_out', 'adjustment', 'opname', 'purchase', 'sale', 'return_in', 'return_out', 'production_use', 'production_waste', 'production_return', 'stock_in_non_po', 'stock_out_general'];

export type StockMovementInput = {
  productId: string;
  movementType: string;
  quantityChange: number;
  referenceType?: string;
  referenceId?: string;
  notes?: string;
  userId: string;
  idempotencyKey?: string;
};

export function getCurrentStock(db: AppDatabase, productId: string): number {
  const row = db.sqlite.prepare('SELECT stock FROM products WHERE id = ?').get(productId) as { stock: number } | undefined;
  if (!row) {
    throw new AppError('NOT_FOUND', 'Produk tidak ditemukan');
  }
  return row.stock;
}

/**
 * Transactional core for a single stock movement. Callers that already own a DB transaction
 * (approveStockAdjustment, completeStockOpname, createProduct, updateProduct) invoke this
 * directly so ledger write, stock update and outbox event stay atomic without nesting
 * transactions. Standalone callers use recordStockMovement, which wraps this in a transaction.
 */
export function applyStockMovement(
  db: AppDatabase,
  input: StockMovementInput,
  movementId: string,
  now: string,
): { movementId: string; quantityBefore: number; quantityAfter: number } {
  if (!MOVEMENT_TYPES.includes(input.movementType)) {
    throw new AppError('VALIDATION', 'Tipe pergerakan stok tidak valid');
  }

  const currentStock = getCurrentStock(db, input.productId);
  const quantityAfter = currentStock + input.quantityChange;

  if (quantityAfter < 0 && input.movementType !== 'adjustment') {
    throw new AppError('INSUFFICIENT_STOCK', 'Stok tidak mencukupi');
  }

  db.sqlite
    .prepare(
      `INSERT INTO stock_movements (
        id, product_id, movement_type, quantity_before, quantity_change, quantity_after,
        reference_type, reference_id, notes, user_id, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      movementId,
      input.productId,
      input.movementType,
      currentStock,
      input.quantityChange,
      quantityAfter,
      input.referenceType ?? null,
      input.referenceId ?? null,
      input.notes ?? null,
      input.userId,
      now,
    );

  db.sqlite
    .prepare('UPDATE products SET stock = ?, updated_at = ? WHERE id = ?')
    .run(quantityAfter, now, input.productId);

  // Extra context for the Owner Dashboard (product name + low-stock threshold). Additive
  // fields; payload schemas are passthrough so older servers/devices ignore them.
  const productInfo = db.sqlite
    .prepare(
      `SELECT p.name AS name,
              COALESCE(pis.minimum_stock, CAST(s.value AS REAL), 10) AS minimum_stock,
              COALESCE(pis.is_low_stock_alert_enabled, 1) AS alert_enabled
       FROM products p
       LEFT JOIN product_inventory_settings pis ON pis.product_id = p.id
       LEFT JOIN settings s ON s.key = 'low_stock_threshold'
       WHERE p.id = ?`,
    )
    .get(input.productId) as { name: string; minimum_stock: number | null; alert_enabled: number } | undefined;

  appendOutboxEvent(db, {
    eventType: 'inventory.movement.recorded',
    aggregateType: 'stock_movement',
    aggregateId: movementId,
    idempotencyKey: input.idempotencyKey ?? `stock_movement:${movementId}`,
    payload: {
      movementId,
      productId: input.productId,
      productName: productInfo?.name ?? null,
      ...(productInfo && productInfo.alert_enabled === 1 && productInfo.minimum_stock !== null
        ? { minimumStock: Number(productInfo.minimum_stock) }
        : {}),
      movementType: input.movementType,
      quantityBefore: currentStock,
      quantityChange: input.quantityChange,
      quantityAfter,
      referenceType: input.referenceType ?? null,
      referenceId: input.referenceId ?? null,
      userId: input.userId,
      createdAt: now,
    },
    createdAt: now,
  });

  return { movementId, quantityBefore: currentStock, quantityAfter };
}

export function recordStockMovement(
  db: AppDatabase,
  input: StockMovementInput,
): StockMovementRecord {
  const movementId = randomUUID();
  const now = new Date().toISOString();

  const transaction = db.sqlite.transaction(() => {
    applyStockMovement(db, input, movementId, now);
  });

  transaction();

  const movement = db.sqlite
    .prepare(
      `SELECT sm.*, p.name AS product_name, u.name AS user_name
       FROM stock_movements sm
       JOIN products p ON p.id = sm.product_id
       JOIN users u ON u.id = sm.user_id
       WHERE sm.id = ?`,
    )
    .get(movementId) as any;

  return {
    id: movement.id,
    productId: movement.product_id,
    productName: movement.product_name,
    movementType: movement.movement_type,
    quantityBefore: movement.quantity_before,
    quantityChange: movement.quantity_change,
    quantityAfter: movement.quantity_after,
    referenceType: movement.reference_type,
    referenceId: movement.reference_id,
    notes: movement.notes,
    userId: movement.user_id,
    userName: movement.user_name,
    createdAt: movement.created_at,
  };
}

export function listStockMovements(
  db: AppDatabase,
  query?: { productId?: string; movementType?: string; startDate?: string; endDate?: string; limit?: number },
): StockMovementRecord[] {
  const clauses: string[] = [];
  const params: any[] = [];

  if (query?.productId) {
    clauses.push('sm.product_id = ?');
    params.push(query.productId);
  }
  if (query?.movementType) {
    clauses.push('sm.movement_type = ?');
    params.push(query.movementType);
  }
  if (query?.startDate) {
    clauses.push('sm.created_at >= ?');
    params.push(query.startDate);
  }
  if (query?.endDate) {
    clauses.push('sm.created_at <= ?');
    params.push(query.endDate);
  }

  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const limit = query?.limit ? `LIMIT ${query.limit}` : '';

  const rows = db.sqlite
    .prepare(
      `SELECT sm.*, p.name AS product_name, u.name AS user_name
       FROM stock_movements sm
       JOIN products p ON p.id = sm.product_id
       JOIN users u ON u.id = sm.user_id
       ${where}
       ORDER BY sm.created_at DESC
       ${limit}`,
    )
    .all(...params) as any[];

  return rows.map((row) => ({
    id: row.id,
    productId: row.product_id,
    productName: row.product_name,
    movementType: row.movement_type,
    quantityBefore: row.quantity_before,
    quantityChange: row.quantity_change,
    quantityAfter: row.quantity_after,
    referenceType: row.reference_type,
    referenceId: row.reference_id,
    notes: row.notes,
    userId: row.user_id,
    userName: row.user_name,
    createdAt: row.created_at,
  }));
}

export function createStockAdjustment(
  db: AppDatabase,
  input: {
    productId: string;
    adjustmentType: 'increase' | 'decrease';
    quantity: number;
    reason?: string;
    referenceNumber?: string;
    notes?: string;
    userId: string;
  },
): StockAdjustmentRecord {
  if (input.quantity <= 0) {
    throw new AppError('VALIDATION', 'Jumlah penyesuaian harus lebih dari 0');
  }

  const product = db.sqlite.prepare('SELECT id, name FROM products WHERE id = ?').get(input.productId) as { id: string; name: string } | undefined;
  if (!product) {
    throw new AppError('NOT_FOUND', 'Produk tidak ditemukan');
  }

  const now = new Date().toISOString();
  const adjustmentId = randomUUID();

  db.sqlite
    .prepare(
      `INSERT INTO stock_adjustments (
        id, product_id, adjustment_type, quantity, reason, reference_number,
        user_id, status, notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?)`,
    )
    .run(
      adjustmentId,
      input.productId,
      input.adjustmentType,
      input.quantity,
      input.reason ?? null,
      input.referenceNumber ?? null,
      input.userId,
      input.notes ?? null,
      now,
      now,
    );

  return getStockAdjustment(db, adjustmentId);
}

export function getStockAdjustment(db: AppDatabase, id: string): StockAdjustmentRecord {
  const row = db.sqlite
    .prepare(
      `SELECT sa.*, p.name AS product_name, u.name AS user_name, ua.name AS approved_by_name
       FROM stock_adjustments sa
       JOIN products p ON p.id = sa.product_id
       JOIN users u ON u.id = sa.user_id
       LEFT JOIN users ua ON ua.id = sa.approved_by_id
       WHERE sa.id = ?`,
    )
    .get(id) as any;

  if (!row) {
    throw new AppError('NOT_FOUND', 'Penyesuaian stok tidak ditemukan');
  }

  return {
    id: row.id,
    productId: row.product_id,
    productName: row.product_name,
    adjustmentType: row.adjustment_type,
    quantity: row.quantity,
    reason: row.reason,
    referenceNumber: row.reference_number,
    userId: row.user_id,
    userName: row.user_name,
    approvedById: row.approved_by_id,
    approvedByName: row.approved_by_name,
    status: row.status,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function approveStockAdjustment(
  db: AppDatabase,
  input: { adjustmentId: string; approved: boolean; approverId: string; notes?: string },
): StockAdjustmentRecord {
  const adjustment = getStockAdjustment(db, input.adjustmentId);

  if (adjustment.status !== 'pending') {
    throw new AppError('VALIDATION', 'Penyesuaian stok sudah diproses');
  }

  const now = new Date().toISOString();
  const newStatus = input.approved ? 'approved' : 'rejected';

  const movementId = randomUUID();
  const transaction = db.sqlite.transaction(() => {
    db.sqlite
      .prepare(
        `UPDATE stock_adjustments
         SET status = ?, approved_by_id = ?, notes = COALESCE(notes || ' ' || ?, notes, ?), updated_at = ?
         WHERE id = ?`,
      )
      .run(newStatus, input.approverId, input.notes ?? '', input.notes ?? null, now, input.adjustmentId);

    if (input.approved) {
      const quantityChange = adjustment.adjustmentType === 'increase' ? adjustment.quantity : -adjustment.quantity;
      applyStockMovement(db, {
        productId: adjustment.productId,
        movementType: 'adjustment',
        quantityChange,
        referenceType: 'adjustment',
        referenceId: adjustment.id,
        notes: adjustment.reason || undefined,
        userId: input.approverId,
        idempotencyKey: `stock_adjustment:${adjustment.id}`,
      }, movementId, now);
    }
  });

  transaction();

  return getStockAdjustment(db, input.adjustmentId);
}

export function listStockAdjustments(
  db: AppDatabase,
  query?: { status?: string; productId?: string; limit?: number },
): StockAdjustmentRecord[] {
  const clauses: string[] = [];
  const params: any[] = [];

  if (query?.status) {
    clauses.push('sa.status = ?');
    params.push(query.status);
  }
  if (query?.productId) {
    clauses.push('sa.product_id = ?');
    params.push(query.productId);
  }

  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const limit = query?.limit ? `LIMIT ${query.limit}` : '';

  const rows = db.sqlite
    .prepare(
      `SELECT sa.*, p.name AS product_name, u.name AS user_name, ua.name AS approved_by_name
       FROM stock_adjustments sa
       JOIN products p ON p.id = sa.product_id
       JOIN users u ON u.id = sa.user_id
       LEFT JOIN users ua ON ua.id = sa.approved_by_id
       ${where}
       ORDER BY sa.created_at DESC
       ${limit}`,
    )
    .all(...params) as any[];

  return rows.map((row) => ({
    id: row.id,
    productId: row.product_id,
    productName: row.product_name,
    adjustmentType: row.adjustment_type,
    quantity: row.quantity,
    reason: row.reason,
    referenceNumber: row.reference_number,
    userId: row.user_id,
    userName: row.user_name,
    approvedById: row.approved_by_id,
    approvedByName: row.approved_by_name,
    status: row.status,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));
}

export function generateOpnameNumber(db: AppDatabase): string {
  const date = new Date();
  const prefix = `OP${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}`;
  const row = db.sqlite.prepare("SELECT COUNT(*) AS c FROM stock_opname WHERE opname_number LIKE ?").get(`${prefix}%`) as { c: number };
  return `${prefix}-${String(row.c + 1).padStart(4, '0')}`;
}

const OPEN_OPNAME_STATUSES = ['draft', 'in_progress'];

/**
 * Value of an opname = Σ physical × HPP. Completed opnames use the frozen unit_cost snapshot
 * (legacy rows without a snapshot yield NULL), open opnames use the live product cost.
 * Selling price is never used for capital value.
 */
const OPNAME_VALUE_SQL = `(SELECT CASE WHEN so.status = 'completed' AND SUM(CASE WHEN soi.unit_cost IS NULL THEN 1 ELSE 0 END) > 0 THEN NULL
          ELSE SUM(soi.physical_stock * CASE WHEN so.status = 'completed' THEN soi.unit_cost ELSE COALESCE(p.cost, 0) END) END
   FROM stock_opname_items soi JOIN products p ON p.id = soi.product_id WHERE soi.opname_id = so.id)`;

function mapOpnameRow(row: any): StockOpnameRecord {
  return {
    id: row.id,
    opnameNumber: row.opname_number,
    opnameDate: row.opname_date,
    location: row.location,
    status: row.status,
    totalItemsCounted: row.total_items_counted,
    totalItemsDifference: row.total_items_difference,
    userId: row.user_id,
    userName: row.user_name,
    approvedById: row.approved_by_id,
    approvedByName: row.approved_by_name,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    completedAt: row.completed_at ?? null,
    cancelReason: row.cancel_reason ?? null,
    totalValue: row.total_value === null || row.total_value === undefined ? null : Math.round(row.total_value),
  };
}

export function createStockOpname(
  db: AppDatabase,
  input: { location?: string; notes?: string; userId: string },
): StockOpnameRecord {
  const opnameNumber = generateOpnameNumber(db);
  const opnameDate = new Date().toISOString().split('T')[0];
  const now = new Date().toISOString();
  const opnameId = randomUUID();

  db.sqlite
    .prepare(
      `INSERT INTO stock_opname (
        id, opname_number, opname_date, location, status, user_id, notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, 'draft', ?, ?, ?, ?)`,
    )
    .run(opnameId, opnameNumber, opnameDate, input.location ?? null, input.userId, input.notes ?? null, now, now);

  logAudit(db, { userId: input.userId, action: 'stock_opname.created', entity: 'stock_opname', entityId: opnameId, detail: JSON.stringify({ opnameNumber, location: input.location ?? null }) });
  return getStockOpname(db, opnameId);
}

export function getStockOpname(db: AppDatabase, id: string): StockOpnameRecord {
  const row = db.sqlite
    .prepare(
      `SELECT so.*, u.name AS user_name, ua.name AS approved_by_name, ${OPNAME_VALUE_SQL} AS total_value
       FROM stock_opname so
       JOIN users u ON u.id = so.user_id
       LEFT JOIN users ua ON ua.id = so.approved_by_id
       WHERE so.id = ?`,
    )
    .get(id) as any;

  if (!row) {
    throw new AppError('NOT_FOUND', 'Stock opname tidak ditemukan');
  }

  return mapOpnameRow(row);
}

function assertOpnameOpen(opname: StockOpnameRecord): void {
  if (!OPEN_OPNAME_STATUSES.includes(opname.status)) {
    throw new AppError('VALIDATION', 'Stock opname sudah difinalisasi/dibatalkan dan tidak dapat diubah lagi');
  }
}

/** Edit header (lokasi/catatan) while the opname is open or already completed (not cancelled). */
export function updateStockOpname(
  db: AppDatabase,
  input: { opnameId: string; location?: string | null; notes?: string | null; userId: string },
): StockOpnameRecord {
  const opname = getStockOpname(db, input.opnameId);
  if (opname.status === 'cancelled') {
    throw new AppError('VALIDATION', 'Stock opname yang dibatalkan tidak dapat diubah');
  }
  db.sqlite
    .prepare('UPDATE stock_opname SET location = ?, notes = ?, updated_at = ? WHERE id = ?')
    .run(
      input.location === undefined ? opname.location : (input.location?.trim() || null),
      input.notes === undefined ? opname.notes : (input.notes?.trim() || null),
      new Date().toISOString(),
      opname.id,
    );
  logAudit(db, { userId: input.userId, action: 'stock_opname.updated', entity: 'stock_opname', entityId: opname.id, detail: JSON.stringify({ before: { location: opname.location, notes: opname.notes }, after: { location: input.location, notes: input.notes } }) });
  return getStockOpname(db, opname.id);
}

export function addOpnameItem(
  db: AppDatabase,
  input: { opnameId: string; productId: string; physicalStock: number; notes?: string; userId?: string },
): StockOpnameItemRecord {
  const opname = getStockOpname(db, input.opnameId);
  assertOpnameOpen(opname);
  if (!Number.isFinite(input.physicalStock) || input.physicalStock < 0) {
    throw new AppError('VALIDATION', 'Stok fisik harus berupa angka ≥ 0');
  }

  const product = db.sqlite
    .prepare('SELECT id, name, unit_id, cost FROM products WHERE id = ?')
    .get(input.productId) as { id: string; name: string; unit_id: string | null; cost: number | null } | undefined;
  if (!product) {
    throw new AppError('NOT_FOUND', 'Produk tidak ditemukan');
  }

  const existing = db.sqlite
    .prepare('SELECT id, physical_stock FROM stock_opname_items WHERE opname_id = ? AND product_id = ?')
    .get(input.opnameId, input.productId) as { id: string; physical_stock: number } | undefined;

  const systemStock = getCurrentStock(db, input.productId);
  const itemId = existing?.id || randomUUID();
  const now = new Date().toISOString();

  const run = db.sqlite.transaction(() => {
    if (existing) {
      db.sqlite
        .prepare('UPDATE stock_opname_items SET physical_stock = ?, notes = ?, unit_cost = ?, updated_at = ? WHERE id = ?')
        .run(input.physicalStock, input.notes ?? null, product.cost ?? 0, now, existing.id);
      if (existing.physical_stock !== input.physicalStock) {
        logAudit(db, {
          userId: input.userId ?? null,
          action: 'stock_opname.item_updated',
          entity: 'stock_opname',
          entityId: input.opnameId,
          detail: JSON.stringify({ productId: input.productId, productName: product.name, before: existing.physical_stock, after: input.physicalStock }),
        });
      }
    } else {
      db.sqlite
        .prepare(
          `INSERT INTO stock_opname_items (id, opname_id, product_id, system_stock, physical_stock, unit_id, notes, unit_cost, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(itemId, input.opnameId, input.productId, systemStock, input.physicalStock, product.unit_id, input.notes ?? null, product.cost ?? 0, now);
    }
    if (opname.status === 'draft') {
      db.sqlite.prepare("UPDATE stock_opname SET status = 'in_progress' WHERE id = ?").run(input.opnameId);
    }
    recalculateOpnameStats(db, input.opnameId);
  });
  run();

  return getOpnameItem(db, itemId);
}

/** Adds every active product (optionally one category) not yet counted, physical = system as a starting point. */
export function bulkAddOpnameItems(
  db: AppDatabase,
  input: { opnameId: string; categoryId?: string; userId: string },
): { added: number } {
  const opname = getStockOpname(db, input.opnameId);
  assertOpnameOpen(opname);
  const params: string[] = [input.opnameId];
  let where = 'p.is_active = 1 AND p.id NOT IN (SELECT product_id FROM stock_opname_items WHERE opname_id = ?)';
  if (input.categoryId) {
    where += ' AND p.category_id = ?';
    params.push(input.categoryId);
  }
  const products = db.sqlite
    .prepare(`SELECT p.id, p.stock, p.unit_id, p.cost FROM products p WHERE ${where} ORDER BY p.name COLLATE NOCASE`)
    .all(...params) as { id: string; stock: number; unit_id: string | null; cost: number | null }[];
  const now = new Date().toISOString();
  const insert = db.sqlite.prepare(
    `INSERT INTO stock_opname_items (id, opname_id, product_id, system_stock, physical_stock, unit_id, notes, unit_cost, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?)`,
  );
  const run = db.sqlite.transaction(() => {
    for (const product of products) {
      insert.run(randomUUID(), input.opnameId, product.id, product.stock, product.stock, product.unit_id, product.cost ?? 0, now);
    }
    if (products.length > 0 && opname.status === 'draft') {
      db.sqlite.prepare("UPDATE stock_opname SET status = 'in_progress' WHERE id = ?").run(input.opnameId);
    }
    recalculateOpnameStats(db, input.opnameId);
    logAudit(db, { userId: input.userId, action: 'stock_opname.bulk_added', entity: 'stock_opname', entityId: input.opnameId, detail: JSON.stringify({ added: products.length, categoryId: input.categoryId ?? null }) });
  });
  run();
  return { added: products.length };
}

export function removeOpnameItem(db: AppDatabase, input: { itemId: string; userId: string }): void {
  const item = db.sqlite
    .prepare('SELECT soi.id, soi.opname_id, soi.product_id, soi.physical_stock, p.name FROM stock_opname_items soi JOIN products p ON p.id = soi.product_id WHERE soi.id = ?')
    .get(input.itemId) as { id: string; opname_id: string; product_id: string; physical_stock: number; name: string } | undefined;
  if (!item) throw new AppError('NOT_FOUND', 'Item opname tidak ditemukan');
  assertOpnameOpen(getStockOpname(db, item.opname_id));
  const run = db.sqlite.transaction(() => {
    db.sqlite.prepare('DELETE FROM stock_opname_items WHERE id = ?').run(item.id);
    recalculateOpnameStats(db, item.opname_id);
    logAudit(db, { userId: input.userId, action: 'stock_opname.item_removed', entity: 'stock_opname', entityId: item.opname_id, detail: JSON.stringify({ productId: item.product_id, productName: item.name, physicalStock: item.physical_stock }) });
  });
  run();
}

/**
 * Revise the physical count of an item in a COMPLETED opname. The stock was already adjusted at
 * finalization, so only the correction delta (new physical − old physical) is applied as a new
 * 'opname' stock movement. System stock and the HPP snapshot stay as frozen at finalization.
 */
export function reviseCompletedOpnameItem(
  db: AppDatabase,
  input: { itemId: string; physicalStock: number; notes?: string | null; reason: string; userId: string },
): StockOpnameItemRecord {
  const item = db.sqlite
    .prepare('SELECT soi.id, soi.opname_id, soi.product_id, soi.physical_stock, soi.notes, p.name FROM stock_opname_items soi JOIN products p ON p.id = soi.product_id WHERE soi.id = ?')
    .get(input.itemId) as { id: string; opname_id: string; product_id: string; physical_stock: number; notes: string | null; name: string } | undefined;
  if (!item) throw new AppError('NOT_FOUND', 'Item opname tidak ditemukan');
  const opname = getStockOpname(db, item.opname_id);
  if (opname.status !== 'completed') {
    throw new AppError('VALIDATION', 'Hanya opname berstatus Final yang dapat direvisi');
  }
  if (!Number.isFinite(input.physicalStock) || input.physicalStock < 0) {
    throw new AppError('VALIDATION', 'Stok fisik harus berupa angka ≥ 0');
  }
  const reason = (input.reason ?? '').trim();
  if (reason.length < 3) throw new AppError('VALIDATION', 'Alasan revisi wajib diisi (min. 3 karakter)');

  const delta = input.physicalStock - item.physical_stock;
  const notes = input.notes === undefined ? item.notes : (input.notes?.trim() || null);
  const now = new Date().toISOString();

  const run = db.sqlite.transaction(() => {
    db.sqlite
      .prepare('UPDATE stock_opname_items SET physical_stock = ?, notes = ?, updated_at = ? WHERE id = ?')
      .run(input.physicalStock, notes, now, item.id);
    if (delta !== 0) {
      const movementId = randomUUID();
      applyStockMovement(db, {
        productId: item.product_id,
        movementType: 'opname',
        quantityChange: delta,
        referenceType: 'opname',
        referenceId: opname.id,
        notes: `Revisi opname: ${opname.opnameNumber} — ${reason.slice(0, 200)}`,
        userId: input.userId,
        idempotencyKey: `stock_opname_revision:${opname.id}:${item.product_id}:${movementId}`,
      }, movementId, now);
    }
    recalculateOpnameStats(db, opname.id);
    logAudit(db, {
      userId: input.userId,
      action: 'stock_opname.item_revised',
      entity: 'stock_opname',
      entityId: opname.id,
      detail: JSON.stringify({ opnameNumber: opname.opnameNumber, productId: item.product_id, productName: item.name, before: item.physical_stock, after: input.physicalStock, stockDelta: delta, reason }),
    });
  });
  run();
  return getOpnameItem(db, item.id);
}

export function cancelStockOpname(db: AppDatabase, input: { opnameId: string; reason: string; userId: string }): StockOpnameRecord {
  const opname = getStockOpname(db, input.opnameId);
  assertOpnameOpen(opname);
  const reason = (input.reason ?? '').trim();
  if (reason.length < 3) throw new AppError('VALIDATION', 'Alasan pembatalan wajib diisi (min. 3 karakter)');
  const now = new Date().toISOString();
  db.sqlite
    .prepare("UPDATE stock_opname SET status = 'cancelled', cancelled_at = ?, cancel_reason = ?, updated_at = ? WHERE id = ?")
    .run(now, reason.slice(0, 300), now, opname.id);
  logAudit(db, { userId: input.userId, action: 'stock_opname.cancelled', entity: 'stock_opname', entityId: opname.id, detail: JSON.stringify({ opnameNumber: opname.opnameNumber, reason }) });
  return getStockOpname(db, opname.id);
}

const OPNAME_ITEM_SELECT = `
  SELECT soi.*, p.name AS product_name, COALESCE(NULLIF(p.sku, ''), NULLIF(p.barcode, '')) AS product_code,
         p.category_id, c.name AS category_name, u.name AS unit_name, p.cost AS live_cost, so.status AS opname_status
  FROM stock_opname_items soi
  JOIN stock_opname so ON so.id = soi.opname_id
  JOIN products p ON p.id = soi.product_id
  LEFT JOIN categories c ON c.id = p.category_id
  LEFT JOIN units u ON u.id = soi.unit_id`;

function mapItemRow(row: any): StockOpnameItemRecord {
  const unitCost: number | null = row.opname_status === 'completed' ? (row.unit_cost ?? null) : Number(row.live_cost ?? 0);
  const difference = row.physical_stock - row.system_stock;
  return {
    id: row.id,
    opnameId: row.opname_id,
    productId: row.product_id,
    productName: row.product_name,
    systemStock: row.system_stock,
    physicalStock: row.physical_stock,
    difference,
    unitId: row.unit_id,
    unitName: row.unit_name,
    notes: row.notes,
    productCode: row.product_code ?? null,
    categoryId: row.category_id ?? null,
    categoryName: row.category_name ?? null,
    unitCost,
    totalValue: unitCost === null ? null : Math.round(row.physical_stock * unitCost),
    differenceValue: unitCost === null ? null : Math.round(difference * unitCost),
    updatedAt: row.updated_at ?? null,
  };
}

function getOpnameItem(db: AppDatabase, itemId: string): StockOpnameItemRecord {
  const row = db.sqlite.prepare(`${OPNAME_ITEM_SELECT} WHERE soi.id = ?`).get(itemId) as any;
  if (!row) throw new AppError('NOT_FOUND', 'Item opname tidak ditemukan');
  return mapItemRow(row);
}

function recalculateOpnameStats(db: AppDatabase, opnameId: string): void {
  const stats = db.sqlite
    .prepare(
      `SELECT COUNT(*) AS counted, SUM(ABS(physical_stock - system_stock)) AS diff
       FROM stock_opname_items WHERE opname_id = ?`,
    )
    .get(opnameId) as { counted: number; diff: number | null };

  db.sqlite
    .prepare(
      'UPDATE stock_opname SET total_items_counted = ?, total_items_difference = ?, updated_at = ? WHERE id = ?',
    )
    .run(stats.counted, stats.diff || 0, new Date().toISOString(), opnameId);
}

export function listOpnameItems(db: AppDatabase, opnameId: string, filters: { categoryId?: string } = {}): StockOpnameItemRecord[] {
  const params: string[] = [opnameId];
  let where = 'soi.opname_id = ?';
  if (filters.categoryId) {
    where += ' AND p.category_id = ?';
    params.push(filters.categoryId);
  }
  const rows = db.sqlite
    .prepare(`${OPNAME_ITEM_SELECT} WHERE ${where} ORDER BY p.name COLLATE NOCASE`)
    .all(...params) as any[];
  return rows.map(mapItemRow);
}

export type OpnameValuation = {
  opname: StockOpnameRecord;
  items: StockOpnameItemRecord[];
  summary: {
    totalSku: number;
    totalSystemQuantity: number;
    totalPhysicalQuantity: number;
    totalInventoryValue: number | null;
    totalDifferenceValue: number | null;
    overCount: number;
    shortCount: number;
    matchCount: number;
    hasCostSnapshot: boolean;
  };
};

/** Stock opname valuation: Total Inventory Value = Physical Stock × HPP (never selling price). */
export function getOpnameValuation(db: AppDatabase, opnameId: string, filters: { categoryId?: string } = {}): OpnameValuation {
  const opname = getStockOpname(db, opnameId);
  const items = listOpnameItems(db, opnameId, filters);
  const hasCostSnapshot = items.every((item) => item.unitCost !== null);
  return {
    opname,
    items,
    summary: {
      totalSku: items.length,
      totalSystemQuantity: items.reduce((s, i) => s + i.systemStock, 0),
      totalPhysicalQuantity: items.reduce((s, i) => s + i.physicalStock, 0),
      totalInventoryValue: hasCostSnapshot ? items.reduce((s, i) => s + (i.totalValue ?? 0), 0) : null,
      totalDifferenceValue: hasCostSnapshot ? items.reduce((s, i) => s + (i.differenceValue ?? 0), 0) : null,
      overCount: items.filter((i) => i.difference > 0).length,
      shortCount: items.filter((i) => i.difference < 0).length,
      matchCount: items.filter((i) => i.difference === 0).length,
      hasCostSnapshot,
    },
  };
}

export function completeStockOpname(db: AppDatabase, input: { opnameId: string; userId: string }): StockOpnameRecord {
  const opname = getStockOpname(db, input.opnameId);
  if (opname.status !== 'draft' && opname.status !== 'in_progress') {
    throw new AppError('VALIDATION', 'Stock opname tidak dapat diselesaikan');
  }

  const items = listOpnameItems(db, input.opnameId);
  if (items.length === 0) {
    throw new AppError('VALIDATION', 'Tambahkan minimal satu item sebelum finalisasi');
  }
  const now = new Date().toISOString();

  const transaction = db.sqlite.transaction(() => {
    // Re-check inside the transaction so a concurrent finalization cannot apply the difference twice.
    const flipped = db.sqlite
      .prepare("UPDATE stock_opname SET status = 'completed', completed_at = ?, approved_by_id = ?, updated_at = ? WHERE id = ? AND status IN ('draft', 'in_progress')")
      .run(now, input.userId, now, input.opnameId);
    if (flipped.changes !== 1) {
      throw new AppError('CONFLICT', 'Stock opname sudah difinalisasi');
    }

    // Freeze the HPP snapshot at the moment of finalization. Historical transaction costs are untouched.
    db.sqlite
      .prepare('UPDATE stock_opname_items SET unit_cost = (SELECT COALESCE(p.cost, 0) FROM products p WHERE p.id = stock_opname_items.product_id) WHERE opname_id = ?')
      .run(input.opnameId);

    let adjusted = 0;
    for (const item of items) {
      const difference = item.physicalStock - item.systemStock;
      if (difference !== 0) {
        // One movement id per item: stock_movements.id is a primary key.
        applyStockMovement(db, {
          productId: item.productId,
          movementType: 'opname',
          quantityChange: difference,
          referenceType: 'opname',
          referenceId: opname.id,
          notes: `Opname: ${opname.opnameNumber}`,
          userId: input.userId,
          idempotencyKey: `stock_opname:${opname.id}:${item.productId}`,
        }, randomUUID(), now);
        adjusted += 1;
      }
    }
    logAudit(db, {
      userId: input.userId,
      action: 'stock_opname.completed',
      entity: 'stock_opname',
      entityId: opname.id,
      detail: JSON.stringify({ opnameNumber: opname.opnameNumber, items: items.length, adjusted }),
    });
  });

  transaction();

  return getStockOpname(db, input.opnameId);
}

export function listStockOpnames(
  db: AppDatabase,
  query?: { status?: string; limit?: number; startDate?: string; endDate?: string },
): StockOpnameRecord[] {
  const clauses: string[] = [];
  const params: any[] = [];

  if (query?.status) {
    clauses.push('so.status = ?');
    params.push(query.status);
  }
  if (query?.startDate) {
    clauses.push('so.opname_date >= ?');
    params.push(query.startDate);
  }
  if (query?.endDate) {
    clauses.push('so.opname_date <= ?');
    params.push(query.endDate);
  }

  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const limit = query?.limit ? `LIMIT ${Math.min(Math.max(Math.floor(query.limit), 1), 1000)}` : '';

  const rows = db.sqlite
    .prepare(
      `SELECT so.*, u.name AS user_name, ua.name AS approved_by_name, ${OPNAME_VALUE_SQL} AS total_value
       FROM stock_opname so
       JOIN users u ON u.id = so.user_id
       LEFT JOIN users ua ON ua.id = so.approved_by_id
       ${where}
       ORDER BY so.opname_date DESC, so.created_at DESC
       ${limit}`,
    )
    .all(...params) as any[];

  return rows.map(mapOpnameRow);
}

// ---------------------------------------------------------------------------
// Inventory valuation (current stock × HPP) and saved valuation snapshots
// ---------------------------------------------------------------------------

export type StockValuationRow = {
  productId: string;
  productCode: string | null;
  productName: string;
  categoryId: string | null;
  categoryName: string | null;
  unitName: string | null;
  stock: number;
  unitCost: number;
  totalValue: number;
};

export type StockValuation = {
  rows: StockValuationRow[];
  summary: { totalSku: number; totalQuantity: number; totalInventoryValue: number; zeroCostSku: number; negativeStockSku: number };
  categories: { categoryId: string | null; categoryName: string; sku: number; quantity: number; value: number }[];
};

/** Current merchandise valuation: Σ stock × HPP (products.cost). Selling price is never used. */
export function getStockValuation(db: AppDatabase, filters: { categoryId?: string; search?: string } = {}): StockValuation {
  const clauses = ['p.is_active = 1'];
  const params: string[] = [];
  if (filters.categoryId) {
    clauses.push('p.category_id = ?');
    params.push(filters.categoryId);
  }
  if (filters.search?.trim()) {
    clauses.push('(p.name LIKE ? OR p.sku LIKE ? OR p.barcode LIKE ?)');
    const like = `%${filters.search.trim()}%`;
    params.push(like, like, like);
  }
  const raw = db.sqlite
    .prepare(
      `SELECT p.id, p.name, COALESCE(NULLIF(p.sku, ''), NULLIF(p.barcode, '')) AS code, p.category_id, c.name AS category_name,
              u.name AS unit_name, COALESCE(p.stock, 0) AS stock, COALESCE(p.cost, 0) AS cost
       FROM products p
       LEFT JOIN categories c ON c.id = p.category_id
       LEFT JOIN units u ON u.id = p.unit_id
       WHERE ${clauses.join(' AND ')}
       ORDER BY p.name COLLATE NOCASE`,
    )
    .all(...params) as any[];
  const rows: StockValuationRow[] = raw.map((r) => ({
    productId: r.id,
    productCode: r.code ?? null,
    productName: r.name,
    categoryId: r.category_id ?? null,
    categoryName: r.category_name ?? null,
    unitName: r.unit_name ?? null,
    stock: r.stock,
    unitCost: Math.round(r.cost),
    totalValue: Math.round(r.stock * r.cost),
  }));
  const categoryMap = new Map<string, StockValuation['categories'][number]>();
  for (const row of rows) {
    const key = row.categoryId ?? '';
    const entry = categoryMap.get(key) ?? { categoryId: row.categoryId, categoryName: row.categoryName ?? 'Tanpa Kategori', sku: 0, quantity: 0, value: 0 };
    entry.sku += 1;
    entry.quantity += row.stock;
    entry.value += row.totalValue;
    categoryMap.set(key, entry);
  }
  return {
    rows,
    summary: {
      totalSku: rows.length,
      totalQuantity: rows.reduce((s, r) => s + r.stock, 0),
      totalInventoryValue: rows.reduce((s, r) => s + r.totalValue, 0),
      zeroCostSku: rows.filter((r) => r.unitCost <= 0 && r.stock > 0).length,
      negativeStockSku: rows.filter((r) => r.stock < 0).length,
    },
    categories: [...categoryMap.values()].sort((a, b) => b.value - a.value),
  };
}

export type ValuationSnapshotRecord = {
  id: string;
  valuationDate: string;
  totalItems: number;
  totalCostValue: number;
  method: string;
  notes: string | null;
  userName: string | null;
  createdAt: string;
};

/** Saves the current valuation into the existing inventory_valuation tables (method 'standard' = HPP on product master). */
export function saveValuationSnapshot(db: AppDatabase, input: { notes?: string; userId: string }): ValuationSnapshotRecord {
  const valuation = getStockValuation(db);
  const id = randomUUID();
  const now = new Date().toISOString();
  const run = db.sqlite.transaction(() => {
    db.sqlite
      .prepare(
        `INSERT INTO inventory_valuation (id, valuation_date, total_items, total_cost_value, total_retail_value, method, user_id, notes, created_at)
         VALUES (?, ?, ?, ?, 0, 'standard', ?, ?, ?)`,
      )
      .run(id, now.slice(0, 10), valuation.summary.totalSku, valuation.summary.totalInventoryValue, input.userId, input.notes?.trim() || null, now);
    const insert = db.sqlite.prepare(
      'INSERT INTO inventory_valuation_items (id, valuation_id, product_id, quantity, unit_cost, unit_retail, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)',
    );
    for (const row of valuation.rows) insert.run(randomUUID(), id, row.productId, row.stock, row.unitCost, now);
    logAudit(db, { userId: input.userId, action: 'inventory.valuation_snapshot', entity: 'inventory_valuation', entityId: id, detail: JSON.stringify({ totalItems: valuation.summary.totalSku, totalCostValue: valuation.summary.totalInventoryValue }) });
  });
  run();
  const created = listValuationSnapshots(db).find((s) => s.id === id);
  if (!created) throw new AppError('INTERNAL', 'Snapshot valuasi gagal disimpan');
  return created;
}

export function listValuationSnapshots(db: AppDatabase, limit = 50): ValuationSnapshotRecord[] {
  const rows = db.sqlite
    .prepare(
      `SELECT iv.*, u.name AS user_name FROM inventory_valuation iv LEFT JOIN users u ON u.id = iv.user_id
       ORDER BY iv.created_at DESC LIMIT ?`,
    )
    .all(Math.min(Math.max(limit, 1), 500)) as any[];
  return rows.map((row) => ({
    id: row.id,
    valuationDate: row.valuation_date,
    totalItems: row.total_items,
    totalCostValue: Math.round(row.total_cost_value),
    method: row.method,
    notes: row.notes ?? null,
    userName: row.user_name ?? null,
    createdAt: row.created_at,
  }));
}

export function getValuationSnapshot(db: AppDatabase, id: string): { snapshot: ValuationSnapshotRecord; rows: StockValuationRow[] } {
  const snapshot = listValuationSnapshots(db, 500).find((s) => s.id === id);
  if (!snapshot) throw new AppError('NOT_FOUND', 'Snapshot valuasi tidak ditemukan');
  const raw = db.sqlite
    .prepare(
      `SELECT ivi.product_id, ivi.quantity, ivi.unit_cost, p.name, COALESCE(NULLIF(p.sku, ''), NULLIF(p.barcode, '')) AS code,
              p.category_id, c.name AS category_name, u.name AS unit_name
       FROM inventory_valuation_items ivi
       JOIN products p ON p.id = ivi.product_id
       LEFT JOIN categories c ON c.id = p.category_id
       LEFT JOIN units u ON u.id = p.unit_id
       WHERE ivi.valuation_id = ? ORDER BY p.name COLLATE NOCASE`,
    )
    .all(id) as any[];
  return {
    snapshot,
    rows: raw.map((r) => ({
      productId: r.product_id,
      productCode: r.code ?? null,
      productName: r.name,
      categoryId: r.category_id ?? null,
      categoryName: r.category_name ?? null,
      unitName: r.unit_name ?? null,
      stock: r.quantity,
      unitCost: Math.round(r.unit_cost),
      totalValue: Math.round(r.quantity * r.unit_cost),
    })),
  };
}

export function upsertProductInventorySettings(
  db: AppDatabase,
  input: { productId: string; minimumStock?: number; maximumStock?: number; reorderPoint?: number; isLowStockAlertEnabled?: boolean },
): ProductInventorySettingsRecord {
  const now = new Date().toISOString();

  const existing = db.sqlite
    .prepare('SELECT product_id FROM product_inventory_settings WHERE product_id = ?')
    .get(input.productId) as { product_id: string } | undefined;

  if (existing) {
    const assignments: string[] = [];
    const params: any[] = [];

    if (input.minimumStock !== undefined) { assignments.push('minimum_stock = ?'); params.push(input.minimumStock); }
    if (input.maximumStock !== undefined) { assignments.push('maximum_stock = ?'); params.push(input.maximumStock); }
    if (input.reorderPoint !== undefined) { assignments.push('reorder_point = ?'); params.push(input.reorderPoint); }
    if (input.isLowStockAlertEnabled !== undefined) { assignments.push('is_low_stock_alert_enabled = ?'); params.push(input.isLowStockAlertEnabled ? 1 : 0); }
    assignments.push('updated_at = ?'); params.push(now);
    params.push(input.productId);

    db.sqlite
      .prepare(`UPDATE product_inventory_settings SET ${assignments.join(', ')} WHERE product_id = ?`)
      .run(...params);
  } else {
    db.sqlite
      .prepare(
        `INSERT INTO product_inventory_settings (product_id, minimum_stock, maximum_stock, reorder_point, is_low_stock_alert_enabled, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.productId,
        input.minimumStock ?? 0,
        input.maximumStock ?? null,
        input.reorderPoint ?? null,
        input.isLowStockAlertEnabled !== false ? 1 : 0,
        now,
        now,
      );
  }

  return getProductInventorySettings(db, input.productId);
}

export function getProductInventorySettings(db: AppDatabase, productId: string): ProductInventorySettingsRecord {
  const row = db.sqlite
    .prepare(
      `SELECT pis.*, p.name AS product_name
       FROM product_inventory_settings pis
       JOIN products p ON p.id = pis.product_id
       WHERE pis.product_id = ?`,
    )
    .get(productId) as any;

  if (!row) {
    return {
      productId,
      productName: '',
      minimumStock: 0,
      maximumStock: null,
      reorderPoint: null,
      isLowStockAlertEnabled: true,
      lastRestockDate: null,
    };
  }

  return {
    productId: row.product_id,
    productName: row.product_name,
    minimumStock: row.minimum_stock,
    maximumStock: row.maximum_stock,
    reorderPoint: row.reorder_point,
    isLowStockAlertEnabled: row.is_low_stock_alert_enabled === 1,
    lastRestockDate: row.last_restock_date,
  };
}

export function getLowStockAlerts(db: AppDatabase): LowStockAlert[] {
  const rows = db.sqlite
    .prepare(
      `SELECT p.id AS product_id, p.name AS product_name, p.stock AS current_stock,
              COALESCE(pis.minimum_stock, s.value, 10) AS minimum_stock, u.name AS unit_name
       FROM products p
       LEFT JOIN product_inventory_settings pis ON pis.product_id = p.id
       LEFT JOIN units u ON u.id = p.unit_id
       LEFT JOIN settings s ON s.key = 'low_stock_threshold'
       WHERE p.is_active = 1
         AND (pis.is_low_stock_alert_enabled = 1 OR pis.is_low_stock_alert_enabled IS NULL)
         AND p.stock <= COALESCE(pis.minimum_stock, CAST(s.value AS REAL), 10)
       ORDER BY p.stock ASC, p.name COLLATE NOCASE`,
    )
    .all() as any[];

  return rows.map((row) => ({
    productId: row.product_id,
    productName: row.product_name,
    currentStock: row.current_stock,
    minimumStock: row.minimum_stock,
    unitName: row.unit_name,
  }));
}

export function getInventoryValuation(db: AppDatabase): { totalItems: number; totalCostValue: number; totalRetailValue: number } {
  const row = db.sqlite
    .prepare(
      `SELECT COUNT(*) AS total_items, SUM(p.stock) AS total_quantity, SUM(p.stock * p.cost) AS total_cost_value, SUM(p.stock * p.price) AS total_retail_value
       FROM products p WHERE p.is_active = 1`,
    )
    .get() as any;

  return {
    totalItems: row.total_items || 0,
    totalCostValue: row.total_cost_value || 0,
    totalRetailValue: row.total_retail_value || 0,
  };
}

// ---------------------------------------------------------------------------
// Produksi: pemakaian bahan baku, barang masuk non-PO, barang keluar umum
// ---------------------------------------------------------------------------

export type ProductionUsageResult = {
  usageId: string;
  movementUseId: string | null;
  movementWasteId: string | null;
  productId: string;
  quantityUsed: number;
  quantityWaste: number;
};

export function recordProductionUsage(
  db: AppDatabase,
  input: {
    productId: string;
    quantityUsed: number;
    quantityWaste: number;
    printingOrderId: string;
    operatorId: string;
    notes?: string;
    idempotencyKey: string;
  },
): ProductionUsageResult {
  if (!Number.isFinite(input.quantityUsed) || input.quantityUsed <= 0) {
    throw new AppError('VALIDATION', 'Jumlah terpakai harus lebih dari 0');
  }
  if (!Number.isFinite(input.quantityWaste) || input.quantityWaste < 0) {
    throw new AppError('VALIDATION', 'Jumlah terbuang tidak boleh negatif');
  }

  const product = db.sqlite
    .prepare('SELECT id, name, item_type FROM products WHERE id = ?')
    .get(input.productId) as { id: string; name: string; item_type: string } | undefined;
  if (!product) {
    throw new AppError('NOT_FOUND', 'Produk tidak ditemukan');
  }

  const printingOrder = db.sqlite
    .prepare('SELECT id FROM printing_orders WHERE id = ?')
    .get(input.printingOrderId) as { id: string } | undefined;
  if (!printingOrder) {
    throw new AppError('NOT_FOUND', 'Order cetak tidak ditemukan');
  }

  const operator = db.sqlite
    .prepare('SELECT id FROM users WHERE id = ?')
    .get(input.operatorId) as { id: string } | undefined;
  if (!operator) {
    throw new AppError('NOT_FOUND', 'Operator tidak ditemukan');
  }

  const currentStock = getCurrentStock(db, input.productId);
  const totalOut = input.quantityUsed + input.quantityWaste;
  if (currentStock - totalOut < 0) {
    throw new AppError('INSUFFICIENT_STOCK', 'Stok tidak mencukupi untuk pemakaian produksi');
  }

  const usageId = randomUUID();
  const now = new Date().toISOString();

  const run = db.sqlite.transaction(() => {
    const movementUseId = randomUUID();
    applyStockMovement(
      db,
      {
        productId: input.productId,
        movementType: 'production_use',
        quantityChange: -input.quantityUsed,
        referenceType: 'production_usage',
        referenceId: usageId,
        notes: `Pemakaian produksi${input.notes ? ` — ${input.notes}` : ''}`,
        userId: input.operatorId,
        idempotencyKey: `${input.idempotencyKey}:use`,
      },
      movementUseId,
      now,
    );

    let movementWasteId: string | null = null;
    if (input.quantityWaste > 0) {
      movementWasteId = randomUUID();
      applyStockMovement(
        db,
        {
          productId: input.productId,
          movementType: 'production_waste',
          quantityChange: -input.quantityWaste,
          referenceType: 'production_usage',
          referenceId: usageId,
          notes: `Bahan terbuang produksi${input.notes ? ` — ${input.notes}` : ''}`,
          userId: input.operatorId,
          idempotencyKey: `${input.idempotencyKey}:waste`,
        },
        movementWasteId,
        now,
      );
    }

    db.sqlite
      .prepare(
        `INSERT INTO production_usages (
          id, printing_order_id, product_id, quantity_used, quantity_waste, area_sqm,
          operator_id, notes, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        usageId,
        input.printingOrderId,
        input.productId,
        input.quantityUsed,
        input.quantityWaste,
        0,
        input.operatorId,
        input.notes ?? null,
        now,
      );

    appendOutboxEvent(db, {
      eventType: 'inventory.movement.recorded',
      aggregateType: 'production_usage',
      aggregateId: usageId,
      idempotencyKey: input.idempotencyKey,
      payload: {
        usageId,
        productId: input.productId,
        productName: product.name,
        movementType: 'production_use',
        quantityUsed: input.quantityUsed,
        quantityWaste: input.quantityWaste,
        printingOrderId: input.printingOrderId,
        operatorId: input.operatorId,
        notes: input.notes ?? null,
        createdAt: now,
      },
      createdAt: now,
    });

    logAudit(db, {
      userId: input.operatorId,
      action: 'production_usage.recorded',
      entity: 'production_usage',
      entityId: usageId,
      detail: JSON.stringify({
        productId: input.productId,
        productName: product.name,
        quantityUsed: input.quantityUsed,
        quantityWaste: input.quantityWaste,
        printingOrderId: input.printingOrderId,
        notes: input.notes ?? null,
      }),
    });

    // Adjust Moving Weighted Average stock value (unit_cost unchanged)
    if (input.quantityUsed > 0) {
      recalculateStockValueOnOut(db, input.productId, input.quantityUsed);
    }
    if (input.quantityWaste > 0) {
      recalculateStockValueOnOut(db, input.productId, input.quantityWaste);
    }
  });
  run();

  return {
    usageId,
    movementUseId: null,
    movementWasteId: null,
    productId: input.productId,
    quantityUsed: input.quantityUsed,
    quantityWaste: input.quantityWaste,
  };
}

export type StockInNonPOResult = {
  movementId: string;
  productId: string;
  quantityBuyUnit: number;
  quantityBaseUnit: number;
};

export function recordStockInNonPO(
  db: AppDatabase,
  input: {
    productId: string;
    quantity: number;
    unitId: string;
    unitPrice: number;
    supplierId?: string;
    notes?: string;
    idempotencyKey: string;
  },
): StockInNonPOResult {
  if (!Number.isFinite(input.quantity) || input.quantity <= 0) {
    throw new AppError('VALIDATION', 'Jumlah harus lebih dari 0');
  }
  if (!Number.isSafeInteger(input.unitPrice) || input.unitPrice < 0) {
    throw new AppError('VALIDATION', 'Harga satuan harus berupa Rupiah bulat yang tidak negatif');
  }

  const product = db.sqlite
    .prepare('SELECT id, name, item_type FROM products WHERE id = ?')
    .get(input.productId) as { id: string; name: string; item_type: string } | undefined;
  if (!product) {
    throw new AppError('NOT_FOUND', 'Produk tidak ditemukan');
  }

  const unit = db.sqlite
    .prepare('SELECT id FROM units WHERE id = ?')
    .get(input.unitId) as { id: string } | undefined;
  if (!unit) {
    throw new AppError('NOT_FOUND', 'Satuan tidak ditemukan');
  }

  // Konversi ke satuan dasar
  let quantityBaseUnit = input.quantity;
  const conversion = db.sqlite
    .prepare(
      `SELECT factor FROM product_unit_conversion WHERE product_id = ? AND buy_unit_id = ?`,
    )
    .get(input.productId, input.unitId) as { factor: number } | undefined;
  if (conversion) {
    quantityBaseUnit = input.quantity * conversion.factor;
  }

  const now = new Date().toISOString();
  const movementId = randomUUID();

  const run = db.sqlite.transaction(() => {
    applyStockMovement(
      db,
      {
        productId: input.productId,
        movementType: 'stock_in_non_po',
        quantityChange: quantityBaseUnit,
        referenceType: 'stock_in_non_po',
        referenceId: movementId,
        notes: `Barang masuk non-PO${input.notes ? ` — ${input.notes}` : ''}`,
        userId: input.supplierId ?? input.productId,
        idempotencyKey: input.idempotencyKey,
      },
      movementId,
      now,
    );

    appendOutboxEvent(db, {
      eventType: 'inventory.movement.recorded',
      aggregateType: 'stock_in_non_po',
      aggregateId: movementId,
      idempotencyKey: input.idempotencyKey,
      payload: {
        movementId,
        productId: input.productId,
        productName: product.name,
        movementType: 'stock_in_non_po',
        quantity: input.quantity,
        unitId: input.unitId,
        unitPrice: input.unitPrice,
        supplierId: input.supplierId ?? null,
        notes: input.notes ?? null,
        createdAt: now,
      },
      createdAt: now,
    });

    logAudit(db, {
      userId: input.supplierId ?? '',
      action: 'stock_in_non_po.recorded',
      entity: 'stock_movement',
      entityId: movementId,
      detail: JSON.stringify({
        productId: input.productId,
        productName: product.name,
        quantity: input.quantity,
        unitId: input.unitId,
        unitPrice: input.unitPrice,
        supplierId: input.supplierId ?? null,
        notes: input.notes ?? null,
      }),
    });

    // Update Moving Weighted Average stock value
    recalculateStockValueOnIn(db, input.productId, quantityBaseUnit, input.unitPrice);
  });
  run();

  return {
    movementId,
    productId: input.productId,
    quantityBuyUnit: input.quantity,
    quantityBaseUnit,
  };
}

export type StockOutGeneralResult = {
  movementId: string;
  productId: string;
  quantity: number;
};

export function recordStockOutGeneral(
  db: AppDatabase,
  input: {
    productId: string;
    quantity: number;
    notes?: string;
    idempotencyKey: string;
  },
): StockOutGeneralResult {
  if (!Number.isFinite(input.quantity) || input.quantity <= 0) {
    throw new AppError('VALIDATION', 'Jumlah harus lebih dari 0');
  }

  const product = db.sqlite
    .prepare('SELECT id, name FROM products WHERE id = ?')
    .get(input.productId) as { id: string; name: string } | undefined;
  if (!product) {
    throw new AppError('NOT_FOUND', 'Produk tidak ditemukan');
  }

  const currentStock = getCurrentStock(db, input.productId);
  if (currentStock - input.quantity < 0) {
    throw new AppError('INSUFFICIENT_STOCK', 'Stok tidak mencukupi');
  }

  const now = new Date().toISOString();
  const movementId = randomUUID();

  const run = db.sqlite.transaction(() => {
    applyStockMovement(
      db,
      {
        productId: input.productId,
        movementType: 'stock_out_general',
        quantityChange: -input.quantity,
        referenceType: 'stock_out_general',
        referenceId: movementId,
        notes: `Barang keluar umum${input.notes ? ` — ${input.notes}` : ''}`,
        userId: input.productId,
        idempotencyKey: input.idempotencyKey,
      },
      movementId,
      now,
    );

    appendOutboxEvent(db, {
      eventType: 'inventory.movement.recorded',
      aggregateType: 'stock_out_general',
      aggregateId: movementId,
      idempotencyKey: input.idempotencyKey,
      payload: {
        movementId,
        productId: input.productId,
        productName: product.name,
        movementType: 'stock_out_general',
        quantity: input.quantity,
        notes: input.notes ?? null,
        createdAt: now,
      },
      createdAt: now,
    });

    logAudit(db, {
      userId: input.productId,
      action: 'stock_out_general.recorded',
      entity: 'stock_movement',
      entityId: movementId,
      detail: JSON.stringify({
        productId: input.productId,
        productName: product.name,
        quantity: input.quantity,
        notes: input.notes ?? null,
      }),
    });

    // Adjust Moving Weighted Average stock value (unit_cost unchanged)
    recalculateStockValueOnOut(db, input.productId, input.quantity);
  });
  run();

  return {
    movementId,
    productId: input.productId,
    quantity: input.quantity,
  };
}

export function listProductionUsages(
  db: AppDatabase,
  query?: { productId?: string; printingOrderId?: string; startDate?: string; endDate?: string; limit?: number },
): { id: string; printingOrderId: string; productId: string; productName: string; quantityUsed: number; quantityWaste: number; areaSqm: number; operatorId: string; operatorName: string; notes: string | null; createdAt: string }[] {
  const clauses: string[] = [];
  const params: any[] = [];

  if (query?.productId) {
    clauses.push('pu.product_id = ?');
    params.push(query.productId);
  }
  if (query?.printingOrderId) {
    clauses.push('pu.printing_order_id = ?');
    params.push(query.printingOrderId);
  }
  if (query?.startDate) {
    clauses.push('pu.created_at >= ?');
    params.push(query.startDate);
  }
  if (query?.endDate) {
    clauses.push('pu.created_at <= ?');
    params.push(query.endDate);
  }

  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const limit = query?.limit ? `LIMIT ${query.limit}` : '';

  const rows = db.sqlite
    .prepare(
      `SELECT pu.*, p.name AS product_name, u.name AS operator_name
       FROM production_usages pu
       JOIN products p ON p.id = pu.product_id
       JOIN users u ON u.id = pu.operator_id
       ${where}
       ORDER BY pu.created_at DESC
       ${limit}`,
    )
    .all(...params) as any[];

  return rows.map((row) => ({
    id: row.id,
    printingOrderId: row.printing_order_id,
    productId: row.product_id,
    productName: row.product_name,
    quantityUsed: row.quantity_used,
    quantityWaste: row.quantity_waste,
    areaSqm: row.area_sqm,
    operatorId: row.operator_id,
    operatorName: row.operator_name,
    notes: row.notes,
    createdAt: row.createdAt,
  }));
}

// ---------------------------------------------------------------------------
// Moving Weighted Average (MWA) stock valuation
// ---------------------------------------------------------------------------

export type StockValueRecord = {
  productId: string;
  unitCost: number;
  totalValue: number;
  updatedAt: string;
};

/**
 * Recalculate MWA after a stock-in movement.
 * new_total_value = old_total_value + (quantity_in * unit_price_in)
 * new_total_qty   = current_stock + quantity_in
 * new_unit_cost   = round(new_total_value / new_total_qty)
 */
export function recalculateStockValueOnIn(
  db: AppDatabase,
  productId: string,
  quantityIn: number,
  unitPriceIn: number,
): StockValueRecord {
  const now = new Date().toISOString();
  const current = db.sqlite
    .prepare('SELECT stock FROM products WHERE id = ?')
    .get(productId) as { stock: number } | undefined;
  if (!current) {
    throw new AppError('NOT_FOUND', 'Produk tidak ditemukan');
  }

  const existing = db.sqlite
    .prepare('SELECT unit_cost, total_value FROM product_stock_value WHERE product_id = ?')
    .get(productId) as { unit_cost: number; total_value: number } | undefined;

  const oldTotalValue = existing?.total_value ?? 0;
  // After applyStockMovement, products.stock = old_stock + quantity_in
  // So old_total_qty = current.stock - quantity_in
  const oldTotalQty = current.stock - quantityIn;

  const newTotalValue = oldTotalValue + Math.round(quantityIn * unitPriceIn);
  const newTotalQty = oldTotalQty + quantityIn;
  const newUnitCost = newTotalQty > 0 ? Math.round(newTotalValue / newTotalQty) : 0;

  db.sqlite
    .prepare(
      `INSERT INTO product_stock_value (product_id, unit_cost, total_value, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(product_id) DO UPDATE SET unit_cost = excluded.unit_cost, total_value = excluded.total_value, updated_at = excluded.updated_at`,
    )
    .run(productId, newUnitCost, newTotalValue, now);

  return { productId, unitCost: newUnitCost, totalValue: newTotalValue, updatedAt: now };
}

/**
 * Adjust stock value after a stock-out movement.
 * total_value -= quantity_out * unit_cost (unit_cost unchanged)
 */
export function recalculateStockValueOnOut(
  db: AppDatabase,
  productId: string,
  quantityOut: number,
): StockValueRecord {
  const now = new Date().toISOString();
  const existing = db.sqlite
    .prepare('SELECT unit_cost, total_value FROM product_stock_value WHERE product_id = ?')
    .get(productId) as { unit_cost: number; total_value: number } | undefined;

  const unitCost = existing?.unit_cost ?? 0;
  const oldTotalValue = existing?.total_value ?? 0;
  const newTotalValue = Math.max(0, oldTotalValue - Math.round(quantityOut * unitCost));

  db.sqlite
    .prepare(
      `INSERT INTO product_stock_value (product_id, unit_cost, total_value, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(product_id) DO UPDATE SET unit_cost = excluded.unit_cost, total_value = excluded.total_value, updated_at = excluded.updated_at`,
    )
    .run(productId, unitCost, newTotalValue, now);

  return { productId, unitCost, totalValue: newTotalValue, updatedAt: now };
}

export function getStockValue(db: AppDatabase, productId: string): StockValueRecord | null {
  const row = db.sqlite
    .prepare('SELECT product_id, unit_cost, total_value, updated_at FROM product_stock_value WHERE product_id = ?')
    .get(productId) as { product_id: string; unit_cost: number; total_value: number; updated_at: string } | undefined;
  if (!row) return null;
  return { productId: row.product_id, unitCost: row.unit_cost, totalValue: row.total_value, updatedAt: row.updated_at };
}
