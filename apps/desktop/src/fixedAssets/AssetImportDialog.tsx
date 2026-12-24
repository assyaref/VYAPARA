/* Import Inventaris Lama / Baru from CSV: pick file → preview (dry run, nothing saved) → confirm import. */
import React, { useState } from 'react';
import { money, vyaparaApi } from '../commissionUi';
import { ErrorBanner, Modal, call } from './assetShared';

type ImportReport = {
  origin: 'OLD' | 'NEW';
  dryRun: boolean;
  totalRows: number;
  imported: number;
  skipped: number;
  errors: { line: number; message: string }[];
  skippedRows: { line: number; message: string }[];
  rows: { line: number; name: string; assetCode?: string; acquisitionCost?: number; openingAccumulated?: number; bookValue?: number }[];
  totals: { acquisitionCost: number; openingAccumulated: number; bookValue: number };
};

const AssetImportDialog: React.FC<{ origin: 'OLD' | 'NEW'; onClose: () => void; onImported: (report: ImportReport) => void }> = ({ origin, onClose, onImported }) => {
  const title = origin === 'OLD' ? 'Inventaris Lama' : 'Inventaris Baru';
  const [file, setFile] = useState<{ fileName: string; csvText: string } | null>(null);
  const [preview, setPreview] = useState<ImportReport | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const downloadTemplate = async () => {
    setError(null);
    try {
      const res = await call<{ saved: boolean; path?: string }>(vyaparaApi().assetSaveImportTemplate({ token: '', origin }));
      if (res.saved) setNotice(`Template tersimpan di ${res.path}. Isi data Anda (hapus tanda # pada baris contoh), simpan sebagai CSV, lalu pilih file.`);
    } catch (err: any) { setError(err.message); }
  };

  const pickFile = async () => {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const picked = await call<{ canceled: boolean; fileName?: string; csvText?: string }>(vyaparaApi().assetPickImportFile());
      if (picked.canceled || !picked.csvText) return;
      const next = { fileName: picked.fileName ?? 'file.csv', csvText: picked.csvText };
      setFile(next);
      setPreview(await call<ImportReport>(vyaparaApi().assetImportCsv({ token: '', origin, csvText: next.csvText, dryRun: true })));
    } catch (err: any) {
      setPreview(null);
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const confirmImport = async () => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const report = await call<ImportReport>(vyaparaApi().assetImportCsv({ token: '', origin, csvText: file.csvText, dryRun: false }));
      onImported(report);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const problems = preview ? [...preview.errors.map((e) => ({ ...e, kind: 'Error' })), ...preview.skippedRows.map((e) => ({ ...e, kind: 'Dilewati' }))].sort((a, b) => a.line - b.line) : [];

  return (
    <Modal
      title={`Import ${title} dari CSV`}
      subtitle="Langkah: 1) unduh template → 2) isi di Excel → 3) pilih file → 4) periksa pratinjau → 5) import"
      onClose={onClose}
      wide
      footer={(
        <>
          <button type="button" onClick={onClose} className="rounded-lg border border-vyapara-border px-4 py-2 text-sm font-semibold text-vyapara-secondary hover:bg-vyapara-surface">Tutup</button>
          <button
            type="button"
            onClick={confirmImport}
            disabled={busy || !preview || preview.imported === 0}
            className="rounded-lg bg-vyapara-navy px-5 py-2 text-sm font-semibold text-white hover:bg-vyapara-blue disabled:opacity-40"
          >
            {busy ? 'Memproses…' : `Import ${preview?.imported ?? 0} Aset`}
          </button>
        </>
      )}
    >
      <ErrorBanner message={error} onClose={() => setError(null)} />
      {notice && <div role="status" className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</div>}

      <div className="mb-4 grid grid-cols-1 gap-3 md:grid-cols-2">
        <div className="rounded-xl border border-vyapara-border p-4">
          <p className="text-sm font-bold text-vyapara-navy">1. Template {title}</p>
          <p className="mb-3 text-xs text-vyapara-secondary">
            {origin === 'OLD'
              ? 'Untuk aset yang sudah dimiliki sebelum tanggal mulai pembukuan. Akumulasi penyusutan dihitung otomatis sebagai saldo awal.'
              : 'Untuk aset yang dibeli setelah PARKER GRAFIKA digunakan. Isi sumber dana (KAS/BANK/UTANG), pemasok dan no. faktur.'}
          </p>
          <button type="button" onClick={downloadTemplate} className="rounded-lg border border-vyapara-border px-4 py-2 text-xs font-semibold text-vyapara-navy hover:bg-vyapara-light-blue">⤓ Unduh Template CSV</button>
        </div>
        <div className="rounded-xl border border-vyapara-border p-4">
          <p className="text-sm font-bold text-vyapara-navy">2. Pilih file CSV</p>
          <p className="mb-3 text-xs text-vyapara-secondary">Pemisah koma (,) atau titik koma (;) dikenali otomatis. Data belum disimpan sampai Anda menekan tombol Import.</p>
          <button type="button" onClick={pickFile} disabled={busy} className="rounded-lg bg-vyapara-navy px-4 py-2 text-xs font-semibold text-white hover:bg-vyapara-blue disabled:opacity-40">
            {busy && !preview ? 'Memeriksa…' : file ? 'Ganti File…' : 'Pilih File…'}
          </button>
          {file && <p className="mt-2 truncate text-xs text-vyapara-secondary">File: <b>{file.fileName}</b></p>}
        </div>
      </div>

      {preview && (
        <>
          <div className="mb-3 grid grid-cols-2 gap-2 md:grid-cols-5">
            {[
              ['Baris data', String(preview.totalRows), 'text-vyapara-navy'],
              ['Siap diimport', String(preview.imported), 'text-emerald-700'],
              ['Dilewati', String(preview.skipped), 'text-amber-700'],
              ['Error', String(preview.errors.length), 'text-red-700'],
              ['Total harga perolehan', money(preview.totals.acquisitionCost), 'text-vyapara-navy'],
            ].map(([label, value, cls]) => (
              <div key={label} className="rounded-lg bg-vyapara-surface p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-vyapara-secondary">{label}</p>
                <p className={`text-base font-bold tabular-nums ${cls}`}>{value}</p>
              </div>
            ))}
          </div>

          {problems.length > 0 && (
            <div className="mb-3 max-h-40 overflow-y-auto rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs">
              <p className="mb-1 font-bold text-amber-900">Baris bermasalah (tidak akan diimport):</p>
              {problems.map((p, i) => (
                <p key={i} className={p.kind === 'Error' ? 'text-red-800' : 'text-amber-800'}>Baris {p.line} • {p.kind}: {p.message}</p>
              ))}
            </div>
          )}

          {preview.rows.length > 0 && (
            <div className="overflow-x-auto rounded-lg border border-vyapara-border">
              <table className="w-full text-xs">
                <thead className="bg-vyapara-surface text-[10px] uppercase tracking-wider text-vyapara-secondary">
                  <tr>
                    <th className="px-3 py-2 text-left">Baris</th>
                    <th className="px-3 py-2 text-left">Kode (pratinjau)</th>
                    <th className="px-3 py-2 text-left">Nama</th>
                    <th className="px-3 py-2 text-right">Harga Perolehan</th>
                    {origin === 'OLD' && <th className="px-3 py-2 text-right">Akum. Saldo Awal</th>}
                    <th className="px-3 py-2 text-right">Nilai Buku</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-vyapara-border">
                  {preview.rows.map((r) => (
                    <tr key={r.line}>
                      <td className="px-3 py-1.5 text-vyapara-secondary">{r.line}</td>
                      <td className="px-3 py-1.5 font-mono">{r.assetCode}</td>
                      <td className="px-3 py-1.5">{r.name}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{money(r.acquisitionCost)}</td>
                      {origin === 'OLD' && <td className="px-3 py-1.5 text-right tabular-nums text-amber-700">{money(r.openingAccumulated)}</td>}
                      <td className="px-3 py-1.5 text-right font-semibold tabular-nums">{money(r.bookValue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </Modal>
  );
};

export default AssetImportDialog;
