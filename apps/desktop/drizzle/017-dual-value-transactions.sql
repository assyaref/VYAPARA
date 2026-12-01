ALTER TABLE transactions ADD COLUMN pos_amount INTEGER NOT NULL DEFAULT 0;
ALTER TABLE transactions ADD COLUMN invoice_amount INTEGER NOT NULL DEFAULT 0;
ALTER TABLE transactions ADD COLUMN reseller_commission INTEGER NOT NULL DEFAULT 0;
ALTER TABLE transactions ADD COLUMN net_amount INTEGER NOT NULL DEFAULT 0;

UPDATE transactions
SET pos_amount = COALESCE(total_amount, 0),
    invoice_amount = COALESCE(total_amount, 0),
    reseller_commission = 0,
    net_amount = COALESCE(total_amount, 0)
WHERE pos_amount = 0 AND invoice_amount = 0;

CREATE TABLE IF NOT EXISTS sales_invoices (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  invoice_number TEXT UNIQUE NOT NULL,
  transaction_id TEXT UNIQUE NOT NULL,
  customer_id TEXT,
  invoice_amount INTEGER NOT NULL,
  reseller_commission INTEGER NOT NULL DEFAULT 0,
  net_amount INTEGER NOT NULL,
  reseller_name TEXT,
  status TEXT NOT NULL DEFAULT 'issued',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  created_by TEXT,
  updated_by TEXT,
  FOREIGN KEY (transaction_id) REFERENCES transactions(id) ON DELETE CASCADE,
  FOREIGN KEY (customer_id) REFERENCES customers(id),
  FOREIGN KEY (created_by) REFERENCES users(id),
  FOREIGN KEY (updated_by) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS reseller_commissions (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  invoice_id TEXT UNIQUE NOT NULL,
  transaction_id TEXT NOT NULL,
  reseller_name TEXT,
  commission_amount INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'unpaid',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  paid_at INTEGER,
  created_by TEXT,
  FOREIGN KEY (invoice_id) REFERENCES sales_invoices(id) ON DELETE CASCADE,
  FOREIGN KEY (transaction_id) REFERENCES transactions(id) ON DELETE CASCADE,
  FOREIGN KEY (created_by) REFERENCES users(id)
);

CREATE INDEX IF NOT EXISTS idx_sales_invoices_transaction ON sales_invoices(transaction_id);
CREATE INDEX IF NOT EXISTS idx_sales_invoices_customer ON sales_invoices(customer_id);
CREATE INDEX IF NOT EXISTS idx_reseller_commissions_status ON reseller_commissions(status);
