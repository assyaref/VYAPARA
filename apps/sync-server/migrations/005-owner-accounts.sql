-- Phase 14: Owner Dashboard accounts and sessions.
-- An owner account is bound to exactly one organization; every owner query is
-- scoped by the organization_id stored on the session, never by client input.

CREATE TABLE IF NOT EXISTS owner_accounts (
  owner_id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  display_name TEXT,
  password_hash TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('active','disabled')) DEFAULT 'active',
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  locked_until TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  last_login_at TEXT,
  FOREIGN KEY(organization_id) REFERENCES sync_organizations(organization_id)
);
CREATE INDEX IF NOT EXISTS idx_owner_accounts_org ON owner_accounts(organization_id);

CREATE TABLE IF NOT EXISTS owner_sessions (
  token_hash TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  organization_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  FOREIGN KEY(owner_id) REFERENCES owner_accounts(owner_id)
);
CREATE INDEX IF NOT EXISTS idx_owner_sessions_owner ON owner_sessions(owner_id);

CREATE INDEX IF NOT EXISTS idx_sync_events_org_created ON sync_events(organization_id, created_at);
