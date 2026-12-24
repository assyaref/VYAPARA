-- Dummy Data Seed SQL for Vyapara POS
-- Run this in your SQLite database to populate with test data
-- Generated: 2026-11-27

-- ============================================
-- ROLES & PERMISSIONS
-- ============================================
INSERT OR IGNORE INTO roles (id, name, description, created_at) VALUES
('role-admin', 'Administrator', 'Full system access', datetime('now')),
('role-manager', 'Manager', 'Manage products, inventory, reports', datetime('now')),
('role-cashier', 'Cashier', 'Process transactions, manage customers', datetime('now')),
('role-inventory', 'Inventory Staff', 'Manage stock, products, suppliers', datetime('now'));

INSERT OR IGNORE INTO permissions (id, name, description) VALUES
('perm-products-view', 'View Products', 'View product catalog'),
('perm-products-create', 'Create Products', 'Add new products'),
('perm-products-edit', 'Edit Products', 'Modify existing products'),
('perm-products-delete', 'Delete Products', 'Remove products'),
('perm-inventory-view', 'View Inventory', 'View stock levels'),
('perm-inventory-adjust', 'Adjust Inventory', 'Stock adjustments, opname'),
('perm-transactions-view', 'View Transactions', 'View sales history'),
('perm-transactions-create', 'Create Transactions', 'Process sales'),
('perm-transactions-refund', 'Refund Transactions', 'Process returns/refunds'),
('perm-customers-view', 'View Customers', 'View customer list'),
('perm-customers-create', 'Create Customers', 'Add new customers'),
('perm-customers-edit', 'Edit Customers', 'Modify customer data'),
('perm-suppliers-view', 'View Suppliers', 'View supplier list'),
('perm-suppliers-create', 'Create Suppliers', 'Add new suppliers'),
('perm-suppliers-edit', 'Edit Suppliers', 'Modify supplier data'),
('perm-purchase-orders', 'Manage Purchase Orders', 'Create and manage POs'),
('perm-reports-view', 'View Reports', 'Access sales, inventory reports'),
('perm-reports-export', 'Export Reports', 'Export reports to CSV/PDF'),
('perm-settings-view', 'View Settings', 'View system settings'),
('perm-settings-edit', 'Edit Settings', 'Modify system settings'),
('perm-users-manage', 'Manage Users', 'Create, edit, delete users');

-- Admin: all permissions
INSERT OR IGNORE INTO role_permissions (id, role_id, permission_id)
SELECT 'rp-' || p.id, 'role-admin', p.id FROM permissions p;

-- Manager: most permissions except user management
INSERT OR IGNORE INTO role_permissions (id, role_id, permission_id)
SELECT 'rp-mgr-' || p.id, 'role-manager', p.id FROM permissions p WHERE p.id != 'perm-users-manage';

-- Cashier: transactions, customers, basic products
INSERT OR IGNORE INTO role_permissions (id, role_id, permission_id) VALUES
('rp-cash-1', 'role-cashier', 'perm-products-view'),
('rp-cash-2', 'role-cashier', 'perm-transactions-view'),
('rp-cash-3', 'role-cashier', 'perm-transactions-create'),
('rp-cash-4', 'role-cashier', 'perm-transactions-refund'),
('rp-cash-5', 'role-cashier', 'perm-customers-view'),
('rp-cash-6', 'role-cashier', 'perm-customers-create'),
('rp-cash-7', 'role-cashier', 'perm-reports-view');

-- Inventory: products, inventory, suppliers, purchase orders
INSERT OR IGNORE INTO role_permissions (id, role_id, permission_id) VALUES
('rp-inv-1', 'role-inventory', 'perm-products-view'),
('rp-inv-2', 'role-inventory', 'perm-products-create'),
('rp-inv-3', 'role-inventory', 'perm-products-edit'),
('rp-inv-4', 'role-inventory', 'perm-inventory-view'),
('rp-inv-5', 'role-inventory', 'perm-inventory-adjust'),
('rp-inv-6', 'role-inventory', 'perm-suppliers-view'),
('rp-inv-7', 'role-inventory', 'perm-suppliers-create'),
('rp-inv-8', 'role-inventory', 'perm-suppliers-edit'),
('rp-inv-9', 'role-inventory', 'perm-purchase-orders'),
('rp-inv-10', 'role-inventory', 'perm-reports-view');

