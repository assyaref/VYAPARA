/**
 * Import Inventaris Lama / Inventaris Baru (fixed assets) from CSV, plus the matching templates.
 *
 * Every row goes through registerAsset(), so an imported asset is indistinguishable from one entered
 * by hand: same validation, asset code, recognition journal, movement and audit trail.
 *
 * File format
 *   - UTF-8, first non-comment row = header (Indonesian column names, see ASSET_IMPORT_COLUMNS)
 *   - delimiter ',' or ';' (auto-detected from the header — Excel with an Indonesian locale saves ';')
 *   - rows whose first cell starts with '#' are comments; an Excel "sep=," hint line is ignored
 *   - dates: YYYY-MM-DD, DD/MM/YYYY, DD-MM-YYYY or an Excel serial number
 *   - money: 10000000, 10.000.000, Rp 10.000.000 or 10000000,00
 *
 * Rows are imported one by one inside a single transaction: a bad row is reported and skipped, the
 * good rows are kept. With dryRun the whole transaction is rolled back, which gives an exact preview
 * (including the asset codes and opening balances that would be generated).
 */
import type { AppDatabase } from '../db/open';
import { AppError } from '../errors';
import { logAudit } from './audit';
import { parseCsv } from './import-export';
import {
  getAssetSettings,
  listAssetCategories,
  registerAsset,
  type AssetCondition,
  type AssetOrigin,
  type FundingSource,
  type RegisterAssetInput,
} from './fixed-assets';
import type { DepreciationMethod } from './depreciation';

type Column = { key: string; label: string; required?: boolean; hint: string };

const COMMON_COLUMNS: Column[] = [
  { key: 'nama', label: 'Nama aset', required: true, hint: 'min. 2 karakter' },
  { key: 'kategori', label: 'Kategori', required: true, hint: 'kode atau nama kategori aset (lihat daftar)' },
  { key: 'merek', label: 'Merek', hint: 'opsional' },
  { key: 'model', label: 'Model / tipe', hint: 'opsional' },
  { key: 'no_seri', label: 'Nomor seri', hint: 'opsional; baris dengan no. seri yang sudah terdaftar dilewati' },
  { key: 'kondisi', label: 'Kondisi', hint: 'BAIK | CUKUP | RUSAK_RINGAN | RUSAK_BERAT (default BAIK)' },
  { key: 'lokasi', label: 'Lokasi', hint: 'opsional' },
  { key: 'penanggung_jawab', label: 'Penanggung jawab', hint: 'opsional' },
  { key: 'tanggal_perolehan', label: 'Tanggal perolehan', required: true, hint: 'YYYY-MM-DD atau DD/MM/YYYY, tidak boleh di masa depan' },
  { key: 'harga_perolehan', label: 'Harga perolehan', required: true, hint: 'Rupiah, > 0' },
  { key: 'nilai_residu', label: 'Nilai residu', hint: 'Rupiah, default 0, harus < harga perolehan' },
  { key: 'metode', label: 'Metode penyusutan', hint: 'GARIS_LURUS | SALDO_MENURUN (default: dari kategori)' },
  { key: 'tarif_persen', label: 'Tarif penyusutan %', hint: 'per tahun, mis. 25 (default: dari kategori)' },
  { key: 'masa_manfaat_bulan', label: 'Masa manfaat (bulan)', hint: 'wajib dipakai untuk SALDO_MENURUN; GARIS_LURUS dihitung dari tarif' },
  { key: 'tanggal_mulai_susut', label: 'Mulai penyusutan', hint: 'default = tanggal perolehan' },
  { key: 'catatan', label: 'Catatan', hint: 'opsional' },
];

const OLD_COLUMNS: Column[] = [
  { key: 'tanggal_mulai_pembukuan', label: 'Tanggal mulai pembukuan', hint: 'opsional; default = pengaturan Inventaris Lama. Tanggal perolehan harus SEBELUM tanggal ini' },
];

const NEW_COLUMNS: Column[] = [
  { key: 'sumber_dana', label: 'Sumber dana', hint: 'KAS | BANK | UTANG (default KAS)' },
  { key: 'pemasok', label: 'Pemasok', hint: 'opsional' },
  { key: 'no_faktur', label: 'No. faktur pembelian', hint: 'opsional' },
  { key: 'referensi_pembayaran', label: 'Referensi pembayaran', hint: 'opsional, mis. no. transfer' },
];

