/**
 * Inventory & Asset reports. Every report is built from the database (never from client data)
 * into one tabular shape that the UI renders and exports to PDF / Excel / CSV.
 */
import type { AppDatabase } from '../db/open';
import { AppError } from '../errors';
import { currentPeriod, isValidDate, periodOf } from './depreciation';
import {
  listAssetMovements,
  listAssets,
  listDepreciationHistory,
  listDisposals,
  previewDepreciation,
  type AssetRecord,
  type AssetStatus,
} from './fixed-assets';
import { getOpnameValuation, getStockValuation, listStockOpnames } from './inventory';

export const ASSET_REPORT_TYPES = [
  'stock-valuation',
  'stock-opname',
  'old-asset-register',
  'new-asset-register',
  'fixed-asset-register',
  'depreciation-schedule',
  'accumulated-depreciation',
  'book-value',
  'asset-movement',
  'asset-disposal',
] as const;
export type AssetReportType = (typeof ASSET_REPORT_TYPES)[number];

/** Stock reports need inventory:read, the rest asset:read. */
export const STOCK_REPORT_TYPES: AssetReportType[] = ['stock-valuation', 'stock-opname'];

export type ReportColumn = { key: string; label: string; type: 'text' | 'money' | 'number' | 'date' | 'percent' };
export type AssetReport = {
  type: AssetReportType;
  title: string;
  subtitle: string;
  columns: ReportColumn[];
  rows: Record<string, string | number | null>[];
  totals: Record<string, number>;
};

export type ReportFilters = {
  startDate?: string;
  endDate?: string;
  categoryId?: string;
  location?: string;
  status?: AssetStatus | 'INACTIVE';
  opnameId?: string;
};

const STATUS_LABEL: Record<string, string> = { ACTIVE: 'Aktif', MAINTENANCE: 'Perbaikan', DISPOSED: 'Dilepas', RETIRED: 'Dihentikan' };
const ORIGIN_LABEL: Record<string, string> = { OLD: 'Inventaris Lama', NEW: 'Inventaris Baru' };
const METHOD_LABEL: Record<string, string> = { STRAIGHT_LINE: 'Garis Lurus', DECLINING_BALANCE: 'Saldo Menurun' };
const MOVEMENT_LABEL: Record<string, string> = {
  REGISTER: 'Registrasi', EDIT: 'Perubahan Data', TRANSFER: 'Mutasi Lokasi/PJ', STATUS: 'Perubahan Status',
  OPENING_CORRECTION: 'Koreksi Saldo Awal', MAINTENANCE: 'Pemeliharaan', DISPOSAL: 'Pelepasan', RETIREMENT: 'Penghentian', DOCUMENT: 'Dokumen',
};
const DISPOSAL_LABEL: Record<string, string> = { SALE: 'Penjualan', WRITE_OFF: 'Penghapusan', RETIREMENT: 'Penghentian' };

function validDateOrUndefined(value: string | undefined, label: string): string | undefined {
  if (!value) return undefined;
  if (!isValidDate(value)) throw new AppError('VALIDATION', `${label} tidak valid`);
  return value;
}

function sum(rows: Record<string, string | number | null>[], key: string): number {
  return rows.reduce((s, r) => s + (typeof r[key] === 'number' ? (r[key] as number) : 0), 0);
}

function periodText(filters: ReportFilters): string {
  if (filters.startDate && filters.endDate) return `Periode ${filters.startDate} s.d. ${filters.endDate}`;
  if (filters.endDate) return `Per ${filters.endDate}`;
  if (filters.startDate) return `Sejak ${filters.startDate}`;
  return 'Semua periode';
}

function filterAssets(db: AppDatabase, filters: ReportFilters, origin?: 'OLD' | 'NEW'): AssetRecord[] {
  return listAssets(db, { origin, status: filters.status, categoryId: filters.categoryId, location: filters.location });
}

