-- 019: Customer receivable payments (Pembayaran Piutang Pelanggan).
-- Additive only. Each payment still writes its balance movement to customer_transactions
-- (transaction_type 'payment', negative amount) through recordCustomerTransaction, so existing
-- balances, reports and sync keep working. Payments made before this migration stay valid as
-- "unallocated" payments and are applied to invoices oldest-first.

CREATE TABLE IF NOT EXISTS customer_payments (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  payment_number TEXT UNIQUE NOT NULL,
  customer_id TEXT NOT NULL REFERENCES customers(id),
  customer_transaction_id TEXT UNIQUE REFERENCES customer_transactions(id),
  amount INTEGER NOT NULL CHECK (amount > 0),
  payment_method TEXT NOT NULL,
  payment_date INTEGER NOT NULL,
  reference TEXT,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'VOID')),
  idempotency_key TEXT UNIQUE,
  cash_drawer_id TEXT REFERENCES cash_drawers(id),
  created_at INTEGER NOT NULL,
  created_by TEXT REFERENCES users(id),
  voided_at INTEGER,
  voided_by TEXT REFERENCES users(id),
  void_reason TEXT,
  void_customer_transaction_id TEXT REFERENCES customer_transactions(id)
);

CREATE INDEX IF NOT EXISTS idx_customer_payments_customer ON customer_payments(customer_id, payment_date);
CREATE INDEX IF NOT EXISTS idx_customer_payments_date ON customer_payments(payment_date);
CREATE UNIQUE INDEX IF NOT EXISTS ux_customer_payments_active_reference
  ON customer_payments(customer_id, lower(trim(reference)))
  WHERE status = 'ACTIVE' AND reference IS NOT NULL AND trim(reference) <> '';

CREATE TABLE IF NOT EXISTS customer_payment_allocations (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  payment_id TEXT NOT NULL REFERENCES customer_payments(id),
  invoice_id TEXT NOT NULL REFERENCES sales_invoices(id),
  amount INTEGER NOT NULL CHECK (amount > 0),
  created_at INTEGER NOT NULL,
  UNIQUE (payment_id, invoice_id)
);

CREATE INDEX IF NOT EXISTS idx_customer_payment_allocations_invoice ON customer_payment_allocations(invoice_id);
