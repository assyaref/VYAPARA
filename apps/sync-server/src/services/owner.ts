import { randomUUID, scryptSync, timingSafeEqual, randomBytes } from 'node:crypto';
import type { SyncServerDb } from '../db/open.js';
import { HttpError } from '../middleware/http.js';
import { nowIso, randomToken, sha256Hex } from './crypto.js';

// ---------------------------------------------------------------------------
// Passwords (scrypt, no extra dependency)
// ---------------------------------------------------------------------------

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEY_LEN = 32;

export function hashOwnerPassword(password: string): string {
  const salt = randomBytes(16);
  const key = scryptSync(password, salt, KEY_LEN, { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P });
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString('base64url')}$${key.toString('base64url')}`;
}

export function verifyOwnerPassword(password: string, stored: string): boolean {
  const parts = stored.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const [, n, r, p, saltB64, keyB64] = parts as [string, string, string, string, string, string];
  const expected = Buffer.from(keyB64, 'base64url');
  const actual = scryptSync(password, Buffer.from(saltB64, 'base64url'), expected.length, {
    N: Number(n),
    r: Number(r),
    p: Number(p),
  });
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

// A fixed hash used to spend equal time when the username does not exist.
const DUMMY_HASH = hashOwnerPassword(randomToken(16));

// ---------------------------------------------------------------------------
// Accounts
// ---------------------------------------------------------------------------

export const OWNER_LIMITS = {
  minPasswordLength: 10,
  maxFailedAttempts: 5,
  lockMinutes: 15,
  sessionHours: 12,
  maxRangeDays: 366,
} as const;

export type OwnerAccount = {
  ownerId: string;
  organizationId: string;
  username: string;
  displayName: string | null;
  status: 'active' | 'disabled';
  createdAt: string;
  lastLoginAt: string | null;
};

type OwnerRow = {
  owner_id: string;
  organization_id: string;
  username: string;
  display_name: string | null;
  password_hash: string;
  status: 'active' | 'disabled';
  failed_attempts: number;
  locked_until: string | null;
  created_at: string;
  last_login_at: string | null;
};

function toAccount(row: OwnerRow): OwnerAccount {
  return {
    ownerId: row.owner_id,
    organizationId: row.organization_id,
    username: row.username,
    displayName: row.display_name,
    status: row.status,
    createdAt: row.created_at,
    lastLoginAt: row.last_login_at,
  };
}

const USERNAME_RE = /^[a-zA-Z0-9._@-]{3,64}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function createOwnerAccount(
  db: SyncServerDb,
  input: { organizationId: unknown; username: unknown; password: unknown; displayName?: unknown },
): OwnerAccount {
  const organizationId = typeof input.organizationId === 'string' ? input.organizationId.trim() : '';
  const username = typeof input.username === 'string' ? input.username.trim() : '';
  const password = typeof input.password === 'string' ? input.password : '';
  const displayName = typeof input.displayName === 'string' && input.displayName.trim() ? input.displayName.trim().slice(0, 120) : null;

  if (!UUID_RE.test(organizationId)) throw new HttpError(400, 'VALIDATION', 'organizationId tidak valid');
  if (!USERNAME_RE.test(username)) {
    throw new HttpError(400, 'VALIDATION', 'Username 3-64 karakter (huruf, angka, . _ @ -)');
  }
  if (password.length < OWNER_LIMITS.minPasswordLength || password.length > 200) {
    throw new HttpError(400, 'VALIDATION', `Password minimal ${OWNER_LIMITS.minPasswordLength} karakter`);
  }
  const org = db.sqlite.prepare('SELECT organization_id FROM sync_organizations WHERE organization_id = ?').get(organizationId);
  if (!org) throw new HttpError(404, 'ORGANIZATION_NOT_FOUND', 'Organisasi tidak ditemukan');
  const existing = db.sqlite.prepare('SELECT owner_id FROM owner_accounts WHERE username = ?').get(username);
  if (existing) throw new HttpError(409, 'USERNAME_TAKEN', 'Username sudah dipakai');

  const ownerId = randomUUID();
  const now = nowIso();
  db.sqlite
    .prepare(
      `INSERT INTO owner_accounts (owner_id, organization_id, username, display_name, password_hash, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'active', ?, ?)`,
    )
    .run(ownerId, organizationId, username, displayName, hashOwnerPassword(password), now, now);
  return toAccount(db.sqlite.prepare('SELECT * FROM owner_accounts WHERE owner_id = ?').get(ownerId) as OwnerRow);
}

export function listOwnerAccounts(db: SyncServerDb): OwnerAccount[] {
  const rows = db.sqlite.prepare('SELECT * FROM owner_accounts ORDER BY created_at DESC').all() as OwnerRow[];
  return rows.map(toAccount);
}

export function setOwnerStatus(db: SyncServerDb, ownerId: unknown, status: unknown): OwnerAccount {
  if (typeof ownerId !== 'string' || !ownerId) throw new HttpError(400, 'VALIDATION', 'ownerId wajib diisi');
  if (status !== 'active' && status !== 'disabled') throw new HttpError(400, 'VALIDATION', 'status harus active atau disabled');
  const row = db.sqlite.prepare('SELECT * FROM owner_accounts WHERE owner_id = ?').get(ownerId) as OwnerRow | undefined;
  if (!row) throw new HttpError(404, 'NOT_FOUND', 'Akun owner tidak ditemukan');
  const tx = db.sqlite.transaction(() => {
    db.sqlite
      .prepare('UPDATE owner_accounts SET status = ?, failed_attempts = 0, locked_until = NULL, updated_at = ? WHERE owner_id = ?')
      .run(status, nowIso(), ownerId);
    if (status === 'disabled') db.sqlite.prepare('DELETE FROM owner_sessions WHERE owner_id = ?').run(ownerId);
  });
  tx();
  return toAccount(db.sqlite.prepare('SELECT * FROM owner_accounts WHERE owner_id = ?').get(ownerId) as OwnerRow);
}

// ---------------------------------------------------------------------------
// Sessions
// ---------------------------------------------------------------------------

export type OwnerSession = { owner: OwnerAccount; organizationName: string | null };

export function loginOwner(
  db: SyncServerDb,
  input: { username: unknown; password: unknown },
): { token: string; expiresAt: string; owner: OwnerAccount; organizationName: string | null } {
  const username = typeof input.username === 'string' ? input.username.trim() : '';
  const password = typeof input.password === 'string' ? input.password : '';
  if (!username || !password) throw new HttpError(400, 'VALIDATION', 'Username dan password wajib diisi');

  const row = db.sqlite.prepare('SELECT * FROM owner_accounts WHERE username = ?').get(username) as OwnerRow | undefined;
  const nowMs = Date.now();

  if (!row) {
    verifyOwnerPassword(password, DUMMY_HASH);
    throw new HttpError(401, 'INVALID_CREDENTIALS', 'Username atau password salah');
  }
  if (row.locked_until && Date.parse(row.locked_until) > nowMs) {
    throw new HttpError(429, 'ACCOUNT_LOCKED', 'Terlalu banyak percobaan gagal. Coba lagi beberapa menit lagi.');
  }
  const passwordOk = verifyOwnerPassword(password, row.password_hash);
  if (!passwordOk) {
    const failed = row.failed_attempts + 1;
    const lock = failed >= OWNER_LIMITS.maxFailedAttempts
      ? new Date(nowMs + OWNER_LIMITS.lockMinutes * 60_000).toISOString()
      : null;
    db.sqlite
      .prepare('UPDATE owner_accounts SET failed_attempts = ?, locked_until = ?, updated_at = ? WHERE owner_id = ?')
      .run(lock ? 0 : failed, lock, nowIso(), row.owner_id);
    throw new HttpError(401, 'INVALID_CREDENTIALS', 'Username atau password salah');
  }
  if (row.status !== 'active') throw new HttpError(403, 'ACCOUNT_DISABLED', 'Akun owner dinonaktifkan');

  const token = randomToken(32);
  const now = nowIso();
  const expiresAt = new Date(nowMs + OWNER_LIMITS.sessionHours * 3_600_000).toISOString();
  const tx = db.sqlite.transaction(() => {
    db.sqlite.prepare('DELETE FROM owner_sessions WHERE expires_at < ?').run(now);
    db.sqlite
      .prepare('INSERT INTO owner_sessions (token_hash, owner_id, organization_id, created_at, expires_at) VALUES (?, ?, ?, ?, ?)')
      .run(sha256Hex(token), row.owner_id, row.organization_id, now, expiresAt);
    db.sqlite
      .prepare('UPDATE owner_accounts SET failed_attempts = 0, locked_until = NULL, last_login_at = ?, updated_at = ? WHERE owner_id = ?')
      .run(now, now, row.owner_id);
  });
  tx();
  const fresh = db.sqlite.prepare('SELECT * FROM owner_accounts WHERE owner_id = ?').get(row.owner_id) as OwnerRow;
  return { token, expiresAt, owner: toAccount(fresh), organizationName: organizationName(db, row.organization_id) };
}

function organizationName(db: SyncServerDb, organizationId: string): string | null {
  const org = db.sqlite.prepare('SELECT name FROM sync_organizations WHERE organization_id = ?').get(organizationId) as
    | { name: string | null }
    | undefined;
  return org?.name ?? null;
}

export function authenticateOwner(db: SyncServerDb, authorization: string | undefined): OwnerSession {
  if (!authorization?.startsWith('Bearer ')) throw new HttpError(401, 'AUTH_REQUIRED', 'Silakan login');
  const token = authorization.slice('Bearer '.length).trim();
  if (!token) throw new HttpError(401, 'AUTH_REQUIRED', 'Silakan login');
  const row = db.sqlite
    .prepare(
      `SELECT a.*, s.expires_at AS session_expires_at, s.organization_id AS session_org
       FROM owner_sessions s JOIN owner_accounts a ON a.owner_id = s.owner_id
       WHERE s.token_hash = ?`,
    )
    .get(sha256Hex(token)) as (OwnerRow & { session_expires_at: string; session_org: string }) | undefined;
  if (!row || Date.parse(row.session_expires_at) <= Date.now()) {
    throw new HttpError(401, 'SESSION_EXPIRED', 'Sesi berakhir, silakan login lagi');
  }
  if (row.status !== 'active' || row.session_org !== row.organization_id) {
    throw new HttpError(403, 'ACCOUNT_DISABLED', 'Akun owner dinonaktifkan');
  }
  return { owner: toAccount(row), organizationName: organizationName(db, row.organization_id) };
}

export function logoutOwner(db: SyncServerDb, authorization: string | undefined): void {
  if (!authorization?.startsWith('Bearer ')) return;
  const token = authorization.slice('Bearer '.length).trim();
  if (token) db.sqlite.prepare('DELETE FROM owner_sessions WHERE token_hash = ?').run(sha256Hex(token));
}

// ---------------------------------------------------------------------------
// Owner summary (read model computed from synced events)
// ---------------------------------------------------------------------------

export type OwnerSummaryQuery = { from: string; to: string; tzOffsetMinutes: number };

export type OwnerSummary = {
  generatedAt: string;
  organizationName: string | null;
  range: { from: string; to: string; tzOffsetMinutes: number };
  totals: {
    grossSales: number;
    discounts: number;
    returns: number;
    netSales: number;
    grossProfit: number;
    transactions: number;
    averageTicket: number;
    itemsSold: number;
    returnCount: number;
    creditSales: number;
    receivablePayments: number;
  };
  previous: { netSales: number; grossProfit: number; transactions: number };
  daily: { date: string; netSales: number; grossProfit: number; transactions: number }[];
  payments: { method: string; amount: number; count: number }[];
  topProducts: { productId: string; name: string; quantity: number; revenue: number; profit: number }[];
  lowStock: { productId: string; name: string; stock: number; minimumStock: number; updatedAt: string }[];
  sync: {
    lastReceivedAt: string | null;
    conflicts: number;
    devices: {
      deviceId: string;
      deviceName: string | null;
      status: string;
      lastReceivedAt: string | null;
      lastEventAt: string | null;
      freshness: 'fresh' | 'stale' | 'offline' | 'never';
    }[];
  };
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function parseOwnerSummaryQuery(params: URLSearchParams): OwnerSummaryQuery {
  const from = params.get('from') ?? '';
  const to = params.get('to') ?? '';
  const tzRaw = params.get('tz') ?? '420';
  if (!DATE_RE.test(from) || !DATE_RE.test(to) || Number.isNaN(Date.parse(`${from}T00:00:00Z`)) || Number.isNaN(Date.parse(`${to}T00:00:00Z`))) {
    throw new HttpError(400, 'VALIDATION', 'Parameter from/to harus format YYYY-MM-DD');
  }
  const tzOffsetMinutes = Number(tzRaw);
  if (!Number.isInteger(tzOffsetMinutes) || tzOffsetMinutes < -720 || tzOffsetMinutes > 840) {
    throw new HttpError(400, 'VALIDATION', 'Parameter tz tidak valid');
  }
  const days = dayDiff(from, to) + 1;
  if (days < 1) throw new HttpError(400, 'VALIDATION', 'Tanggal akhir harus setelah tanggal awal');
  if (days > OWNER_LIMITS.maxRangeDays) throw new HttpError(400, 'VALIDATION', 'Rentang maksimal 366 hari');
  return { from, to, tzOffsetMinutes };
}

function dayDiff(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

/** UTC instant (ISO) at which local midnight of `date` begins. */
function localMidnightUtc(date: string, tzOffsetMinutes: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) - tzOffsetMinutes * 60_000).toISOString();
}

function localDate(iso: string, tzOffsetMinutes: number): string | null {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return null;
  return new Date(ms + tzOffsetMinutes * 60_000).toISOString().slice(0, 10);
}

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const str = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);

type EventRow = { event_type: string; aggregate_id: string; created_at: string; payload_json: string; server_seq: number };

function loadEvents(db: SyncServerDb, organizationId: string, types: string[], fromIso: string, toIso: string): EventRow[] {
  const placeholders = types.map(() => '?').join(',');
  return db.sqlite
    .prepare(
      `SELECT event_type, aggregate_id, created_at, payload_json, server_seq
       FROM sync_events
       WHERE organization_id = ? AND ingest_status != 'duplicate'
         AND event_type IN (${placeholders})
         AND created_at >= ? AND created_at < ?
       ORDER BY server_seq ASC`,
    )
    .all(organizationId, ...types, fromIso, toIso) as EventRow[];
}

function parsePayload(row: EventRow): Record<string, unknown> {
  try {
    const parsed = JSON.parse(row.payload_json) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

type SaleAgg = { netSales: number; grossProfit: number; transactions: number };

/**
 * Nilai Bersih of a sale (invoice − reseller commission), the same value the desktop
 * dashboard and sales reports use. Events from builds without `netAmount` (or with 0)
 * fall back to the POS total.
 */
function saleValue(p: Record<string, unknown>): number {
  const net = num(p.netAmount);
  return net > 0 ? net : num(p.totalAmount);
}

/**
 * Definitions (kept in line with the desktop dashboard/reports):
 * - grossSales   = Σ Nilai Bersih per sale (netAmount, fallback totalAmount)
 * - returns      = Σ sales_return item subtotal
 * - netSales     = grossSales − returns
 * - grossProfit  = Σ (item.subtotal − item.unitCost × qty) − sale.discountAmount − Σ return (subtotal − unitCost × qty)
 * Dates use the event's device-side createdAt converted to the requested local offset.
 */
export function ownerSummary(db: SyncServerDb, organizationId: string, query: OwnerSummaryQuery): OwnerSummary {
  const { from, to, tzOffsetMinutes } = query;
  const fromIso = localMidnightUtc(from, tzOffsetMinutes);
  const toIso = localMidnightUtc(addDays(to, 1), tzOffsetMinutes);

  const daily = new Map<string, SaleAgg>();
  for (let d = from; d <= to; d = addDays(d, 1)) daily.set(d, { netSales: 0, grossProfit: 0, transactions: 0 });

  const totals = {
    grossSales: 0,
    discounts: 0,
    returns: 0,
    netSales: 0,
    grossProfit: 0,
    transactions: 0,
    averageTicket: 0,
    itemsSold: 0,
    returnCount: 0,
    creditSales: 0,
    receivablePayments: 0,
  };
  const payments = new Map<string, { amount: number; count: number }>();
  const products = new Map<string, { name: string; quantity: number; revenue: number; profit: number }>();
  const seen = new Set<string>();

  const rows = loadEvents(db, organizationId, ['sale.created', 'sales_return.created', 'customer.payment.recorded'], fromIso, toIso);
  for (const row of rows) {
    const key = `${row.event_type}:${row.aggregate_id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const day = localDate(row.created_at, tzOffsetMinutes);
    const bucket = day ? daily.get(day) : undefined;
    const p = parsePayload(row);

    if (row.event_type === 'sale.created') {
      const total = saleValue(p);
      const discount = num(p.discountAmount);
      let profit = -discount;
      const items = Array.isArray(p.items) ? (p.items as Record<string, unknown>[]) : [];
      for (const item of items) {
        const qty = num(item.quantity);
        const subtotal = num(item.subtotal);
        const lineProfit = subtotal - num(item.unitCost) * qty;
        profit += lineProfit;
        totals.itemsSold += qty;
        const productId = str(item.productId) ?? 'unknown';
        const prod = products.get(productId) ?? { name: str(item.productName) ?? `Produk ${productId.slice(0, 8)}`, quantity: 0, revenue: 0, profit: 0 };
        const name = str(item.productName);
        if (name) prod.name = name;
        prod.quantity += qty;
        prod.revenue += subtotal;
        prod.profit += lineProfit;
        products.set(productId, prod);
      }
      const lines = Array.isArray(p.payments) ? (p.payments as Record<string, unknown>[]) : [];
      let change = num(p.changeAmount);
      for (const line of lines) {
        const method = str(line.method) ?? 'other';
        let amount = num(line.amount);
        if (method === 'cash' && change > 0) {
          const applied = Math.min(change, amount);
          amount -= applied;
          change -= applied;
        }
        if (method === 'credit') totals.creditSales += amount;
        const agg = payments.get(method) ?? { amount: 0, count: 0 };
        agg.amount += amount;
        agg.count += 1;
        payments.set(method, agg);
      }
      totals.grossSales += total;
      totals.discounts += discount;
      totals.grossProfit += profit;
      totals.transactions += 1;
      if (bucket) {
        bucket.netSales += total;
        bucket.grossProfit += profit;
        bucket.transactions += 1;
      }
    } else if (row.event_type === 'sales_return.created') {
      const items = Array.isArray(p.items) ? (p.items as Record<string, unknown>[]) : [];
      let amount = 0;
      let profit = 0;
      for (const item of items) {
        const subtotal = num(item.subtotal);
        amount += subtotal;
        profit += subtotal - num(item.unitCost) * num(item.quantity);
      }
      totals.returns += amount;
      totals.returnCount += 1;
      totals.grossProfit -= profit;
      if (bucket) {
        bucket.netSales -= amount;
        bucket.grossProfit -= profit;
      }
    } else if (row.event_type === 'customer.payment.recorded') {
      totals.receivablePayments += Math.abs(num(p.amount));
    }
  }

  totals.netSales = totals.grossSales - totals.returns;
  totals.averageTicket = totals.transactions > 0 ? Math.round(totals.grossSales / totals.transactions) : 0;

  const length = dayDiff(from, to) + 1;
  const prevTo = addDays(from, -1);
  const prevFrom = addDays(prevTo, -(length - 1));
  const previous = previousPeriod(db, organizationId, localMidnightUtc(prevFrom, tzOffsetMinutes), fromIso);

  return {
    generatedAt: nowIso(),
    organizationName: organizationName(db, organizationId),
    range: { from, to, tzOffsetMinutes },
    totals,
    previous,
    daily: [...daily.entries()].map(([date, v]) => ({ date, ...v })),
    payments: [...payments.entries()]
      .map(([method, v]) => ({ method, ...v }))
      .sort((a, b) => b.amount - a.amount),
    topProducts: [...products.entries()]
      .map(([productId, v]) => ({ productId, ...v }))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 10),
    lowStock: lowStock(db, organizationId),
    sync: syncStatus(db, organizationId),
  };
}