function registerReport(db: AppDatabase, filters: ReportFilters, type: AssetReportType, origin?: 'OLD' | 'NEW'): AssetReport {
  const assets = filterAssets(db, filters, origin).filter((a) => {
    if (filters.startDate && a.acquisitionDate < filters.startDate) return false;
    if (filters.endDate && a.acquisitionDate > filters.endDate) return false;
    return true;
  });
  const rows = assets.map((a) => ({
    assetCode: a.assetCode,
    name: a.name,
    category: a.categoryName,
    origin: ORIGIN_LABEL[a.origin] ?? a.origin,
    brandModel: [a.brand, a.model].filter(Boolean).join(' / ') || '-',
    serialNumber: a.serialNumber ?? '-',
    location: a.location ?? '-',
    responsible: a.responsiblePerson ?? '-',
    acquisitionDate: a.acquisitionDate,
    acquisitionCost: a.acquisitionCost,
    residualValue: a.residualValue,
    method: METHOD_LABEL[a.depreciationMethod] ?? a.depreciationMethod,
    rate: a.depreciationRatePercent,
    accumulated: a.accumulatedDepreciation,
    bookValue: a.bookValue,
    status: STATUS_LABEL[a.status] ?? a.status,
    ...(origin === 'NEW' ? { supplier: a.supplierName ?? '-', invoice: a.purchaseInvoiceNumber ?? '-' } : {}),
    ...(origin === 'OLD' ? { openingPeriod: a.openingPeriod, openingAccumulated: a.openingAccumulatedDepreciation } : {}),
  }));
  const titles: Record<string, string> = {
    'old-asset-register': 'Register Inventaris Lama',
    'new-asset-register': 'Register Inventaris Baru',
    'fixed-asset-register': 'Register Aset Tetap',
  };
  const columns: ReportColumn[] = [
    { key: 'assetCode', label: 'Kode Aset', type: 'text' },
    { key: 'name', label: 'Nama Aset', type: 'text' },
    { key: 'category', label: 'Kategori', type: 'text' },
    ...(origin ? [] : [{ key: 'origin', label: 'Jenis', type: 'text' } as ReportColumn]),
    { key: 'brandModel', label: 'Merek / Model', type: 'text' },
    { key: 'serialNumber', label: 'No. Seri', type: 'text' },
    { key: 'location', label: 'Lokasi', type: 'text' },
    { key: 'responsible', label: 'Penanggung Jawab', type: 'text' },
    { key: 'acquisitionDate', label: 'Tgl Perolehan', type: 'date' },
    ...(origin === 'NEW' ? [{ key: 'supplier', label: 'Pemasok', type: 'text' } as ReportColumn, { key: 'invoice', label: 'No. Faktur', type: 'text' } as ReportColumn] : []),
    { key: 'acquisitionCost', label: 'Harga Perolehan', type: 'money' },
    { key: 'residualValue', label: 'Nilai Residu', type: 'money' },
    { key: 'method', label: 'Metode', type: 'text' },
    { key: 'rate', label: 'Tarif %', type: 'percent' },
    ...(origin === 'OLD' ? [{ key: 'openingPeriod', label: 'Mulai Pembukuan', type: 'text' } as ReportColumn, { key: 'openingAccumulated', label: 'Akum. Saldo Awal', type: 'money' } as ReportColumn] : []),
    { key: 'accumulated', label: 'Akum. Penyusutan', type: 'money' },
    { key: 'bookValue', label: 'Nilai Buku', type: 'money' },
    { key: 'status', label: 'Status', type: 'text' },
  ];
  return {
    type,
    title: titles[type] ?? 'Register Aset',
    subtitle: `${periodText(filters)} • ${rows.length} aset`,
    columns,
    rows,
    totals: {
      acquisitionCost: sum(rows, 'acquisitionCost'),
      residualValue: sum(rows, 'residualValue'),
      accumulated: sum(rows, 'accumulated'),
      bookValue: sum(rows, 'bookValue'),
      ...(origin === 'OLD' ? { openingAccumulated: sum(rows, 'openingAccumulated') } : {}),
    },
  };
}

/**
 * Accumulated depreciation / book value as of a date: opening balance (if recognised by then)
 * plus posted depreciation for periods ≤ the as-of period. Ledger-based, not projected.
 */
