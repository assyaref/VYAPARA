#!/usr/bin/env node
/**
 * Create full VYAPARA POS dummy data backup (.vyapara-backup)
 * Run: node create-backup.js
 * Output: dummy-data/vyapara-full-backup.vyapara-backup
 */

const Database = require('better-sqlite3');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// ============================================
// CONFIGURATION
// ============================================
const OUTPUT_PATH = path.join(__dirname, 'vyapara-full-backup.vyapara-backup');
const CSV_DIR = __dirname;

// ============================================
// HELPERS
// ============================================
function uuid() {
  return crypto.randomBytes(16).toString('hex');
}

function now() {
  return new Date().toISOString();
}

function parseCSV(filePath) {
  const content = fs.readFileSync(filePath, 'utf-8');
  const lines = content.trim().split('\n');
  const header = lines[0].split(',').map(h => h.trim());
  const rows = lines.slice(1).map(line => {
    // Simple CSV parsing (handles quoted fields)
    const fields = [];
    let field = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (inQuotes) {
        if (ch === '"') {
          if (line[i + 1] === '"') { field += '"'; i++; }
          else inQuotes = false;
        } else field += ch;
      } else {
        if (ch === '"') { inQuotes = true; }
        else if (ch === ',') { fields.push(field); field = ''; }
        else field += ch;
      }
    }
    fields.push(field);
    const row = {};
    header.forEach((h, i) => row[h] = fields[i] ?? '');
    return row;
  });
  return rows;
}

// ============================================
// MAIN
// ============================================
console.log('Creating VYAPARA POS full backup database...');

// Remove existing backup
if (fs.existsSync(OUTPUT_PATH)) fs.unlinkSync(OUTPUT_PATH);

