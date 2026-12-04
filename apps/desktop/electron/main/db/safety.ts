import Database from 'better-sqlite3';
import * as fs from 'node:fs';
import * as path from 'node:path';

/**
 * Database safety net: automatic snapshots (daily + before schema migrations),
 * startup integrity check, and recovery from the newest good snapshot.
 *
 * Snapshots use `VACUUM INTO`, which produces a consistent, self-contained copy
 * (WAL content included) while the database stays open.
 */

const DAILY_PREFIX = 'vyapara-auto-';
const PREMIGRATE_PREFIX = 'vyapara-premigrate-';
const KEEP_DAILY = 7;
const KEEP_PREMIGRATE = 3;

function sqlString(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

function localDate(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function stamp(now = new Date()): string {
  return now.toISOString().replace(/[:.]/g, '-');
}

/** Write a consistent copy of the open database to `destination` (atomic via temp + rename). */
export function snapshotDatabase(sqlite: Database.Database, destination: string): string {
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  const temp = `${destination}.tmp`;
  fs.rmSync(temp, { force: true });
  sqlite.exec(`VACUUM INTO ${sqlString(temp)}`);
  fs.renameSync(temp, destination);
  return destination;
}

function listSnapshots(directory: string, prefix: string): string[] {
  try {
    return fs.readdirSync(directory)
      .filter((name) => name.startsWith(prefix) && name.endsWith('.db'))
      .map((name) => path.join(directory, name))
      .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
  } catch {
    return [];
  }
}

function prune(directory: string, prefix: string, keep: number): void {
  for (const file of listSnapshots(directory, prefix).slice(keep)) {
    try { fs.rmSync(file, { force: true }); } catch { /* best effort */ }
  }
}

/** One snapshot per calendar day, keeping the newest 7. Returns the path written, or null if today's exists. */
export function runDailyBackup(sqlite: Database.Database, directory: string, now = new Date()): string | null {
  const target = path.join(directory, `${DAILY_PREFIX}${localDate(now)}.db`);
  if (fs.existsSync(target)) return null;
  snapshotDatabase(sqlite, target);
  prune(directory, DAILY_PREFIX, KEEP_DAILY);
  return target;
}

/** Snapshot taken right before pending schema migrations run on an existing database. */
export function snapshotBeforeMigration(sqlite: Database.Database, directory: string): string {
  const target = path.join(directory, `${PREMIGRATE_PREFIX}${stamp()}.db`);
  snapshotDatabase(sqlite, target);
  prune(directory, PREMIGRATE_PREFIX, KEEP_PREMIGRATE);
  return target;
}

export function isIntact(sqlite: Database.Database): boolean {
  try {
    return sqlite.pragma('quick_check', { simple: true }) === 'ok';
  } catch {
    return false;
  }
}

function fileIsIntact(filePath: string): boolean {
  let probe: Database.Database | null = null;
  try {
    probe = new Database(filePath, { readonly: true, fileMustExist: true });
    return probe.pragma('integrity_check', { simple: true }) === 'ok';
  } catch {
    return false;
  } finally {
    try { probe?.close(); } catch { /* ignore */ }
  }
}

/** Newest snapshot (daily or pre-migration) that passes a full integrity check. */
export function findLatestGoodSnapshot(directory: string): string | null {
  const all = [...listSnapshots(directory, DAILY_PREFIX), ...listSnapshots(directory, PREMIGRATE_PREFIX)]
    .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
  return all.find(fileIsIntact) ?? null;
}

/**
 * Replace a damaged database file with `snapshot`. The damaged file (and its
 * WAL/SHM sidecars) is kept beside it as `*.corrupt-<timestamp>` — never deleted.
 * The database must be closed before calling this.
 */
export function replaceDatabaseWithSnapshot(dbPath: string, snapshot: string): string {
  if (!fileIsIntact(snapshot)) {
    throw new Error('Berkas cadangan tidak lolos pemeriksaan integritas');
  }
  const quarantined = `${dbPath}.corrupt-${stamp()}`;
  for (const suffix of ['', '-wal', '-shm']) {
    const file = `${dbPath}${suffix}`;
    if (fs.existsSync(file)) fs.renameSync(file, `${quarantined}${suffix}`);
  }
  fs.copyFileSync(snapshot, dbPath);
  return quarantined;
}