function asOfReport(db: AppDatabase, filters: ReportFilters, type: 'accumulated-depreciation' | 'book-value'): AssetReport {
  const asOf = filters.endDate ?? new Date().toISOString().slice(0, 10);
  const asOfPeriod = periodOf(asOf);
  const history = listDepreciationHistory(db, { endPeriod: asOfPeriod, categoryId: filters.categoryId });
  const postedByAsset = new Map<string, number>();
  const periodByAsset = new Map<string, number>();
  const startPeriod = filters.startDate ? periodOf(filters.startDate) : undefined;
  for (const h of history) {
    postedByAsset.set(h.assetId, (postedByAsset.get(h.assetId) ?? 0) + h.amount);
    if (!startPeriod || h.period >= startPeriod) periodByAsset.set(h.assetId, (periodByAsset.get(h.assetId) ?? 0) + h.amount);
  }
  const assets = filterAssets(db, filters).filter((a) => {
    const recognisedFrom = a.origin === 'OLD' ? a.openingPeriod : periodOf(a.acquisitionDate);
    if (recognisedFrom > asOfPeriod) return false;
    if (a.disposalDate && a.disposalDate <= asOf) return false;
    return true;
  });
  const rows = assets.map((a) => {
    const accumulated = a.openingAccumulatedDepreciation + (postedByAsset.get(a.id) ?? 0);
    return {
      assetCode: a.assetCode,
      name: a.name,
      category: a.categoryName,
      location: a.location ?? '-',
      acquisitionDate: a.acquisitionDate,
      acquisitionCost: a.acquisitionCost,
      openingAccumulated: a.openingAccumulatedDepreciation,
      periodDepreciation: periodByAsset.get(a.id) ?? 0,
      accumulated,
      bookValue: a.acquisitionCost - accumulated,
      status: STATUS_LABEL[a.status] ?? a.status,
    };
  });
  const columns: ReportColumn[] = [
    { key: 'assetCode', label: 'Kode Aset', type: 'text' },
    { key: 'name', label: 'Nama Aset', type: 'text' },
    { key: 'category', label: 'Kategori', type: 'text' },
    { key: 'location', label: 'Lokasi', type: 'text' },
    { key: 'acquisitionDate', label: 'Tgl Perolehan', type: 'date' },
    { key: 'acquisitionCost', label: 'Harga Perolehan', type: 'money' },
    { key: 'openingAccumulated', label: 'Akum. Saldo Awal', type: 'money' },
    { key: 'periodDepreciation', label: 'Penyusutan Periode', type: 'money' },
    { key: 'accumulated', label: 'Akum. Penyusutan', type: 'money' },
    { key: 'bookValue', label: 'Nilai Buku', type: 'money' },
    { key: 'status', label: 'Status', type: 'text' },
  ];
  return {
    type,
    title: type === 'book-value' ? 'Laporan Nilai Buku Aset' : 'Laporan Akumulasi Penyusutan',
    subtitle: `Per ${asOf}${filters.startDate ? ` • penyusutan periode sejak ${filters.startDate}` : ''} • ${rows.length} aset`,
    columns,
    rows,
    totals: {
      acquisitionCost: sum(rows, 'acquisitionCost'),
      openingAccumulated: sum(rows, 'openingAccumulated'),
      periodDepreciation: sum(rows, 'periodDepreciation'),
      accumulated: sum(rows, 'accumulated'),
      bookValue: sum(rows, 'bookValue'),
    },
  };
}