export const ASSET_IMPORT_COLUMNS: Record<AssetOrigin, Column[]> = {
  OLD: [...COMMON_COLUMNS, ...OLD_COLUMNS],
  NEW: [...COMMON_COLUMNS, ...NEW_COLUMNS],
};

export type AssetImportRowResult = { line: number; name: string; assetCode?: string; acquisitionCost?: number; openingAccumulated?: number; bookValue?: number };
export type AssetImportReport = {
  origin: AssetOrigin;
  dryRun: boolean;
  totalRows: number;
  imported: number;
  skipped: number;
  errors: { line: number; message: string }[];
  skippedRows: { line: number; message: string }[];
  rows: AssetImportRowResult[];
  totals: { acquisitionCost: number; openingAccumulated: number; bookValue: number };
};

// ---------------------------------------------------------------------------
// value parsers
// ---------------------------------------------------------------------------

const normKey = (value: string) => value.trim().toLowerCase().replace(/^"|"$/g, '').replace(/[\s.\-/]+/g, '_').replace(/\*+$/, '').replace(/_+$/, '');
const normEnum = (value: string) => value.trim().toUpperCase().replace(/[\s-]+/g, '_');

/** Parses Rupiah amounts written the Indonesian or the plain way; returns null when not a number. */
export function parseRupiah(raw: string): number | null {
  let s = raw.trim().replace(/^rp\.?/i, '').replace(/\s/g, '');
  if (!s) return null;
  if (/^\d{1,3}([.,]\d{3})+$/.test(s)) s = s.replace(/[.,]/g, ''); // 10.000.000 / 10,000,000
  else if (/^\d{1,3}(\.\d{3})+,\d{1,2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.'); // 10.000.000,50
  else if (/^\d{1,3}(,\d{3})+\.\d{1,2}$/.test(s)) s = s.replace(/,/g, ''); // 10,000,000.50
  else if (/^\d+,\d{1,2}$/.test(s)) s = s.replace(',', '.'); // 10000000,00
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  return Math.round(Number(s));
}

function parsePercent(raw: string): number | null {
  const s = raw.trim().replace('%', '').replace(',', '.');
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** YYYY-MM-DD, DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY or an Excel serial day number → YYYY-MM-DD. */
export function parseDateCell(raw: string): string | null {
  const s = raw.trim();
  if (!s) return null;
  let y: number, m: number, d: number;
  let match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  if (match) {
    [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  } else if ((match = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s))) {
    [d, m, y] = [Number(match[1]), Number(match[2]), Number(match[3])];
  } else if (/^\d{5}$/.test(s)) {
    const date = new Date(Date.UTC(1899, 11, 30) + Number(s) * 86_400_000);
    [y, m, d] = [date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate()];
  } else {
    return null;
  }
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

const CONDITION_MAP: Record<string, AssetCondition> = {
  BAIK: 'GOOD', GOOD: 'GOOD', CUKUP: 'FAIR', FAIR: 'FAIR',
  RUSAK_RINGAN: 'DAMAGED', RUSAK: 'DAMAGED', DAMAGED: 'DAMAGED', RUSAK_BERAT: 'BROKEN', BROKEN: 'BROKEN',
};
const METHOD_MAP: Record<string, DepreciationMethod> = {
  GARIS_LURUS: 'STRAIGHT_LINE', GL: 'STRAIGHT_LINE', STRAIGHT_LINE: 'STRAIGHT_LINE',
  SALDO_MENURUN: 'DECLINING_BALANCE', SM: 'DECLINING_BALANCE', DECLINING_BALANCE: 'DECLINING_BALANCE',
};
const FUNDING_MAP: Record<string, FundingSource> = {
  KAS: 'CASH', TUNAI: 'CASH', CASH: 'CASH', BANK: 'BANK', TRANSFER: 'BANK',
  UTANG: 'PAYABLE', HUTANG: 'PAYABLE', UTANG_USAHA: 'PAYABLE', HUTANG_USAHA: 'PAYABLE', KREDIT: 'PAYABLE', PAYABLE: 'PAYABLE',
};

/** Picks ',' or ';' by counting both (outside quotes) on the header line. */
function detectDelimiter(text: string): string {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  const header = lines.find((line) => {
    const t = line.trim().replace(/^"/, '');
    return t !== '' && !t.startsWith('#') && !/^sep=/i.test(t);
  }) ?? '';
  let commas = 0;
  let semis = 0;
  let quoted = false;
  for (const ch of header) {
    if (ch === '"') quoted = !quoted;
    else if (!quoted && ch === ',') commas += 1;
    else if (!quoted && ch === ';') semis += 1;
  }
  return semis > commas ? ';' : ',';
}

// ---------------------------------------------------------------------------
// template
// ---------------------------------------------------------------------------

const csvCell = (value: string | number) => {
  const s = String(value);
  return /[",;\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** CSV template (with guidance & example rows as '#' comments) for Inventaris Lama or Baru. */
export function buildAssetImportTemplate(db: AppDatabase, origin: AssetOrigin): string {
  const columns = ASSET_IMPORT_COLUMNS[origin];
  const categories = listAssetCategories(db).filter((c) => c.isActive);
  const openingDate = getAssetSettings(db).openingDate;
  const title = origin === 'OLD' ? 'INVENTARIS LAMA' : 'INVENTARIS BARU';
  const comment = (text: string) => csvCell(`# ${text}`);

  const lines: string[] = ['sep=,'];
  lines.push(comment(`TEMPLATE IMPORT ${title} — VYAPARA POS`));
  lines.push(comment('Baris yang diawali # adalah petunjuk/contoh dan dilewati saat import. Kolom bertanda * wajib diisi.'));
  if (origin === 'OLD') {
    lines.push(comment(`Inventaris Lama = aset yang SUDAH dimiliki sebelum ${openingDate} (tanggal mulai pembukuan saat ini).`));
    lines.push(comment('Akumulasi penyusutan sampai tanggal mulai pembukuan dihitung otomatis sebagai saldo awal (Ekuitas Saldo Awal).'));
  } else {
    lines.push(comment('Inventaris Baru = aset yang dibeli setelah VYAPARA digunakan. Jurnal: Dr Aset Tetap / Cr Kas | Bank | Utang Usaha.'));
  }
  lines.push(comment('Kategori yang tersedia (isi kode atau nama):'));
  for (const c of categories) {
    lines.push(comment(`  ${c.code} = ${c.name} (tarif ${c.defaultRatePercent}%/th, ${c.defaultMethod === 'STRAIGHT_LINE' ? 'GARIS_LURUS' : 'SALDO_MENURUN'})`));
  }
  lines.push(comment('Petunjuk kolom:'));
  for (const col of columns) lines.push(comment(`  ${col.key}${col.required ? '*' : ''} — ${col.label}: ${col.hint}`));

  lines.push(columns.map((c) => c.key + (c.required ? '*' : '')).join(','));

  const cat = (index: number) => categories[index % Math.max(1, categories.length)]?.code ?? 'ELK';
  const year = Number(openingDate.slice(0, 4));
  const examples: Record<string, string>[] = origin === 'OLD'
    ? [
        { nama: 'Laptop Kasir', kategori: cat(0), merek: 'Lenovo', model: 'ThinkPad E14', no_seri: 'SN-LTP-001', kondisi: 'BAIK', lokasi: 'Toko Utama', penanggung_jawab: 'Budi', tanggal_perolehan: `${year - 2}-03-15`, harga_perolehan: '9500000', nilai_residu: '0', metode: 'GARIS_LURUS', tarif_persen: '25', catatan: 'Contoh aset lama' },
        { nama: 'Etalase Kaca', kategori: cat(1), kondisi: 'CUKUP', lokasi: 'Toko Utama', tanggal_perolehan: `15/06/${year - 4}`, harga_perolehan: '4.250.000' },
      ]
    : [
        { nama: 'Printer Thermal', kategori: cat(0), merek: 'Epson', model: 'TM-T82', no_seri: 'SN-PRN-101', kondisi: 'BAIK', lokasi: 'Kasir 1', penanggung_jawab: 'Sari', tanggal_perolehan: `${year}-01-10`, harga_perolehan: '3200000', sumber_dana: 'BANK', pemasok: 'CV Sumber Elektronik', no_faktur: 'INV-2026-0012', referensi_pembayaran: 'TRF-88213' },
        { nama: 'Rak Gudang Besi', kategori: cat(1), tanggal_perolehan: `${year}-01-12`, harga_perolehan: '1.750.000', sumber_dana: 'KAS' },
      ];
  for (const example of examples) {
    const cells = columns.map((c) => example[c.key] ?? '');
    cells[0] = `#${cells[0]}`;
    lines.push(cells.map(csvCell).join(','));
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

// ---------------------------------------------------------------------------
// import
// ---------------------------------------------------------------------------

class DryRunRollback extends Error {}

export function importAssetsCsv(
  db: AppDatabase,
  input: { origin: AssetOrigin; csvText: string; dryRun?: boolean; userId: string },
): AssetImportReport {
  const origin = input.origin;
  if (origin !== 'OLD' && origin !== 'NEW') throw new AppError('VALIDATION', 'Jenis inventaris tidak valid');
  const dryRun = input.dryRun === true;
  const delimiter = detectDelimiter(input.csvText);
  const rows = parseCsv(input.csvText, delimiter)
    .map((cells, index) => ({ cells, line: index + 1 }))
    .filter(({ cells }) => {
      const first = String(cells[0] ?? '').trim();
      return !first.startsWith('#') && !/^sep=/i.test(first);
    });
  if (rows.length === 0) throw new AppError('VALIDATION', 'File CSV kosong');

  const header = new Map<string, number>();
  rows[0]!.cells.forEach((h, idx) => header.set(normKey(h), idx));
  const missing = ASSET_IMPORT_COLUMNS[origin].filter((c) => c.required && !header.has(c.key)).map((c) => c.key);
  if (missing.length) {
    throw new AppError('VALIDATION', `Kolom wajib tidak ditemukan: ${missing.join(', ')}. Gunakan template ${origin === 'OLD' ? 'Inventaris Lama' : 'Inventaris Baru'}.`);
  }
  const dataRows = rows.slice(1);
  if (dataRows.length === 0) throw new AppError('VALIDATION', 'Tidak ada baris data (hapus tanda # pada baris contoh atau tambahkan data Anda)');
  if (dataRows.length > 5000) throw new AppError('VALIDATION', 'Maksimal 5.000 aset per file import');

  const categories = listAssetCategories(db).filter((c) => c.isActive);
  const categoryByKey = new Map<string, string>();
  for (const c of categories) {
    categoryByKey.set(c.code.toLowerCase(), c.id);
    categoryByKey.set(c.name.trim().toLowerCase(), c.id);
  }
  const serialTaken = db.sqlite.prepare('SELECT asset_code FROM fixed_assets WHERE lower(serial_number) = lower(?) AND deleted_at IS NULL');

  const report: AssetImportReport = {
    origin, dryRun, totalRows: dataRows.length, imported: 0, skipped: 0, errors: [], skippedRows: [], rows: [],
    totals: { acquisitionCost: 0, openingAccumulated: 0, bookValue: 0 },
  };

  const run = db.sqlite.transaction(() => {
    const seenSerials = new Set<string>();
    for (const { cells, line } of dataRows) {
      const get = (key: string) => {
        const idx = header.get(key);
        return idx === undefined ? '' : String(cells[idx] ?? '').trim();
      };
      const opt = (key: string) => get(key) || undefined;
      const fail = (message: string) => { report.errors.push({ line, message }); };
      const name = get('nama');
      try {
        if (name.length < 2) { fail('Nama aset kosong / kurang dari 2 karakter'); continue; }
        const categoryId = categoryByKey.get(get('kategori').toLowerCase());
        if (!categoryId) { fail(`Kategori "${get('kategori')}" tidak dikenal. Pakai: ${categories.map((c) => c.code).join(', ')}`); continue; }
        const acquisitionDate = parseDateCell(get('tanggal_perolehan'));
        if (!acquisitionDate) { fail(`Tanggal perolehan "${get('tanggal_perolehan')}" tidak valid`); continue; }
        const acquisitionCost = parseRupiah(get('harga_perolehan'));
        if (acquisitionCost === null || acquisitionCost <= 0) { fail(`Harga perolehan "${get('harga_perolehan')}" tidak valid`); continue; }

        let residualValue: number | undefined;
        if (get('nilai_residu')) {
          const v = parseRupiah(get('nilai_residu'));
          if (v === null) { fail(`Nilai residu "${get('nilai_residu')}" tidak valid`); continue; }
          residualValue = v;
        }
        let condition: AssetCondition | undefined;
        if (get('kondisi')) {
          condition = CONDITION_MAP[normEnum(get('kondisi'))];
          if (!condition) { fail(`Kondisi "${get('kondisi')}" tidak dikenal (BAIK/CUKUP/RUSAK_RINGAN/RUSAK_BERAT)`); continue; }
        }
        let depreciationMethod: DepreciationMethod | undefined;
        if (get('metode')) {
          depreciationMethod = METHOD_MAP[normEnum(get('metode'))];
          if (!depreciationMethod) { fail(`Metode "${get('metode')}" tidak dikenal (GARIS_LURUS/SALDO_MENURUN)`); continue; }
        }
        let depreciationRatePercent: number | undefined;
        if (get('tarif_persen')) {
          const v = parsePercent(get('tarif_persen'));
          if (v === null || v <= 0 || v > 100) { fail(`Tarif "${get('tarif_persen')}" harus di antara 0 dan 100`); continue; }
          depreciationRatePercent = v;
        }
        let usefulLifeMonths: number | undefined;
        if (get('masa_manfaat_bulan')) {
          const v = Number(get('masa_manfaat_bulan'));
          if (!Number.isInteger(v) || v < 1 || v > 1200) { fail(`Masa manfaat "${get('masa_manfaat_bulan')}" harus 1–1200 bulan`); continue; }
          usefulLifeMonths = v;
        }
        let depreciationStartDate: string | undefined;
        if (get('tanggal_mulai_susut')) {
          const v = parseDateCell(get('tanggal_mulai_susut'));
          if (!v) { fail(`Tanggal mulai penyusutan "${get('tanggal_mulai_susut')}" tidak valid`); continue; }
          depreciationStartDate = v;
        }

        const serial = get('no_seri');
        if (serial) {
          const existing = serialTaken.get(serial) as { asset_code: string } | undefined;
          if (existing) { report.skipped += 1; report.skippedRows.push({ line, message: `No. seri ${serial} sudah terdaftar (${existing.asset_code})` }); continue; }
          if (seenSerials.has(serial.toLowerCase())) { report.skipped += 1; report.skippedRows.push({ line, message: `No. seri ${serial} ganda di dalam file` }); continue; }
          seenSerials.add(serial.toLowerCase());
        }

        const asset: RegisterAssetInput = {
          origin,
          name,
          categoryId,
          brand: opt('merek'),
          model: opt('model'),
          serialNumber: serial || undefined,
          condition,
          location: opt('lokasi'),
          responsiblePerson: opt('penanggung_jawab'),
          acquisitionDate,
          acquisitionCost,
          residualValue,
          depreciationMethod,
          depreciationRatePercent,
          usefulLifeMonths,
          depreciationStartDate,
          notes: opt('catatan'),
          userId: input.userId,
        };
        if (origin === 'OLD') {
          if (get('tanggal_mulai_pembukuan')) {
            const v = parseDateCell(get('tanggal_mulai_pembukuan'));
            if (!v) { fail(`Tanggal mulai pembukuan "${get('tanggal_mulai_pembukuan')}" tidak valid`); continue; }
            asset.openingDate = v;
          }
        } else {
          if (get('sumber_dana')) {
            const v = FUNDING_MAP[normEnum(get('sumber_dana'))];
            if (!v) { fail(`Sumber dana "${get('sumber_dana')}" tidak dikenal (KAS/BANK/UTANG)`); continue; }
            asset.fundingSource = v;
          }
          asset.supplierName = opt('pemasok');
          asset.purchaseInvoiceNumber = opt('no_faktur');
          asset.paymentReference = opt('referensi_pembayaran');
        }

        const saved = registerAsset(db, asset);
        report.imported += 1;
        report.rows.push({
          line, name: saved.name, assetCode: saved.assetCode, acquisitionCost: saved.acquisitionCost,
          openingAccumulated: saved.openingAccumulatedDepreciation, bookValue: saved.bookValue,
        });
        report.totals.acquisitionCost += saved.acquisitionCost;
        report.totals.openingAccumulated += saved.openingAccumulatedDepreciation;
        report.totals.bookValue += saved.bookValue;
      } catch (error) {
        fail(error instanceof Error ? error.message : 'Gagal mendaftarkan aset');
      }
    }
    if (dryRun) throw new DryRunRollback();
    logAudit(db, {
      userId: input.userId,
      action: 'asset.imported',
      entity: 'fixed_asset',
      entityId: undefined,
      detail: JSON.stringify({ origin, imported: report.imported, skipped: report.skipped, errors: report.errors.length, totalCost: report.totals.acquisitionCost }),
    });
  });

  try {
    run();
  } catch (error) {
    if (!(error instanceof DryRunRollback)) throw error;
  }
  return report;
}
