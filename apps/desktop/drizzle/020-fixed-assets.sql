-- 020: Inventory Valuation & Fixed Asset Management.
-- Backward compatible: only adds tables, nullable columns, indexes and chart-of-accounts rows.
-- Nothing existing is dropped, renamed or rewritten. Merchandise inventory (products / stock_*)
-- and fixed assets (fixed_assets / asset_*) are kept in separate tables and separate GL accounts.
-- NOTE: statements are split on semicolons by applySql, so no semicolons inside literals.

-- ---------------------------------------------------------------------------
-- Stock opname: cost snapshot + finalization audit fields
-- ---------------------------------------------------------------------------
-- unit_cost is the HPP (products.cost) frozen when the opname is finalized. NULL = legacy opname
-- completed before this migration (its historical cost is unknown and is deliberately not guessed).
ALTER TABLE stock_opname_items ADD COLUMN unit_cost REAL;
ALTER TABLE stock_opname_items ADD COLUMN updated_at DATETIME;
ALTER TABLE stock_opname ADD COLUMN completed_at DATETIME;
ALTER TABLE stock_opname ADD COLUMN cancelled_at DATETIME;
ALTER TABLE stock_opname ADD COLUMN cancel_reason TEXT;

-- Plain (not unique) index: a UNIQUE index could fail on an existing database with duplicates
-- and block startup. The service already upserts per (opname, product).
CREATE INDEX IF NOT EXISTS idx_stock_opname_items_product ON stock_opname_items(opname_id, product_id);
CREATE INDEX IF NOT EXISTS idx_inventory_valuation_items_valuation ON inventory_valuation_items(valuation_id);