/** Posted rows within the period + projected rows (not yet posted) up to the end of the period. */
function scheduleReport(db: AppDatabase, filters: ReportFilters): AssetReport {
  const startPeriod = filters.startDate ? periodOf(filters.startDate) : `${currentPeriod().slice(0, 4)}-01`;
  const endPeriod = filters.endDate ? periodOf(filters.endDate) : `${currentPeriod().slice(0, 4)}-12`;
  const assetIds = new Set(filterAssets(db, filters).map((a) => a.id));
  const posted = listDepreciationHistory(db, { startPeriod, endPeriod, categoryId: filters.categoryId })
    .filter((h) => assetIds.has(h.assetId))
    .map((h) => ({ period: h.period, assetCode: h.assetCode, name: h.assetName, category: h.categoryName, amount: h.amount, accumulated: h.accumulatedAfter, bookValue: h.bookValueAfter, state: 'Diposting', journal: h.journalEntryNumber ?? '-' }));
  const projected = previewDepreciation(db, { period: endPeriod }).assets
    .filter((a) => assetIds.has(a.assetId))
    .flatMap((a) => a.periods
      .filter((p) => p.period >= startPeriod)
      .map((p) => ({ period: p.period, assetCode: a.assetCode, name: a.assetName, category: a.categoryName, amount: p.amount, accumulated: p.accumulatedAfter, bookValue: p.bookValueAfter, state: 'Proyeksi', journal: '-' })));
  const rows = [...posted, ...projected].sort((x, y) => x.period.localeCompare(y.period) || x.assetCode.localeCompare(y.assetCode));
  return {
    type: 'depreciation-schedule',
    title: 'Jadwal Penyusutan',
    subtitle: `Periode ${startPeriod} s.d. ${endPeriod} • ${posted.length} diposting, ${projected.length} proyeksi`,
    columns: [
      { key: 'period', label: 'Periode', type: 'text' },
      { key: 'assetCode', label: 'Kode Aset', type: 'text' },
      { key: 'name', label: 'Nama Aset', type: 'text' },
      { key: 'category', label: 'Kategori', type: 'text' },
      { key: 'amount', label: 'Penyusutan', type: 'money' },
      { key: 'accumulated', label: 'Akumulasi', type: 'money' },
      { key: 'bookValue', label: 'Nilai Buku', type: 'money' },
      { key: 'state', label: 'Status', type: 'text' },
      { key: 'journal', label: 'No. Jurnal', type: 'text' },
    ],
    rows,
    totals: { amount: sum(rows, 'amount') },
  };
}

function movementReport(db: AppDatabase, filters: ReportFilters): AssetReport {
  const categoryAssetIds = filters.categoryId ? new Set(filterAssets(db, filters).map((a) => a.id)) : null;
  const rows = listAssetMovements(db, { startDate: filters.startDate, endDate: filters.endDate, location: filters.location })
    .filter((m) => !categoryAssetIds || categoryAssetIds.has(m.assetId))
    .map((m) => ({
      date: m.movementDate,
      assetCode: m.assetCode,
      name: m.assetName,
      type: MOVEMENT_LABEL[m.movementType] ?? m.movementType,
      from: [m.fromLocation, m.fromPerson].filter(Boolean).join(' / ') || '-',
      to: [m.toLocation, m.toPerson].filter(Boolean).join(' / ') || '-',
      reason: m.reason ?? '-',
      user: m.createdByName ?? '-',
    }));
  return {
    type: 'asset-movement',
    title: 'Laporan Mutasi Aset',
    subtitle: `${periodText(filters)} • ${rows.length} mutasi`,
    columns: [
      { key: 'date', label: 'Tanggal', type: 'date' },
      { key: 'assetCode', label: 'Kode Aset', type: 'text' },
      { key: 'name', label: 'Nama Aset', type: 'text' },
      { key: 'type', label: 'Jenis Mutasi', type: 'text' },
      { key: 'from', label: 'Dari', type: 'text' },
      { key: 'to', label: 'Ke', type: 'text' },
      { key: 'reason', label: 'Keterangan', type: 'text' },
      { key: 'user', label: 'Oleh', type: 'text' },
    ],
    rows,
    totals: {},
  };
}

