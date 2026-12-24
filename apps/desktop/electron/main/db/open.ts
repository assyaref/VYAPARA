import Database from 'better-sqlite3';
import { drizzle, type BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as schema from '../../../drizzle/schema';
import initialSql from '../../../drizzle/001-initial.sql?raw';
import authPosSql from '../../../drizzle/002-auth-pos.sql?raw';
import inventorySql from '../../../drizzle/003-inventory-management.sql?raw';
import supplierSql from '../../../drizzle/004-supplier-management.sql?raw';
import phase3Sql from '../../../drizzle/005-phase3-modules.sql?raw';
import phase3CompletionSql from '../../../drizzle/006-phase3-completion.sql?raw';
import backfillHistoricalCogsSql from '../../../drizzle/007b-backfill-historical-cogs.sql?raw';
import salesReturnsSql from '../../../drizzle/008-sales-returns.sql?raw';
import contactPersonFixSql from '../../../drizzle/009-add-contact-person.sql?raw';
import syncOutboxSql from '../../../drizzle/010-sync-outbox.sql?raw';
import customerPaymentIdempotencySql from '../../../drizzle/011-customer-payment-idempotency.sql?raw';
import syncEngineSql from '../../../drizzle/012-sync-engine.sql?raw';
import conflictResolutionSql from '../../../drizzle/013-conflict-resolution-engine.sql?raw';
import auditLogSql from '../../../drizzle/014-audit-log.sql?raw';
import wholesalePricingSql from '../../../drizzle/015-wholesale-pricing.sql?raw';
import loyaltyPointsSql from '../../../drizzle/016-loyalty-points.sql?raw';
import dualValueTransactionsSql from '../../../drizzle/017-dual-value-transactions.sql?raw';
import resellerSettlementSql from '../../../drizzle/018-reseller-settlement.sql?raw';
import customerPaymentsSql from '../../../drizzle/019-customer-payments.sql?raw';
import fixedAssetsSql from '../../../drizzle/020-fixed-assets.sql?raw';
import printingProductsSql from '../../../drizzle/021-printing-products.sql?raw';
import productionRawMaterialsSql from '../../../drizzle/022-production-raw-materials.sql?raw';
import productionTransactionsSql from '../../../drizzle/023-production-transactions.sql?raw';
import stockValuationMwaSql from '../../../drizzle/024-stock-valuation-mwa.sql?raw';
import { ROLE_PERMISSIONS } from 'vyapara-shared';
import { remediateKnownPassword } from '../services/passwords';
import { snapshotBeforeMigration } from './safety';

export type AppOrm = BetterSQLite3Database<typeof schema>;

const MIGRATIONS: { name: string; sql: string }[] = [
  { name: '001-initial-schema', sql: initialSql },
  { name: '002-auth-pos', sql: authPosSql },
  { name: '003-inventory-management', sql: inventorySql },
  { name: '004-supplier-management', sql: supplierSql },
  { name: '005-phase3-modules', sql: phase3Sql },
  { name: '006-phase3-completion', sql: phase3CompletionSql },
  { name: '007-historical-cogs', sql: `ALTER TABLE transaction_items ADD COLUMN cost REAL NOT NULL DEFAULT 0;` },
  { name: '007b-backfill-historical-cogs', sql: backfillHistoricalCogsSql },
  { name: '008-sales-returns', sql: salesReturnsSql },
  { name: '009-contact-person', sql: contactPersonFixSql },
  { name: '010-sync-outbox', sql: syncOutboxSql },
  { name: '011-customer-payment-idempotency', sql: customerPaymentIdempotencySql },
  { name: '012-sync-engine', sql: syncEngineSql },
  { name: '013-conflict-resolution-engine', sql: conflictResolutionSql },
  { name: '014-audit-log', sql: auditLogSql },
  { name: '015-wholesale-pricing', sql: wholesalePricingSql },
  { name: '016-loyalty-points', sql: loyaltyPointsSql },
  { name: '017-dual-value-transactions', sql: dualValueTransactionsSql },
  { name: '018-reseller-settlement', sql: resellerSettlementSql },
  { name: '019-customer-payments', sql: customerPaymentsSql },
  { name: '020-fixed-assets', sql: fixedAssetsSql },
  { name: '021-printing-products', sql: printingProductsSql },
  { name: '022-production-raw-materials', sql: productionRawMaterialsSql },
  { name: '023-production-transactions', sql: productionTransactionsSql },
  { name: '024-stock-valuation-mwa', sql: stockValuationMwaSql },
];

export function splitSql(source: string): string[] {
  return source
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n')
    .split(';')
    .map((statement) => statement.trim())
    .filter((statement) => statement.length > 0);
}

function applySql(sqlite: Database.Database, source: string): void {
  for (const statement of splitSql(source)) {
    try {
      sqlite.exec(statement);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (message.includes('duplicate column name')) {
        continue;
      }
      throw error;
    }
  }
}

function countOf(sqlite: Database.Database, table: string): number {
  const row = sqlite.prepare(`SELECT COUNT(*) AS c FROM ${table}`).get() as { c: number };
  return row.c;
}

function seedCatalog(sqlite: Database.Database): void {
  if (countOf(sqlite, 'roles') === 0) {
    const insertRole = sqlite.prepare('INSERT INTO roles (id, name, description) VALUES (?, ?, ?)');
    insertRole.run('role-admin', 'admin', 'Administrator dengan akses penuh');
    insertRole.run('role-cashier', 'cashier', 'Kasir dengan akses POS');
    insertRole.run('role-viewer', 'viewer', 'Hanya baca');
  }

  if (countOf(sqlite, 'units') === 0) {
    const insertUnit = sqlite.prepare('INSERT INTO units (id, name, symbol) VALUES (?, ?, ?)');
    insertUnit.run('unit-pcs', 'Pcs', 'Pcs');
    insertUnit.run('unit-ream', 'Rim', 'Rim');
    insertUnit.run('unit-pack', 'Pack', 'Pack');
  }

  const insertCategory = sqlite.prepare('INSERT OR IGNORE INTO categories (id, name, description) VALUES (?, ?, ?)');
  insertCategory.run('cat-atk', 'ATK', 'Alat Tulis Kantor');
  insertCategory.run('cat-paper', 'Kertas', 'Kertas dan alat tulis');

  const insertPermission = sqlite.prepare(
    'INSERT OR IGNORE INTO permissions (id, name, description) VALUES (?, ?, ?)',
  );
  for (const name of ROLE_PERMISSIONS.admin) {
    insertPermission.run(`perm-${name.replace(':', '-')}`, name, name);
  }

  const findRole = sqlite.prepare('SELECT id FROM roles WHERE name = ?');
  const findPermission = sqlite.prepare('SELECT id FROM permissions WHERE name = ?');
  const findGrant = sqlite.prepare(
    'SELECT id FROM role_permissions WHERE role_id = ? AND permission_id = ?',
  );
  const insertGrant = sqlite.prepare(
    'INSERT INTO role_permissions (id, role_id, permission_id) VALUES (?, ?, ?)',
  );

  for (const [roleName, permissionNames] of Object.entries(ROLE_PERMISSIONS)) {
    const role = findRole.get(roleName) as { id: string } | undefined;
    if (!role) {
      continue;
    }
    for (const permissionName of permissionNames) {
      const permission = findPermission.get(permissionName) as { id: string } | undefined;
      if (!permission || findGrant.get(role.id, permission.id)) {
        continue;
      }
      insertGrant.run(crypto.randomUUID(), role.id, permission.id);
    }
  }
}

function tableColumns(sqlite: Database.Database, table: string): Set<string> {
  const exists = sqlite
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?")
    .get(table) as { name: string } | undefined;
  if (!exists) {
    return new Set();
  }
  const rows = sqlite.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  return new Set(rows.map((row) => row.name));
}

function renameColumnIfNeeded(
  sqlite: Database.Database,
  table: string,
  from: string,
  to: string,
): void {
  const columns = tableColumns(sqlite, table);
  if (columns.has(from) && !columns.has(to)) {
    sqlite.exec(`ALTER TABLE ${table} RENAME COLUMN ${from} TO ${to}`);
  }
}

function normalizeLegacySchema(sqlite: Database.Database): void {
  renameColumnIfNeeded(sqlite, 'suppliers', 'contactPerson', 'contact_person');
  renameColumnIfNeeded(sqlite, 'suppliers', 'postalCode', 'postal_code');
  renameColumnIfNeeded(sqlite, 'suppliers', 'taxId', 'tax_id');
  renameColumnIfNeeded(sqlite, 'suppliers', 'paymentTerms', 'payment_terms');
  renameColumnIfNeeded(sqlite, 'suppliers', 'creditLimit', 'credit_limit');
}

/** True when an already-populated database still has schema migrations to apply. */
export function hasPendingMigrationsOnExistingData(sqlite: Database.Database): boolean {
  const tables = sqlite.prepare(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'",
  ).all() as { name: string }[];
  if (tables.length === 0) return false; // brand-new database
  if (!tables.some((t) => t.name === '_migrations')) return true; // legacy database without tracking
  const seen = new Set(
    (sqlite.prepare('SELECT name FROM _migrations').all() as { name: string }[]).map((row) => row.name),
  );
  return MIGRATIONS.some((migration) => !seen.has(migration.name));
}

export function applyMigrations(sqlite: Database.Database): void {
  sqlite.exec(`CREATE TABLE IF NOT EXISTS _migrations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    applied_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);
  const applied = sqlite.prepare('SELECT name FROM _migrations');
  const record = sqlite.prepare('INSERT INTO _migrations (name) VALUES (?)');
  const seen = new Set((applied.all() as { name: string }[]).map((row) => row.name));
  for (const migration of MIGRATIONS) {
    if (seen.has(migration.name)) {
      continue;
    }
    const run = sqlite.transaction(() => {
      applySql(sqlite, migration.sql);
      record.run(migration.name);
    });
    run();
  }
  normalizeLegacySchema(sqlite);
  seedCatalog(sqlite);
}

function connect(dbPath: string): Database.Database {
  const directory = path.dirname(dbPath);
  if (!fs.existsSync(directory)) {
    fs.mkdirSync(directory, { recursive: true });
  }
  const sqlite = new Database(dbPath);
  try {
    sqlite.pragma('journal_mode = WAL');
    sqlite.pragma('foreign_keys = ON');
    sqlite.pragma('busy_timeout = 5000');
  } catch (error) {
    // an unreadable file must not stay locked (Windows), or recovery cannot replace it
    try { sqlite.close(); } catch { /* ignore */ }
    throw error;
  }
  return sqlite;
}

export type AppDatabaseOptions = {
  /** When set, an existing database is snapshotted here before pending migrations run. */
  backupDir?: string;
};

function migrate(sqlite: Database.Database, options: AppDatabaseOptions): void {
  if (options.backupDir && hasPendingMigrationsOnExistingData(sqlite)) {
    // A failed snapshot must block the migration: upgrading without a way back is the riskier path.
    const snapshot = snapshotBeforeMigration(sqlite, options.backupDir);
    console.info('Pre-migration snapshot written', snapshot);
  }
  applyMigrations(sqlite);
}

export class AppDatabase {
  sqlite: Database.Database;
  orm: AppOrm;

  constructor(
    public readonly path: string,
    public readonly deviceIdentityPath?: string,
    private readonly options: AppDatabaseOptions = {},
  ) {
    this.sqlite = connect(path);
    try {
      migrate(this.sqlite, this.options);
      remediateKnownPassword(this.sqlite);
    } catch (error) {
      try { this.sqlite.close(); } catch { /* ignore */ }
      throw error;
    }
    this.orm = drizzle(this.sqlite, { schema });
  }

  reopen(): void {
    if (this.sqlite.open) {
      this.sqlite.close();
    }
    this.sqlite = connect(this.path);
    migrate(this.sqlite, this.options);
    remediateKnownPassword(this.sqlite);
    this.orm = drizzle(this.sqlite, { schema });
  }

  close(): void {
    if (this.sqlite.open) {
      try {
        // fold the WAL back into the main file so the .db is self-contained after exit
        this.sqlite.pragma('wal_checkpoint(TRUNCATE)');
      } catch { /* best effort */ }
      this.sqlite.close();
    }
  }
}

export function openAppDatabase(dbPath: string, deviceIdentityPath?: string, options: AppDatabaseOptions = {}): AppDatabase {
  return new AppDatabase(dbPath, deviceIdentityPath, options);
}