function previousPeriod(db: SyncServerDb, organizationId: string, fromIso: string, toIso: string): SaleAgg {
  const agg: SaleAgg = { netSales: 0, grossProfit: 0, transactions: 0 };
  const seen = new Set<string>();
  for (const row of loadEvents(db, organizationId, ['sale.created', 'sales_return.created'], fromIso, toIso)) {
    const key = `${row.event_type}:${row.aggregate_id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const p = parsePayload(row);
    const items = Array.isArray(p.items) ? (p.items as Record<string, unknown>[]) : [];
    const itemProfit = items.reduce((s, i) => s + num(i.subtotal) - num(i.unitCost) * num(i.quantity), 0);
    if (row.event_type === 'sale.created') {
      agg.netSales += saleValue(p);
      agg.grossProfit += itemProfit - num(p.discountAmount);
      agg.transactions += 1;
    } else {
      agg.netSales -= items.reduce((s, i) => s + num(i.subtotal), 0);
      agg.grossProfit -= itemProfit;
    }
  }
  return agg;
}

/**
 * Low stock is derived from the most recent stock movement per product. Only movements
 * that carry `minimumStock` (desktop builds that include it) can be evaluated.
 */
function lowStock(db: SyncServerDb, organizationId: string): OwnerSummary['lowStock'] {
  const rows = db.sqlite
    .prepare(
      `SELECT e.payload_json, e.created_at
       FROM sync_events e
       JOIN (
         SELECT json_extract(payload_json, '$.productId') AS product_id, MAX(server_seq) AS max_seq
         FROM sync_events
         WHERE organization_id = ? AND event_type = 'inventory.movement.recorded' AND ingest_status != 'duplicate'
         GROUP BY product_id
       ) latest ON latest.max_seq = e.server_seq`,
    )
    .all(organizationId) as { payload_json: string; created_at: string }[];
  const out: OwnerSummary['lowStock'] = [];
  for (const row of rows) {
    let p: Record<string, unknown>;
    try {
      p = JSON.parse(row.payload_json) as Record<string, unknown>;
    } catch {
      continue;
    }
    if (typeof p.minimumStock !== 'number') continue;
    const stock = num(p.quantityAfter);
    if (stock > p.minimumStock) continue;
    const productId = str(p.productId) ?? 'unknown';
    out.push({
      productId,
      name: str(p.productName) ?? `Produk ${productId.slice(0, 8)}`,
      stock,
      minimumStock: p.minimumStock,
      updatedAt: row.created_at,
    });
  }
  return out.sort((a, b) => a.stock - b.stock || a.name.localeCompare(b.name)).slice(0, 25);
}

const FRESH_MS = 15 * 60_000;
const STALE_MS = 24 * 3_600_000;

function syncStatus(db: SyncServerDb, organizationId: string): OwnerSummary['sync'] {
  const devices = db.sqlite
    .prepare(
      `SELECT d.device_id, d.device_name, d.status,
              MAX(e.received_at) AS last_received_at, MAX(e.created_at) AS last_event_at
       FROM sync_devices d
       LEFT JOIN sync_events e ON e.device_id = d.device_id
       WHERE d.organization_id = ? AND d.status != 'revoked'
       GROUP BY d.device_id
       ORDER BY d.created_at ASC`,
    )
    .all(organizationId) as { device_id: string; device_name: string | null; status: string; last_received_at: string | null; last_event_at: string | null }[];
  const conflicts = (db.sqlite
    .prepare(`SELECT COUNT(*) AS c FROM sync_events WHERE organization_id = ? AND ingest_status = 'conflict'`)
    .get(organizationId) as { c: number }).c;
  const now = Date.now();
  let lastReceivedAt: string | null = null;
  const list = devices.map((d) => {
    if (d.last_received_at && (!lastReceivedAt || d.last_received_at > lastReceivedAt)) lastReceivedAt = d.last_received_at;
    const age = d.last_received_at ? now - Date.parse(d.last_received_at) : Number.POSITIVE_INFINITY;
    const freshness: 'fresh' | 'stale' | 'offline' | 'never' = !d.last_received_at
      ? 'never'
      : age <= FRESH_MS
        ? 'fresh'
        : age <= STALE_MS
          ? 'stale'
          : 'offline';
    return {
      deviceId: d.device_id,
      deviceName: d.device_name,
      status: d.status,
      lastReceivedAt: d.last_received_at,
      lastEventAt: d.last_event_at,
      freshness,
    };
  });
  return { lastReceivedAt, conflicts, devices: list };
}
