import { describe, expect, it } from 'vitest';
import { AppDatabase } from '../db/open';
import { getLedgerBalanceCheck } from './reseller-commission';
import { addMonths, currentPeriod, periodStartDate } from './depreciation';
import { listAssets, setAssetSettings } from './fixed-assets';
import { buildAssetImportTemplate, importAssetsCsv, parseDateCell, parseRupiah } from './asset-import';

const USER = 'user-admin-1';
const NOW = currentPeriod();
const monthsAgo = (n: number) => periodStartDate(addMonths(NOW, -n));

function setup() {
  const db = new AppDatabase(':memory:');
  db.sqlite.prepare('INSERT INTO users (id, name, email, password, role_id) VALUES (?, ?, ?, ?, ?)').run(USER, 'Admin', 'a@v.test', 'x', 'role-admin');
  return db;
}

describe('asset import parsers', () => {
  it('parses Rupiah in Indonesian and plain formats', () => {
    expect(parseRupiah('10000000')).toBe(10_000_000);
    expect(parseRupiah('10.000.000')).toBe(10_000_000);
    expect(parseRupiah('Rp 4.250.000')).toBe(4_250_000);
    expect(parseRupiah('1.500.000,50')).toBe(1_500_001);
    expect(parseRupiah('10000000,00')).toBe(10_000_000);
    expect(parseRupiah('abc')).toBeNull();
  });
  it('parses ISO, Indonesian and Excel serial dates', () => {
    expect(parseDateCell('2024-03-15')).toBe('2024-03-15');
    expect(parseDateCell('15/06/2022')).toBe('2022-06-15');
    expect(parseDateCell('5-1-2023')).toBe('2023-01-05');
    expect(parseDateCell('45366')).toBe('2024-03-15');
    expect(parseDateCell('31/02/2024')).toBeNull();
  });
});

describe('asset import templates', () => {
  it('builds a template whose own header imports cleanly once examples are uncommented', () => {
    const db = setup();
    for (const origin of ['OLD', 'NEW'] as const) {
      const template = buildAssetImportTemplate(db, origin);
      expect(template).toContain('ELK = Peralatan Elektronik');
      const uncommented = template.split('\r\n').map((l) => (l.startsWith('#') && !l.startsWith('# ') ? l.slice(1) : l)).join('\r\n');
      const report = importAssetsCsv(db, { origin, csvText: uncommented, dryRun: true, userId: USER });
      expect(report.errors).toEqual([]);
      expect(report.imported).toBe(2);
    }
  });
});

describe('importAssetsCsv', () => {
  it('imports Inventaris Lama with opening accumulated depreciation and a balanced ledger', () => {
    const db = setup();
    setAssetSettings(db, { openingDate: periodStartDate(NOW), userId: USER });
    const csv = [
      'nama*;kategori*;no_seri;tanggal_perolehan*;harga_perolehan*;tarif_persen',
      `Laptop Lama;ELK;SN-A;${monthsAgo(24)};12.000.000;25`,
      `Meja Kasir;Furnitur & Perabot Kantor;;${monthsAgo(12)};2000000;`,
    ].join('\n');
    const report = importAssetsCsv(db, { origin: 'OLD', csvText: csv, userId: USER });
    expect(report.errors).toEqual([]);
    expect(report.imported).toBe(2);
    const laptop = report.rows.find((r) => r.name === 'Laptop Lama')!;
    expect(laptop.openingAccumulated).toBe(6_000_000); // 24 bulan × 250.000
    expect(laptop.assetCode).toMatch(/^FA-ELK-/);
    expect(listAssets(db, { origin: 'OLD' })).toHaveLength(2);
    expect(getLedgerBalanceCheck(db).balanced).toBe(true);
  });

  it('imports Inventaris Baru, reports bad rows and skips duplicate serials', () => {
    const db = setup();
    const csv = [
      'nama,kategori,no_seri,tanggal_perolehan,harga_perolehan,sumber_dana,pemasok',
      `Printer,ELK,SN-1,${monthsAgo(1)},3200000,BANK,CV Maju`,
      `Printer 2,ELK,SN-1,${monthsAgo(1)},3200000,BANK,CV Maju`,
      `Kursi,XXX,,${monthsAgo(1)},500000,KAS,`,
      `Rak,FUR,,tanggal-salah,500000,KAS,`,
      `Kipas,ELK,,${monthsAgo(1)},400000,KARTU,`,
    ].join('\r\n');
    const report = importAssetsCsv(db, { origin: 'NEW', csvText: csv, userId: USER });
    expect(report.imported).toBe(1);
    expect(report.skipped).toBe(1);
    expect(report.errors.map((e) => e.line)).toEqual([4, 5, 6]);
    expect(listAssets(db, { origin: 'NEW' })[0]!.fundingSource).toBe('BANK');

    const again = importAssetsCsv(db, { origin: 'NEW', csvText: csv, userId: USER });
    expect(again.imported).toBe(0);
    expect(again.skippedRows[0]!.message).toContain('sudah terdaftar');
  });

  it('dry run previews without saving anything', () => {
    const db = setup();
    const csv = `nama,kategori,tanggal_perolehan,harga_perolehan\nPrinter,ELK,${monthsAgo(1)},3200000\n`;
    const report = importAssetsCsv(db, { origin: 'NEW', csvText: csv, dryRun: true, userId: USER });
    expect(report.imported).toBe(1);
    expect(report.rows[0]!.assetCode).toBeTruthy();
    expect(listAssets(db, {})).toHaveLength(0);
  });

  it('rejects files without the required columns', () => {
    const db = setup();
    expect(() => importAssetsCsv(db, { origin: 'NEW', csvText: 'name,price\nA,1', userId: USER })).toThrow(/Kolom wajib/);
  });

  it('rejects an old asset acquired after the opening date', () => {
    const db = setup();
    setAssetSettings(db, { openingDate: monthsAgo(6), userId: USER });
    const csv = `nama,kategori,tanggal_perolehan,harga_perolehan\nLaptop,ELK,${monthsAgo(1)},3000000\n`;
    const report = importAssetsCsv(db, { origin: 'OLD', csvText: csv, userId: USER });
    expect(report.imported).toBe(0);
    expect(report.errors[0]!.message).toMatch(/Inventaris lama harus diperoleh sebelum/);
  });
});