function disposalReport(db: AppDatabase, filters: ReportFilters): AssetReport {
  const rows = listDisposals(db, { startDate: filters.startDate, endDate: filters.endDate, categoryId: filters.categoryId }).map((d) => ({
    disposalNumber: d.disposalNumber,
    date: d.disposalDate,
    assetCode: d.assetCode,
    name: d.assetName,
    category: d.categoryName,
    type: DISPOSAL_LABEL[d.disposalType] ?? d.disposalType,
    acquisitionCost: d.acquisitionCost,
    accumulated: d.accumulatedDepreciation,
    bookValue: d.bookValue,
    proceeds: d.proceeds,
    gainLoss: d.gainLoss,
    reason: d.reason,
    journal: d.journalEntryNumber ?? '-',
  }));
  return {
    type: 'asset-disposal',
    title: 'Laporan Pelepasan Aset',
    subtitle: `${periodText(filters)} • ${rows.length} pelepasan`,
    columns: [
      { key: 'disposalNumber', label: 'No. Pelepasan', type: 'text' },
      { key: 'date', label: 'Tanggal', type: 'date' },
      { key: 'assetCode', label: 'Kode Aset', type: 'text' },
      { key: 'name', label: 'Nama Aset', type: 'text' },
      { key: 'category', label: 'Kategori', type: 'text' },
      { key: 'type', label: 'Jenis', type: 'text' },
      { key: 'acquisitionCost', label: 'Harga Perolehan', type: 'money' },
      { key: 'accumulated', label: 'Akum. Penyusutan', type: 'money' },
      { key: 'bookValue', label: 'Nilai Buku', type: 'money' },
      { key: 'proceeds', label: 'Hasil Pelepasan', type: 'money' },
      { key: 'gainLoss', label: 'Laba/(Rugi)', type: 'money' },
      { key: 'reason', label: 'Alasan', type: 'text' },
      { key: 'journal', label: 'No. Jurnal', type: 'text' },
    ],
    rows,
    totals: { acquisitionCost: sum(rows, 'acquisitionCost'), accumulated: sum(rows, 'accumulated'), bookValue: sum(rows, 'bookValue'), proceeds: sum(rows, 'proceeds'), gainLoss: sum(rows, 'gainLoss') },
  };
}

function stockValuationReport(db: AppDatabase, filters: ReportFilters): AssetReport {
  const valuation = getStockValuation(db, { categoryId: filters.categoryId });
  const rows = valuation.rows.map((r) => ({
    code: r.productCode ?? '-',
    name: r.productName,
    category: r.categoryName ?? 'Tanpa Kategori',
    unit: r.unitName ?? 'pcs',
    stock: r.stock,
    unitCost: r.unitCost,
    totalValue: r.totalValue,
  }));
  return {
    type: 'stock-valuation',
    title: 'Laporan Valuasi Persediaan',
    subtitle: `Per ${new Date().toISOString().slice(0, 10)} • Nilai = Stok × HPP • ${rows.length} SKU`,
    columns: [
      { key: 'code', label: 'Kode Produk', type: 'text' },
      { key: 'name', label: 'Nama Produk', type: 'text' },
      { key: 'category', label: 'Kategori', type: 'text' },
      { key: 'unit', label: 'Satuan', type: 'text' },
      { key: 'stock', label: 'Stok Sistem', type: 'number' },
      { key: 'unitCost', label: 'HPP / Unit', type: 'money' },
      { key: 'totalValue', label: 'Nilai Persediaan', type: 'money' },
    ],
    rows,
    totals: { stock: sum(rows, 'stock'), totalValue: sum(rows, 'totalValue') },
  };
}

