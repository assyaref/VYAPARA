/* Asset Disposal — sell, write off or retire an asset with a gain/loss preview and a disposal journal. */
import React, { useCallback, useEffect, useState } from 'react';
import useAuth from '../authStore';
import { Panel, dateText, money, todayIso, vyaparaApi } from '../commissionUi';
import { DISPOSAL_LABEL, ErrorBanner, ExportButtons, Field, PageHeader, SuccessBanner, call, exportReport, inputCls, type Asset, type Report } from './assetShared';

type Disposal = {
  id: string; assetId: string; assetCode: string; assetName: string; categoryName: string; disposalNumber: string; disposalDate: string; disposalType: string;
  proceeds: number; acquisitionCost: number; accumulatedDepreciation: number; bookValue: number; gainLoss: number; buyer: string | null; reason: string; journalEntryNumber: string | null;
};
type Preview = { accumulatedDepreciation: number; bookValue: number; gainLoss: number; catchUpPeriods: number; catchUpAmount: number };

const emptyForm = () => ({ assetId: '', disposalDate: todayIso(), disposalType: 'SALE', proceeds: '', proceedsAccount: 'CASH', buyer: '', reason: '' });

const DisposalPage: React.FC = () => {
  const { user } = useAuth();
  const canWrite = (user?.permissions ?? []).includes('asset:write');
  const [assets, setAssets] = useState<Asset[]>([]);
  const [rows, setRows] = useState<Disposal[]>([]);
  const [form, setForm] = useState(emptyForm());
  const [preview, setPreview] = useState<Preview | null>(null);
  const [range, setRange] = useState({ startDate: '', endDate: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const api = vyaparaApi();
      const [list, disposals] = await Promise.all([
        call<Asset[]>(api.assetList({ token: '' })),
        call<Disposal[]>(api.assetDisposals({ token: '', startDate: range.startDate || undefined, endDate: range.endDate || undefined })),
      ]);
      setAssets(list.filter((a) => a.status === 'ACTIVE' || a.status === 'MAINTENANCE'));
      setRows(disposals);
    } catch (err: any) { setError(err.message); }
  }, [range]);

  useEffect(() => { void load(); }, [load]);

  const proceeds = form.disposalType === 'SALE' ? Number(form.proceeds || 0) : 0;
  useEffect(() => {
    if (!form.assetId || !form.disposalDate) { setPreview(null); return; }
    const handle = setTimeout(() => {
      call<Preview>(vyaparaApi().assetDisposalPreview({ token: '', assetId: form.assetId, disposalDate: form.disposalDate, proceeds }))
        .then(setPreview)
        .catch((err: Error) => { setPreview(null); setError(err.message); });
    }, 200);
    return () => clearTimeout(handle);
  }, [form.assetId, form.disposalDate, proceeds]);

  const selected = assets.find((a) => a.id === form.assetId);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !preview) return;
    const label = DISPOSAL_LABEL[form.disposalType] ?? form.disposalType;
    if (!window.confirm(`${label} aset ${selected.assetCode} — ${selected.name}?\n\nNilai buku ${money(preview.bookValue)} • ${preview.gainLoss >= 0 ? 'Laba' : 'Rugi'} ${money(Math.abs(preview.gainLoss))}${preview.catchUpPeriods ? `\n${preview.catchUpPeriods} periode penyusutan tertunda (${money(preview.catchUpAmount)}) akan diposting terlebih dahulu.` : ''}\n\nPenyusutan dihentikan permanen. Tindakan ini tidak dapat dibatalkan.`)) return;
    setBusy(true);
    setError(null);
    try {
      const result = await call<Disposal>(vyaparaApi().assetDispose({
        token: '', assetId: form.assetId, disposalDate: form.disposalDate, disposalType: form.disposalType,
        proceeds: form.disposalType === 'SALE' ? proceeds : undefined, proceedsAccount: form.disposalType === 'SALE' && proceeds > 0 ? form.proceedsAccount : undefined,
        buyer: form.buyer || undefined, reason: form.reason.trim(),
      }));
      setNotice(`${result.disposalNumber}: ${result.assetCode} dilepas. ${result.gainLoss >= 0 ? 'Laba' : 'Rugi'} pelepasan ${money(Math.abs(result.gainLoss))} • jurnal ${result.journalEntryNumber ?? '-'}.`);
      setForm(emptyForm());
      setPreview(null);
      await load();
    } catch (err: any) { setError(err.message); } finally { setBusy(false); }
  };

  const doExport = async (format: 'pdf' | 'xlsx' | 'csv') => {
    try {
      const report = await call<Report>(vyaparaApi().assetReport({ token: '', type: 'asset-disposal', startDate: range.startDate || undefined, endDate: range.endDate || undefined }));
      const message = await exportReport(report, format);
      if (message) setError(message);
    } catch (err: any) { setError(err.message); }
  };

  return (
    <div className="font-inter text-vyapara-text">
      <PageHeader title="Pelepasan Aset" subtitle="Penjualan, penghapusan atau penghentian aset — penyusutan berhenti, laba/rugi dijurnal" />
      <ErrorBanner message={error} onClose={() => setError(null)} />
      <SuccessBanner message={notice} />

      {canWrite && (
        <Panel title="Proses Pelepasan" subtitle="Penyusutan tertunda sampai bulan sebelum pelepasan diposting otomatis" className="mb-5">
          <form onSubmit={submit} className="grid grid-cols-1 gap-4 xl:grid-cols-3">
            <div className="space-y-3 xl:col-span-2">
              <Field label="Aset *">
                <select className={inputCls} value={form.assetId} onChange={(e) => setForm({ ...form, assetId: e.target.value })} required>
                  <option value="">Pilih aset aktif…</option>
                  {assets.map((a) => <option key={a.id} value={a.id}>{a.assetCode} — {a.name} (nilai buku {money(a.bookValue)})</option>)}
                </select>
              </Field>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <Field label="Tanggal Pelepasan *"><input type="date" className={inputCls} max={todayIso()} value={form.disposalDate} onChange={(e) => setForm({ ...form, disposalDate: e.target.value })} required /></Field>
                <Field label="Jenis *">
                  <select className={inputCls} value={form.disposalType} onChange={(e) => setForm({ ...form, disposalType: e.target.value })}>
                    <option value="SALE">Penjualan</option><option value="WRITE_OFF">Penghapusan (hilang/rusak)</option><option value="RETIREMENT">Penghentian (tidak dipakai)</option>
                  </select>
                </Field>
                {form.disposalType === 'SALE' && (
                  <Field label="Harga Jual (Rp)"><input inputMode="numeric" className={`${inputCls} text-right`} value={form.proceeds} onChange={(e) => setForm({ ...form, proceeds: e.target.value.replace(/\D/g, '') })} /></Field>
                )}
              </div>
              {form.disposalType === 'SALE' && (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <Field label="Diterima ke">
                    <select className={inputCls} value={form.proceedsAccount} onChange={(e) => setForm({ ...form, proceedsAccount: e.target.value })}><option value="CASH">Kas</option><option value="BANK">Bank</option></select>
                  </Field>
                  <Field label="Pembeli"><input className={inputCls} value={form.buyer} onChange={(e) => setForm({ ...form, buyer: e.target.value })} /></Field>
                </div>
              )}
              <Field label="Alasan *"><input className={inputCls} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} required minLength={3} /></Field>
            </div>
            <div className="rounded-xl bg-vyapara-surface p-4 text-sm">
              <p className="mb-3 text-xs font-bold uppercase tracking-wider text-vyapara-navy">Ringkasan Pelepasan</p>
              {selected && preview ? (
                <dl className="space-y-2">
                  <div className="flex justify-between"><dt>Harga perolehan</dt><dd className="tabular-nums">{money(selected.acquisitionCost)}</dd></div>
                  <div className="flex justify-between"><dt>Akumulasi penyusutan</dt><dd className="tabular-nums">{money(preview.accumulatedDepreciation)}</dd></div>
                  {preview.catchUpPeriods > 0 && <div className="flex justify-between text-xs text-amber-700"><dt>termasuk {preview.catchUpPeriods} periode tertunda</dt><dd className="tabular-nums">{money(preview.catchUpAmount)}</dd></div>}
                  <div className="flex justify-between border-t border-vyapara-border pt-2 font-semibold"><dt>Nilai buku terakhir</dt><dd className="tabular-nums">{money(preview.bookValue)}</dd></div>
                  <div className="flex justify-between"><dt>Hasil pelepasan</dt><dd className="tabular-nums">{money(proceeds)}</dd></div>
                  <div className={`flex justify-between border-t border-vyapara-border pt-2 text-base font-bold ${preview.gainLoss >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>
                    <dt>{preview.gainLoss >= 0 ? 'Laba' : 'Rugi'} pelepasan</dt><dd className="tabular-nums">{money(Math.abs(preview.gainLoss))}</dd>
                  </div>
                </dl>
              ) : <p className="text-xs text-vyapara-secondary">Pilih aset dan tanggal untuk melihat nilai buku dan laba/rugi.</p>}
              <button type="submit" disabled={busy || !preview || form.reason.trim().length < 3} className="mt-4 w-full rounded-lg bg-vyapara-red py-2.5 text-sm font-semibold text-white hover:brightness-110 disabled:opacity-50">{busy ? 'Memproses…' : 'Proses Pelepasan'}</button>
            </div>
          </form>
        </Panel>
      )}

      <Panel title="Riwayat Pelepasan" subtitle={`${rows.length} pelepasan`} actions={<ExportButtons onExport={doExport} disabled={rows.length === 0} />}>
        <div className="mb-3 flex flex-wrap items-end gap-2">
          <label className="text-[10px] font-semibold uppercase tracking-wider text-vyapara-secondary">Dari<input type="date" className={`mt-1 block ${inputCls}`} value={range.startDate} onChange={(e) => setRange({ ...range, startDate: e.target.value })} /></label>
          <label className="text-[10px] font-semibold uppercase tracking-wider text-vyapara-secondary">Sampai<input type="date" className={`mt-1 block ${inputCls}`} value={range.endDate} onChange={(e) => setRange({ ...range, endDate: e.target.value })} /></label>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-vyapara-surface text-[10px] uppercase tracking-wider text-vyapara-secondary">
              <tr><th className="px-3 py-2 text-left">No.</th><th className="px-3 py-2 text-left">Tanggal</th><th className="px-3 py-2 text-left">Aset</th><th className="px-3 py-2 text-left">Jenis</th><th className="px-3 py-2 text-right">Nilai Buku</th><th className="px-3 py-2 text-right">Hasil</th><th className="px-3 py-2 text-right">Laba/(Rugi)</th><th className="px-3 py-2 text-left">Alasan</th><th className="px-3 py-2 text-left">Jurnal</th></tr>
            </thead>
            <tbody className="divide-y divide-vyapara-border">
              {rows.map((d) => (
                <tr key={d.id} className="cursor-pointer hover:bg-vyapara-light-blue/30" onClick={() => void vyaparaApi().assetOpenWindow({ token: '', assetId: d.assetId })}>
                  <td className="whitespace-nowrap px-3 py-2 font-mono text-xs">{d.disposalNumber}</td>
                  <td className="whitespace-nowrap px-3 py-2">{dateText(d.disposalDate)}</td>
                  <td className="px-3 py-2"><span className="font-mono text-[11px] text-vyapara-secondary">{d.assetCode}</span> {d.assetName}</td>
                  <td className="px-3 py-2 text-xs">{DISPOSAL_LABEL[d.disposalType] ?? d.disposalType}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{money(d.bookValue)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{money(d.proceeds)}</td>
                  <td className={`px-3 py-2 text-right font-semibold tabular-nums ${d.gainLoss < 0 ? 'text-red-600' : 'text-emerald-700'}`}>{money(d.gainLoss)}</td>
                  <td className="px-3 py-2 text-xs">{d.reason}</td>
                  <td className="px-3 py-2 font-mono text-[11px]">{d.journalEntryNumber ?? '-'}</td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={9} className="px-3 py-10 text-center text-sm text-vyapara-secondary">Belum ada pelepasan aset.</td></tr>}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
};

export default DisposalPage;
