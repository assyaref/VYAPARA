import { afterEach, describe, expect, it } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import Database from 'better-sqlite3';
import { hasPendingMigrationsOnExistingData, openAppDatabase } from './db/open';
import {
  findLatestGoodSnapshot,
  isIntact,
  replaceDatabaseWithSnapshot,
  runDailyBackup,
  snapshotDatabase,
} from './db/safety';

const dirs: string[] = [];
function tempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vyapara-safety-'));
  dirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of dirs.splice(0)) {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* best effort */ }
  }
});

function productCount(file: string): number {
  const probe = new Database(file, { readonly: true });
  try {
    return (probe.prepare('SELECT COUNT(*) AS c FROM products').get() as { c: number }).c;
  } finally {
    probe.close();
  }
}

describe('database safety net', () => {
  it('writes a consistent snapshot of an open WAL database, including uncheckpointed data', () => {
    const dir = tempDir();
    const db = openAppDatabase(path.join(dir, 'vyapara.db'));
    const before = productCount(db.path);
    db.sqlite.prepare(
      `INSERT INTO products (id, name, sku, price, cost, stock) VALUES ('p-snap', 'Snap', 'SNAP-1', 1000, 500, 3)`,
    ).run();
    const snap = snapshotDatabase(db.sqlite, path.join(dir, 'snap.db'));
    db.close();
    expect(productCount(snap)).toBe(before + 1);
    expect(fs.existsSync(`${snap}.tmp`)).toBe(false);
  });

  it('takes at most one daily backup per day and keeps only the newest 7', () => {
    const dir = tempDir();
    const backups = path.join(dir, 'auto-backups');
    const db = openAppDatabase(path.join(dir, 'vyapara.db'));
    for (let day = 1; day <= 10; day += 1) {
      expect(runDailyBackup(db.sqlite, backups, new Date(2026, 0, day, 12))).not.toBeNull();
      const file = path.join(backups, `vyapara-auto-2026-01-${String(day).padStart(2, '0')}.db`);
      const t = new Date(2026, 0, day, 12);
      fs.utimesSync(file, t, t);
    }
    expect(runDailyBackup(db.sqlite, backups, new Date(2026, 0, 10, 18))).toBeNull();
    db.close();
    const files = fs.readdirSync(backups).sort();
    expect(files).toHaveLength(7);
    expect(files[0]).toBe('vyapara-auto-2026-01-04.db');
  });

  it('snapshots an existing database before applying pending migrations', () => {
    const dir = tempDir();
    const dbPath = path.join(dir, 'vyapara.db');
    const backups = path.join(dir, 'auto-backups');
    openAppDatabase(dbPath).close();

    // simulate an older install: forget the newest migration
    const raw = new Database(dbPath);
    raw.prepare(`DELETE FROM _migrations WHERE name = '020-fixed-assets'`).run();
    expect(hasPendingMigrationsOnExistingData(raw)).toBe(true);
    raw.close();

    const db = openAppDatabase(dbPath, undefined, { backupDir: backups });
    expect(hasPendingMigrationsOnExistingData(db.sqlite)).toBe(false);
    db.close();
    const snaps = fs.readdirSync(backups).filter((f) => f.startsWith('vyapara-premigrate-'));
    expect(snaps).toHaveLength(1);

    // up-to-date database: no further snapshot
    openAppDatabase(dbPath, undefined, { backupDir: backups }).close();
    expect(fs.readdirSync(backups).filter((f) => f.startsWith('vyapara-premigrate-'))).toHaveLength(1);
  });

  it('does not snapshot a brand-new database', () => {
    const dir = tempDir();
    const backups = path.join(dir, 'auto-backups');
    openAppDatabase(path.join(dir, 'vyapara.db'), undefined, { backupDir: backups }).close();
    expect(fs.existsSync(backups)).toBe(false);
  });

  it('recovers a corrupted database from the newest good snapshot and keeps the damaged file', () => {
    const dir = tempDir();
    const dbPath = path.join(dir, 'vyapara.db');
    const backups = path.join(dir, 'auto-backups');
    const db = openAppDatabase(dbPath);
    expect(isIntact(db.sqlite)).toBe(true);
    runDailyBackup(db.sqlite, backups);
    db.close();

    // a damaged snapshot newer than the good one must be skipped
    const bad = path.join(backups, 'vyapara-auto-2099-12-31.db');
    fs.writeFileSync(bad, 'not a database');
    const later = new Date(Date.now() + 60_000);
    fs.utimesSync(bad, later, later);

    fs.writeFileSync(dbPath, Buffer.alloc(8192, 0x41)); // garbage over the live file
    expect(() => openAppDatabase(dbPath)).toThrow();

    const snapshot = findLatestGoodSnapshot(backups);
    expect(snapshot).not.toBeNull();
    expect(snapshot).not.toBe(bad);
    const quarantined = replaceDatabaseWithSnapshot(dbPath, snapshot!);
    expect(fs.existsSync(quarantined)).toBe(true);

    const reopened = openAppDatabase(dbPath);
    expect(isIntact(reopened.sqlite)).toBe(true);
    reopened.close();
  });

  it('refuses to restore from a damaged snapshot', () => {
    const dir = tempDir();
    const bad = path.join(dir, 'bad.db');
    fs.writeFileSync(bad, 'garbage');
    expect(() => replaceDatabaseWithSnapshot(path.join(dir, 'vyapara.db'), bad)).toThrow(/integritas/);
  });

  it('checkpoints the WAL on close so the database file is self-contained', () => {
    const dir = tempDir();
    const dbPath = path.join(dir, 'vyapara.db');
    const db = openAppDatabase(dbPath);
    db.sqlite.prepare(
      `INSERT INTO products (id, name, sku, price, cost, stock) VALUES ('p-wal', 'Wal', 'WAL-1', 1000, 500, 1)`,
    ).run();
    db.close();
    const wal = `${dbPath}-wal`;
    expect(!fs.existsSync(wal) || fs.statSync(wal).size === 0).toBe(true);
  });
});