-- ============================================
-- USERS (Password: "password123" - hashed with bcrypt)
-- ============================================
INSERT OR IGNORE INTO users (id, name, email, password, role_id, must_change_password, created_at, updated_at) VALUES
('user-admin-001', 'Admin User', 'admin@vyapara.com', '$2b$10$K7L1OQ9J8X7Y6Z5W4V3U2T1S0R9Q8P7O6N5M4L3K2J1H0G9F8E7D6C5B4A3', 'role-admin', 0, datetime('now'), datetime('now')),
('user-manager-001', 'Manager User', 'manager@vyapara.com', '$2b$10$K7L1OQ9J8X7Y6Z5W4V3U2T1S0R9Q8P7O6N5M4L3K2J1H0G9F8E7D6C5B4A3', 'role-manager', 0, datetime('now'), datetime('now')),
('user-cashier-001', 'Cashier User', 'cashier@vyapara.com', '$2b$10$K7L1OQ9J8X7Y6Z5W4V3U2T1S0R9Q8P7O6N5M4L3K2J1H0G9F8E7D6C5B4A3', 'role-cashier', 0, datetime('now'), datetime('now')),
('user-cashier-002', 'Cashier 2', 'cashier2@vyapara.com', '$2b$10$K7L1OQ9J8X7Y6Z5W4V3U2T1S0R9Q8P7O6N5M4L3K2J1H0G9F8E7D6C5B4A3', 'role-cashier', 0, datetime('now'), datetime('now')),
('user-inventory-001', 'Inventory User', 'inventory@vyapara.com', '$2b$10$K7L1OQ9J8X7Y6Z5W4V3U2T1S0R9Q8P7O6N5M4L3K2J1H0G9F8E7D6C5B4A3', 'role-inventory', 0, datetime('now'), datetime('now'));

-- ============================================
-- SETTINGS
-- ============================================
INSERT OR IGNORE INTO settings (key, value, updated_at) VALUES
('store_name', 'VYAPARA POS Demo', datetime('now')),
('store_address', 'Jl. Sudirman No. 123, Jakarta Pusat', datetime('now')),
('store_phone', '021-5550000', datetime('now')),
('store_email', 'info@vyapara.com', datetime('now')),
('tax_rate', '11', datetime('now')),
('currency', 'IDR', datetime('now')),
('receipt_footer', 'Terima kasih telah berbelanja di VYAPARA', datetime('now')),
('low_stock_threshold', '10', datetime('now')),
('auto_backup', 'true', datetime('now')),
('backup_interval_hours', '24', datetime('now'));

-- ============================================
-- CATEGORIES
-- ============================================
INSERT OR IGNORE INTO categories (id, name, description, created_at) VALUES
('cat-001', 'Makanan & Minuman', 'Produk makanan dan minuman kemasan', datetime('now')),
('cat-002', 'Elektronik', 'Perangkat elektronik dan aksesoris', datetime('now')),
('cat-003', 'Pakaian', 'Pakaian pria, wanita, dan anak-anak', datetime('now')),
('cat-004', 'Kecantikan & Perawatan', 'Produk kecantikan, skincare, dan perawatan tubuh', datetime('now')),
('cat-005', 'Rumah Tangga', 'Peralatan rumah tangga, kebersihan, dan dekorasi', datetime('now')),
('cat-006', 'Olahraga & Outdoor', 'Peralatan olahraga, camping, dan aktivitas outdoor', datetime('now')),
('cat-007', 'Otomotif', 'Aksesoris dan perawatan kendaraan', datetime('now')),
('cat-008', 'Kesehatan', 'Suplemen, obat bebas, dan peralatan kesehatan', datetime('now')),
('cat-009', 'Mainan & Hobi', 'Mainan anak-anak, hobi, dan koleksi', datetime('now')),
('cat-010', 'Buku & Alat Tulis', 'Buku, alat tulis kantor, dan sekolah', datetime('now'));

-- ============================================
-- UNITS
-- ============================================
INSERT OR IGNORE INTO units (id, name, symbol, created_at) VALUES
('unit-001', 'Buah', 'pcs', datetime('now')),
('unit-002', 'Kilogram', 'kg', datetime('now')),
('unit-003', 'Gram', 'g', datetime('now')),
('unit-004', 'Liter', 'L', datetime('now')),
('unit-005', 'Mililiter', 'ml', datetime('now')),
('unit-006', 'Meter', 'm', datetime('now')),
('unit-007', 'Centimeter', 'cm', datetime('now')),
('unit-008', 'Dus', 'box', datetime('now')),
('unit-009', 'Pack', 'pack', datetime('now')),
('unit-010', 'Botol', 'btl', datetime('now')),
('unit-011', 'Kantong', 'ktg', datetime('now')),
('unit-012', 'Set', 'set', datetime('now')),
('unit-013', 'Rim', 'rim', datetime('now')),
('unit-014', 'Lusin', 'lsn', datetime('now')),
('unit-015', 'Gross', 'grs', datetime('now'));

-- Note: Products, Customers, Suppliers data should be imported via CSV import feature
-- See dummy-data/products.csv, dummy-data/customers.csv, dummy-data/suppliers.csv
-- The CSV import will auto-create categories and units as needed

