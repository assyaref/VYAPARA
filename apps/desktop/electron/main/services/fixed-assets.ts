/**
 * Fixed Asset Management (Inventaris Lama & Baru, penyusutan, pemeliharaan, pelepasan).
 *
 * Fixed assets are kept completely separate from merchandise inventory (products / stock_*):
 * different tables, different GL accounts. Depreciation math lives in ./depreciation.
 *
 * Accounting (minimal ledger from migration 018, accounts from migration 020):
 *   NEW asset     Dr 1-2100 Aset Tetap            / Cr 1-1100 Kas | 1-1200 Bank | 2-1100 Utang Usaha
 *   OLD asset     Dr 1-2100 Aset Tetap            / Cr 1-2900 Akumulasi Penyusutan (saldo awal)
 *                                                  / Cr 3-1100 Ekuitas Saldo Awal (nilai buku)
 *   depreciation  Dr 6-1500 Beban Penyusutan      / Cr 1-2900 Akumulasi Penyusutan
 *   disposal      Dr Kas/Bank (hasil) + Dr 1-2900 (akumulasi) [+ Dr 8-1100 Rugi]
 *                 / Cr 1-2100 (harga perolehan) [+ Cr 7-1100 Laba]
 *   corrections   reversal journal of the original + a new entry (never edited or deleted)
 *
 * Purchases and supplier invoices do not post GL journals in VYAPARA, so recognising an asset
 * here never duplicates an existing journal.
 */
import { randomUUID } from 'node:crypto';
import type { AppDatabase } from '../db/open';
import { AppError } from '../errors';
import { logAudit } from './audit';
import { getInventoryValuation } from './inventory';
import { listJournalEntries, postJournal, reverseJournal, type JournalEntryRecord, type JournalLineInput } from './reseller-commission';
import {
  DEFAULT_RATE_BP,
  DEFAULT_USEFUL_LIFE_MONTHS,
  DEPRECIATION_METHODS,
  accumulatedBefore,
  addMonths,
  annualStraightLine,
  chargeForPeriod,
  currentPeriod,
  dateToMillis,
  depreciableAmount,
  isValidDate,
  isValidPeriod,
  monthlyStraightLine,
  periodEndDate,
  periodOf,
  periodStartDate,
  remainingLifeMonths,
  usefulLifeFromRate,
  type DepreciationMethod,
  type DepreciationPolicy,
  type ScheduleRow,
} from './depreciation';

export const ASSET_ACCOUNTS = {
  CASH: '1-1100',
  BANK: '1-1200',
  FIXED_ASSET: '1-2100',
  ACCUMULATED_DEPRECIATION: '1-2900',
  ACCOUNTS_PAYABLE: '2-1100',
  OPENING_EQUITY: '3-1100',
  DEPRECIATION_EXPENSE: '6-1500',
  DISPOSAL_GAIN: '7-1100',
  DISPOSAL_LOSS: '8-1100',
} as const;

export const ASSET_JOURNAL_SOURCE = {
  ACQUISITION: 'ASSET_ACQUISITION',
  OPENING: 'ASSET_OPENING',
  DEPRECIATION: 'ASSET_DEPRECIATION',
  DISPOSAL: 'ASSET_DISPOSAL',
} as const;

export const ASSET_ORIGINS = ['OLD', 'NEW'] as const;
export const ASSET_STATUSES = ['ACTIVE', 'MAINTENANCE', 'DISPOSED', 'RETIRED'] as const;
export const ASSET_CONDITIONS = ['GOOD', 'FAIR', 'DAMAGED', 'BROKEN'] as const;
export const FUNDING_SOURCES = ['CASH', 'BANK', 'PAYABLE'] as const;
export const DISPOSAL_TYPES = ['SALE', 'WRITE_OFF', 'RETIREMENT'] as const;
export const MAINTENANCE_TYPES = ['PREVENTIVE', 'CORRECTIVE', 'INSPECTION', 'UPGRADE'] as const;
export const DOCUMENT_TYPES = ['INVOICE', 'PHOTO', 'WARRANTY', 'CONTRACT', 'OTHER'] as const;

export type AssetOrigin = (typeof ASSET_ORIGINS)[number];
export type AssetStatus = (typeof ASSET_STATUSES)[number];
export type AssetCondition = (typeof ASSET_CONDITIONS)[number];
export type FundingSource = (typeof FUNDING_SOURCES)[number];
export type DisposalType = (typeof DISPOSAL_TYPES)[number];
export type MaintenanceType = (typeof MAINTENANCE_TYPES)[number];
export type DocumentType = (typeof DOCUMENT_TYPES)[number];

const OPENING_DATE_SETTING = 'fixed_asset_opening_date';
const DEPRECIABLE_STATUSES: AssetStatus[] = ['ACTIVE', 'MAINTENANCE'];

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function requireDate(value: string | undefined, label: string): string {
  if (!value || !isValidDate(value)) throw new AppError('VALIDATION', `${label} tidak valid (format YYYY-MM-DD)`);
  return value;
}

function requireMoney(value: unknown, label: string, { positive = false } = {}): number {
  const n = Number(value);
  if (!Number.isFinite(n) || !Number.isInteger(n) || n < 0 || (positive && n <= 0)) {
    throw new AppError('VALIDATION', `${label} harus berupa bilangan bulat ${positive ? 'positif' : 'non-negatif'}`);
  }
  return n;
}

function cleanText(value: string | null | undefined, max = 255): string | null {
  const trimmed = (value ?? '').trim();
  return trimmed ? trimmed.slice(0, max) : null;
}

function idr(value: number): string {
  return `Rp ${Math.round(value).toLocaleString('id-ID')}`;
}

function isUniqueError(error: unknown): boolean {
  return error instanceof Error && error.message.includes('UNIQUE');
}

// ---------------------------------------------------------------------------
// settings & categories
// ---------------------------------------------------------------------------

export type AssetSettings = { openingDate: string };

/** Tanggal mulai pembukuan aset di VYAPARA (default: awal bulan berjalan). */
export function getAssetSettings(db: AppDatabase): AssetSettings {
  const row = db.sqlite.prepare('SELECT value FROM settings WHERE key = ?').get(OPENING_DATE_SETTING) as { value: string } | undefined;
  const value = row?.value && isValidDate(row.value) ? row.value : periodStartDate(currentPeriod());
  return { openingDate: value };
}

