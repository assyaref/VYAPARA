-- 018: Reseller Settlement & Commission Management.
-- Backward compatible: only adds tables/columns, backfills from existing Dual Value data,
-- and maps the legacy reseller_commissions.status values (unpaid/closed) to the new vocabulary.
-- NOTE: statements are split on semicolons by applySql, so no semicolons inside literals.

CREATE TABLE IF NOT EXISTS resellers (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  normalized_name TEXT UNIQUE NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_resellers_name ON resellers(name);

ALTER TABLE reseller_commissions ADD COLUMN reseller_id TEXT REFERENCES resellers(id);
ALTER TABLE reseller_commissions ADD COLUMN cancelled_at INTEGER;
ALTER TABLE reseller_commissions ADD COLUMN cancelled_by TEXT REFERENCES users(id);
ALTER TABLE reseller_commissions ADD COLUMN cancel_reason TEXT;

INSERT INTO resellers (id, code, name, normalized_name, status, created_at, updated_at)
SELECT lower(hex(randomblob(16))),
       'RSL-' || printf('%04d', ROW_NUMBER() OVER (ORDER BY first_at, nname)),
       display_name,
       nname,
       'active',
       first_at,
       first_at
FROM (
  SELECT lower(trim(COALESCE(NULLIF(trim(reseller_name), ''), 'Reseller Umum'))) AS nname,
         MIN(trim(COALESCE(NULLIF(trim(reseller_name), ''), 'Reseller Umum'))) AS display_name,
         MIN(created_at) AS first_at
  FROM reseller_commissions
  WHERE commission_amount > 0
  GROUP BY nname
)
WHERE nname NOT IN (SELECT normalized_name FROM resellers);

UPDATE reseller_commissions
SET reseller_id = (
  SELECT r.id FROM resellers r
  WHERE r.normalized_name = lower(trim(COALESCE(NULLIF(trim(reseller_commissions.reseller_name), ''), 'Reseller Umum')))
)
WHERE commission_amount > 0 AND reseller_id IS NULL;

UPDATE reseller_commissions
SET status = CASE WHEN commission_amount > 0 THEN 'PENDING' ELSE 'NONE' END
WHERE status IN ('unpaid', 'closed');

CREATE INDEX IF NOT EXISTS idx_reseller_commissions_reseller ON reseller_commissions(reseller_id, status);
CREATE INDEX IF NOT EXISTS idx_reseller_commissions_transaction ON reseller_commissions(transaction_id);
CREATE INDEX IF NOT EXISTS idx_sales_invoices_created_at ON sales_invoices(created_at);
CREATE INDEX IF NOT EXISTS idx_transactions_created_at ON transactions(created_at);

-- Minimal general ledger (no chart of accounts existed before this migration).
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
  ('1-1100', 'Kas', 'ASSET', 'DEBIT', 1, CAST(strftime('%s', 'now') AS INTEGER) * 1000),
  ('1-1200', 'Bank', 'ASSET', 'DEBIT', 1, CAST(strftime('%s', 'now') AS INTEGER) * 1000),
  ('2-1400', 'Utang Komisi Reseller', 'LIABILITY', 'CREDIT', 1, CAST(strftime('%s', 'now') AS INTEGER) * 1000),
  ('6-1400', 'Beban Komisi Reseller', 'EXPENSE', 'DEBIT', 1, CAST(strftime('%s', 'now') AS INTEGER) * 1000);

CREATE TABLE IF NOT EXISTS journal_entries (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  entry_number TEXT UNIQUE NOT NULL,
  entry_date INTEGER NOT NULL,
  description TEXT NOT NULL,
  source_type TEXT NOT NULL,
  source_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'POSTED' CHECK (status IN ('POSTED', 'REVERSED')),
  reversal_of_id TEXT UNIQUE REFERENCES journal_entries(id),
  total_debit INTEGER NOT NULL,
  total_credit INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  created_by TEXT REFERENCES users(id),
  CHECK (total_debit = total_credit AND total_debit > 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_journal_entries_live_source
  ON journal_entries(source_type, source_id)
  WHERE status = 'POSTED' AND reversal_of_id IS NULL;
CREATE INDEX IF NOT EXISTS idx_journal_entries_source ON journal_entries(source_type, source_id);
CREATE INDEX IF NOT EXISTS idx_journal_entries_date ON journal_entries(entry_date);

CREATE TABLE IF NOT EXISTS journal_lines (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  entry_id TEXT NOT NULL REFERENCES journal_entries(id) ON DELETE CASCADE,
  line_no INTEGER NOT NULL,
  account_code TEXT NOT NULL REFERENCES chart_of_accounts(code),
  debit INTEGER NOT NULL DEFAULT 0 CHECK (debit >= 0),
  credit INTEGER NOT NULL DEFAULT 0 CHECK (credit >= 0),
  memo TEXT,
  CHECK ((debit = 0) <> (credit = 0)),
  UNIQUE (entry_id, line_no)
);

CREATE INDEX IF NOT EXISTS idx_journal_lines_account ON journal_lines(account_code);

-- Recognition journals for commissions that already exist (Dr Beban Komisi / Cr Utang Komisi).
INSERT INTO journal_entries (id, entry_number, entry_date, description, source_type, source_id, status, total_debit, total_credit, created_at, created_by)
SELECT 'je-rec-' || rc.id,
       'JE-MIG-' || upper(rc.id),
       rc.created_at,
       'Pengakuan komisi reseller ' || COALESCE(si.invoice_number, rc.transaction_id),
       'COMMISSION_RECOGNITION',
       rc.id,
       'POSTED',
       rc.commission_amount,
       rc.commission_amount,
       rc.created_at,
       NULL
FROM reseller_commissions rc
LEFT JOIN sales_invoices si ON si.id = rc.invoice_id
WHERE rc.commission_amount > 0;

INSERT INTO journal_lines (id, entry_id, line_no, account_code, debit, credit, memo)
SELECT 'jl-rec-' || rc.id || '-1', 'je-rec-' || rc.id, 1, '6-1400', rc.commission_amount, 0, 'Beban komisi reseller'
FROM reseller_commissions rc
WHERE rc.commission_amount > 0;

INSERT INTO journal_lines (id, entry_id, line_no, account_code, debit, credit, memo)
SELECT 'jl-rec-' || rc.id || '-2', 'je-rec-' || rc.id, 2, '2-1400', 0, rc.commission_amount, 'Utang komisi reseller'
FROM reseller_commissions rc
WHERE rc.commission_amount > 0;

CREATE TABLE IF NOT EXISTS commission_settlements (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  settlement_number TEXT UNIQUE NOT NULL,
  reseller_id TEXT NOT NULL REFERENCES resellers(id),
  settlement_date INTEGER NOT NULL,
  payment_method TEXT NOT NULL,
  payment_reference TEXT NOT NULL CHECK (length(trim(payment_reference)) > 0),
  total_amount INTEGER NOT NULL CHECK (total_amount > 0),
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'CANCELLED')),
  idempotency_key TEXT UNIQUE,
  journal_entry_id TEXT REFERENCES journal_entries(id),
  reversal_journal_entry_id TEXT REFERENCES journal_entries(id),
  created_at INTEGER NOT NULL,
  created_by TEXT REFERENCES users(id),
  cancelled_at INTEGER,
  cancelled_by TEXT REFERENCES users(id),
  cancel_reason TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_commission_settlements_active_reference
  ON commission_settlements(lower(trim(payment_reference)))
  WHERE status = 'ACTIVE';
CREATE INDEX IF NOT EXISTS idx_commission_settlements_reseller ON commission_settlements(reseller_id, settlement_date);
CREATE INDEX IF NOT EXISTS idx_commission_settlements_date ON commission_settlements(settlement_date);

CREATE TABLE IF NOT EXISTS commission_settlement_items (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  settlement_id TEXT NOT NULL REFERENCES commission_settlements(id),
  commission_id TEXT NOT NULL REFERENCES reseller_commissions(id),
  amount INTEGER NOT NULL CHECK (amount > 0),
  created_at INTEGER NOT NULL,
  UNIQUE (settlement_id, commission_id)
);

CREATE INDEX IF NOT EXISTS idx_commission_settlement_items_commission ON commission_settlement_items(commission_id);