-- ---------------------------------------------------------------------------
-- Chart of accounts for fixed assets (codes do not collide with migration 018)
-- ---------------------------------------------------------------------------
-- Same definition as migration 018. A no-op on every real database (018 always runs first),
-- it only keeps this migration self-contained when applied to a partial schema.
CREATE TABLE IF NOT EXISTS chart_of_accounts (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  account_type TEXT NOT NULL CHECK (account_type IN ('ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'EXPENSE')),
  normal_balance TEXT NOT NULL CHECK (normal_balance IN ('DEBIT', 'CREDIT')),
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);

INSERT OR IGNORE INTO chart_of_accounts (code, name, account_type, normal_balance, is_active, created_at)
VALUES
  ('1-2100', 'Aset Tetap', 'ASSET', 'DEBIT', 1, CAST(strftime('%s', 'now') AS INTEGER) * 1000),
  ('1-2900', 'Akumulasi Penyusutan Aset Tetap', 'ASSET', 'CREDIT', 1, CAST(strftime('%s', 'now') AS INTEGER) * 1000),
  ('2-1100', 'Utang Usaha', 'LIABILITY', 'CREDIT', 1, CAST(strftime('%s', 'now') AS INTEGER) * 1000),
  ('3-1100', 'Ekuitas Saldo Awal', 'EQUITY', 'CREDIT', 1, CAST(strftime('%s', 'now') AS INTEGER) * 1000),
  ('6-1500', 'Beban Penyusutan Aset Tetap', 'EXPENSE', 'DEBIT', 1, CAST(strftime('%s', 'now') AS INTEGER) * 1000),
  ('7-1100', 'Laba Pelepasan Aset Tetap', 'REVENUE', 'CREDIT', 1, CAST(strftime('%s', 'now') AS INTEGER) * 1000),
  ('8-1100', 'Rugi Pelepasan Aset Tetap', 'EXPENSE', 'DEBIT', 1, CAST(strftime('%s', 'now') AS INTEGER) * 1000);

-- ---------------------------------------------------------------------------
-- Asset categories (master configuration with default depreciation policy)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS asset_categories (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  code TEXT UNIQUE NOT NULL,
  name TEXT UNIQUE NOT NULL,
  default_method TEXT NOT NULL DEFAULT 'STRAIGHT_LINE' CHECK (default_method IN ('STRAIGHT_LINE', 'DECLINING_BALANCE')),
  default_rate_bp INTEGER NOT NULL DEFAULT 2000 CHECK (default_rate_bp > 0 AND default_rate_bp <= 10000),
  default_useful_life_months INTEGER NOT NULL DEFAULT 60 CHECK (default_useful_life_months > 0),
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

INSERT OR IGNORE INTO asset_categories (id, code, name, created_at, updated_at) VALUES
  ('acat-elektronik', 'ELK', 'Peralatan Elektronik & Komputer', CAST(strftime('%s', 'now') AS INTEGER) * 1000, CAST(strftime('%s', 'now') AS INTEGER) * 1000),
  ('acat-furnitur', 'FUR', 'Furnitur & Perabot Kantor', CAST(strftime('%s', 'now') AS INTEGER) * 1000, CAST(strftime('%s', 'now') AS INTEGER) * 1000),
  ('acat-kendaraan', 'KND', 'Kendaraan', CAST(strftime('%s', 'now') AS INTEGER) * 1000, CAST(strftime('%s', 'now') AS INTEGER) * 1000),
  ('acat-mesin', 'MSN', 'Mesin', CAST(strftime('%s', 'now') AS INTEGER) * 1000, CAST(strftime('%s', 'now') AS INTEGER) * 1000),
  ('acat-toko', 'TKO', 'Peralatan Toko', CAST(strftime('%s', 'now') AS INTEGER) * 1000, CAST(strftime('%s', 'now') AS INTEGER) * 1000),
  ('acat-operasional', 'OPS', 'Peralatan Operasional', CAST(strftime('%s', 'now') AS INTEGER) * 1000, CAST(strftime('%s', 'now') AS INTEGER) * 1000);

-- ---------------------------------------------------------------------------
-- Fixed asset register
-- ---------------------------------------------------------------------------
-- Money is stored as integer rupiah. Rates are basis points (2000 = 20 % per year).
-- Dates are 'YYYY-MM-DD' text, periods are 'YYYY-MM'.
-- origin OLD = owned before VYAPARA (backdated, opening balance), NEW = bought after go-live.
CREATE TABLE IF NOT EXISTS fixed_assets (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  asset_code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  category_id TEXT NOT NULL REFERENCES asset_categories(id),
  origin TEXT NOT NULL CHECK (origin IN ('OLD', 'NEW')),
  brand TEXT,
  model TEXT,
  serial_number TEXT,
  condition TEXT NOT NULL DEFAULT 'GOOD' CHECK (condition IN ('GOOD', 'FAIR', 'DAMAGED', 'BROKEN')),
  location TEXT,
  responsible_person TEXT,
  acquisition_date TEXT NOT NULL,
  acquisition_cost INTEGER NOT NULL CHECK (acquisition_cost > 0),
  residual_value INTEGER NOT NULL DEFAULT 0 CHECK (residual_value >= 0),
  useful_life_months INTEGER NOT NULL CHECK (useful_life_months > 0),
  depreciation_method TEXT NOT NULL DEFAULT 'STRAIGHT_LINE' CHECK (depreciation_method IN ('STRAIGHT_LINE', 'DECLINING_BALANCE')),
  depreciation_rate_bp INTEGER NOT NULL DEFAULT 2000 CHECK (depreciation_rate_bp > 0 AND depreciation_rate_bp <= 10000),
  depreciation_start_date TEXT NOT NULL,
  -- first accounting period recorded in VYAPARA (OLD assets: tanggal mulai pembukuan)
  opening_period TEXT NOT NULL,
  -- accumulated depreciation before opening_period (OLD assets only, 0 for NEW)
  opening_accumulated_depreciation INTEGER NOT NULL DEFAULT 0 CHECK (opening_accumulated_depreciation >= 0),
  funding_source TEXT NOT NULL DEFAULT 'CASH' CHECK (funding_source IN ('CASH', 'BANK', 'PAYABLE', 'OPENING_EQUITY')),
  supplier_id TEXT REFERENCES suppliers(id),
  supplier_name TEXT,
  supplier_invoice_id TEXT REFERENCES supplier_invoices(id),
  supplier_invoice_item_id TEXT REFERENCES supplier_invoice_items(id),
  purchase_invoice_number TEXT,
  payment_reference TEXT,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'MAINTENANCE', 'DISPOSED', 'RETIRED')),
  recognition_journal_id TEXT REFERENCES journal_entries(id),
  notes TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  created_by TEXT REFERENCES users(id),
  deleted_at INTEGER,
  CHECK (residual_value < acquisition_cost),
  CHECK (opening_accumulated_depreciation <= acquisition_cost - residual_value)
);

CREATE INDEX IF NOT EXISTS idx_fixed_assets_category ON fixed_assets(category_id);
CREATE INDEX IF NOT EXISTS idx_fixed_assets_status ON fixed_assets(status);
CREATE INDEX IF NOT EXISTS idx_fixed_assets_origin ON fixed_assets(origin);
CREATE INDEX IF NOT EXISTS idx_fixed_assets_location ON fixed_assets(location);
CREATE INDEX IF NOT EXISTS idx_fixed_assets_invoice_item ON fixed_assets(supplier_invoice_item_id);

-- One row per asset per accounting period. The partial unique index makes double depreciation
-- impossible at the database level (in addition to the service check and the GL source index).
CREATE TABLE IF NOT EXISTS asset_depreciations (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  asset_id TEXT NOT NULL REFERENCES fixed_assets(id),
  period TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK (amount > 0),
  accumulated_after INTEGER NOT NULL,
  book_value_after INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'POSTED' CHECK (status IN ('POSTED', 'REVERSED')),
  journal_entry_id TEXT REFERENCES journal_entries(id),
  run_id TEXT,
  created_at INTEGER NOT NULL,
  created_by TEXT REFERENCES users(id)
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_asset_depreciations_period ON asset_depreciations(asset_id, period) WHERE status = 'POSTED';
CREATE INDEX IF NOT EXISTS idx_asset_depreciations_period ON asset_depreciations(period);

-- Every change to an asset (registration, edit, transfer, status, opening correction, disposal).
CREATE TABLE IF NOT EXISTS asset_movements (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  asset_id TEXT NOT NULL REFERENCES fixed_assets(id),
  movement_type TEXT NOT NULL CHECK (movement_type IN ('REGISTER', 'EDIT', 'TRANSFER', 'STATUS', 'OPENING_CORRECTION', 'MAINTENANCE', 'DISPOSAL', 'RETIREMENT', 'DOCUMENT')),
  movement_date TEXT NOT NULL,
  from_location TEXT,
  to_location TEXT,
  from_person TEXT,
  to_person TEXT,
  reason TEXT,
  detail TEXT,
  created_at INTEGER NOT NULL,
  created_by TEXT REFERENCES users(id)
);

CREATE INDEX IF NOT EXISTS idx_asset_movements_asset ON asset_movements(asset_id, created_at);
CREATE INDEX IF NOT EXISTS idx_asset_movements_date ON asset_movements(movement_date);

CREATE TABLE IF NOT EXISTS asset_maintenance (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  asset_id TEXT NOT NULL REFERENCES fixed_assets(id),
  maintenance_date TEXT NOT NULL,
  maintenance_type TEXT NOT NULL CHECK (maintenance_type IN ('PREVENTIVE', 'CORRECTIVE', 'INSPECTION', 'UPGRADE')),
  description TEXT NOT NULL,
  vendor TEXT,
  cost INTEGER NOT NULL DEFAULT 0 CHECK (cost >= 0),
  next_due_date TEXT,
  created_at INTEGER NOT NULL,
  created_by TEXT REFERENCES users(id)
);

CREATE INDEX IF NOT EXISTS idx_asset_maintenance_asset ON asset_maintenance(asset_id, maintenance_date);

CREATE TABLE IF NOT EXISTS asset_disposals (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  asset_id TEXT UNIQUE NOT NULL REFERENCES fixed_assets(id),
  disposal_number TEXT UNIQUE NOT NULL,
  disposal_date TEXT NOT NULL,
  disposal_type TEXT NOT NULL CHECK (disposal_type IN ('SALE', 'WRITE_OFF', 'RETIREMENT')),
  proceeds INTEGER NOT NULL DEFAULT 0 CHECK (proceeds >= 0),
  proceeds_account TEXT CHECK (proceeds_account IN ('CASH', 'BANK')),
  acquisition_cost INTEGER NOT NULL,
  accumulated_depreciation INTEGER NOT NULL,
  book_value INTEGER NOT NULL,
  gain_loss INTEGER NOT NULL,
  buyer TEXT,
  reason TEXT NOT NULL,
  journal_entry_id TEXT REFERENCES journal_entries(id),
  created_at INTEGER NOT NULL,
  created_by TEXT REFERENCES users(id)
);

CREATE INDEX IF NOT EXISTS idx_asset_disposals_date ON asset_disposals(disposal_date);

CREATE TABLE IF NOT EXISTS asset_documents (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  asset_id TEXT NOT NULL REFERENCES fixed_assets(id),
  doc_type TEXT NOT NULL DEFAULT 'OTHER' CHECK (doc_type IN ('INVOICE', 'PHOTO', 'WARRANTY', 'CONTRACT', 'OTHER')),
  file_name TEXT NOT NULL,
  stored_path TEXT NOT NULL,
  mime_type TEXT,
  size_bytes INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  created_by TEXT REFERENCES users(id),
  deleted_at INTEGER
);

CREATE INDEX IF NOT EXISTS idx_asset_documents_asset ON asset_documents(asset_id);

INSERT OR IGNORE INTO permissions (id, name, description) VALUES
  ('perm-asset-read', 'asset:read', 'Melihat aset tetap & laporan aset'),
  ('perm-asset-write', 'asset:write', 'Mengelola aset tetap, penyusutan dan pelepasan');