// Create database
const db = new Database(OUTPUT_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

try {
  // ------------------------------------------------------------------
  // 1. SCHEMA - Run all migrations
  // ------------------------------------------------------------------
  console.log('Applying schema migrations...');

  // Migration 001 - Initial
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      role_id TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS roles (
      id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
      name TEXT NOT NULL UNIQUE,
      description TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS permissions (
      id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
      name TEXT NOT NULL UNIQUE,
      description TEXT
    );

    CREATE TABLE IF NOT EXISTS role_permissions (
      id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
      role_id TEXT NOT NULL,
      permission_id TEXT NOT NULL,
      FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE,
      FOREIGN KEY (permission_id) REFERENCES permissions(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
      name TEXT NOT NULL,
      description TEXT,
      parent_id TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (parent_id) REFERENCES categories(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS units (
      id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
      name TEXT NOT NULL,
      symbol TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
      name TEXT NOT NULL,
      description TEXT,
      category_id TEXT,
      unit_id TEXT,
      barcode TEXT,
      sku TEXT,
      price REAL DEFAULT 0,
      cost REAL DEFAULT 0,
      stock REAL DEFAULT 0,
      is_active INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL,
      FOREIGN KEY (unit_id) REFERENCES units(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
      transaction_number TEXT UNIQUE NOT NULL,
      user_id TEXT NOT NULL,
      total_amount REAL DEFAULT 0,
      payment_amount REAL DEFAULT 0,
      change_amount REAL DEFAULT 0,
      payment_method TEXT NOT NULL,
      status TEXT DEFAULT 'completed',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS transaction_items (
      id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
      transaction_id TEXT NOT NULL,
      product_id TEXT,
      service_type TEXT,
      quantity REAL DEFAULT 1,
      price REAL DEFAULT 0,
      subtotal REAL DEFAULT 0,
      notes TEXT,
      FOREIGN KEY (transaction_id) REFERENCES transactions(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(id)
    );

    CREATE TABLE IF NOT EXISTS _migrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      applied_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
    CREATE INDEX IF NOT EXISTS idx_users_role_id ON users(role_id);
    CREATE INDEX IF NOT EXISTS idx_categories_parent_id ON categories(parent_id);
    CREATE INDEX IF NOT EXISTS idx_products_category_id ON products(category_id);
    CREATE INDEX IF NOT EXISTS idx_products_unit_id ON products(unit_id);
    CREATE INDEX IF NOT EXISTS idx_products_sku ON products(sku);
    CREATE INDEX IF NOT EXISTS idx_products_barcode ON products(barcode);
    CREATE INDEX IF NOT EXISTS idx_roles_name ON roles(name);
    CREATE INDEX IF NOT EXISTS idx_permissions_name ON permissions(name);
    CREATE INDEX IF NOT EXISTS idx_transactions_created_at ON transactions(created_at);
    CREATE INDEX IF NOT EXISTS idx_transaction_items_transaction_id ON transaction_items(transaction_id);
    CREATE INDEX IF NOT EXISTS idx_transaction_items_product_id ON transaction_items(product_id);

    CREATE VIEW IF NOT EXISTS active_products AS
    SELECT p.id, p.name, p.sku, p.barcode, p.price, p.stock, c.name AS category_name, u.name AS unit_name
    FROM products p
    LEFT JOIN categories c ON p.category_id = c.id
    LEFT JOIN units u ON p.unit_id = u.id
    WHERE p.is_active = 1;
  `);

  // Migration 002 - Auth & POS
  db.exec(`
    ALTER TABLE users ADD COLUMN must_change_password INTEGER NOT NULL DEFAULT 0;

    ALTER TABLE transactions ADD COLUMN subtotal REAL NOT NULL DEFAULT 0;
    ALTER TABLE transactions ADD COLUMN discount_amount REAL NOT NULL DEFAULT 0;
    ALTER TABLE transactions ADD COLUMN tax_amount REAL NOT NULL DEFAULT 0;
    ALTER TABLE transactions ADD COLUMN idempotency_key TEXT;
    ALTER TABLE transactions ADD COLUMN notes TEXT;
    ALTER TABLE transactions ADD COLUMN payments_json TEXT;

    ALTER TABLE transaction_items ADD COLUMN discount_amount REAL NOT NULL DEFAULT 0;
    ALTER TABLE transaction_items ADD COLUMN product_name TEXT;

    CREATE UNIQUE INDEX IF NOT EXISTS idx_transactions_idempotency ON transactions(idempotency_key);

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      revoked_at TEXT,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_token_hash ON sessions(token_hash);

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    INSERT OR IGNORE INTO settings (key, value) VALUES ('tax_rate_bps', '1100');
    INSERT OR IGNORE INTO settings (key, value) VALUES ('store_name', 'VYAPARA POS Demo');
    INSERT OR IGNORE INTO settings (key, value) VALUES ('store_address', 'Jl. Sudirman No. 123, Jakarta Pusat');
    INSERT OR IGNORE INTO settings (key, value) VALUES ('store_phone', '021-5550000');
    INSERT OR IGNORE INTO settings (key, value) VALUES ('store_email', 'info@vyapara.com');
    INSERT OR IGNORE INTO settings (key, value) VALUES ('receipt_footer', 'Terima kasih telah berbelanja di VYAPARA');
    INSERT OR IGNORE INTO settings (key, value) VALUES ('currency', 'IDR');

    INSERT OR IGNORE INTO roles (id, name, description) VALUES
      ('role-admin', 'admin', 'Administrator dengan akses penuh'),
      ('role-manager', 'manager', 'Manajer dengan akses laporan & inventaris'),
      ('role-cashier', 'cashier', 'Kasir dengan akses POS'),
      ('role-inventory', 'inventory', 'Staff inventaris & gudang'),
      ('role-viewer', 'viewer', 'Hanya baca');

    INSERT OR IGNORE INTO permissions (id, name, description) VALUES
      ('perm-product-read', 'product:read', 'Melihat produk'),
      ('perm-product-write', 'product:write', 'Mengubah produk'),
      ('perm-transaction-read', 'transaction:read', 'Melihat transaksi'),
      ('perm-transaction-write', 'transaction:write', 'Membuat transaksi'),
      ('perm-transaction-refund', 'transaction:refund', 'Refund transaksi'),
      ('perm-customer-read', 'customer:read', 'Melihat pelanggan'),
      ('perm-customer-write', 'customer:write', 'Mengubah pelanggan'),
      ('perm-supplier-read', 'supplier:read', 'Melihat supplier'),
      ('perm-supplier-write', 'supplier:write', 'Mengubah supplier'),
      ('perm-purchase-order', 'purchase:order', 'Kelola purchase order'),
      ('perm-inventory-read', 'inventory:read', 'Melihat inventaris'),
      ('perm-inventory-write', 'inventory:write', 'Mengubah inventaris'),
      ('perm-stock-adjust', 'stock:adjust', 'Penyesuaian stok'),
      ('perm-stock-opname', 'stock:opname', 'Stock opname'),
      ('perm-inventory-approve', 'inventory:approve', 'Menyetujui perubahan inventaris'),
      ('perm-database-backup', 'database:backup', 'Cadangan basis data'),
      ('perm-database-restore', 'database:restore', 'Pulihkan basis data'),
      ('perm-settings-read', 'settings:read', 'Melihat pengaturan'),
      ('perm-settings-write', 'settings:write', 'Mengubah pengaturan'),
      ('perm-user-manage', 'user:manage', 'Kelola pengguna'),
      ('perm-report-view', 'report:view', 'Melihat laporan'),
      ('perm-report-export', 'report:export', 'Ekspor laporan');
  `);

  // Migration 003 - Inventory Management
  db.exec(`
    CREATE TABLE IF NOT EXISTS stock_movements (
      id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
      product_id TEXT NOT NULL,
      movement_type TEXT NOT NULL CHECK (movement_type IN ('stock_in', 'stock_out', 'adjustment', 'opname', 'purchase', 'sale', 'return_in', 'return_out')),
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

    CREATE TABLE IF NOT EXISTS stock_adjustments (
      id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
      product_id TEXT NOT NULL,
      adjustment_type TEXT NOT NULL CHECK (adjustment_type IN ('increase', 'decrease')),
      quantity REAL NOT NULL,
      reason TEXT,
      reference_number TEXT,
      user_id TEXT NOT NULL,
      approved_by_id TEXT,
      status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id),
      FOREIGN KEY (approved_by_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS stock_opname (
      id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
      opname_number TEXT UNIQUE NOT NULL,
      opname_date DATE NOT NULL,
      location TEXT,
      status TEXT DEFAULT 'draft' CHECK (status IN ('draft', 'in_progress', 'completed', 'cancelled')),
      total_items_counted INTEGER DEFAULT 0,
      total_items_difference INTEGER DEFAULT 0,
      user_id TEXT NOT NULL,
      approved_by_id TEXT,
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id),
      FOREIGN KEY (approved_by_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS stock_opname_items (
      id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
      opname_id TEXT NOT NULL,
      product_id TEXT NOT NULL,
      system_stock REAL NOT NULL DEFAULT 0,
      physical_stock REAL NOT NULL DEFAULT 0,
      difference REAL GENERATED ALWAYS AS (physical_stock - system_stock) STORED,
      unit_id TEXT,
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (opname_id) REFERENCES stock_opname(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
      FOREIGN KEY (unit_id) REFERENCES units(id)
    );

    CREATE TABLE IF NOT EXISTS product_inventory_settings (
      product_id TEXT PRIMARY KEY,
      minimum_stock REAL NOT NULL DEFAULT 0,
      maximum_stock REAL,
      reorder_point REAL,
      is_low_stock_alert_enabled INTEGER DEFAULT 1,
      last_restock_date DATETIME,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS inventory_valuation (
      id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
      valuation_date DATE NOT NULL,
      total_items INTEGER NOT NULL DEFAULT 0,
      total_cost_value REAL NOT NULL DEFAULT 0,
      total_retail_value REAL NOT NULL DEFAULT 0,
      method TEXT DEFAULT 'fifo' CHECK (method IN ('fifo', 'weighted_average', 'standard')),
      user_id TEXT NOT NULL,
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS inventory_valuation_items (
      id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
      valuation_id TEXT NOT NULL,
      product_id TEXT NOT NULL,
      quantity REAL NOT NULL DEFAULT 0,
      unit_cost REAL NOT NULL DEFAULT 0,
      total_cost REAL GENERATED ALWAYS AS (quantity * unit_cost) STORED,
      unit_retail REAL NOT NULL DEFAULT 0,
      total_retail REAL GENERATED ALWAYS AS (quantity * unit_retail) STORED,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (valuation_id) REFERENCES inventory_valuation(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_stock_movements_product_id ON stock_movements(product_id);
    CREATE INDEX IF NOT EXISTS idx_stock_movements_created_at ON stock_movements(created_at);
    CREATE INDEX IF NOT EXISTS idx_stock_movements_movement_type ON stock_movements(movement_type);
    CREATE INDEX IF NOT EXISTS idx_stock_movements_reference ON stock_movements(reference_type, reference_id);
    CREATE INDEX IF NOT EXISTS idx_stock_adjustments_product_id ON stock_adjustments(product_id);
    CREATE INDEX IF NOT EXISTS idx_stock_adjustments_status ON stock_adjustments(status);
    CREATE INDEX IF NOT EXISTS idx_stock_opname_opname_date ON stock_opname(opname_date);
    CREATE INDEX IF NOT EXISTS idx_stock_opname_status ON stock_opname(status);
    CREATE INDEX IF NOT EXISTS idx_stock_opname_items_opname_id ON stock_opname_items(opname_id);
    CREATE INDEX IF NOT EXISTS idx_product_inventory_settings_minimum_stock ON product_inventory_settings(minimum_stock);
    CREATE INDEX IF NOT EXISTS idx_inventory_valuation_valuation_date ON inventory_valuation(valuation_date);
  `);

  // Migration 004 - Supplier Management
  db.exec(`
    CREATE TABLE IF NOT EXISTS suppliers (
      id TEXT PRIMARY KEY NOT NULL,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      contactPerson TEXT,
      phone TEXT,
      email TEXT,
      address TEXT,
      city TEXT,
      postalCode TEXT,
      country TEXT,
      taxId TEXT,
      paymentTerms INTEGER DEFAULT 0,
      creditLimit INTEGER DEFAULT 0,
      balance INTEGER DEFAULT 0,
      status TEXT DEFAULT 'active' NOT NULL,
      notes TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      created_by TEXT,
      FOREIGN KEY (created_by) REFERENCES users(id)
    );

    CREATE INDEX IF NOT EXISTS idx_suppliers_code ON suppliers(code);
    CREATE INDEX IF NOT EXISTS idx_suppliers_status ON suppliers(status);

    CREATE TABLE IF NOT EXISTS supplier_transactions (
      id TEXT PRIMARY KEY NOT NULL,
      supplier_id TEXT NOT NULL,
      transaction_type TEXT NOT NULL,
      reference_type TEXT,
      reference_id TEXT,
      amount INTEGER NOT NULL,
      balance_after INTEGER NOT NULL,
      description TEXT,
      transaction_date INTEGER NOT NULL,
      created_at INTEGER NOT NULL,
      created_by TEXT,
      FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON DELETE CASCADE,
      FOREIGN KEY (created_by) REFERENCES users(id)
    );

    CREATE INDEX IF NOT EXISTS idx_supplier_transactions_supplier ON supplier_transactions(supplier_id);
    CREATE INDEX IF NOT EXISTS idx_supplier_transactions_date ON supplier_transactions(transaction_date);

    -- Add supplier permissions
    INSERT OR IGNORE INTO permissions (id, name, description) VALUES
      ('perm-supplier-read', 'supplier:read', 'View supplier information'),
      ('perm-supplier-write', 'supplier:write', 'Create and edit suppliers'),
      ('perm-supplier-delete', 'supplier:delete', 'Delete suppliers'),
      ('perm-supplier-transactions', 'supplier:transactions', 'Manage supplier transactions');
  `);

  // Migration 006 - Phase 3 Completion (customer credit sales) - minimal version
  db.exec(`
    ALTER TABLE users ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1;
    ALTER TABLE transactions ADD COLUMN customer_id TEXT;

    CREATE INDEX IF NOT EXISTS idx_transactions_customer ON transactions(customer_id);

    INSERT OR IGNORE INTO settings (key, value) VALUES ('currency', 'IDR');
    INSERT OR IGNORE INTO settings (key, value) VALUES ('store_address', '');
    INSERT OR IGNORE INTO settings (key, value) VALUES ('store_phone', '');
    INSERT OR IGNORE INTO settings (key, value) VALUES ('store_email', '');
    INSERT OR IGNORE INTO settings (key, value) VALUES ('store_logo', '');
    INSERT OR IGNORE INTO settings (key, value) VALUES ('receipt_printer', '');
    INSERT OR IGNORE INTO settings (key, value) VALUES ('receipt_show_logo', '1');
    INSERT OR IGNORE INTO settings (key, value) VALUES ('low_stock_threshold', '10');
    INSERT OR IGNORE INTO settings (key, value) VALUES ('date_format', 'DD/MM/YYYY');

    INSERT OR IGNORE INTO permissions (name, description) VALUES
      ('supplier:read', 'View supplier information'),
      ('supplier:write', 'Create and edit suppliers'),
      ('supplier:delete', 'Delete suppliers'),
      ('supplier:transactions', 'Manage supplier transactions');
  `);

  // Additional tables from schema.ts
  db.exec(`
    CREATE TABLE IF NOT EXISTS customers (
      id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      contactPerson TEXT,
      phone TEXT,
      email TEXT,
      address TEXT,
      city TEXT,
      postalCode TEXT,
      country TEXT,
      taxId TEXT,
      balance INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active',
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      created_by TEXT
    );

    CREATE TABLE IF NOT EXISTS customer_transactions (
      id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
      customer_id TEXT NOT NULL,
      transaction_type TEXT NOT NULL,
      reference_type TEXT,
      reference_id TEXT,
      amount INTEGER NOT NULL,
      balance_after INTEGER NOT NULL,
      description TEXT,
      transaction_date DATETIME NOT NULL,
      idempotency_key TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      created_by TEXT,
      FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_customer_transactions_idempotency ON customer_transactions(idempotency_key);

    CREATE TABLE IF NOT EXISTS cash_drawers (
      id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
      user_id TEXT NOT NULL,
      opening_balance INTEGER NOT NULL DEFAULT 0,
      closing_balance INTEGER NOT NULL DEFAULT 0,
      opened_at TEXT NOT NULL,
      closed_at TEXT,
      status TEXT NOT NULL DEFAULT 'open',
      notes TEXT,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS cash_movements (
      id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
      cash_drawer_id TEXT NOT NULL,
      movement_type TEXT NOT NULL,
      amount INTEGER NOT NULL,
      reference_type TEXT,
      reference_id TEXT,
      description TEXT,
      created_at TEXT NOT NULL,
      created_by TEXT,
      FOREIGN KEY (cash_drawer_id) REFERENCES cash_drawers(id)
    );

    CREATE TABLE IF NOT EXISTS income_records (
      id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
      cash_drawer_id TEXT,
      income_type TEXT NOT NULL,
      amount INTEGER NOT NULL,
      reference_type TEXT,
      reference_id TEXT,
      description TEXT,
      created_at TEXT NOT NULL,
      created_by TEXT
    );

    CREATE TABLE IF NOT EXISTS expense_records (
      id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
      cash_drawer_id TEXT,
      category TEXT NOT NULL,
      amount INTEGER NOT NULL,
      description TEXT,
      created_at TEXT NOT NULL,
      created_by TEXT
    );

    CREATE TABLE IF NOT EXISTS device_identity (
      id INTEGER PRIMARY KEY,
      device_id TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sync_outbox (
      id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
      device_id TEXT NOT NULL,
      event_type TEXT NOT NULL,
      aggregate_type TEXT NOT NULL,
      aggregate_id TEXT NOT NULL,
      payload TEXT NOT NULL,
      schema_version INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      sync_status TEXT NOT NULL DEFAULT 'pending',
      retry_count INTEGER NOT NULL DEFAULT 0,
      last_error TEXT,
      server_ack_at TEXT,
      idempotency_key TEXT NOT NULL UNIQUE
    );

    CREATE INDEX IF NOT EXISTS idx_sync_outbox_status_created ON sync_outbox(sync_status, created_at);
    CREATE INDEX IF NOT EXISTS idx_sync_outbox_aggregate ON sync_outbox(aggregate_type, aggregate_id);
    CREATE INDEX IF NOT EXISTS idx_sync_outbox_device ON sync_outbox(device_id);

    CREATE TABLE IF NOT EXISTS purchase_orders (
      id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
      po_number TEXT UNIQUE NOT NULL,
      supplier_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'draft',
      subtotal INTEGER NOT NULL DEFAULT 0,
      tax_amount INTEGER NOT NULL DEFAULT 0,
      total_amount INTEGER NOT NULL DEFAULT 0,
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (supplier_id) REFERENCES suppliers(id),
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS purchase_order_items (
      id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
      purchase_order_id TEXT NOT NULL,
      product_id TEXT NOT NULL,
      product_name TEXT NOT NULL,
      quantity_ordered REAL NOT NULL DEFAULT 0,
      quantity_received REAL NOT NULL DEFAULT 0,
      unit_price INTEGER NOT NULL DEFAULT 0,
      subtotal INTEGER NOT NULL DEFAULT 0,
      notes TEXT,
      FOREIGN KEY (purchase_order_id) REFERENCES purchase_orders(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(id)
    );

    CREATE TABLE IF NOT EXISTS goods_receiving (
      id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
      receiving_number TEXT UNIQUE NOT NULL,
      purchase_order_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      received_at TEXT NOT NULL,
      notes TEXT,
      FOREIGN KEY (purchase_order_id) REFERENCES purchase_orders(id),
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS goods_receiving_items (
      id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
      goods_receiving_id TEXT NOT NULL,
      purchase_order_item_id TEXT,
      product_id TEXT NOT NULL,
      quantity_received REAL NOT NULL DEFAULT 0,
      FOREIGN KEY (goods_receiving_id) REFERENCES goods_receiving(id) ON DELETE CASCADE,
      FOREIGN KEY (purchase_order_item_id) REFERENCES purchase_order_items(id),
      FOREIGN KEY (product_id) REFERENCES products(id)
    );

    CREATE TABLE IF NOT EXISTS purchase_returns (
      id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
      return_number TEXT UNIQUE NOT NULL,
      purchase_order_id TEXT,
      goods_receiving_id TEXT,
      user_id TEXT NOT NULL,
      return_date TEXT NOT NULL,
      notes TEXT,
      FOREIGN KEY (purchase_order_id) REFERENCES purchase_orders(id),
      FOREIGN KEY (goods_receiving_id) REFERENCES goods_receiving(id),
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS purchase_return_items (
      id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
      purchase_return_id TEXT NOT NULL,
      product_id TEXT NOT NULL,
      quantity REAL NOT NULL DEFAULT 0,
      unit_price INTEGER NOT NULL DEFAULT 0,
      subtotal INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (purchase_return_id) REFERENCES purchase_returns(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(id)
    );

    CREATE TABLE IF NOT EXISTS sales_returns (
      id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
      return_number TEXT UNIQUE NOT NULL,
      transaction_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      return_date TEXT NOT NULL,
      notes TEXT,
      status TEXT DEFAULT 'completed',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (transaction_id) REFERENCES transactions(id),
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS sales_return_items (
      id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
      sales_return_id TEXT NOT NULL,
      product_id TEXT NOT NULL,
      product_name TEXT NOT NULL,
      quantity REAL NOT NULL DEFAULT 0,
      unit_cost REAL NOT NULL DEFAULT 0,
      subtotal REAL NOT NULL DEFAULT 0,
      FOREIGN KEY (sales_return_id) REFERENCES sales_returns(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(id)
    );
  `);

  // Record migrations
  const insertMigration = db.prepare('INSERT OR IGNORE INTO _migrations (name) VALUES (?)');
  ['2026-11-12-phase2-initial-schema', '2026-11-13-auth-pos', '2026-11-14-inventory-management', '2026-11-15-supplier-management', '2026-11-16-phase3-completion'].forEach(m => insertMigration.run(m));

  // ------------------------------------------------------------------
  // 2. SEED DATA
  // ------------------------------------------------------------------
  console.log('Seeding data...');

  const bcrypt = require('bcryptjs');
  const passwordHash = bcrypt.hashSync('password123', 10);

  // Roles
  const roles = [
    ['role-admin', 'admin', 'Administrator dengan akses penuh'],
    ['role-manager', 'manager', 'Manajer dengan akses laporan & inventaris'],
    ['role-cashier', 'cashier', 'Kasir dengan akses POS'],
    ['role-inventory', 'inventory', 'Staff inventaris & gudang'],
    ['role-viewer', 'viewer', 'Hanya baca'],
  ];
  const insRole = db.prepare('INSERT OR IGNORE INTO roles (id, name, description) VALUES (?, ?, ?)');
  roles.forEach(r => insRole.run(...r));

  // Permissions (already inserted in migrations, but ensure all exist)
  const permissions = [
    ['perm-product-read', 'product:read', 'Melihat produk'],
    ['perm-product-write', 'product:write', 'Mengubah produk'],
    ['perm-transaction-read', 'transaction:read', 'Melihat transaksi'],
    ['perm-transaction-write', 'transaction:write', 'Membuat transaksi'],
    ['perm-transaction-refund', 'transaction:refund', 'Refund transaksi'],
    ['perm-customer-read', 'customer:read', 'Melihat pelanggan'],
    ['perm-customer-write', 'customer:write', 'Mengubah pelanggan'],
    ['perm-supplier-read', 'supplier:read', 'Melihat supplier'],
    ['perm-supplier-write', 'supplier:write', 'Mengubah supplier'],
    ['perm-purchase-order', 'purchase:order', 'Kelola purchase order'],
    ['perm-inventory-read', 'inventory:read', 'Melihat inventaris'],
    ['perm-inventory-write', 'inventory:write', 'Mengubah inventaris'],
    ['perm-stock-adjust', 'stock:adjust', 'Penyesuaian stok'],
    ['perm-stock-opname', 'stock:opname', 'Stock opname'],
    ['perm-inventory-approve', 'inventory:approve', 'Menyetujui perubahan inventaris'],
    ['perm-database-backup', 'database:backup', 'Cadangan basis data'],
    ['perm-database-restore', 'database:restore', 'Pulihkan basis data'],
    ['perm-settings-read', 'settings:read', 'Melihat pengaturan'],
    ['perm-settings-write', 'settings:write', 'Mengubah pengaturan'],
    ['perm-user-manage', 'user:manage', 'Kelola pengguna'],
    ['perm-report-view', 'report:view', 'Melihat laporan'],
    ['perm-report-export', 'report:export', 'Ekspor laporan'],
    ['perm-supplier-read', 'supplier:read', 'View supplier information'],
    ['perm-supplier-write', 'supplier:write', 'Create and edit suppliers'],
    ['perm-supplier-delete', 'supplier:delete', 'Delete suppliers'],
    ['perm-supplier-transactions', 'supplier:transactions', 'Manage supplier transactions'],
  ];
  const insPerm = db.prepare('INSERT OR IGNORE INTO permissions (id, name, description) VALUES (?, ?, ?)');
  permissions.forEach(p => insPerm.run(...p));

  // Role-Permissions
  // Admin: all permissions
  const allPermIds = permissions.map(p => p[0]);
  const insRP = db.prepare('INSERT OR IGNORE INTO role_permissions (id, role_id, permission_id) VALUES (?, ?, ?)');
  allPermIds.forEach(pid => insRP.run(uuid(), 'role-admin', pid));

  // Manager: all except user-manage, database-restore
  const mgrPerms = allPermIds.filter(p => !['perm-user-manage', 'perm-database-restore'].includes(p));
  mgrPerms.forEach(pid => insRP.run(uuid(), 'role-manager', pid));

  // Cashier: product read, transaction read/write/refund, customer read/write, report view
  const cashPerms = ['perm-product-read', 'perm-transaction-read', 'perm-transaction-write', 'perm-transaction-refund', 'perm-customer-read', 'perm-customer-write', 'perm-report-view'];
  cashPerms.forEach(pid => insRP.run(uuid(), 'role-cashier', pid));

  // Inventory: product read/write, inventory read/write/adjust/opname/approve, supplier read/write, purchase order, report view
  const invPerms = ['perm-product-read', 'perm-product-write', 'perm-inventory-read', 'perm-inventory-write', 'perm-stock-adjust', 'perm-stock-opname', 'perm-inventory-approve', 'perm-supplier-read', 'perm-supplier-write', 'perm-purchase-order', 'perm-report-view'];
  invPerms.forEach(pid => insRP.run(uuid(), 'role-inventory', pid));

  // Users
  const users = [
    ['user-admin-001', 'Admin User', 'admin@vyapara.com', passwordHash, 'role-admin', 0],
    ['user-manager-001', 'Manager User', 'manager@vyapara.com', passwordHash, 'role-manager', 0],
    ['user-cashier-001', 'Cashier User', 'cashier@vyapara.com', passwordHash, 'role-cashier', 0],
    ['user-cashier-002', 'Cashier 2', 'cashier2@vyapara.com', passwordHash, 'role-cashier', 0],
    ['user-inventory-001', 'Inventory User', 'inventory@vyapara.com', passwordHash, 'role-inventory', 0],
  ];
  const insUser = db.prepare('INSERT OR IGNORE INTO users (id, name, email, password, role_id, must_change_password) VALUES (?, ?, ?, ?, ?, ?)');
  users.forEach(u => insUser.run(...u));

  // Settings
  const settings = [
    ['tax_rate_bps', '1100'],
    ['store_name', 'VYAPARA POS Demo'],
    ['store_address', 'Jl. Sudirman No. 123, Jakarta Pusat'],
    ['store_phone', '021-5550000'],
    ['store_email', 'info@vyapara.com'],
    ['receipt_footer', 'Terima kasih telah berbelanja di VYAPARA'],
    ['currency', 'IDR'],
    ['low_stock_threshold', '10'],
    ['auto_backup', 'true'],
    ['backup_interval_hours', '24'],
  ];
  const insSetting = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
  settings.forEach(s => insSetting.run(...s));

  // Categories
  const categories = [
    ['cat-001', 'Makanan & Minuman', 'Produk makanan dan minuman kemasan'],
    ['cat-002', 'Elektronik', 'Perangkat elektronik dan aksesoris'],
    ['cat-003', 'Pakaian', 'Pakaian pria, wanita, dan anak-anak'],
    ['cat-004', 'Kecantikan & Perawatan', 'Produk kecantikan, skincare, dan perawatan tubuh'],
    ['cat-005', 'Rumah Tangga', 'Peralatan rumah tangga, kebersihan, dan dekorasi'],
    ['cat-006', 'Olahraga & Outdoor', 'Peralatan olahraga, camping, dan aktivitas outdoor'],
    ['cat-007', 'Otomotif', 'Aksesoris dan perawatan kendaraan'],
    ['cat-008', 'Kesehatan', 'Suplemen, obat bebas, dan peralatan kesehatan'],
    ['cat-009', 'Mainan & Hobi', 'Mainan anak-anak, hobi, dan koleksi'],
    ['cat-010', 'Buku & Alat Tulis', 'Buku, alat tulis kantor, dan sekolah'],
  ];
  const insCat = db.prepare('INSERT OR IGNORE INTO categories (id, name, description) VALUES (?, ?, ?)');
  categories.forEach(c => insCat.run(...c));

  // Units
  const units = [
    ['unit-001', 'Buah', 'pcs'],
    ['unit-002', 'Kilogram', 'kg'],
    ['unit-003', 'Gram', 'g'],
    ['unit-004', 'Liter', 'L'],
    ['unit-005', 'Mililiter', 'ml'],
    ['unit-006', 'Meter', 'm'],
    ['unit-007', 'Centimeter', 'cm'],
    ['unit-008', 'Dus', 'box'],
    ['unit-009', 'Pack', 'pack'],
    ['unit-010', 'Botol', 'btl'],
    ['unit-011', 'Kantong', 'ktg'],
    ['unit-012', 'Set', 'set'],
    ['unit-013', 'Rim', 'rim'],
    ['unit-014', 'Lusin', 'lsn'],
    ['unit-015', 'Gross', 'grs'],
  ];
  const insUnit = db.prepare('INSERT OR IGNORE INTO units (id, name, symbol) VALUES (?, ?, ?)');
  units.forEach(u => insUnit.run(...u));

  // Build lookup maps
  const catMap = {};
  db.prepare('SELECT id, name FROM categories').all().forEach(c => catMap[c.name] = c.id);
  const unitMap = {};
  db.prepare('SELECT id, name FROM units').all().forEach(u => unitMap[u.name] = u.id);

  // Products from CSV
  console.log('Importing products...');
  const products = parseCSV(path.join(CSV_DIR, 'products.csv'));
  const insProduct = db.prepare(`
    INSERT OR IGNORE INTO products (id, name, description, category_id, unit_id, barcode, sku, price, cost, stock, is_active, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
  `);
  let productCount = 0;
  const nowStr = now();
  for (const p of products) {
    const catId = catMap[p.category] || null;
    const unitId = unitMap[p.unit] || null;
    if (!p.name || !p.price || !p.cost) continue;
    insProduct.run(uuid(), p.name, '', catId, unitId, p.barcode || null, p.sku || null, parseInt(p.price), parseInt(p.cost), parseInt(p.stock || 0), nowStr, nowStr);
    productCount++;
  }
  console.log(`Imported ${productCount} products`);

  // Customers from CSV
  console.log('Importing customers...');
  const customers = parseCSV(path.join(CSV_DIR, 'customers.csv'));
  const insCustomer = db.prepare(`
    INSERT OR IGNORE INTO customers (id, code, name, contactPerson, phone, email, address, city, postalCode, country, taxId, balance, status, notes, created_at, updated_at, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  let custCode = 1;
  for (const c of customers) {
    if (!c.name) continue;
    const code = `CST${String(custCode++).padStart(4, '0')}`;
    insCustomer.run(
      uuid(), code, c.name, '', c.phone || null, c.email || null, c.address || null, c.city || null, '', 'Indonesia', '', 0, 'active', '', nowStr, nowStr, 'user-admin-001'
    );
  }
  console.log(`Imported ${customers.length} customers`);

  // Suppliers from CSV
  console.log('Importing suppliers...');
  const suppliers = parseCSV(path.join(CSV_DIR, 'suppliers.csv'));
  const insSupplier = db.prepare(`
    INSERT OR IGNORE INTO suppliers (id, code, name, contactPerson, phone, email, address, city, postalCode, country, taxId, paymentTerms, creditLimit, balance, status, notes, created_at, updated_at, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const nowTimestamp = Date.now();
  for (const s of suppliers) {
    if (!s.code || !s.name) continue;
    insSupplier.run(
      uuid(), s.code, s.name, s.contactPerson || null, s.phone || null, s.email || null, s.address || null, s.city || null,
      s.postalCode || null, s.country || 'Indonesia', s.taxId || null,
      parseInt(s.paymentTerms || 0), parseInt(s.creditLimit || 0), parseInt(s.balance || 0),
      s.status || 'active', s.notes || null, nowTimestamp, nowTimestamp, 'user-admin-001'
    );
  }
  console.log(`Imported ${suppliers.length} suppliers`);

  // Product inventory settings (low stock alerts)
  console.log('Setting up inventory settings...');
  const productIds = db.prepare('SELECT id FROM products').all().map(p => p.id);
  const insInvSetting = db.prepare(`
    INSERT OR IGNORE INTO product_inventory_settings (product_id, minimum_stock, maximum_stock, reorder_point, is_low_stock_alert_enabled, created_at, updated_at)
    VALUES (?, 5, 100, 10, 1, ?, ?)
  `);
  for (const pid of productIds) {
    insInvSetting.run(pid, nowStr, nowStr);
  }

  // Sample cash drawer
  console.log('Creating sample cash drawer...');
  db.prepare(`
    INSERT OR IGNORE INTO cash_drawers (id, user_id, opening_balance, opened_at, status, notes)
    VALUES (?, ?, 500000, ?, 'open', 'Opening balance for morning shift')
  `).run(uuid(), 'user-cashier-001', nowStr);

// Sample transactions
  console.log('Creating sample transactions...');
  const firstProduct = db.prepare('SELECT id, price, cost FROM products LIMIT 1').get();
  const secondProduct = db.prepare('SELECT id, price, cost FROM products LIMIT 1 OFFSET 1').get();
  const thirdProduct = db.prepare('SELECT id, price, cost FROM products LIMIT 1 OFFSET 2').get();
  const dbCustomers = db.prepare('SELECT id, code, name FROM customers LIMIT 10').all();

  if (firstProduct && secondProduct && thirdProduct && dbCustomers.length > 0) {
    // Transaction 1 - Cash
    const txn1Id = uuid();
    const txn1Num = `TRX-${new Date().toISOString().slice(0,10).replace(/-/g,'')}-0001`;
    const subtotal1 = firstProduct.price * 2;
    const tax1 = Math.round(subtotal1 * 0.11);
    const total1 = subtotal1 + tax1;
    db.prepare(`
      INSERT INTO transactions (id, transaction_number, user_id, customer_id, subtotal, discount_amount, tax_amount, total_amount, payment_amount, change_amount, payment_method, payments_json, status, notes, created_at)
      VALUES (?, ?, ?, NULL, ?, 0, ?, ?, ?, ?, 'cash', ?, 'completed', 'Sample transaction', ?)
    `).run(txn1Id, txn1Num, 'user-cashier-001', subtotal1, tax1, total1, total1 + 5000, 5000, JSON.stringify([{method: 'cash', amount: total1 + 5000}]), nowStr);

    db.prepare(`
      INSERT INTO transaction_items (id, transaction_id, product_id, product_name, quantity, price, discount_amount, subtotal)
      VALUES (?, ?, ?, ?, 2, ?, 0, ?)
    `).run(uuid(), txn1Id, firstProduct.id, 'Sample Product 1', firstProduct.price, firstProduct.price * 2);

    // Transaction 2 - QRIS
    const txn2Id = uuid();
    const txn2Num = `TRX-${new Date().toISOString().slice(0,10).replace(/-/g,'')}-0002`;
    const subtotal2 = secondProduct.price * 1;
    const tax2 = Math.round(subtotal2 * 0.11);
    const total2 = subtotal2 + tax2;
    db.prepare(`
      INSERT INTO transactions (id, transaction_number, user_id, customer_id, subtotal, discount_amount, tax_amount, total_amount, payment_amount, change_amount, payment_method, payments_json, status, notes, created_at)
      VALUES (?, ?, ?, NULL, ?, 0, ?, ?, ?, ?, 'qris', ?, 'completed', 'Sample QRIS transaction', ?)
    `).run(txn2Id, txn2Num, 'user-cashier-001', subtotal2, tax2, total2, total2, 0, JSON.stringify([{method: 'qris', amount: total2}]), nowStr);

    db.prepare(`
      INSERT INTO transaction_items (id, transaction_id, product_id, product_name, quantity, price, discount_amount, subtotal)
      VALUES (?, ?, ?, ?, 1, ?, 0, ?)
    `).run(uuid(), txn2Id, secondProduct.id, 'Sample Product 2', secondProduct.price, secondProduct.price * 1);

    // Transaction 3 - Debit with customer
    const firstCustomer = dbCustomers[0];
    const txn3Id = uuid();
    const txn3Num = `TRX-${new Date().toISOString().slice(0,10).replace(/-/g,'')}-0003`;
    const subtotal3 = firstProduct.price * 3;
    const tax3 = Math.round(subtotal3 * 0.11);
    const total3 = subtotal3 + tax3;
    db.prepare(`
      INSERT INTO transactions (id, transaction_number, user_id, customer_id, subtotal, discount_amount, tax_amount, total_amount, payment_amount, change_amount, payment_method, payments_json, status, notes, created_at)
      VALUES (?, ?, ?, ?, ?, 5000, ?, ?, ?, ?, 'debit', ?, 'completed', 'Transaction with customer', ?)
    `).run(txn3Id, txn3Num, 'user-cashier-002', firstCustomer.id, subtotal3, tax3, total3, total3 + 2000, 2000, JSON.stringify([{method: 'debit', amount: total3 + 2000}]), nowStr);

    db.prepare(`
      INSERT INTO transaction_items (id, transaction_id, product_id, product_name, quantity, price, discount_amount, subtotal)
      VALUES (?, ?, ?, ?, 3, ?, 5000, ?)
    `).run(uuid(), txn3Id, firstProduct.id, 'Sample Product 1', firstProduct.price, firstProduct.price * 3 - 5000);

    // Credit transactions for receivables (piutang)
    console.log('Creating credit transactions for receivables...');
    const creditCustomers = dbCustomers.slice(0, 5);
    for (let i = 0; i < creditCustomers.length; i++) {
      const cust = creditCustomers[i];
      const product = [firstProduct, secondProduct, thirdProduct][i % 3];
      const qty = (i + 1) * 2;
      const subtotal = product.price * qty;
      const discount = i === 2 ? 10000 : 0; // One with discount
      const taxable = subtotal - discount;
      const tax = Math.round(taxable * 0.11);
      const total = taxable + tax;
      
      // Credit transaction - payment_amount = 0 (unpaid)
      const txnId = uuid();
      const txnNum = `TRX-${new Date(Date.now() - (4 - i) * 86400000).toISOString().slice(0,10).replace(/-/g,'')}-${String(100 + i).padStart(4, '0')}`;
      
      db.prepare(`
        INSERT INTO transactions (id, transaction_number, user_id, customer_id, subtotal, discount_amount, tax_amount, total_amount, payment_amount, change_amount, payment_method, payments_json, status, notes, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 'credit', '[]', 'completed', 'Penjualan kredit - jatuh tempo 30 hari', ?)
      `).run(txnId, txnNum, 'user-cashier-001', cust.id, subtotal, discount, tax, total, nowStr);

      db.prepare(`
        INSERT INTO transaction_items (id, transaction_id, product_id, product_name, quantity, price, discount_amount, subtotal)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(uuid(), txnId, product.id, product.name || 'Produk', qty, product.price, discount, product.price * qty - discount);

      // Add customer transaction record for receivables tracking
      db.prepare(`
        INSERT INTO customer_transactions (id, customer_id, transaction_type, reference_type, reference_id, amount, balance_after, description, transaction_date, created_by)
        VALUES (?, ?, 'sale', 'transaction', ?, ?, ?, ?, ?, ?)
      `).run(uuid(), cust.id, txnId, total, total, `Penjualan kredit ${txnNum}`, new Date(nowStr).toISOString(), 'user-cashier-001');
    }

    // Add some payment records to reduce receivables (partial payments)
    console.log('Creating payment records...');
    const paidCustomers = dbCustomers.slice(0, 2);
    for (let i = 0; i < paidCustomers.length; i++) {
      const cust = paidCustomers[i];
      // Get the customer's current outstanding balance
      const custSales = db.prepare(`
        SELECT SUM(ct.amount) as total_sales
        FROM customer_transactions ct
        WHERE ct.customer_id = ? AND ct.transaction_type = 'sale'
      `).get(cust.id);
      const totalSales = custSales?.total_sales || 0;
      // Pay 30-50% of the outstanding balance
      const paymentAmount = Math.floor(totalSales * (0.3 + Math.random() * 0.2));
      const newBalance = totalSales - paymentAmount;
      
      db.prepare(`
        INSERT INTO customer_transactions (id, customer_id, transaction_type, reference_type, reference_id, amount, balance_after, description, transaction_date, created_by)
        VALUES (?, ?, 'payment', 'cash_receipt', ?, ?, ?, ?, ?, ?)
      `).run(uuid(), cust.id, `PAY-${Date.now()}-${i}`, -paymentAmount, newBalance, `Pembayaran piutang parsial`, new Date().toISOString(), 'user-cashier-001');
    }
  }

  // Device identity
  db.prepare(`
    INSERT OR IGNORE INTO device_identity (id, device_id, created_at, updated_at)
    VALUES (1, ?, ?, ?)
  `).run('device-' + crypto.randomBytes(8).toString('hex'), nowStr, nowStr);

  // Verify integrity
  console.log('Verifying database integrity...');
  const integrity = db.pragma('integrity_check', { simple: true });
  if (integrity !== 'ok') {
    throw new Error('Database integrity check failed: ' + integrity);
  }

  // Stats
  const stats = {
    users: db.prepare('SELECT COUNT(*) as c FROM users').get().c,
    roles: db.prepare('SELECT COUNT(*) as c FROM roles').get().c,
    permissions: db.prepare('SELECT COUNT(*) as c FROM permissions').get().c,
    categories: db.prepare('SELECT COUNT(*) as c FROM categories').get().c,
    units: db.prepare('SELECT COUNT(*) as c FROM units').get().c,
    products: db.prepare('SELECT COUNT(*) as c FROM products').get().c,
    customers: db.prepare('SELECT COUNT(*) as c FROM customers').get().c,
    suppliers: db.prepare('SELECT COUNT(*) as c FROM suppliers').get().c,
    transactions: db.prepare('SELECT COUNT(*) as c FROM transactions').get().c,
    transaction_items: db.prepare('SELECT COUNT(*) as c FROM transaction_items').get().c,
    settings: db.prepare('SELECT COUNT(*) as c FROM settings').get().c,
  };

  console.log('\n=== BACKUP CREATED SUCCESSFULLY ===');
  console.log(`File: ${OUTPUT_PATH}`);
  console.log(`Size: ${(fs.statSync(OUTPUT_PATH).size / 1024 / 1024).toFixed(2)} MB`);
  console.log('\nData Summary:');
  Object.entries(stats).forEach(([k, v]) => console.log(`  ${k}: ${v}`));

  console.log('\nDefault Logins:');
  console.log('  Admin:      admin@vyapara.com      / password123');
  console.log('  Manager:    manager@vyapara.com    / password123');
  console.log('  Cashier:    cashier@vyapara.com    / password123');
  console.log('  Cashier 2:  cashier2@vyapara.com   / password123');
  console.log('  Inventory:  inventory@vyapara.com  / password123');

} catch (err) {
  console.error('Error:', err.message);
  process.exit(1);
} finally {
  db.close();
}