#!/usr/bin/env node
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT = path.resolve(__dirname, '..', '..');
const argv = process.argv.slice(2);
const option = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};
const dbPath = path.resolve(ROOT, option('db', path.join('.demo', 'cashier-profile', 'database', 'vyapara.db')));
const syncPath = option('sync-server') ? path.resolve(ROOT, option('sync-server')) : null;
const log = (message) => console.log(`[seed] ${message}`);
const fail = (message) => {
  console.error(`[seed] ${message}`);
  process.exit(1);
};

if (!fs.existsSync(dbPath)) fail(`Database kasir tidak ditemukan: ${dbPath}`);
const Database = require(path.join(ROOT, 'node_modules', 'better-sqlite3'));
const db = new Database(dbPath);
db.pragma('busy_timeout = 10000');
db.pragma('foreign_keys = ON');

let seed = 20261129;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = (items) => items[Math.floor(rand() * items.length)];
const int = (min, max) => min + Math.floor(rand() * (max - min + 1));
const now = new Date();
const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
const msAt = (daysAgo, hour, minute = 0) => midnight - daysAgo * 86400000 + hour * 3600000 + minute * 60000;
const iso = (ms) => new Date(ms).toISOString();
const ymd = (ms) => {
  const d = new Date(ms);
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
};
const money = (value) => Math.round(value / 1000) * 1000;
const hash = () => `${crypto.randomBytes(16).toString('hex')}:${crypto.randomBytes(32).toString('hex')}`;

const cleanup = db.transaction(() => {
  db.prepare("DELETE FROM sales_return_items WHERE sales_return_id LIKE 'seed-%'").run();
  db.prepare("DELETE FROM purchase_order_items WHERE purchase_order_id LIKE 'seed-%'").run();
  db.prepare("DELETE FROM transaction_items WHERE transaction_id LIKE 'seed-%'").run();
  db.prepare("DELETE FROM customer_transactions WHERE id LIKE 'seed-%'").run();
  db.prepare("DELETE FROM cash_movements WHERE cash_drawer_id LIKE 'seed-%'").run();
  db.prepare("DELETE FROM product_inventory_settings WHERE product_id LIKE 'seed-%'").run();
  db.prepare("DELETE FROM stock_movements WHERE id LIKE 'seed-%'").run();
  db.prepare("DELETE FROM sync_outbox WHERE idempotency_key LIKE 'seed:%'").run();
  for (const table of ['sales_returns', 'purchase_orders', 'transactions', 'customers', 'cash_drawers', 'expense_records', 'income_records', 'suppliers', 'users', 'products']) {
    db.prepare(`DELETE FROM ${table} WHERE id LIKE 'seed-%'`).run();
  }
});