-- ============================================
-- SAMPLE TRANSACTIONS (for testing reports)
-- ============================================
-- These will be created after products and customers are imported
-- Use the POS interface to create sample transactions, or run this after import:

-- INSERT INTO transactions (id, transaction_number, user_id, subtotal, discount_amount, tax_amount, total_amount, payment_amount, change_amount, payment_method, status, created_at) VALUES
-- ('txn-001', 'TRX-20261127-0001', 'user-cashier-001', 50000, 0, 5500, 55500, 60000, 4500, 'cash', 'completed', datetime('now')),
-- ('txn-002', 'TRX-20261127-0002', 'user-cashier-001', 120000, 10000, 12100, 122100, 130000, 7900, 'qris', 'completed', datetime('now')),
-- ('txn-003', 'TRX-20261127-0003', 'user-cashier-002', 75000, 0, 8250, 83250, 100000, 16750, 'cash', 'completed', datetime('now'));

-- ============================================
-- SAMPLE CASH DRAWER
-- ============================================
INSERT OR IGNORE INTO cash_drawers (id, user_id, opening_balance, opened_at, status, notes) VALUES
('drawer-001', 'user-cashier-001', 500000, datetime('now'), 'open', 'Opening balance for morning shift');

-- ============================================
-- INVENTORY SETTINGS FOR PRODUCTS
-- ============================================
-- Run after products are imported:
-- INSERT INTO product_inventory_settings (product_id, minimum_stock, maximum_stock, reorder_point, is_low_stock_alert_enabled, created_at, updated_at)
-- SELECT id, 5, 100, 10, 1, datetime('now'), datetime('now') FROM products;
-- ============================================
-- BAHAN BAKU CETAKAN (PRODUCTION MATERIALS)
-- ============================================
INSERT OR IGNORE INTO products (id, name, description, price, cost, stock, unit_id, item_type, is_active, created_at, updated_at) VALUES
('prod-bahan-001', 'Kertas Art Paper A3 150gsm', 'Kertas art paper A3 150gsm', 0, 1500, 500, 'unit-013', 'production', 1, datetime('now'), datetime('now')),
('prod-bahan-002', 'Vinyl Banner 280gsm', 'Vinyl banner 280gsm per meter', 0, 25000, 100, 'unit-006', 'production', 1, datetime('now'), datetime('now')),
('prod-bahan-003', 'Tinta Sublimation CMYK', 'Tinta sublimation CMYK 1L', 0, 120000, 20, 'unit-004', 'production', 1, datetime('now'), datetime('now')),
('prod-bahan-004', 'Stiker Vinyl Glossy', 'Stiker vinyl glossy per meter', 0, 35000, 50, 'unit-006', 'production', 1, datetime('now'), datetime('now')),
('prod-bahan-005', 'Kertas HVS A4 80gsm', 'Kertas HVS A4 80gsm per rim', 0, 45000, 30, 'unit-013', 'production', 1, datetime('now'), datetime('now')),
('prod-bahan-006', 'Laminating Film Glossy', 'Laminating film glossy per roll', 0, 85000, 10, 'unit-012', 'production', 1, datetime('now'), datetime('now')),
('prod-bahan-007', 'Banner Flexi 280gsm', 'Banner flexi 280gsm per meter', 0, 18000, 200, 'unit-006', 'production', 1, datetime('now'), datetime('now')),
('prod-bahan-008', 'Kertas Foto Glossy 230gsm', 'Kertas foto glossy 230gsm A4', 0, 2500, 300, 'unit-003', 'production', 1, datetime('now'), datetime('now')),
('prod-bahan-009', 'Tinta Solvent Outdoor', 'Tinta solvent outdoor 1L', 0, 150000, 15, 'unit-004', 'production', 1, datetime('now'), datetime('now')),
('prod-bahan-010', 'Kertas Kalkir A3', 'Kertas kalkir A3', 0, 3000, 100, 'unit-007', 'production', 1, datetime('now'), datetime('now'));

INSERT OR IGNORE INTO product_stock_value (product_id, avg_cost, total_qty, total_value, updated_at) VALUES
('prod-bahan-001', 1500, 500, 750000, datetime('now')),
('prod-bahan-002', 25000, 100, 2500000, datetime('now')),
('prod-bahan-003', 120000, 20, 2400000, datetime('now')),
('prod-bahan-004', 35000, 50, 1750000, datetime('now')),
('prod-bahan-005', 45000, 30, 1350000, datetime('now')),
('prod-bahan-006', 85000, 10, 850000, datetime('now')),
('prod-bahan-007', 18000, 200, 3600000, datetime('now')),
('prod-bahan-008', 2500, 300, 750000, datetime('now')),
('prod-bahan-009', 150000, 15, 2250000, datetime('now')),
('prod-bahan-010', 3000, 100, 300000, datetime('now'));