function stockOpnameReport(db: AppDatabase, filters: ReportFilters): AssetReport {
  if (filters.opnameId) {
    const valuation = getOpnameValuation(db, filters.opnameId, { categoryId: filters.categoryId });
    const rows = valuation.items.map((i) => ({
      code: i.productCode ?? '-',
      name: i.productName,
      category: i.categoryName ?? 'Tanpa Kategori',
      unit: i.unitName ?? 'pcs',
      systemStock: i.systemStock,
      physicalStock: i.physicalStock,
      difference: i.difference,
      unitCost: i.unitCost ?? null,
      totalValue: i.totalValue ?? null,
      differenceValue: i.differenceValue ?? null,
    }));
    const o = valuation.opname;
    return {
      type: 'stock-opname',
      title: `Laporan Stok Opname ${o.opnameNumber}`,
      subtitle: `${o.opnameDate}${o.location ? ` • ${o.location}` : ''} • Status ${o.status} • Lebih ${valuation.summary.overCount}, Kurang ${valuation.summary.shortCount}, Sesuai ${valuation.summary.matchCount}`,
      columns: [
        { key: 'code', label: 'Kode Produk', type: 'text' },
        { key: 'name', label: 'Nama Produk', type: 'text' },
        { key: 'category', label: 'Kategori', type: 'text' },
        { key: 'unit', label: 'Satuan', type: 'text' },
        { key: 'systemStock', label: 'Stok Sistem', type: 'number' },
        { key: 'physicalStock', label: 'Stok Fisik', type: 'number' },
        { key: 'difference', label: 'Selisih', type: 'number' },
        { key: 'unitCost', label: 'HPP / Unit', type: 'money' },
        { key: 'totalValue', label: 'Nilai Persediaan', type: 'money' },
        { key: 'differenceValue', label: 'Nilai Selisih', type: 'money' },
      ],
      rows,
      totals: { systemStock: sum(rows, 'systemStock'), physicalStock: sum(rows, 'physicalStock'), difference: sum(rows, 'difference'), totalValue: sum(rows, 'totalValue'), differenceValue: sum(rows, 'differenceValue') },
    };
  }
  const rows = listStockOpnames(db, { startDate: filters.startDate, endDate: filters.endDate, limit: 1000 }).map((o) => ({
    opnameNumber: o.opnameNumber,
    date: o.opnameDate,
    location: o.location ?? '-',
    status: o.status,
    items: o.totalItemsCounted,
    difference: o.totalItemsDifference,
    totalValue: o.totalValue ?? null,
    user: o.userName,
  }));
  return {
    type: 'stock-opname',
    title: 'Riwayat Stok Opname',
    subtitle: `${periodText(filters)} • ${rows.length} sesi`,
    columns: [
      { key: 'opnameNumber', label: 'No. Opname', type: 'text' },
      { key: 'date', label: 'Tanggal', type: 'date' },
      { key: 'location', label: 'Lokasi', type: 'text' },
      { key: 'status', label: 'Status', type: 'text' },
      { key: 'items', label: 'Item Dihitung', type: 'number' },
      { key: 'difference', label: 'Total |Selisih|', type: 'number' },
      { key: 'totalValue', label: 'Nilai Persediaan (HPP)', type: 'money' },
      { key: 'user', label: 'Dibuat Oleh', type: 'text' },
    ],
    rows,
    totals: { items: sum(rows, 'items'), totalValue: sum(rows, 'totalValue') },
  };
}

export function getAssetReport(db: AppDatabase, type: AssetReportType, rawFilters: ReportFilters = {}): AssetReport {
  const filters: ReportFilters = {
    ...rawFilters,
    startDate: validDateOrUndefined(rawFilters.startDate, 'Tanggal awal'),
    endDate: validDateOrUndefined(rawFilters.endDate, 'Tanggal akhir'),
  };
  if (filters.startDate && filters.endDate && filters.startDate > filters.endDate) throw new AppError('VALIDATION', 'Tanggal awal harus sebelum tanggal akhir');
  switch (type) {
    case 'stock-valuation': return stockValuationReport(db, filters);
    case 'stock-opname': return stockOpnameReport(db, filters);
    case 'old-asset-register': return registerReport(db, filters, type, 'OLD');
    case 'new-asset-register': return registerReport(db, filters, type, 'NEW');
    case 'fixed-asset-register': return registerReport(db, filters, type);
    case 'depreciation-schedule': return scheduleReport(db, filters);
    case 'accumulated-depreciation': return asOfReport(db, filters, 'accumulated-depreciation');
    case 'book-value': return asOfReport(db, filters, 'book-value');
    case 'asset-movement': return movementReport(db, filters);
    case 'asset-disposal': return disposalReport(db, filters);
    default: throw new AppError('VALIDATION', 'Jenis laporan tidak dikenal');
  }
}