try {
  cleanup();
  log('Data dummy laporan lama dibersihkan');

  const firstUser = db.prepare('SELECT id FROM users WHERE is_active = 1 LIMIT 1').get();
  if (!firstUser) fail('Tidak ada user; jalankan demo prepare terlebih dahulu');
  const adminId = db.prepare("SELECT id FROM users WHERE role_id IN ('role-admin','role-superadmin') LIMIT 1").get()?.id ?? firstUser.id;
  const deviceId = db.prepare('SELECT device_id FROM device_identity LIMIT 1').get()?.device_id
    ?? db.prepare('SELECT device_id FROM sync_outbox LIMIT 1').get()?.device_id
    ?? crypto.randomUUID();
  const products = db.prepare('SELECT id, name, price, cost, category_id, unit_id FROM products WHERE is_active = 1 AND stock >= 20 ORDER BY name').all();
  if (products.length < 3) fail('Minimal 3 produk aktif diperlukan');
  const cashierRoleId = db.prepare("SELECT id FROM roles WHERE name = 'cashier' LIMIT 1").get()?.id ?? 'role-cashier';

  const write = db.transaction(() => {
    const insUser = db.prepare('INSERT INTO users (id, name, email, password, role_id, created_at, updated_at, must_change_password, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, 0, 1)');
    const cashiers = [
      { id: 'seed-user-1', name: 'Budi Santoso', email: 'budi@seed.demo' },
      { id: 'seed-user-2', name: 'Siti Rahayu', email: 'siti@seed.demo' },
      { id: 'seed-user-3', name: 'Andi Wijaya', email: 'andi@seed.demo' },
    ];
    for (const cashier of cashiers) {
      insUser.run(cashier.id, cashier.name, cashier.email, hash(), cashierRoleId, iso(msAt(120, 8)), iso(msAt(120, 8)));
    }

    const insSupplier = db.prepare(`INSERT INTO suppliers
      (id, code, name, contact_person, phone, email, address, city, postal_code, country, tax_id, payment_terms, credit_limit, balance, status, notes, created_at, updated_at, created_by, contactPerson)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Indonesia', ?, 30, ?, 0, 'active', ?, ?, ?, ?, ?)`);
    const supplierNames = [
      ['PT Sinar Kertas Nusantara', 'Pak Hadi', '021-555-0101', 'sales@sinarkertas.co.id', 'Jakarta'],
      ['CV Jaya Abadi Stationery', 'Ibu Ratna', '021-555-0102', 'halo@jayaabadi.id', 'Bandung'],
      ['UD Maju Makmur', 'Pak Slamet', '031-555-0103', 'info@majumakmur.id', 'Surabaya'],
      ['PT Prima KaryaOffice', 'Ibu Dewi', '021-555-0104', 'order@primaoffice.id', 'Tangerang'],
      ['Toko Grosir Bintang', 'Pak Rizal', '061-555-0105', 'bintang.grosir@example.id', 'Medan'],
      ['CV Berkah Sejahtera', 'Ibu Sari', '027-555-0106', 'berkah@sejahtera.id', 'Yogyakarta'],
    ];
    const suppliers = [];
    supplierNames.forEach(([name, contact, phone, email, city], i) => {
      const id = `seed-supplier-${i + 1}`;
      insSupplier.run(id, `SUP-SEED-${String(i + 1).padStart(3, '0')}`, name, contact, phone, email, `Jl. Demo No. ${i + 1}`, city, '12345', `NPWP-SEED-${i + 1}`, 50000000, 'Data dummy demo', msAt(120, 9), msAt(120, 9), adminId, contact);
      suppliers.push({ id, name });
    });

    const customerSpecs = [
      { name: 'PT Sinar Abadi', daysAgo: 8, amount: 1250000, pay: 250000 },
      { name: 'CV Maju Bersama', daysAgo: 35, amount: 890000, pay: 0 },
      { name: 'Toko Harapan Jaya', daysAgo: 62, amount: 2100000, pay: 600000 },
      { name: 'UD Sumber Rejeki', daysAgo: 112, amount: 1675000, pay: 0 },
      { name: 'PT Nusantara Niaga', daysAgo: 18, amount: 3400000, pay: 1200000 },
      { name: 'CV Berkah Sentosa', daysAgo: 80, amount: 760000, pay: 0 },
      { name: 'Toko Bintang Timur', daysAgo: 130, amount: 1980000, pay: 300000 },
      { name: 'PT Cahaya Lestari', daysAgo: 25, amount: 1120000, pay: 0 },
    ];
    const insCustomer = db.prepare(`INSERT INTO customers
      (id, code, name, contact_person, phone, email, address, city, balance, status, notes, created_at, updated_at, created_by, loyalty_points, postal_code, country, tax_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, 0, '12345', 'Indonesia', '')`);
    const insCustomerTx = db.prepare(`INSERT INTO customer_transactions
      (id, customer_id, transaction_type, reference_type, reference_id, amount, balance_after, description, transaction_date, created_at, created_by, idempotency_key)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    const insOutbox = db.prepare(`INSERT INTO sync_outbox
      (id, device_id, event_type, aggregate_type, aggregate_id, payload, schema_version, created_at, sync_status, retry_count, idempotency_key)
      VALUES (?, ?, ?, ?, ?, ?, 1, ?, 'pending', 0, ?)`);
    const events = [];
    const addEvent = (eventType, aggregateType, aggregateId, key, payload, createdAt) => {
      const id = crypto.randomUUID();
      const idempotencyKey = `seed:${key}`;
      insOutbox.run(id, deviceId, eventType, aggregateType, aggregateId, JSON.stringify(payload), createdAt, idempotencyKey);
      events.push({ id, idempotencyKey, eventType, aggregateType, aggregateId, createdAt, payload });
    };

    const customers = [];
    customerSpecs.forEach((spec, i) => {
      const id = `seed-customer-${i + 1}`;
      const createdAt = msAt(spec.daysAgo + 5, 9);
      insCustomer.run(id, `CST-SEED-${String(i + 1).padStart(3, '0')}`, spec.name, 'Bagian Pembelian', '021-555-02'.padEnd(15, String(i + 1)), `finance@seed${i + 1}.id`, 'Jl. Demo Niaga No. 1', 'Jakarta', spec.amount - spec.pay, 'Data dummy demo', createdAt, createdAt, adminId);
      customers.push({ ...spec, id });
      const saleAt = msAt(spec.daysAgo, 10);
      insCustomerTx.run(`seed-ct-sale-${i + 1}`, id, 'sale', 'transaction', `seed-inv-${i + 1}`, spec.amount, spec.amount, `Penjualan kredit dummy ${spec.name}`, saleAt, saleAt, adminId, `seed-ct-sale-${i + 1}`);
      if (spec.pay > 0) {
        const payAt = msAt(Math.max(0, spec.daysAgo - 2), 11);
        const payId = `seed-ct-pay-${i + 1}`;
        insCustomerTx.run(payId, id, 'payment', 'cash_receipt', `seed-pay-${i + 1}`, -spec.pay, spec.amount - spec.pay, 'Pembayaran piutang dummy', payAt, payAt, adminId, payId);
        addEvent('customer.payment.recorded', 'customer_transaction', payId, `payment:${payId}`, {
          customerTransactionId: payId,
          customerId: id,
          amount: -spec.pay,
          balanceAfter: spec.amount - spec.pay,
          transactionDate: payAt,
          description: 'Pembayaran piutang dummy',
          userId: adminId,
          createdAt: iso(payAt),
        }, iso(payAt));
      }
    });

    const insTx = db.prepare(`INSERT INTO transactions
      (id, transaction_number, user_id, customer_id, subtotal, discount_amount, tax_amount, total_amount, payment_amount, change_amount, payment_method, payments_json, status, notes, created_at, idempotency_key)
      VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, 'completed', 'Transaksi dummy demo', ?, ?)`);
    const insTxItem = db.prepare(`INSERT INTO transaction_items
      (id, transaction_id, product_id, product_name, quantity, price, subtotal, discount_amount, cost)
      VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`);

    const saleIds = [];
    for (let i = 0; i < 60; i++) {
      const daysAgo = Math.floor(rand() * 90);
      const at = msAt(daysAgo, int(8, 19), int(0, 59));
      const createdAt = iso(at);
      const id = `seed-tx-${i + 1}`;
      const userId = pick(cashiers).id;
      const count = 1 + int(0, 2);
      const chosen = [];
      let subtotal = 0;
      for (let j = 0; j < count; j++) {
        const product = pick(products);
        const quantity = product.price < 10000 ? int(1, 5) : int(1, 3);
        const lineTotal = product.price * quantity;
        subtotal += lineTotal;
        chosen.push({ product, quantity, lineTotal });
      }
      const discount = rand() < 0.25 ? Math.round(subtotal * 0.05) : 0;
      const total = subtotal - discount;
      const method = pick(['cash', 'cash', 'cash', 'qris', 'qris', 'transfer', 'debit']);
      const paymentAmount = method === 'cash' ? Math.ceil(total / 5000) * 5000 : total;
      const payments = [{ method, amount: paymentAmount }];
      insTx.run(id, `INV-SEED-${ymd(at)}-${String(i + 1).padStart(4, '0')}`, userId, null, subtotal, discount, total, paymentAmount, paymentAmount - total, method, JSON.stringify(payments), createdAt, `seed-tx-${i + 1}`);
      const payloadItems = [];
      chosen.forEach((line, j) => {
        insTxItem.run(`seed-txitem-${i + 1}-${j + 1}`, id, line.product.id, line.product.name, line.quantity, line.product.price, line.lineTotal, line.product.cost);
        payloadItems.push({ productId: line.product.id, productName: line.product.name, quantity: line.quantity, unitPrice: line.product.price, unitCost: line.product.cost, subtotal: line.lineTotal });
      });
      addEvent('sale.created', 'transaction', id, `sale:${id}`, {
        transactionId: id,
        transactionNumber: `INV-SEED-${ymd(at)}-${String(i + 1).padStart(4, '0')}`,
        userId,
        customerId: null,
        subtotal,
        discountAmount: discount,
        taxAmount: 0,
        totalAmount: total,
        paymentAmount,
        changeAmount: paymentAmount - total,
        paymentMethod: method,
        payments,
        items: payloadItems,
        createdAt,
      }, createdAt);
      saleIds.push({ id, userId });
    }

    const msExpr = (column) => `(CASE WHEN typeof(${column}) IN ('integer','real') THEN ${column} ELSE CAST(strftime('%s', ${column}) AS INTEGER) * 1000 END)`;
    const cashSalesBetween = db.prepare(`SELECT COALESCE(SUM(total_amount), 0) AS total FROM transactions
      WHERE status = 'completed' AND payment_method = 'cash' AND ${msExpr('created_at')} >= ? AND ${msExpr('created_at')} <= ?`);
    const insDrawer = db.prepare(`INSERT INTO cash_drawers
      (id, user_id, opening_balance, closing_balance, opened_at, closed_at, status, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
    const drawers = [];
    const windows = [
      { label: 'pagi', start: 8, end: 14, minute: 45 },
      { label: 'siang', start: 15, end: 21, minute: 45 },
    ];
    const openings = [400000, 500000, 600000, 750000];
    const variances = [-150000, -50000, 0, 50000, 150000];
    for (let day = 13; day >= 1; day--) {
      windows.forEach((window, shift) => {
        drawers.push({
          id: `seed-drawer-${day}-${shift}`,
          userId: cashiers[(day + shift) % cashiers.length].id,
          opening: openings[(day + shift) % openings.length],
          openedAt: msAt(day, window.start),
          closedAt: msAt(day, window.end, window.minute),
          status: 'closed',
          label: window.label,
          key: day + shift,
        });
      });
    }
    const morningStart = msAt(0, windows[0].start);
    const morningEnd = Math.min(Date.now() - 15 * 60000, msAt(0, windows[0].end, windows[0].minute));
    if (morningEnd > morningStart) {
      drawers.push({
        id: 'seed-drawer-0-0',
        userId: cashiers[1].id,
        opening: openings[1],
        openedAt: morningStart,
        closedAt: morningEnd,
        status: 'closed',
        label: windows[0].label,
        key: 1,
      });
    }
    const afternoonStart = Math.max(Math.min(Date.now() - 30 * 60000, msAt(0, windows[1].start)), morningStart + 60 * 60000);
    if (afternoonStart < Date.now()) {
      drawers.push({
        id: 'seed-drawer-0-1',
        userId: cashiers[2].id,
        opening: openings[2],
        openedAt: afternoonStart,
        closedAt: null,
        status: 'open',
        label: windows[1].label,
        key: 2,
      });
    }
    for (const drawer of drawers) {
      const cashSales = cashSalesBetween.get(drawer.openedAt, drawer.closedAt ?? Date.now()).total;
      const variance = drawer.status === 'open' ? null : money(variances[drawer.key % variances.length] + (rand() - 0.5) * 20000);
      const closing = drawer.status === 'open' ? drawer.opening : drawer.opening + cashSales + variance;
      const note = variance === null
        ? `Shift ${drawer.label} dummy, masih berjalan`
        : `Shift ${drawer.label} dummy, selisih ${variance > 0 ? '+' : ''}${variance.toLocaleString('id-ID')}`;
      insDrawer.run(drawer.id, drawer.userId, drawer.opening, closing, drawer.openedAt, drawer.closedAt, drawer.status, note);
    }

    const insPo = db.prepare(`INSERT INTO purchase_orders
      (id, po_number, supplier_id, user_id, status, subtotal, tax_amount, total_amount, notes, created_at, updated_at)
      VALUES (?, ?, ?, ?, 'received', ?, 0, ?, ?, ?, ?)`);
    const insPoItem = db.prepare(`INSERT INTO purchase_order_items
      (id, purchase_order_id, product_id, product_name, quantity_ordered, quantity_received, unit_price, subtotal, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL)`);
    for (let i = 0; i < 18; i++) {
      const at = msAt(int(0, 119), int(8, 17));
      const id = `seed-po-${i + 1}`;
      const supplier = pick(suppliers);
      let subtotal = 0;
      const lines = [];
      const count = 1 + int(0, 2);
      for (let j = 0; j < count; j++) {
        const product = pick(products);
        const quantity = int(2, 18);
        const unitPrice = money(product.cost * (0.9 + rand() * 0.2));
        const lineTotal = quantity * unitPrice;
        subtotal += lineTotal;
        lines.push({ product, quantity, unitPrice, lineTotal });
      }
      insPo.run(id, `PO-SEED-${ymd(at)}-${String(i + 1).padStart(3, '0')}`, supplier.id, adminId, subtotal, subtotal, `Purchase order dummy dari ${supplier.name}`, at, at);
      lines.forEach((line, j) => insPoItem.run(`seed-poitem-${i + 1}-${j + 1}`, id, line.product.id, line.product.name, line.quantity, line.quantity, line.unitPrice, line.lineTotal));
    }

    const expenseCategories = ['Sewa Toko', 'Listrik', 'Internet', 'Gaji Karyawan', 'Transport', 'Pemasaran', 'Perbaikan', 'Air', 'ATK', 'Lainnya'];
    const insExpense = db.prepare('INSERT INTO expense_records (id, category, amount, description, created_at, created_by) VALUES (?, ?, ?, ?, ?, ?)');
    for (let i = 0; i < 70; i++) {
      const at = msAt(int(0, 119), int(8, 18));
      const category = pick(expenseCategories);
      insExpense.run(`seed-expense-${i + 1}`, category, money(int(15, 900) * 1000), `Biaya ${category} (dummy)`, at, adminId);
    }

    const insIncome = db.prepare('INSERT INTO income_records (id, income_type, amount, reference_type, description, created_at, created_by) VALUES (?, ?, ?, NULL, ?, ?, ?)');
    for (let i = 0; i < 20; i++) {
      const at = msAt(int(0, 59), int(9, 17));
      insIncome.run(`seed-income-${i + 1}`, 'lainnya', money(int(50, 500) * 1000), 'Pendapatan lain-lain dummy', at, adminId);
    }

    const insSlowProduct = db.prepare(`INSERT INTO products
      (id, name, description, category_id, unit_id, barcode, sku, price, cost, stock, is_active, created_at, updated_at)
      VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`);
    const insInvSetting = db.prepare(`INSERT INTO product_inventory_settings
      (product_id, minimum_stock, maximum_stock, reorder_point, is_low_stock_alert_enabled, created_at, updated_at)
      VALUES (?, ?, 200, ?, 1, ?, ?)`);
    const insMovement = db.prepare(`INSERT INTO stock_movements
      (id, product_id, movement_type, quantity_before, quantity_change, quantity_after, reference_type, reference_id, notes, user_id, created_at)
      VALUES (?, ?, 'stock_in', 0, ?, ?, 'product', ?, 'Stok awal produk dummy', ?, ?)`);
    const slowProducts = [
      { name: 'Kertas HVS A3 70gr (rim)', sku: 'SEED-SLOW-1', barcode: '899SEED000001', price: 95000, cost: 80000, stock: 45, minimum: 10 },
      { name: 'Map Plastik A4 Zip', sku: 'SEED-SLOW-2', barcode: '899SEED000002', price: 12000, cost: 7500, stock: 65, minimum: 15 },
      { name: 'Lakban Bening 1 inch', sku: 'SEED-SLOW-3', barcode: '899SEED000003', price: 8500, cost: 6000, stock: 40, minimum: 12 },
    ];
    slowProducts.forEach((item, i) => {
      const id = `seed-product-${i + 1}`;
      const at = iso(msAt(120, 9));
      insSlowProduct.run(id, item.name, products[0].category_id, products[0].unit_id, item.barcode, item.sku, item.price, item.cost, item.stock, at, at);
      insInvSetting.run(id, item.minimum, item.minimum * 2, at, at);
      const movementId = `seed-move-${i + 1}`;
      insMovement.run(movementId, id, item.stock, item.stock, id, adminId, at);
      addEvent('inventory.movement.recorded', 'stock_movement', movementId, `stock:${movementId}`, {
        movementId,
        productId: id,
        productName: item.name,
        minimumStock: item.minimum,
        movementType: 'stock_in',
        quantityBefore: 0,
        quantityChange: item.stock,
        quantityAfter: item.stock,
        referenceType: 'product',
        referenceId: id,
        userId: adminId,
        createdAt: at,
      }, at);
    });

    const completed = db.prepare("SELECT id, user_id FROM transactions WHERE status = 'completed' ORDER BY created_at DESC").all();
    const insReturn = db.prepare('INSERT INTO sales_returns (id, return_number, transaction_id, user_id, return_date, notes, status, created_at) VALUES (?, ?, ?, ?, ?, ?, \'completed\', ?)');
    const insReturnItem = db.prepare('INSERT INTO sales_return_items (id, sales_return_id, product_id, product_name, quantity, unit_cost, subtotal) VALUES (?, ?, ?, ?, ?, ?, ?)');
    const findItem = db.prepare('SELECT product_id, product_name, quantity, cost FROM transaction_items WHERE transaction_id = ? LIMIT 1');
    for (let i = 0; i < Math.min(12, completed.length); i++) {
      const tx = completed[(i * 7 + 3) % completed.length];
      const item = findItem.get(tx.id);
      if (!item) continue;
      const at = msAt(int(1, 60), int(9, 17));
      const id = `seed-return-${i + 1}`;
      const number = `RET-SEED-${String(i + 1).padStart(4, '0')}`;
      const quantity = Math.min(1, item.quantity);
      const subtotal = Math.round(quantity * (item.cost ?? 0));
      insReturn.run(id, number, tx.id, tx.user_id, at, 'Retur dummy demo', iso(at));
      insReturnItem.run(`seed-returnitem-${i + 1}`, id, item.product_id, item.product_name, quantity, item.cost ?? 0, subtotal);
      addEvent('sales_return.created', 'sales_return', id, `return:${id}`, {
        returnId: id,
        returnNumber: number,
        transactionId: tx.id,
        userId: tx.user_id,
        returnDate: at,
        notes: 'Retur dummy demo',
        status: 'completed',
        items: [{ productId: item.product_id, quantity, unitCost: item.cost ?? 0, subtotal }],
        createdAt: iso(at),
      }, iso(at));
    }

    if (syncPath) {
      const statePath = path.join(ROOT, '.demo', 'state.json');
      const state = fs.existsSync(statePath) ? JSON.parse(fs.readFileSync(statePath, 'utf8')) : {};
      const organizationId = option('org', state.organizationId);
      if (!organizationId) {
        log('Lewati sinkronisasi analytics: organizationId tidak diketahui (pakai --org)');
      } else {
        const server = new Database(syncPath);
        server.pragma('busy_timeout = 10000');
        const known = server.prepare('SELECT 1 FROM sync_devices WHERE device_id = ?').get(deviceId);
        if (!known) {
          log('Lewati sinkronisasi analytics: device belum terdaftar di sync server');
        } else {
          server.transaction(() => {
            server.prepare("DELETE FROM sync_event_ack_log WHERE event_id IN (SELECT event_id FROM sync_events WHERE idempotency_key LIKE 'seed:%')").run();
            server.prepare("DELETE FROM sync_events WHERE idempotency_key LIKE 'seed:%'").run();
            const insert = server.prepare(`INSERT INTO sync_events
              (organization_id, event_id, device_id, idempotency_key, event_type, aggregate_type, aggregate_id, schema_version, created_at, payload_json, received_at, ingest_status, remote_version)
              VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, 'accepted', 1)`);
            const ack = server.prepare(`INSERT INTO sync_event_ack_log
              (organization_id, device_id, event_id, idempotency_key, outcome, server_seq, code, message, created_at)
              VALUES (?, ?, ?, ?, 'accepted', NULL, NULL, NULL, ?)`);
            const receivedAt = iso(Date.now());
            for (const event of events) {
              insert.run(organizationId, event.id, deviceId, event.idempotencyKey, event.eventType, event.aggregateType, event.aggregateId, event.createdAt, JSON.stringify(event.payload), receivedAt);
              ack.run(organizationId, deviceId, event.id, event.idempotencyKey, receivedAt);
            }
          })();
          log(`${events.length} event dummy juga ditulis ke sync server untuk analytics owner`);
        }
        server.close();
      }
    }
  });

  write();
  const count = (table, where = '') => db.prepare(`SELECT COUNT(*) AS c FROM ${table} ${where}`).get().c;
  log('Selesai. Ringkasan data dummy:');
  log(`  penjualan: ${count('transactions', "WHERE id LIKE 'seed-%'")} transaksi, ${count('transaction_items', "WHERE transaction_id LIKE 'seed-%'")} item`);
  log(`  best selling / laba kotor / valuasi: ${count('products')} produk`);
  log(`  slow moving: ${count('products', "WHERE is_active = 1 AND id NOT IN (SELECT product_id FROM transaction_items WHERE product_id IS NOT NULL)")} produk tanpa riwayat jual`);
  log(`  pembelian: ${count('purchase_orders', "WHERE id LIKE 'seed-%'")} PO dari ${count('suppliers', "WHERE id LIKE 'seed-%'")} pemasok`);
  log(`  pengeluaran: ${count('expense_records', "WHERE id LIKE 'seed-%'")} catatan`);
  log(`  performa kasir: ${count('users', "WHERE id LIKE 'seed-%'")} kasir`);
  log(`  recap shift: ${count('cash_drawers', "WHERE id LIKE 'seed-%'")} shift`);
  log(`  piutang: ${count('customers', "WHERE id LIKE 'seed-%' AND balance > 0")} pelanggan, ${count('customer_transactions', "WHERE id LIKE 'seed-%'")} mutasi`);
  log(`  retur: ${count('sales_returns', "WHERE id LIKE 'seed-%'")} transaksi`);
} catch (error) {
  fail(error?.stack ?? String(error));
} finally {
  db.close();
}