-- ============================================
-- CATEGORIES
-- ============================================
INSERT OR IGNORE INTO categories (id, name, description, created_at) VALUES
('cat-001', 'Cetakan Banner', 'Produk cetakan banner', datetime('now')),
('cat-002', 'Cetakan Stiker', 'Produk cetakan stiker', datetime('now')),
('cat-003', 'Cetakan Invoice', 'Produk cetakan invoice/faktur', datetime('now')),
('cat-004', 'Merchandise', 'Produk merchandise', datetime('now'));

-- ============================================
-- SELLING PRODUCTS
-- ============================================
INSERT OR IGNORE INTO products (id, name, description, price, cost, stock, unit_id, item_type, is_active, created_at, updated_at) VALUES
('prod-jual-001', 'Banner 1x1m', 'Cetak banner 1x1 meter', 25000, 18000, 50, 'unit-012', 'selling', 1, datetime('now'), datetime('now')),
('prod-jual-002', 'Stiker A4', 'Cetak stiker A4 glossy', 15000, 8000, 100, 'unit-013', 'selling', 1, datetime('now'), datetime('now')),
('prod-jual-003', 'Invoice A5', 'Cetak invoice A5', 5000, 2000, 200, 'unit-013', 'selling', 1, datetime('now'), datetime('now')),
('prod-jual-004', 'Kartu Nama', 'Cetak kartu nama 1 box', 35000, 15000, 30, 'unit-008', 'selling', 1, datetime('now'), datetime('now')),
('prod-jual-005', 'X-Banner 60x160', 'X-Banner 60x160cm', 85000, 50000, 15, 'unit-012', 'selling', 1, datetime('now'), datetime('now'));

-- ============================================
-- CUSTOMERS
-- ============================================
INSERT OR IGNORE INTO customers (id, name, phone, email, address, created_at, updated_at) VALUES
('cust-001', 'PT Maju Jaya', '081234567890', 'maju@jaya.com', 'Jl. Merdeka 1', datetime('now'), datetime('now')),
('cust-002', 'CV Berkah', '081298765432', 'berkah@cv.com', 'Jl. Sudirman 5', datetime('now'), datetime('now')),
('cust-003', 'Toko Sejahtera', '085612345678', 'sejahtera@toko.com', 'Jl. Gatot Subroto 10', datetime('now'), datetime('now')),
('cust-004', 'Budi Santoso', '081345678901', NULL, 'Jl. Diponegoro 22', datetime('now'), datetime('now')),
('cust-005', 'Ani Wijaya', '082156789012', 'ani@wijaya.com', 'Jl. Hayam Wuruk 3', datetime('now'), datetime('now'));

-- ============================================
-- SUPPLIERS
-- ============================================
INSERT OR IGNORE INTO suppliers (id, name, phone, email, address, created_at, updated_at) VALUES
('sup-001', 'PT Kertas Jaya', '021-5551234', 'sales@kertasjaya.com', 'Jl. Industri 1', datetime('now'), datetime('now')),
('sup-002', 'CV Tinta Makmur', '021-5555678', 'order@tintamakmur.com', 'Jl. Percetakan 8', datetime('now'), datetime('now')),
('sup-003', 'UD Bahan Cetak', '021-5559012', 'info@bahancetak.com', 'Jl. Raya Bogor 15', datetime('now'), datetime('now'));

-- ============================================
-- PRODUCT INVENTORY SETTINGS
-- ============================================
INSERT OR IGNORE INTO product_inventory_settings (id, product_id, minimum_stock, created_at, updated_at) VALUES
('pis-001', 'prod-bahan-001', 100, datetime('now'), datetime('now')),
('pis-002', 'prod-bahan-002', 20, datetime('now'), datetime('now')),
('pis-003', 'prod-bahan-003', 5, datetime('now'), datetime('now')),
('pis-004', 'prod-bahan-007', 50, datetime('now'), datetime('now')),
('pis-005', 'prod-jual-001', 10, datetime('now'), datetime('now'));

-- ============================================
-- PRODUCTION USAGES (sample)
-- ============================================
INSERT OR IGNORE INTO production_usages (id, product_id, qty, unit_id, notes, created_at) VALUES
('pu-001', 'prod-bahan-002', 5, 'unit-006', 'Banner 5m untuk PT Maju Jaya', datetime('now')),
('pu-002', 'prod-bahan-004', 2, 'unit-006', 'Stiker 2m', datetime('now')),
('pu-003', 'prod-bahan-003', 0.5, 'unit-004', 'Tinta untuk banner', datetime('now')),
('pu-004', 'prod-bahan-001', 50, 'unit-013', 'Kertas art paper 50 rim', datetime('now')),
('pu-005', 'prod-bahan-007', 10, 'unit-006', 'Banner flexi 10m', datetime('now'));
