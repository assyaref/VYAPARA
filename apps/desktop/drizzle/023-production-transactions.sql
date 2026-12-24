-- 023-production-transactions.sql
-- Movement types untuk transaksi produksi dan stok non-PO, serta tabel production_usages.

-- Recreate stock_movements dengan CHECK constraint yang mencakup tipe produksi dan stok umum.
-- SQLite tidak mendukung ALTER TABLE ... ALTER CHECK, sehingga tabel direcreate.

CREATE TABLE IF NOT EXISTS stock_movements_new (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  product_id TEXT NOT NULL,
  movement_type TEXT NOT NULL CHECK (movement_type IN (
    'stock_in', 'stock_out', 'adjustment', 'opname', 'purchase', 'sale', 'return_in', 'return_out',
    'production_use', 'production_waste', 'production_return', 'stock_in_non_po', 'stock_out_general'
  )),
  quantity_before REAL NOT NULL DEFAULT 0,
  quantity_change REAL NOT NULL,
  quantity_after REAL NOT NULL DEFAULT 0,
  reference_type TEXT,
  reference_id TEXT,
  notes TEXT,
  user_id TEXT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id)
);

INSERT INTO stock_movements_new (
  id, product_id, movement_type, quantity_before, quantity_change, quantity_after,
  reference_type, reference_id, notes, user_id, created_at
)
SELECT id, product_id, movement_type, quantity_before, quantity_change, quantity_after,
       reference_type, reference_id, notes, user_id, created_at
FROM stock_movements;

DROP TABLE stock_movements;
ALTER TABLE stock_movements_new RENAME TO stock_movements;

CREATE INDEX IF NOT EXISTS idx_stock_movements_product_id ON stock_movements(product_id);
CREATE INDEX IF NOT EXISTS idx_stock_movements_created_at ON stock_movements(created_at);
CREATE INDEX IF NOT EXISTS idx_stock_movements_movement_type ON stock_movements(movement_type);
CREATE INDEX IF NOT EXISTS idx_stock_movements_reference ON stock_movements(reference_type, reference_id);

-- Tabel detail pemakaian produksi
CREATE TABLE IF NOT EXISTS production_usages (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  printing_order_id TEXT NOT NULL REFERENCES printing_orders(id),
  product_id TEXT NOT NULL REFERENCES products(id),
  quantity_used REAL NOT NULL DEFAULT 0,
  quantity_waste REAL NOT NULL DEFAULT 0,
  area_sqm REAL NOT NULL DEFAULT 0,
  operator_id TEXT NOT NULL REFERENCES users(id),
  notes TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
  FOREIGN KEY (operator_id) REFERENCES users(id)
);

CREATE INDEX IF NOT EXISTS idx_production_usages_printing_order ON production_usages(printing_order_id);
CREATE INDEX IF NOT EXISTS idx_production_usages_product ON production_usages(product_id);
CREATE INDEX IF NOT EXISTS idx_production_usages_created_at ON production_usages(created_at);