export function setAssetSettings(db: AppDatabase, input: AssetSettings & { userId: string }): AssetSettings {
  const openingDate = requireDate(input.openingDate, 'Tanggal mulai pembukuan');
  const before = getAssetSettings(db);
  db.sqlite
    .prepare(
      `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    )
    .run(OPENING_DATE_SETTING, openingDate, new Date().toISOString());
  logAudit(db, { userId: input.userId, action: 'asset.settings.updated', entity: 'settings', entityId: OPENING_DATE_SETTING, detail: JSON.stringify({ before: before.openingDate, after: openingDate }) });
  return getAssetSettings(db);
}

export type AssetCategoryRecord = {
  id: string;
  code: string;
  name: string;
  defaultMethod: DepreciationMethod;
  defaultRatePercent: number;
  defaultUsefulLifeMonths: number;
  isActive: boolean;
  assetCount: number;
};

export function listAssetCategories(db: AppDatabase): AssetCategoryRecord[] {
  const rows = db.sqlite
    .prepare(
      `SELECT ac.*, (SELECT COUNT(*) FROM fixed_assets fa WHERE fa.category_id = ac.id AND fa.deleted_at IS NULL) AS asset_count
       FROM asset_categories ac ORDER BY ac.name COLLATE NOCASE`,
    )
    .all() as any[];
  return rows.map((row) => ({
    id: row.id,
    code: row.code,
    name: row.name,
    defaultMethod: row.default_method,
    defaultRatePercent: row.default_rate_bp / 100,
    defaultUsefulLifeMonths: row.default_useful_life_months,
    isActive: row.is_active === 1,
    assetCount: row.asset_count,
  }));
}

export function createAssetCategory(
  db: AppDatabase,
  input: { code: string; name: string; defaultMethod?: DepreciationMethod; defaultRatePercent?: number; defaultUsefulLifeMonths?: number; userId: string },
): AssetCategoryRecord {
  const code = (input.code ?? '').trim().toUpperCase();
  const name = (input.name ?? '').trim();
  if (!/^[A-Z0-9]{2,6}$/.test(code)) throw new AppError('VALIDATION', 'Kode kategori 2–6 huruf/angka');
  if (name.length < 2) throw new AppError('VALIDATION', 'Nama kategori wajib diisi');
  const method = input.defaultMethod ?? 'STRAIGHT_LINE';
  if (!DEPRECIATION_METHODS.includes(method)) throw new AppError('VALIDATION', 'Metode penyusutan tidak valid');
  const rateBp = Math.round((input.defaultRatePercent ?? 20) * 100);
  if (!(rateBp > 0 && rateBp <= 10_000)) throw new AppError('VALIDATION', 'Tarif penyusutan 0–100%');
  const life = input.defaultUsefulLifeMonths ?? (method === 'STRAIGHT_LINE' ? usefulLifeFromRate(rateBp) : DEFAULT_USEFUL_LIFE_MONTHS);
  const id = randomUUID();
  const now = Date.now();
  try {
    db.sqlite
      .prepare(
        `INSERT INTO asset_categories (id, code, name, default_method, default_rate_bp, default_useful_life_months, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`,
      )
      .run(id, code, name, method, rateBp, life, now, now);
  } catch (error) {
    if (isUniqueError(error)) throw new AppError('CONFLICT', 'Kode atau nama kategori sudah dipakai');
    throw error;
  }
  logAudit(db, { userId: input.userId, action: 'asset.category.created', entity: 'asset_category', entityId: id, detail: JSON.stringify({ code, name, method, rateBp }) });
  const created = listAssetCategories(db).find((c) => c.id === id);
  if (!created) throw new AppError('INTERNAL', 'Kategori gagal disimpan');
  return created;
}

// ---------------------------------------------------------------------------
// asset records
// ---------------------------------------------------------------------------

type AssetRow = {
  id: string;
  asset_code: string;
  name: string;
  category_id: string;
  category_name: string;
  category_code: string;
  origin: AssetOrigin;
  brand: string | null;
  model: string | null;
  serial_number: string | null;
  condition: AssetCondition;
  location: string | null;
  responsible_person: string | null;
  acquisition_date: string;
  acquisition_cost: number;
  residual_value: number;
  useful_life_months: number;
  depreciation_method: DepreciationMethod;
  depreciation_rate_bp: number;
  depreciation_start_date: string;
  opening_period: string;
  opening_accumulated_depreciation: number;
  funding_source: string;
  supplier_id: string | null;
  supplier_name: string | null;
  supplier_invoice_id: string | null;
  supplier_invoice_item_id: string | null;
  purchase_invoice_number: string | null;
  payment_reference: string | null;
  status: AssetStatus;
  recognition_journal_id: string | null;
  notes: string | null;
  created_at: number;
  updated_at: number;
  posted_depreciation: number;
  last_period: string | null;
  disposal_date: string | null;
};

export type AssetRecord = {
  id: string;
  assetCode: string;
  name: string;
  categoryId: string;
  categoryName: string;
  categoryCode: string;
  origin: AssetOrigin;
  brand: string | null;
  model: string | null;
  serialNumber: string | null;
  condition: AssetCondition;
  location: string | null;
  responsiblePerson: string | null;
  acquisitionDate: string;
  acquisitionCost: number;
  residualValue: number;
  usefulLifeMonths: number;
  depreciationMethod: DepreciationMethod;
  depreciationRatePercent: number;
  depreciationStartDate: string;
  openingPeriod: string;
  openingAccumulatedDepreciation: number;
  postedDepreciation: number;
  accumulatedDepreciation: number;
  bookValue: number;
  depreciableAmount: number;
  annualDepreciation: number;
  monthlyDepreciation: number;
  remainingLifeMonths: number;
  fullyDepreciated: boolean;
  lastDepreciationPeriod: string | null;
  nextDepreciationPeriod: string | null;
  fundingSource: string;
  supplierId: string | null;
  supplierName: string | null;
  supplierInvoiceId: string | null;
  supplierInvoiceItemId: string | null;
  purchaseInvoiceNumber: string | null;
  paymentReference: string | null;
  status: AssetStatus;
  disposalDate: string | null;
  notes: string | null;
  createdAt: number;
  updatedAt: number;
};

const ASSET_SELECT = `
  SELECT fa.*, ac.name AS category_name, ac.code AS category_code,
         COALESCE((SELECT SUM(d.amount) FROM asset_depreciations d WHERE d.asset_id = fa.id AND d.status = 'POSTED'), 0) AS posted_depreciation,
         (SELECT MAX(d.period) FROM asset_depreciations d WHERE d.asset_id = fa.id AND d.status = 'POSTED') AS last_period,
         (SELECT ad.disposal_date FROM asset_disposals ad WHERE ad.asset_id = fa.id) AS disposal_date
  FROM fixed_assets fa
  JOIN asset_categories ac ON ac.id = fa.category_id`;

export function policyOf(row: Pick<AssetRow, 'acquisition_cost' | 'residual_value' | 'depreciation_rate_bp' | 'depreciation_method' | 'useful_life_months' | 'depreciation_start_date'>): DepreciationPolicy {
  return {
    acquisitionCost: row.acquisition_cost,
    residualValue: row.residual_value,
    rateBp: row.depreciation_rate_bp,
    method: row.depreciation_method,
    usefulLifeMonths: row.useful_life_months,
    startPeriod: periodOf(row.depreciation_start_date),
  };
}

function nextPeriodFor(row: AssetRow): string {
  const start = periodOf(row.depreciation_start_date);
  let next = row.opening_period > start ? row.opening_period : start;
  if (row.last_period) {
    const after = addMonths(row.last_period, 1);
    if (after > next) next = after;
  }
  return next;
}

function toRecord(row: AssetRow): AssetRecord {
  const policy = policyOf(row);
  const accumulated = row.opening_accumulated_depreciation + row.posted_depreciation;
  const depreciable = depreciableAmount(policy);
  const fully = accumulated >= depreciable;
  const depreciating = DEPRECIABLE_STATUSES.includes(row.status) && !fully;
  const reference = row.last_period ?? addMonths(row.opening_period, -1);
  return {
    id: row.id,
    assetCode: row.asset_code,
    name: row.name,
    categoryId: row.category_id,
    categoryName: row.category_name,
    categoryCode: row.category_code,
    origin: row.origin,
    brand: row.brand,
    model: row.model,
    serialNumber: row.serial_number,
    condition: row.condition,
    location: row.location,
    responsiblePerson: row.responsible_person,
    acquisitionDate: row.acquisition_date,
    acquisitionCost: row.acquisition_cost,
    residualValue: row.residual_value,
    usefulLifeMonths: row.useful_life_months,
    depreciationMethod: row.depreciation_method,
    depreciationRatePercent: row.depreciation_rate_bp / 100,
    depreciationStartDate: row.depreciation_start_date,
    openingPeriod: row.opening_period,
    openingAccumulatedDepreciation: row.opening_accumulated_depreciation,
    postedDepreciation: row.posted_depreciation,
    accumulatedDepreciation: accumulated,
    bookValue: row.acquisition_cost - accumulated,
    depreciableAmount: depreciable,
    annualDepreciation: policy.method === 'STRAIGHT_LINE'
      ? annualStraightLine(policy)
      : Math.round(((row.acquisition_cost - accumulated) * policy.rateBp) / 10_000),
    monthlyDepreciation: policy.method === 'STRAIGHT_LINE'
      ? monthlyStraightLine(policy)
      : chargeForPeriod(policy, nextPeriodFor(row), accumulated),
    remainingLifeMonths: depreciating ? remainingLifeMonths(policy, accumulated, reference) : 0,
    fullyDepreciated: fully,
    lastDepreciationPeriod: row.last_period,
    nextDepreciationPeriod: depreciating ? nextPeriodFor(row) : null,
    fundingSource: row.funding_source,
    supplierId: row.supplier_id,
    supplierName: row.supplier_name,
    supplierInvoiceId: row.supplier_invoice_id,
    supplierInvoiceItemId: row.supplier_invoice_item_id,
    purchaseInvoiceNumber: row.purchase_invoice_number,
    paymentReference: row.payment_reference,
    status: row.status,
    disposalDate: row.disposal_date,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function getAssetRow(db: AppDatabase, id: string): AssetRow {
  const row = db.sqlite.prepare(`${ASSET_SELECT} WHERE fa.id = ? AND fa.deleted_at IS NULL`).get(id) as AssetRow | undefined;
  if (!row) throw new AppError('NOT_FOUND', 'Aset tidak ditemukan');
  return row;
}

export function getAsset(db: AppDatabase, id: string): AssetRecord {
  return toRecord(getAssetRow(db, id));
}

export type AssetFilters = {
  origin?: AssetOrigin;
  status?: AssetStatus | 'INACTIVE';
  categoryId?: string;
  location?: string;
  search?: string;
};

export function listAssets(db: AppDatabase, filters: AssetFilters = {}): AssetRecord[] {
  const clauses = ['fa.deleted_at IS NULL'];
  const params: string[] = [];
  if (filters.origin) { clauses.push('fa.origin = ?'); params.push(filters.origin); }
  if (filters.status === 'INACTIVE') clauses.push("fa.status IN ('DISPOSED', 'RETIRED')");
  else if (filters.status) { clauses.push('fa.status = ?'); params.push(filters.status); }
  if (filters.categoryId) { clauses.push('fa.category_id = ?'); params.push(filters.categoryId); }
  if (filters.location) { clauses.push('fa.location = ?'); params.push(filters.location); }
  if (filters.search?.trim()) {
    clauses.push('(fa.asset_code LIKE ? OR fa.name LIKE ? OR fa.serial_number LIKE ? OR fa.brand LIKE ? OR fa.responsible_person LIKE ?)');
    const like = `%${filters.search.trim()}%`;
    params.push(like, like, like, like, like);
  }
  const rows = db.sqlite
    .prepare(`${ASSET_SELECT} WHERE ${clauses.join(' AND ')} ORDER BY fa.asset_code`)
    .all(...params) as AssetRow[];
  return rows.map(toRecord);
}

export function listAssetLocations(db: AppDatabase): string[] {
  return (db.sqlite
    .prepare("SELECT DISTINCT location FROM fixed_assets WHERE deleted_at IS NULL AND location IS NOT NULL AND location <> '' ORDER BY location COLLATE NOCASE")
    .all() as { location: string }[]).map((row) => row.location);
}

function nextAssetCode(db: AppDatabase, categoryCode: string, acquisitionDate: string): string {
  const prefix = `FA-${categoryCode}-${acquisitionDate.slice(0, 4)}-`;
  const row = db.sqlite
    .prepare('SELECT asset_code FROM fixed_assets WHERE asset_code LIKE ? ORDER BY asset_code DESC LIMIT 1')
    .get(`${prefix}%`) as { asset_code: string } | undefined;
  const serial = row ? (Number(row.asset_code.slice(prefix.length)) || 0) + 1 : 1;
  return `${prefix}${String(serial).padStart(4, '0')}`;
}

function recordMovement(
  db: AppDatabase,
  input: {
    assetId: string;
    type: 'REGISTER' | 'EDIT' | 'TRANSFER' | 'STATUS' | 'OPENING_CORRECTION' | 'MAINTENANCE' | 'DISPOSAL' | 'RETIREMENT' | 'DOCUMENT';
    date?: string;
    fromLocation?: string | null;
    toLocation?: string | null;
    fromPerson?: string | null;
    toPerson?: string | null;
    reason?: string | null;
    detail?: unknown;
    userId: string;
  },
): void {
  db.sqlite
    .prepare(
      `INSERT INTO asset_movements (id, asset_id, movement_type, movement_date, from_location, to_location, from_person, to_person, reason, detail, created_at, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      randomUUID(),
      input.assetId,
      input.type,
      input.date ?? todayIso(),
      input.fromLocation ?? null,
      input.toLocation ?? null,
      input.fromPerson ?? null,
      input.toPerson ?? null,
      input.reason ?? null,
      input.detail === undefined ? null : JSON.stringify(input.detail),
      Date.now(),
      input.userId,
    );
}

function creditAccountFor(source: string): string {
  if (source === 'BANK') return ASSET_ACCOUNTS.BANK;
  if (source === 'PAYABLE') return ASSET_ACCOUNTS.ACCOUNTS_PAYABLE;
  return ASSET_ACCOUNTS.CASH;
}

/** Posts the acquisition (NEW) or opening-balance (OLD) journal for an asset row. */
function postRecognitionJournal(db: AppDatabase, row: Omit<AssetRow, 'category_name' | 'category_code' | 'posted_depreciation' | 'last_period' | 'disposal_date'>, userId: string): string {
  if (row.origin === 'NEW') {
    return postJournal(db, {
      entryDate: dateToMillis(row.acquisition_date),
      description: `Perolehan aset tetap ${row.asset_code} — ${row.name}`,
      sourceType: ASSET_JOURNAL_SOURCE.ACQUISITION,
      sourceId: row.id,
      userId,
      lines: [
        { accountCode: ASSET_ACCOUNTS.FIXED_ASSET, debit: row.acquisition_cost, memo: row.asset_code },
        { accountCode: creditAccountFor(row.funding_source), credit: row.acquisition_cost, memo: row.purchase_invoice_number ?? row.payment_reference ?? undefined },
      ],
    });
  }
  const accumulated = row.opening_accumulated_depreciation;
  const netBook = row.acquisition_cost - accumulated;
  const lines: JournalLineInput[] = [{ accountCode: ASSET_ACCOUNTS.FIXED_ASSET, debit: row.acquisition_cost, memo: row.asset_code }];
  if (accumulated > 0) lines.push({ accountCode: ASSET_ACCOUNTS.ACCUMULATED_DEPRECIATION, credit: accumulated, memo: 'Akumulasi penyusutan saldo awal' });
  if (netBook > 0) lines.push({ accountCode: ASSET_ACCOUNTS.OPENING_EQUITY, credit: netBook, memo: 'Nilai buku saldo awal' });
  return postJournal(db, {
    entryDate: dateToMillis(periodStartDate(row.opening_period)),
    description: `Saldo awal aset tetap ${row.asset_code} — ${row.name}`,
    sourceType: ASSET_JOURNAL_SOURCE.OPENING,
    sourceId: row.id,
    userId,
    lines,
  });
}

// ---------------------------------------------------------------------------
// registration
// ---------------------------------------------------------------------------

export type RegisterAssetInput = {
  origin: AssetOrigin;
  name: string;
  categoryId: string;
  brand?: string;
  model?: string;
  serialNumber?: string;
  condition?: AssetCondition;
  location?: string;
  responsiblePerson?: string;
  acquisitionDate: string;
  acquisitionCost: number;
  residualValue?: number;
  depreciationMethod?: DepreciationMethod;
  depreciationRatePercent?: number;
  usefulLifeMonths?: number;
  depreciationStartDate?: string;
  /** OLD assets: tanggal mulai pembukuan in VYAPARA (default: asset settings). */
  openingDate?: string;
  fundingSource?: FundingSource;
  supplierId?: string;
  supplierName?: string;
  supplierInvoiceId?: string;
  supplierInvoiceItemId?: string;
  purchaseInvoiceNumber?: string;
  paymentReference?: string;
  notes?: string;
  userId: string;
};

type PolicyFields = {
  acquisitionDate: string;
  acquisitionCost: number;
  residualValue: number;
  method: DepreciationMethod;
  rateBp: number;
  usefulLifeMonths: number;
  startDate: string;
};

function resolvePolicyFields(input: {
  acquisitionDate: string;
  acquisitionCost: number;
  residualValue?: number;
  depreciationMethod?: DepreciationMethod;
  depreciationRatePercent?: number;
  usefulLifeMonths?: number;
  depreciationStartDate?: string;
}, category: { default_method: DepreciationMethod; default_rate_bp: number; default_useful_life_months: number }): PolicyFields {
  const acquisitionDate = requireDate(input.acquisitionDate, 'Tanggal perolehan');
  if (acquisitionDate > todayIso()) throw new AppError('VALIDATION', 'Tanggal perolehan tidak boleh di masa depan');
  const acquisitionCost = requireMoney(input.acquisitionCost, 'Harga perolehan', { positive: true });
  const residualValue = requireMoney(input.residualValue ?? 0, 'Nilai residu');
  if (residualValue >= acquisitionCost) throw new AppError('VALIDATION', 'Nilai residu harus lebih kecil dari harga perolehan');
  const method = input.depreciationMethod ?? category.default_method;
  if (!DEPRECIATION_METHODS.includes(method)) throw new AppError('VALIDATION', 'Metode penyusutan tidak valid');
  const rateBp = input.depreciationRatePercent === undefined ? category.default_rate_bp : Math.round(input.depreciationRatePercent * 100);
  if (!(Number.isInteger(rateBp) && rateBp > 0 && rateBp <= 10_000)) throw new AppError('VALIDATION', 'Tarif penyusutan harus di antara 0% dan 100%');
  // Straight line: the rate defines the useful life (20 % → 5 tahun). Declining balance needs an explicit life.
  const usefulLifeMonths = method === 'STRAIGHT_LINE'
    ? usefulLifeFromRate(rateBp)
    : Math.round(input.usefulLifeMonths ?? category.default_useful_life_months ?? DEFAULT_USEFUL_LIFE_MONTHS);
  if (!(Number.isInteger(usefulLifeMonths) && usefulLifeMonths > 0 && usefulLifeMonths <= 1200)) {
    throw new AppError('VALIDATION', 'Masa manfaat tidak valid');
  }
  const startDate = requireDate(input.depreciationStartDate || acquisitionDate, 'Tanggal mulai penyusutan');
  if (startDate < acquisitionDate) throw new AppError('VALIDATION', 'Tanggal mulai penyusutan tidak boleh sebelum tanggal perolehan');
  return { acquisitionDate, acquisitionCost, residualValue, method, rateBp, usefulLifeMonths, startDate };
}

function getCategoryRow(db: AppDatabase, id: string) {
  const category = db.sqlite.prepare('SELECT * FROM asset_categories WHERE id = ? AND is_active = 1').get(id) as
    | { id: string; code: string; default_method: DepreciationMethod; default_rate_bp: number; default_useful_life_months: number }
    | undefined;
  if (!category) throw new AppError('VALIDATION', 'Kategori aset tidak ditemukan');
  return category;
}

function validateInvoiceLink(db: AppDatabase, input: { supplierInvoiceId?: string; supplierInvoiceItemId?: string }, excludeAssetId?: string) {
  if (!input.supplierInvoiceId && !input.supplierInvoiceItemId) return null;
  if (!input.supplierInvoiceId) throw new AppError('VALIDATION', 'Faktur pembelian wajib dipilih untuk baris faktur');
  const invoice = db.sqlite
    .prepare(
      `SELECT si.id, si.invoice_number, si.invoice_date, si.supplier_id, s.name AS supplier_name
       FROM supplier_invoices si LEFT JOIN suppliers s ON s.id = si.supplier_id WHERE si.id = ?`,
    )
    .get(input.supplierInvoiceId) as { id: string; invoice_number: string; invoice_date: number; supplier_id: string; supplier_name: string | null } | undefined;
  if (!invoice) throw new AppError('VALIDATION', 'Faktur pembelian tidak ditemukan');
  if (input.supplierInvoiceItemId) {
    const item = db.sqlite
      .prepare('SELECT id, quantity, description FROM supplier_invoice_items WHERE id = ? AND supplier_invoice_id = ?')
      .get(input.supplierInvoiceItemId, invoice.id) as { id: string; quantity: number; description: string } | undefined;
    if (!item) throw new AppError('VALIDATION', 'Baris faktur tidak sesuai dengan faktur pembelian');
    const linked = db.sqlite
      .prepare('SELECT COUNT(*) AS c FROM fixed_assets WHERE supplier_invoice_item_id = ? AND deleted_at IS NULL AND id <> ?')
      .get(item.id, excludeAssetId ?? '') as { c: number };
    if (linked.c >= Math.max(1, Math.ceil(item.quantity))) {
      throw new AppError('CONFLICT', `Baris faktur "${item.description}" sudah seluruhnya didaftarkan sebagai aset (hindari input ganda)`);
    }
  }
  return invoice;
}

export function registerAsset(db: AppDatabase, input: RegisterAssetInput): AssetRecord {
  if (!ASSET_ORIGINS.includes(input.origin)) throw new AppError('VALIDATION', 'Jenis inventaris tidak valid');
  const name = (input.name ?? '').trim();
  if (name.length < 2) throw new AppError('VALIDATION', 'Nama aset wajib diisi');
  const category = getCategoryRow(db, input.categoryId);
  const policy = resolvePolicyFields(input, category);
  const condition = input.condition ?? 'GOOD';
  if (!ASSET_CONDITIONS.includes(condition)) throw new AppError('VALIDATION', 'Kondisi aset tidak valid');

  let openingPeriod: string;
  let openingAccumulated = 0;
  let fundingSource: string;
  if (input.origin === 'OLD') {
    const openingDate = requireDate(input.openingDate || getAssetSettings(db).openingDate, 'Tanggal mulai pembukuan');
    if (policy.acquisitionDate >= openingDate) {
      throw new AppError('VALIDATION', 'Inventaris lama harus diperoleh sebelum tanggal mulai pembukuan. Gunakan Inventaris Baru untuk aset yang dibeli setelahnya.');
    }
    openingPeriod = periodOf(openingDate);
    openingAccumulated = accumulatedBefore(
      { acquisitionCost: policy.acquisitionCost, residualValue: policy.residualValue, rateBp: policy.rateBp, method: policy.method, usefulLifeMonths: policy.usefulLifeMonths, startPeriod: periodOf(policy.startDate) },
      openingPeriod,
    );
    fundingSource = 'OPENING_EQUITY';
  } else {
    openingPeriod = periodOf(policy.startDate);
    fundingSource = input.fundingSource ?? 'CASH';
    if (!FUNDING_SOURCES.includes(fundingSource as FundingSource)) throw new AppError('VALIDATION', 'Sumber dana tidak valid');
  }

  const id = randomUUID();
  const now = Date.now();
  const run = db.sqlite.transaction(() => {
    const invoice = input.origin === 'NEW' ? validateInvoiceLink(db, input) : null;
    const assetCode = nextAssetCode(db, category.code, policy.acquisitionDate);
    const row = {
      id,
      asset_code: assetCode,
      name: name.slice(0, 200),
      category_id: category.id,
      origin: input.origin,
      brand: cleanText(input.brand, 120),
      model: cleanText(input.model, 120),
      serial_number: cleanText(input.serialNumber, 120),
      condition,
      location: cleanText(input.location, 120),
      responsible_person: cleanText(input.responsiblePerson, 120),
      acquisition_date: policy.acquisitionDate,
      acquisition_cost: policy.acquisitionCost,
      residual_value: policy.residualValue,
      useful_life_months: policy.usefulLifeMonths,
      depreciation_method: policy.method,
      depreciation_rate_bp: policy.rateBp,
      depreciation_start_date: policy.startDate,
      opening_period: openingPeriod,
      opening_accumulated_depreciation: openingAccumulated,
      funding_source: fundingSource,
      supplier_id: invoice?.supplier_id ?? cleanText(input.supplierId, 80),
      supplier_name: cleanText(input.supplierName, 200) ?? invoice?.supplier_name ?? null,
      supplier_invoice_id: invoice?.id ?? null,
      supplier_invoice_item_id: invoice ? cleanText(input.supplierInvoiceItemId, 80) : null,
      purchase_invoice_number: cleanText(input.purchaseInvoiceNumber, 120) ?? invoice?.invoice_number ?? null,
      payment_reference: cleanText(input.paymentReference, 120),
      status: 'ACTIVE' as AssetStatus,
      recognition_journal_id: null as string | null,
      notes: cleanText(input.notes, 1000),
      created_at: now,
      updated_at: now,
    };
    db.sqlite
      .prepare(
        `INSERT INTO fixed_assets (
           id, asset_code, name, category_id, origin, brand, model, serial_number, condition, location, responsible_person,
           acquisition_date, acquisition_cost, residual_value, useful_life_months, depreciation_method, depreciation_rate_bp,
           depreciation_start_date, opening_period, opening_accumulated_depreciation, funding_source, supplier_id, supplier_name,
           supplier_invoice_id, supplier_invoice_item_id, purchase_invoice_number, payment_reference, status, notes,
           created_at, updated_at, created_by
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        row.id, row.asset_code, row.name, row.category_id, row.origin, row.brand, row.model, row.serial_number, row.condition,
        row.location, row.responsible_person, row.acquisition_date, row.acquisition_cost, row.residual_value, row.useful_life_months,
        row.depreciation_method, row.depreciation_rate_bp, row.depreciation_start_date, row.opening_period,
        row.opening_accumulated_depreciation, row.funding_source, row.supplier_id, row.supplier_name, row.supplier_invoice_id,
        row.supplier_invoice_item_id, row.purchase_invoice_number, row.payment_reference, row.status, row.notes,
        row.created_at, row.updated_at, input.userId,
      );
    const journalId = postRecognitionJournal(db, row, input.userId);
    db.sqlite.prepare('UPDATE fixed_assets SET recognition_journal_id = ? WHERE id = ?').run(journalId, id);
    recordMovement(db, {
      assetId: id,
      type: 'REGISTER',
      date: input.origin === 'OLD' ? periodStartDate(openingPeriod) : policy.acquisitionDate,
      toLocation: row.location,
      toPerson: row.responsible_person,
      detail: { origin: row.origin, acquisitionCost: row.acquisition_cost, openingAccumulated, openingPeriod, journalId },
      userId: input.userId,
    });
    logAudit(db, {
      userId: input.userId,
      action: input.origin === 'OLD' ? 'asset.registered_old' : 'asset.registered_new',
      entity: 'fixed_asset',
      entityId: id,
      detail: JSON.stringify({ assetCode, name: row.name, cost: row.acquisition_cost, openingAccumulated, openingPeriod, journalId }),
    });
  });
  run();
  return getAsset(db, id);
}

// ---------------------------------------------------------------------------
// edit / transfer / status / opening correction
// ---------------------------------------------------------------------------

export type UpdateAssetInput = {
  assetId: string;
  name?: string;
  categoryId?: string;
  brand?: string | null;
  model?: string | null;
  serialNumber?: string | null;
  condition?: AssetCondition;
  notes?: string | null;
  supplierName?: string | null;
  purchaseInvoiceNumber?: string | null;
  paymentReference?: string | null;
  // financial fields — only while no depreciation has been posted
  acquisitionDate?: string;
  acquisitionCost?: number;
  residualValue?: number;
  depreciationMethod?: DepreciationMethod;
  depreciationRatePercent?: number;
  usefulLifeMonths?: number;
  depreciationStartDate?: string;
  fundingSource?: FundingSource;
  reason?: string;
  userId: string;
};

const FINANCIAL_KEYS = ['acquisitionDate', 'acquisitionCost', 'residualValue', 'depreciationMethod', 'depreciationRatePercent', 'usefulLifeMonths', 'depreciationStartDate', 'fundingSource'] as const;

function assertModifiable(row: AssetRow): void {
  if (!DEPRECIABLE_STATUSES.includes(row.status)) throw new AppError('VALIDATION', 'Aset yang sudah dilepas/dihapus tidak dapat diubah');
}

export function updateAsset(db: AppDatabase, input: UpdateAssetInput): AssetRecord {
  const row = getAssetRow(db, input.assetId);
  assertModifiable(row);
  const before = toRecord(row);
  const financialChange = FINANCIAL_KEYS.some((key) => input[key] !== undefined);

  const run = db.sqlite.transaction(() => {
    const sets: string[] = [];
    const params: (string | number | null)[] = [];
    const set = (column: string, value: string | number | null) => { sets.push(`${column} = ?`); params.push(value); };

    if (input.name !== undefined) {
      const name = input.name.trim();
      if (name.length < 2) throw new AppError('VALIDATION', 'Nama aset wajib diisi');
      set('name', name.slice(0, 200));
    }
    if (input.categoryId !== undefined) set('category_id', getCategoryRow(db, input.categoryId).id);
    if (input.brand !== undefined) set('brand', cleanText(input.brand, 120));
    if (input.model !== undefined) set('model', cleanText(input.model, 120));
    if (input.serialNumber !== undefined) set('serial_number', cleanText(input.serialNumber, 120));
    if (input.condition !== undefined) {
      if (!ASSET_CONDITIONS.includes(input.condition)) throw new AppError('VALIDATION', 'Kondisi aset tidak valid');
      set('condition', input.condition);
    }
    if (input.notes !== undefined) set('notes', cleanText(input.notes, 1000));
    if (input.supplierName !== undefined) set('supplier_name', cleanText(input.supplierName, 200));
    if (input.purchaseInvoiceNumber !== undefined) set('purchase_invoice_number', cleanText(input.purchaseInvoiceNumber, 120));
    if (input.paymentReference !== undefined) set('payment_reference', cleanText(input.paymentReference, 120));

    let newJournalId: string | null = null;
    if (financialChange) {
      if (row.posted_depreciation > 0 || row.last_period) {
        throw new AppError('VALIDATION', 'Nilai perolehan/kebijakan penyusutan tidak dapat diubah setelah penyusutan diposting. Gunakan koreksi saldo awal atau pelepasan aset.');
      }
      const reason = (input.reason ?? '').trim();
      if (reason.length < 3) throw new AppError('VALIDATION', 'Alasan perubahan nilai aset wajib diisi (min. 3 karakter)');
      const category = getCategoryRow(db, input.categoryId ?? row.category_id);
      const policy = resolvePolicyFields({
        acquisitionDate: input.acquisitionDate ?? row.acquisition_date,
        acquisitionCost: input.acquisitionCost ?? row.acquisition_cost,
        residualValue: input.residualValue ?? row.residual_value,
        depreciationMethod: input.depreciationMethod ?? row.depreciation_method,
        depreciationRatePercent: input.depreciationRatePercent ?? row.depreciation_rate_bp / 100,
        usefulLifeMonths: input.usefulLifeMonths ?? row.useful_life_months,
        depreciationStartDate: input.depreciationStartDate ?? (input.acquisitionDate && row.depreciation_start_date === row.acquisition_date ? input.acquisitionDate : row.depreciation_start_date),
      }, category);
      let openingPeriod = row.opening_period;
      let openingAccumulated = 0;
      let fundingSource = row.funding_source;
      if (row.origin === 'OLD') {
        if (policy.acquisitionDate >= periodStartDate(row.opening_period)) throw new AppError('VALIDATION', 'Inventaris lama harus diperoleh sebelum tanggal mulai pembukuan');
        openingAccumulated = accumulatedBefore({ acquisitionCost: policy.acquisitionCost, residualValue: policy.residualValue, rateBp: policy.rateBp, method: policy.method, usefulLifeMonths: policy.usefulLifeMonths, startPeriod: periodOf(policy.startDate) }, row.opening_period);
      } else {
        openingPeriod = periodOf(policy.startDate);
        if (input.fundingSource !== undefined) {
          if (!FUNDING_SOURCES.includes(input.fundingSource)) throw new AppError('VALIDATION', 'Sumber dana tidak valid');
          fundingSource = input.fundingSource;
        }
      }
      set('acquisition_date', policy.acquisitionDate);
      set('acquisition_cost', policy.acquisitionCost);
      set('residual_value', policy.residualValue);
      set('depreciation_method', policy.method);
      set('depreciation_rate_bp', policy.rateBp);
      set('useful_life_months', policy.usefulLifeMonths);
      set('depreciation_start_date', policy.startDate);
      set('opening_period', openingPeriod);
      set('opening_accumulated_depreciation', openingAccumulated);
      set('funding_source', fundingSource);

      if (row.recognition_journal_id) {
        reverseJournal(db, row.recognition_journal_id, { description: `Koreksi pengakuan aset ${row.asset_code} (${reason})`, userId: input.userId });
      }
      newJournalId = postRecognitionJournal(db, {
        ...row,
        acquisition_date: policy.acquisitionDate,
        acquisition_cost: policy.acquisitionCost,
        residual_value: policy.residualValue,
        opening_period: openingPeriod,
        opening_accumulated_depreciation: openingAccumulated,
        funding_source: fundingSource,
      }, input.userId);
      set('recognition_journal_id', newJournalId);
    }

    if (sets.length === 0) return;
    set('updated_at', Date.now());
    params.push(row.id);
    db.sqlite.prepare(`UPDATE fixed_assets SET ${sets.join(', ')} WHERE id = ?`).run(...params);
    const after = toRecord(getAssetRow(db, row.id));
    const changed: Record<string, { before: unknown; after: unknown }> = {};
    for (const key of Object.keys(after) as (keyof AssetRecord)[]) {
      if (key === 'updatedAt') continue;
      if (JSON.stringify(before[key]) !== JSON.stringify(after[key])) changed[key] = { before: before[key], after: after[key] };
    }
    recordMovement(db, { assetId: row.id, type: 'EDIT', reason: input.reason ?? null, detail: { changed, journalId: newJournalId }, userId: input.userId });
    logAudit(db, { userId: input.userId, action: financialChange ? 'asset.revalued' : 'asset.updated', entity: 'fixed_asset', entityId: row.id, detail: JSON.stringify({ changed, reason: input.reason ?? null }) });
  });
  run();
  return getAsset(db, row.id);
}

export function transferAsset(
  db: AppDatabase,
  input: { assetId: string; toLocation?: string; toPerson?: string; date?: string; reason: string; userId: string },
): AssetRecord {
  const row = getAssetRow(db, input.assetId);
  assertModifiable(row);
  const toLocation = cleanText(input.toLocation, 120);
  const toPerson = cleanText(input.toPerson, 120);
  if (toLocation === row.location && toPerson === row.responsible_person) throw new AppError('VALIDATION', 'Lokasi dan penanggung jawab tidak berubah');
  const reason = (input.reason ?? '').trim();
  if (reason.length < 3) throw new AppError('VALIDATION', 'Alasan mutasi wajib diisi (min. 3 karakter)');
  const date = requireDate(input.date || todayIso(), 'Tanggal mutasi');
  const run = db.sqlite.transaction(() => {
    db.sqlite.prepare('UPDATE fixed_assets SET location = ?, responsible_person = ?, updated_at = ? WHERE id = ?').run(toLocation, toPerson, Date.now(), row.id);
    recordMovement(db, { assetId: row.id, type: 'TRANSFER', date, fromLocation: row.location, toLocation, fromPerson: row.responsible_person, toPerson, reason, userId: input.userId });
    logAudit(db, { userId: input.userId, action: 'asset.transferred', entity: 'fixed_asset', entityId: row.id, detail: JSON.stringify({ from: [row.location, row.responsible_person], to: [toLocation, toPerson], reason }) });
  });
  run();
  return getAsset(db, row.id);
}

export function setAssetStatus(db: AppDatabase, input: { assetId: string; status: 'ACTIVE' | 'MAINTENANCE'; reason: string; userId: string }): AssetRecord {
  const row = getAssetRow(db, input.assetId);
  assertModifiable(row);
  if (input.status !== 'ACTIVE' && input.status !== 'MAINTENANCE') throw new AppError('VALIDATION', 'Gunakan menu pelepasan untuk menonaktifkan aset');
  if (row.status === input.status) return toRecord(row);
  const reason = (input.reason ?? '').trim();
  if (reason.length < 3) throw new AppError('VALIDATION', 'Alasan perubahan status wajib diisi');
  const run = db.sqlite.transaction(() => {
    db.sqlite.prepare('UPDATE fixed_assets SET status = ?, updated_at = ? WHERE id = ?').run(input.status, Date.now(), row.id);
    recordMovement(db, { assetId: row.id, type: 'STATUS', reason, detail: { before: row.status, after: input.status }, userId: input.userId });
    logAudit(db, { userId: input.userId, action: 'asset.status_changed', entity: 'fixed_asset', entityId: row.id, detail: JSON.stringify({ before: row.status, after: input.status, reason }) });
  });
  run();
  return getAsset(db, row.id);
}

/** Koreksi saldo awal akumulasi penyusutan (inventaris lama) dengan alasan dan audit trail. */
export function correctOpeningBalance(
  db: AppDatabase,
  input: { assetId: string; openingAccumulatedDepreciation: number; reason: string; userId: string },
): AssetRecord {
  const row = getAssetRow(db, input.assetId);
  assertModifiable(row);
  if (row.origin !== 'OLD') throw new AppError('VALIDATION', 'Koreksi saldo awal hanya untuk inventaris lama');
  const value = requireMoney(input.openingAccumulatedDepreciation, 'Akumulasi penyusutan saldo awal');
  const depreciable = row.acquisition_cost - row.residual_value;
  if (value + row.posted_depreciation > depreciable) {
    throw new AppError('VALIDATION', `Akumulasi penyusutan tidak boleh melebihi nilai yang dapat disusutkan (${idr(depreciable)})`);
  }
  const reason = (input.reason ?? '').trim();
  if (reason.length < 5) throw new AppError('VALIDATION', 'Alasan koreksi saldo awal wajib diisi (min. 5 karakter)');
  if (value === row.opening_accumulated_depreciation) throw new AppError('VALIDATION', 'Nilai saldo awal tidak berubah');
  const run = db.sqlite.transaction(() => {
    if (row.recognition_journal_id) {
      reverseJournal(db, row.recognition_journal_id, { description: `Koreksi saldo awal aset ${row.asset_code} (${reason})`, userId: input.userId });
    }
    const journalId = postRecognitionJournal(db, { ...row, opening_accumulated_depreciation: value }, input.userId);
    db.sqlite
      .prepare('UPDATE fixed_assets SET opening_accumulated_depreciation = ?, recognition_journal_id = ?, updated_at = ? WHERE id = ?')
      .run(value, journalId, Date.now(), row.id);
    recordMovement(db, {
      assetId: row.id,
      type: 'OPENING_CORRECTION',
      reason,
      detail: { before: row.opening_accumulated_depreciation, after: value, journalId },
      userId: input.userId,
    });
    logAudit(db, { userId: input.userId, action: 'asset.opening_corrected', entity: 'fixed_asset', entityId: row.id, detail: JSON.stringify({ before: row.opening_accumulated_depreciation, after: value, reason, journalId }) });
  });
  run();
  return getAsset(db, row.id);
}

// ---------------------------------------------------------------------------
// maintenance
// ---------------------------------------------------------------------------

export type MaintenanceRecord = {
  id: string;
  assetId: string;
  assetCode: string;
  assetName: string;
  maintenanceDate: string;
  maintenanceType: MaintenanceType;
  description: string;
  vendor: string | null;
  cost: number;
  nextDueDate: string | null;
  createdAt: number;
  createdByName: string | null;
};

/**
 * Maintenance history. The cost is informational: cash spent is recorded through the existing
 * Keuangan (expense) module, so no journal is posted here (avoids double recording).
 */
export function addMaintenance(
  db: AppDatabase,
  input: { assetId: string; maintenanceDate: string; maintenanceType: MaintenanceType; description: string; vendor?: string; cost?: number; nextDueDate?: string; userId: string },
): MaintenanceRecord {
  const row = getAssetRow(db, input.assetId);
  assertModifiable(row);
  const date = requireDate(input.maintenanceDate, 'Tanggal pemeliharaan');
  if (!MAINTENANCE_TYPES.includes(input.maintenanceType)) throw new AppError('VALIDATION', 'Jenis pemeliharaan tidak valid');
  const description = (input.description ?? '').trim();
  if (description.length < 3) throw new AppError('VALIDATION', 'Deskripsi pemeliharaan wajib diisi');
  const cost = requireMoney(input.cost ?? 0, 'Biaya pemeliharaan');
  const nextDue = input.nextDueDate ? requireDate(input.nextDueDate, 'Jadwal berikutnya') : null;
  if (nextDue && nextDue < date) throw new AppError('VALIDATION', 'Jadwal berikutnya harus setelah tanggal pemeliharaan');
  const id = randomUUID();
  const run = db.sqlite.transaction(() => {
    db.sqlite
      .prepare(
        `INSERT INTO asset_maintenance (id, asset_id, maintenance_date, maintenance_type, description, vendor, cost, next_due_date, created_at, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(id, row.id, date, input.maintenanceType, description.slice(0, 500), cleanText(input.vendor, 200), cost, nextDue, Date.now(), input.userId);
    recordMovement(db, { assetId: row.id, type: 'MAINTENANCE', date, reason: description.slice(0, 200), detail: { maintenanceId: id, type: input.maintenanceType, cost }, userId: input.userId });
    logAudit(db, { userId: input.userId, action: 'asset.maintenance_added', entity: 'fixed_asset', entityId: row.id, detail: JSON.stringify({ maintenanceId: id, cost }) });
  });
  run();
  const created = listMaintenance(db, { assetId: row.id }).find((m) => m.id === id);
  if (!created) throw new AppError('INTERNAL', 'Pemeliharaan gagal disimpan');
  return created;
}

export function listMaintenance(db: AppDatabase, filters: { assetId?: string; startDate?: string; endDate?: string; upcoming?: boolean } = {}): MaintenanceRecord[] {
  const clauses = ['fa.deleted_at IS NULL'];
  const params: string[] = [];
  if (filters.assetId) { clauses.push('m.asset_id = ?'); params.push(filters.assetId); }
  if (filters.startDate) { clauses.push('m.maintenance_date >= ?'); params.push(filters.startDate); }
  if (filters.endDate) { clauses.push('m.maintenance_date <= ?'); params.push(filters.endDate); }
  if (filters.upcoming) clauses.push("m.next_due_date IS NOT NULL AND fa.status IN ('ACTIVE', 'MAINTENANCE')");
  const rows = db.sqlite
    .prepare(
      `SELECT m.*, fa.asset_code, fa.name AS asset_name, u.name AS created_by_name
       FROM asset_maintenance m JOIN fixed_assets fa ON fa.id = m.asset_id LEFT JOIN users u ON u.id = m.created_by
       WHERE ${clauses.join(' AND ')}
       ORDER BY ${filters.upcoming ? 'm.next_due_date ASC' : 'm.maintenance_date DESC, m.created_at DESC'} LIMIT 1000`,
    )
    .all(...params) as any[];
  return rows.map((row) => ({
    id: row.id,
    assetId: row.asset_id,
    assetCode: row.asset_code,
    assetName: row.asset_name,
    maintenanceDate: row.maintenance_date,
    maintenanceType: row.maintenance_type,
    description: row.description,
    vendor: row.vendor,
    cost: row.cost,
    nextDueDate: row.next_due_date,
    createdAt: row.created_at,
    createdByName: row.created_by_name ?? null,
  }));
}

// ---------------------------------------------------------------------------
// depreciation runs
// ---------------------------------------------------------------------------

export type PendingDepreciation = {
  assetId: string;
  assetCode: string;
  assetName: string;
  categoryName: string;
  periods: { period: string; amount: number; accumulatedAfter: number; bookValueAfter: number }[];
  total: number;
};

function pendingFor(row: AssetRow, uptoPeriod: string): PendingDepreciation['periods'] {
  const policy = policyOf(row);
  const out: PendingDepreciation['periods'] = [];
  let accumulated = row.opening_accumulated_depreciation + row.posted_depreciation;
  let period = nextPeriodFor(row);
  for (let guard = 0; period <= uptoPeriod && guard < 1200; guard += 1) {
    const amount = chargeForPeriod(policy, period, accumulated);
    if (amount <= 0) break;
    accumulated += amount;
    out.push({ period, amount, accumulatedAfter: accumulated, bookValueAfter: row.acquisition_cost - accumulated });
    period = addMonths(period, 1);
  }
  return out;
}

function eligibleRows(db: AppDatabase, assetId?: string): AssetRow[] {
  const params: string[] = [];
  let where = "fa.deleted_at IS NULL AND fa.status IN ('ACTIVE', 'MAINTENANCE')";
  if (assetId) { where += ' AND fa.id = ?'; params.push(assetId); }
  return db.sqlite.prepare(`${ASSET_SELECT} WHERE ${where} ORDER BY fa.asset_code`).all(...params) as AssetRow[];
}

function assertPeriodNotFuture(period: string): void {
  if (!isValidPeriod(period)) throw new AppError('VALIDATION', 'Periode tidak valid (format YYYY-MM)');
  if (period > currentPeriod()) throw new AppError('VALIDATION', 'Penyusutan tidak dapat diposting untuk periode yang akan datang');
}

/** Lists every unposted period up to and including `period`, per asset (nothing is written). */
export function previewDepreciation(db: AppDatabase, input: { period: string; assetId?: string }): { period: string; assets: PendingDepreciation[]; total: number; entryCount: number } {
  if (!isValidPeriod(input.period)) throw new AppError('VALIDATION', 'Periode tidak valid (format YYYY-MM)');
  const assets = eligibleRows(db, input.assetId)
    .map((row) => {
      const periods = pendingFor(row, input.period);
      return { assetId: row.id, assetCode: row.asset_code, assetName: row.name, categoryName: row.category_name, periods, total: periods.reduce((s, p) => s + p.amount, 0) };
    })
    .filter((asset) => asset.periods.length > 0);
  return {
    period: input.period,
    assets,
    total: assets.reduce((s, a) => s + a.total, 0),
    entryCount: assets.reduce((s, a) => s + a.periods.length, 0),
  };
}

function postDepreciationPeriods(db: AppDatabase, row: AssetRow, periods: PendingDepreciation['periods'], runId: string, userId: string): number {
  const insert = db.sqlite.prepare(
    `INSERT INTO asset_depreciations (id, asset_id, period, amount, accumulated_after, book_value_after, status, run_id, created_at, created_by)
     VALUES (?, ?, ?, ?, ?, ?, 'POSTED', ?, ?, ?)`,
  );
  const link = db.sqlite.prepare('UPDATE asset_depreciations SET journal_entry_id = ? WHERE id = ?');
  let total = 0;
  for (const item of periods) {
    const id = randomUUID();
    try {
      insert.run(id, row.id, item.period, item.amount, item.accumulatedAfter, item.bookValueAfter, runId, Date.now(), userId);
    } catch (error) {
      if (isUniqueError(error)) throw new AppError('CONFLICT', `Penyusutan ${row.asset_code} periode ${item.period} sudah diposting`);
      throw error;
    }
    const journalId = postJournal(db, {
      entryDate: dateToMillis(periodEndDate(item.period)),
      description: `Penyusutan ${item.period} — ${row.asset_code} ${row.name}`,
      sourceType: ASSET_JOURNAL_SOURCE.DEPRECIATION,
      sourceId: id,
      userId,
      lines: [
        { accountCode: ASSET_ACCOUNTS.DEPRECIATION_EXPENSE, debit: item.amount, memo: row.asset_code },
        { accountCode: ASSET_ACCOUNTS.ACCUMULATED_DEPRECIATION, credit: item.amount, memo: row.asset_code },
      ],
    });
    link.run(journalId, id);
    total += item.amount;
  }
  return total;
}

export type DepreciationRunResult = { runId: string; period: string; assetsProcessed: number; entriesPosted: number; totalAmount: number };

/**
 * Posts depreciation for every eligible asset for all unposted periods up to `period` (catch-up).
 * Idempotent: running the same period twice posts nothing the second time.
 */
export function runDepreciation(db: AppDatabase, input: { period: string; assetId?: string; userId: string }): DepreciationRunResult {
  assertPeriodNotFuture(input.period);
  const runId = randomUUID();
  let assetsProcessed = 0;
  let entriesPosted = 0;
  let totalAmount = 0;
  const run = db.sqlite.transaction(() => {
    for (const row of eligibleRows(db, input.assetId)) {
      const periods = pendingFor(row, input.period);
      if (periods.length === 0) continue;
      totalAmount += postDepreciationPeriods(db, row, periods, runId, input.userId);
      assetsProcessed += 1;
      entriesPosted += periods.length;
    }
    if (entriesPosted > 0) {
      logAudit(db, { userId: input.userId, action: 'asset.depreciation_run', entity: 'depreciation_run', entityId: runId, detail: JSON.stringify({ period: input.period, assetsProcessed, entriesPosted, totalAmount }) });
    }
  });
  run();
  return { runId, period: input.period, assetsProcessed, entriesPosted, totalAmount };
}

export type DepreciationHistoryRecord = {
  id: string;
  assetId: string;
  assetCode: string;
  assetName: string;
  categoryName: string;
  period: string;
  amount: number;
  accumulatedAfter: number;
  bookValueAfter: number;
  status: string;
  journalEntryNumber: string | null;
  createdAt: number;
};

export function listDepreciationHistory(db: AppDatabase, filters: { assetId?: string; startPeriod?: string; endPeriod?: string; categoryId?: string } = {}): DepreciationHistoryRecord[] {
  const clauses = ["d.status = 'POSTED'"];
  const params: string[] = [];
  if (filters.assetId) { clauses.push('d.asset_id = ?'); params.push(filters.assetId); }
  if (filters.startPeriod) { clauses.push('d.period >= ?'); params.push(filters.startPeriod); }
  if (filters.endPeriod) { clauses.push('d.period <= ?'); params.push(filters.endPeriod); }
  if (filters.categoryId) { clauses.push('fa.category_id = ?'); params.push(filters.categoryId); }
  const rows = db.sqlite
    .prepare(
      `SELECT d.*, fa.asset_code, fa.name AS asset_name, ac.name AS category_name, je.entry_number
       FROM asset_depreciations d
       JOIN fixed_assets fa ON fa.id = d.asset_id
       JOIN asset_categories ac ON ac.id = fa.category_id
       LEFT JOIN journal_entries je ON je.id = d.journal_entry_id
       WHERE ${clauses.join(' AND ')}
       ORDER BY d.period DESC, fa.asset_code LIMIT 5000`,
    )
    .all(...params) as any[];
  return rows.map((row) => ({
    id: row.id,
    assetId: row.asset_id,
    assetCode: row.asset_code,
    assetName: row.asset_name,
    categoryName: row.category_name,
    period: row.period,
    amount: row.amount,
    accumulatedAfter: row.accumulated_after,
    bookValueAfter: row.book_value_after,
    status: row.status,
    journalEntryNumber: row.entry_number ?? null,
    createdAt: row.created_at,
  }));
}

// ---------------------------------------------------------------------------
// disposal / retirement
// ---------------------------------------------------------------------------

export type DisposalRecord = {
  id: string;
  assetId: string;
  assetCode: string;
  assetName: string;
  categoryName: string;
  disposalNumber: string;
  disposalDate: string;
  disposalType: DisposalType;
  proceeds: number;
  proceedsAccount: string | null;
  acquisitionCost: number;
  accumulatedDepreciation: number;
  bookValue: number;
  gainLoss: number;
  buyer: string | null;
  reason: string;
  journalEntryNumber: string | null;
  createdAt: number;
  createdByName: string | null;
};

function nextDisposalNumber(db: AppDatabase, date: string): string {
  const prefix = `DSP-${date.slice(0, 7).replace('-', '')}-`;
  const row = db.sqlite
    .prepare('SELECT disposal_number FROM asset_disposals WHERE disposal_number LIKE ? ORDER BY disposal_number DESC LIMIT 1')
    .get(`${prefix}%`) as { disposal_number: string } | undefined;
  const serial = row ? (Number(row.disposal_number.slice(prefix.length)) || 0) + 1 : 1;
  return `${prefix}${String(serial).padStart(4, '0')}`;
}

/**
 * Sells, writes off or retires an asset. Outstanding depreciation is first posted up to the
 * month before the disposal month, then depreciation stops permanently.
 */
export function disposeAsset(
  db: AppDatabase,
  input: { assetId: string; disposalDate: string; disposalType: DisposalType; proceeds?: number; proceedsAccount?: 'CASH' | 'BANK'; buyer?: string; reason: string; userId: string },
): DisposalRecord {
  const row = getAssetRow(db, input.assetId);
  assertModifiable(row);
  if (!DISPOSAL_TYPES.includes(input.disposalType)) throw new AppError('VALIDATION', 'Jenis pelepasan tidak valid');
  const date = requireDate(input.disposalDate, 'Tanggal pelepasan');
  if (date > todayIso()) throw new AppError('VALIDATION', 'Tanggal pelepasan tidak boleh di masa depan');
  if (date < row.acquisition_date) throw new AppError('VALIDATION', 'Tanggal pelepasan tidak boleh sebelum tanggal perolehan');
  if (row.origin === 'OLD' && periodOf(date) < row.opening_period) throw new AppError('VALIDATION', 'Tanggal pelepasan tidak boleh sebelum tanggal mulai pembukuan');
  const disposalPeriod = periodOf(date);
  if (row.last_period && row.last_period > disposalPeriod) {
    throw new AppError('VALIDATION', `Penyusutan sudah diposting sampai ${row.last_period}. Tanggal pelepasan harus pada/ setelah periode tersebut.`);
  }
  const proceeds = input.disposalType === 'SALE' ? requireMoney(input.proceeds ?? 0, 'Harga jual aset') : 0;
  if (input.disposalType !== 'SALE' && (input.proceeds ?? 0) > 0) throw new AppError('VALIDATION', 'Hasil pelepasan hanya untuk penjualan aset');
  const proceedsAccount = proceeds > 0 ? (input.proceedsAccount ?? 'CASH') : null;
  if (proceedsAccount && proceedsAccount !== 'CASH' && proceedsAccount !== 'BANK') throw new AppError('VALIDATION', 'Akun penerimaan tidak valid');
  const reason = (input.reason ?? '').trim();
  if (reason.length < 3) throw new AppError('VALIDATION', 'Alasan pelepasan wajib diisi');

  const id = randomUUID();
  const run = db.sqlite.transaction(() => {
    // catch-up depreciation through the month before disposal (never into the future)
    const catchUpTo = addMonths(disposalPeriod, -1) < currentPeriod() ? addMonths(disposalPeriod, -1) : currentPeriod();
    const pending = pendingFor(row, catchUpTo);
    if (pending.length) postDepreciationPeriods(db, row, pending, `disposal:${id}`, input.userId);
    const fresh = getAssetRow(db, row.id);
    const accumulated = fresh.opening_accumulated_depreciation + fresh.posted_depreciation;
    const book = fresh.acquisition_cost - accumulated;
    const gainLoss = proceeds - book;
    const disposalNumber = nextDisposalNumber(db, date);

    const lines: JournalLineInput[] = [];
    if (proceeds > 0) lines.push({ accountCode: proceedsAccount === 'BANK' ? ASSET_ACCOUNTS.BANK : ASSET_ACCOUNTS.CASH, debit: proceeds, memo: input.buyer ?? undefined });
    if (accumulated > 0) lines.push({ accountCode: ASSET_ACCOUNTS.ACCUMULATED_DEPRECIATION, debit: accumulated, memo: fresh.asset_code });
    if (gainLoss < 0) lines.push({ accountCode: ASSET_ACCOUNTS.DISPOSAL_LOSS, debit: -gainLoss, memo: fresh.asset_code });
    lines.push({ accountCode: ASSET_ACCOUNTS.FIXED_ASSET, credit: fresh.acquisition_cost, memo: fresh.asset_code });
    if (gainLoss > 0) lines.push({ accountCode: ASSET_ACCOUNTS.DISPOSAL_GAIN, credit: gainLoss, memo: fresh.asset_code });

    db.sqlite
      .prepare(
        `INSERT INTO asset_disposals (id, asset_id, disposal_number, disposal_date, disposal_type, proceeds, proceeds_account, acquisition_cost,
           accumulated_depreciation, book_value, gain_loss, buyer, reason, created_at, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(id, fresh.id, disposalNumber, date, input.disposalType, proceeds, proceedsAccount, fresh.acquisition_cost, accumulated, book, gainLoss, cleanText(input.buyer, 200), reason.slice(0, 500), Date.now(), input.userId);
    const journalId = postJournal(db, {
      entryDate: dateToMillis(date),
      description: `${input.disposalType === 'SALE' ? 'Penjualan' : input.disposalType === 'RETIREMENT' ? 'Penghentian' : 'Penghapusan'} aset ${fresh.asset_code} — ${fresh.name}`,
      sourceType: ASSET_JOURNAL_SOURCE.DISPOSAL,
      sourceId: id,
      userId: input.userId,
      lines,
    });
    db.sqlite.prepare('UPDATE asset_disposals SET journal_entry_id = ? WHERE id = ?').run(journalId, id);
    const status: AssetStatus = input.disposalType === 'RETIREMENT' ? 'RETIRED' : 'DISPOSED';
    db.sqlite.prepare('UPDATE fixed_assets SET status = ?, updated_at = ? WHERE id = ?').run(status, Date.now(), fresh.id);
    recordMovement(db, {
      assetId: fresh.id,
      type: input.disposalType === 'RETIREMENT' ? 'RETIREMENT' : 'DISPOSAL',
      date,
      fromLocation: fresh.location,
      fromPerson: fresh.responsible_person,
      reason,
      detail: { disposalNumber, proceeds, accumulated, bookValue: book, gainLoss, journalId },
      userId: input.userId,
    });
    logAudit(db, { userId: input.userId, action: 'asset.disposed', entity: 'fixed_asset', entityId: fresh.id, detail: JSON.stringify({ disposalNumber, type: input.disposalType, proceeds, bookValue: book, gainLoss, journalId }) });
  });
  run();
  const created = listDisposals(db, {}).find((d) => d.id === id);
  if (!created) throw new AppError('INTERNAL', 'Pelepasan gagal disimpan');
  return created;
}

export function listDisposals(db: AppDatabase, filters: { startDate?: string; endDate?: string; categoryId?: string; disposalType?: DisposalType }): DisposalRecord[] {
  const clauses = ['1 = 1'];
  const params: string[] = [];
  if (filters.startDate) { clauses.push('ad.disposal_date >= ?'); params.push(filters.startDate); }
  if (filters.endDate) { clauses.push('ad.disposal_date <= ?'); params.push(filters.endDate); }
  if (filters.categoryId) { clauses.push('fa.category_id = ?'); params.push(filters.categoryId); }
  if (filters.disposalType) { clauses.push('ad.disposal_type = ?'); params.push(filters.disposalType); }
  const rows = db.sqlite
    .prepare(
      `SELECT ad.*, fa.asset_code, fa.name AS asset_name, ac.name AS category_name, je.entry_number, u.name AS created_by_name
       FROM asset_disposals ad
       JOIN fixed_assets fa ON fa.id = ad.asset_id
       JOIN asset_categories ac ON ac.id = fa.category_id
       LEFT JOIN journal_entries je ON je.id = ad.journal_entry_id
       LEFT JOIN users u ON u.id = ad.created_by
       WHERE ${clauses.join(' AND ')}
       ORDER BY ad.disposal_date DESC, ad.created_at DESC`,
    )
    .all(...params) as any[];
  return rows.map((row) => ({
    id: row.id,
    assetId: row.asset_id,
    assetCode: row.asset_code,
    assetName: row.asset_name,
    categoryName: row.category_name,
    disposalNumber: row.disposal_number,
    disposalDate: row.disposal_date,
    disposalType: row.disposal_type,
    proceeds: row.proceeds,
    proceedsAccount: row.proceeds_account,
    acquisitionCost: row.acquisition_cost,
    accumulatedDepreciation: row.accumulated_depreciation,
    bookValue: row.book_value,
    gainLoss: row.gain_loss,
    buyer: row.buyer,
    reason: row.reason,
    journalEntryNumber: row.entry_number ?? null,
    createdAt: row.created_at,
    createdByName: row.created_by_name ?? null,
  }));
}

/** Preview of the disposal outcome (book value, gain/loss) without writing anything. */
export function previewDisposal(db: AppDatabase, input: { assetId: string; disposalDate: string; proceeds?: number }): { accumulatedDepreciation: number; bookValue: number; gainLoss: number; catchUpPeriods: number; catchUpAmount: number } {
  const row = getAssetRow(db, input.assetId);
  const date = requireDate(input.disposalDate, 'Tanggal pelepasan');
  const disposalPeriod = periodOf(date);
  const catchUpTo = addMonths(disposalPeriod, -1) < currentPeriod() ? addMonths(disposalPeriod, -1) : currentPeriod();
  const pending = DEPRECIABLE_STATUSES.includes(row.status) ? pendingFor(row, catchUpTo) : [];
  const catchUpAmount = pending.reduce((s, p) => s + p.amount, 0);
  const accumulated = row.opening_accumulated_depreciation + row.posted_depreciation + catchUpAmount;
  const book = row.acquisition_cost - accumulated;
  return { accumulatedDepreciation: accumulated, bookValue: book, gainLoss: Math.round(Number(input.proceeds) || 0) - book, catchUpPeriods: pending.length, catchUpAmount };
}

// ---------------------------------------------------------------------------
// documents
// ---------------------------------------------------------------------------

export type AssetDocumentRecord = { id: string; assetId: string; docType: DocumentType; fileName: string; storedPath: string; mimeType: string | null; sizeBytes: number; createdAt: number; createdByName: string | null };

export function addAssetDocument(
  db: AppDatabase,
  input: { assetId: string; docType: DocumentType; fileName: string; storedPath: string; mimeType?: string; sizeBytes: number; userId: string },
): AssetDocumentRecord {
  const row = getAssetRow(db, input.assetId);
  if (!DOCUMENT_TYPES.includes(input.docType)) throw new AppError('VALIDATION', 'Jenis dokumen tidak valid');
  const id = randomUUID();
  const run = db.sqlite.transaction(() => {
    db.sqlite
      .prepare(
        `INSERT INTO asset_documents (id, asset_id, doc_type, file_name, stored_path, mime_type, size_bytes, created_at, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(id, row.id, input.docType, input.fileName.slice(0, 255), input.storedPath, input.mimeType ?? null, input.sizeBytes, Date.now(), input.userId);
    recordMovement(db, { assetId: row.id, type: 'DOCUMENT', reason: `Dokumen ditambahkan: ${input.fileName}`, detail: { documentId: id, docType: input.docType }, userId: input.userId });
    logAudit(db, { userId: input.userId, action: 'asset.document_added', entity: 'fixed_asset', entityId: row.id, detail: JSON.stringify({ documentId: id, fileName: input.fileName }) });
  });
  run();
  const created = listAssetDocuments(db, row.id).find((d) => d.id === id);
  if (!created) throw new AppError('INTERNAL', 'Dokumen gagal disimpan');
  return created;
}

export function listAssetDocuments(db: AppDatabase, assetId: string): AssetDocumentRecord[] {
  const rows = db.sqlite
    .prepare(
      `SELECT d.*, u.name AS created_by_name FROM asset_documents d LEFT JOIN users u ON u.id = d.created_by
       WHERE d.asset_id = ? AND d.deleted_at IS NULL ORDER BY d.created_at DESC`,
    )
    .all(assetId) as any[];
  return rows.map((row) => ({
    id: row.id,
    assetId: row.asset_id,
    docType: row.doc_type,
    fileName: row.file_name,
    storedPath: row.stored_path,
    mimeType: row.mime_type,
    sizeBytes: row.size_bytes,
    createdAt: row.created_at,
    createdByName: row.created_by_name ?? null,
  }));
}

export function getAssetDocument(db: AppDatabase, documentId: string): AssetDocumentRecord {
  const row = db.sqlite.prepare('SELECT asset_id FROM asset_documents WHERE id = ? AND deleted_at IS NULL').get(documentId) as { asset_id: string } | undefined;
  const doc = row ? listAssetDocuments(db, row.asset_id).find((d) => d.id === documentId) : undefined;
  if (!doc) throw new AppError('NOT_FOUND', 'Dokumen tidak ditemukan');
  return doc;
}

/** Soft delete: the row and file stay for the audit trail. */
export function removeAssetDocument(db: AppDatabase, input: { documentId: string; userId: string }): void {
  const doc = getAssetDocument(db, input.documentId);
  const run = db.sqlite.transaction(() => {
    db.sqlite.prepare('UPDATE asset_documents SET deleted_at = ? WHERE id = ?').run(Date.now(), doc.id);
    recordMovement(db, { assetId: doc.assetId, type: 'DOCUMENT', reason: `Dokumen dihapus: ${doc.fileName}`, detail: { documentId: doc.id }, userId: input.userId });
    logAudit(db, { userId: input.userId, action: 'asset.document_removed', entity: 'fixed_asset', entityId: doc.assetId, detail: JSON.stringify({ documentId: doc.id, fileName: doc.fileName }) });
  });
  run();
}

// ---------------------------------------------------------------------------
// detail, movements, purchase invoice lookup
// ---------------------------------------------------------------------------

export type AssetMovementRecord = {
  id: string;
  assetId: string;
  assetCode: string;
  assetName: string;
  movementType: string;
  movementDate: string;
  fromLocation: string | null;
  toLocation: string | null;
  fromPerson: string | null;
  toPerson: string | null;
  reason: string | null;
  detail: string | null;
  createdAt: number;
  createdByName: string | null;
};

export function listAssetMovements(db: AppDatabase, filters: { assetId?: string; startDate?: string; endDate?: string; movementType?: string; location?: string } = {}): AssetMovementRecord[] {
  const clauses = ['fa.deleted_at IS NULL'];
  const params: string[] = [];
  if (filters.assetId) { clauses.push('m.asset_id = ?'); params.push(filters.assetId); }
  if (filters.startDate) { clauses.push('m.movement_date >= ?'); params.push(filters.startDate); }
  if (filters.endDate) { clauses.push('m.movement_date <= ?'); params.push(filters.endDate); }
  if (filters.movementType) { clauses.push('m.movement_type = ?'); params.push(filters.movementType); }
  if (filters.location) { clauses.push('(m.from_location = ? OR m.to_location = ?)'); params.push(filters.location, filters.location); }
  const rows = db.sqlite
    .prepare(
      `SELECT m.*, fa.asset_code, fa.name AS asset_name, u.name AS created_by_name
       FROM asset_movements m JOIN fixed_assets fa ON fa.id = m.asset_id LEFT JOIN users u ON u.id = m.created_by
       WHERE ${clauses.join(' AND ')}
       ORDER BY m.created_at DESC LIMIT 5000`,
    )
    .all(...params) as any[];
  return rows.map((row) => ({
    id: row.id,
    assetId: row.asset_id,
    assetCode: row.asset_code,
    assetName: row.asset_name,
    movementType: row.movement_type,
    movementDate: row.movement_date,
    fromLocation: row.from_location,
    toLocation: row.to_location,
    fromPerson: row.from_person,
    toPerson: row.to_person,
    reason: row.reason,
    detail: row.detail,
    createdAt: row.created_at,
    createdByName: row.created_by_name ?? null,
  }));
}

export type AssetDetail = {
  asset: AssetRecord;
  schedule: (ScheduleRow & { posted: boolean; opening: boolean })[];
  depreciations: DepreciationHistoryRecord[];
  movements: AssetMovementRecord[];
  maintenance: MaintenanceRecord[];
  documents: AssetDocumentRecord[];
  disposal: DisposalRecord | null;
  journals: JournalEntryRecord[];
};

export function getAssetDetail(db: AppDatabase, assetId: string): AssetDetail {
  const row = getAssetRow(db, assetId);
  const asset = toRecord(row);
  const depreciations = listDepreciationHistory(db, { assetId });
  // Ledger truth first (opening balance + posted periods), then the projection from there.
  const schedule: AssetDetail['schedule'] = [];
  if (row.origin === 'OLD' && row.opening_accumulated_depreciation > 0) {
    schedule.push({
      period: `s.d. ${addMonths(row.opening_period, -1)}`,
      charge: row.opening_accumulated_depreciation,
      accumulated: row.opening_accumulated_depreciation,
      bookValue: row.acquisition_cost - row.opening_accumulated_depreciation,
      posted: true,
      opening: true,
    });
  }
  for (const d of [...depreciations].sort((a, b) => a.period.localeCompare(b.period))) {
    schedule.push({ period: d.period, charge: d.amount, accumulated: d.accumulatedAfter, bookValue: d.bookValueAfter, posted: true, opening: false });
  }
  if (DEPRECIABLE_STATUSES.includes(row.status)) {
    for (const p of pendingFor(row, '9999-12')) {
      schedule.push({ period: p.period, charge: p.amount, accumulated: p.accumulatedAfter, bookValue: p.bookValueAfter, posted: false, opening: false });
    }
  }
  const disposal = listDisposals(db, {}).find((d) => d.assetId === assetId) ?? null;
  const sourceIds = [assetId, ...depreciations.map((d) => d.id), ...(disposal ? [disposal.id] : [])];
  const journals = sourceIds.flatMap((sourceId) => listJournalEntries(db, { sourceId })).sort((a, b) => a.createdAt - b.createdAt);
  return {
    asset,
    schedule,
    depreciations,
    movements: listAssetMovements(db, { assetId }),
    maintenance: listMaintenance(db, { assetId }),
    documents: listAssetDocuments(db, assetId),
    disposal,
    journals,
  };
}

export type PurchaseInvoiceLine = {
  invoiceId: string;
  invoiceNumber: string;
  invoiceDate: number;
  supplierId: string;
  supplierName: string | null;
  itemId: string;
  description: string;
  productId: string | null;
  quantity: number;
  unitPrice: number;
  subtotal: number;
  linkedAssets: number;
  remaining: number;
};

/** Supplier invoice lines that can still be registered as fixed assets (never auto-converted). */
export function listPurchaseInvoiceLines(db: AppDatabase, search?: string): PurchaseInvoiceLine[] {
  const params: string[] = [];
  let where = '1 = 1';
  if (search?.trim()) {
    where = '(si.invoice_number LIKE ? OR sii.description LIKE ? OR s.name LIKE ?)';
    const like = `%${search.trim()}%`;
    params.push(like, like, like);
  }
  const rows = db.sqlite
    .prepare(
      `SELECT si.id AS invoice_id, si.invoice_number, si.invoice_date, si.supplier_id, s.name AS supplier_name,
              sii.id AS item_id, sii.description, sii.product_id, sii.quantity, sii.unit_price, sii.subtotal,
              (SELECT COUNT(*) FROM fixed_assets fa WHERE fa.supplier_invoice_item_id = sii.id AND fa.deleted_at IS NULL) AS linked
       FROM supplier_invoice_items sii
       JOIN supplier_invoices si ON si.id = sii.supplier_invoice_id
       LEFT JOIN suppliers s ON s.id = si.supplier_id
       WHERE ${where}
       ORDER BY si.invoice_date DESC, si.invoice_number, sii.description LIMIT 300`,
    )
    .all(...params) as any[];
  return rows
    .map((row) => {
      const quantity = Math.max(1, Math.ceil(row.quantity));
      return {
        invoiceId: row.invoice_id,
        invoiceNumber: row.invoice_number,
        invoiceDate: row.invoice_date,
        supplierId: row.supplier_id,
        supplierName: row.supplier_name ?? null,
        itemId: row.item_id,
        description: row.description,
        productId: row.product_id ?? null,
        quantity: row.quantity,
        unitPrice: row.unit_price,
        subtotal: row.subtotal,
        linkedAssets: row.linked,
        remaining: quantity - row.linked,
      };
    })
    .filter((line) => line.remaining > 0);
}

// ---------------------------------------------------------------------------
// dashboard
// ---------------------------------------------------------------------------

export type AssetDashboard = {
  kpis: {
    totalInventoryCapital: number;
    inventorySkuCount: number;
    totalAcquisitionCost: number;
    totalAccumulatedDepreciation: number;
    totalBookValue: number;
    oldAssets: number;
    newAssets: number;
    activeAssets: number;
    retiredAssets: number;
    depreciationThisYear: number;
    pendingDepreciationPeriods: number;
  };
  byCategory: { categoryId: string; categoryName: string; count: number; acquisitionCost: number; accumulatedDepreciation: number; bookValue: number }[];
  depreciationByYear: { year: string; actual: number; projected: number }[];
  bookValueTrend: { period: string; acquisitionCost: number; bookValue: number }[];
  composition: { origin: AssetOrigin; count: number; acquisitionCost: number; bookValue: number }[];
  topAssets: AssetRecord[];
  nearingEndOfLife: AssetRecord[];
  upcomingMaintenance: MaintenanceRecord[];
};

export function getAssetDashboard(db: AppDatabase): AssetDashboard {
  const all = listAssets(db);
  const inService = all.filter((a) => DEPRECIABLE_STATUSES.includes(a.status));
  const inventory = getInventoryValuation(db);
  const thisPeriod = currentPeriod();
  const thisYear = thisPeriod.slice(0, 4);

  const byCategoryMap = new Map<string, AssetDashboard['byCategory'][number]>();
  for (const asset of inService) {
    const entry = byCategoryMap.get(asset.categoryId) ?? { categoryId: asset.categoryId, categoryName: asset.categoryName, count: 0, acquisitionCost: 0, accumulatedDepreciation: 0, bookValue: 0 };
    entry.count += 1;
    entry.acquisitionCost += asset.acquisitionCost;
    entry.accumulatedDepreciation += asset.accumulatedDepreciation;
    entry.bookValue += asset.bookValue;
    byCategoryMap.set(asset.categoryId, entry);
  }

  // Actual (posted) depreciation per year + projection for the next years from the live schedule.
  const actualRows = db.sqlite
    .prepare("SELECT substr(period, 1, 4) AS year, SUM(amount) AS total FROM asset_depreciations WHERE status = 'POSTED' GROUP BY year")
    .all() as { year: string; total: number }[];
  const years = new Map<string, { actual: number; projected: number }>();
  for (const r of actualRows) years.set(r.year, { actual: r.total, projected: 0 });
  const horizon = String(Number(thisYear) + 4);
  for (const row of eligibleRows(db)) {
    const pending = pendingFor(row, `${horizon}-12`);
    for (const p of pending) {
      const year = p.period.slice(0, 4);
      const entry = years.get(year) ?? { actual: 0, projected: 0 };
      entry.projected += p.amount;
      years.set(year, entry);
    }
  }
  const depreciationByYear = [...years.entries()]
    .map(([year, v]) => ({ year, ...v }))
    .filter((r) => r.year >= String(Number(thisYear) - 4))
    .sort((a, b) => a.year.localeCompare(b.year));

  // Book value at the end of each of the last 12 periods (ledger-based: opening + posted).
  const deps = db.sqlite.prepare("SELECT asset_id, period, amount FROM asset_depreciations WHERE status = 'POSTED'").all() as { asset_id: string; period: string; amount: number }[];
  const depsByAsset = new Map<string, { period: string; amount: number }[]>();
  for (const d of deps) depsByAsset.set(d.asset_id, [...(depsByAsset.get(d.asset_id) ?? []), d]);
  const bookValueTrend: AssetDashboard['bookValueTrend'] = [];
  for (let i = 11; i >= 0; i -= 1) {
    const period = addMonths(thisPeriod, -i);
    let cost = 0;
    let book = 0;
    for (const asset of all) {
      const recognisedFrom = asset.origin === 'OLD' ? asset.openingPeriod : periodOf(asset.acquisitionDate);
      if (recognisedFrom > period) continue;
      if (asset.disposalDate && periodOf(asset.disposalDate) <= period) continue;
      const posted = (depsByAsset.get(asset.id) ?? []).filter((d) => d.period <= period).reduce((s, d) => s + d.amount, 0);
      cost += asset.acquisitionCost;
      book += asset.acquisitionCost - asset.openingAccumulatedDepreciation - posted;
    }
    bookValueTrend.push({ period, acquisitionCost: cost, bookValue: book });
  }

  const composition = (['OLD', 'NEW'] as const).map((origin) => {
    const list = inService.filter((a) => a.origin === origin);
    return { origin, count: list.length, acquisitionCost: list.reduce((s, a) => s + a.acquisitionCost, 0), bookValue: list.reduce((s, a) => s + a.bookValue, 0) };
  });

  const pending = previewDepreciation(db, { period: thisPeriod });

  return {
    kpis: {
      totalInventoryCapital: Math.round(inventory.totalCostValue),
      inventorySkuCount: inventory.totalItems,
      totalAcquisitionCost: inService.reduce((s, a) => s + a.acquisitionCost, 0),
      totalAccumulatedDepreciation: inService.reduce((s, a) => s + a.accumulatedDepreciation, 0),
      totalBookValue: inService.reduce((s, a) => s + a.bookValue, 0),
      oldAssets: all.filter((a) => a.origin === 'OLD').length,
      newAssets: all.filter((a) => a.origin === 'NEW').length,
      activeAssets: inService.length,
      retiredAssets: all.length - inService.length,
      depreciationThisYear: (years.get(thisYear)?.actual ?? 0),
      pendingDepreciationPeriods: pending.entryCount,
    },
    byCategory: [...byCategoryMap.values()].sort((a, b) => b.bookValue - a.bookValue),
    depreciationByYear,
    bookValueTrend,
    composition,
    topAssets: [...inService].sort((a, b) => b.bookValue - a.bookValue).slice(0, 10),
    nearingEndOfLife: inService
      .filter((a) => !a.fullyDepreciated && a.remainingLifeMonths > 0 && a.remainingLifeMonths <= 12)
      .sort((a, b) => a.remainingLifeMonths - b.remainingLifeMonths)
      .slice(0, 10),
    upcomingMaintenance: listMaintenance(db, { upcoming: true }).filter((m) => m.nextDueDate && m.nextDueDate >= todayIso()).slice(0, 10),
  };
}

export { DEFAULT_RATE_BP };
