/* Depreciation Management — preview and post monthly depreciation (idempotent, never twice per period). */
import React, { useCallback, useEffect, useState } from 'react';
import useAuth from '../authStore';
import { KpiCard, Panel, kpiIcons, money, vyaparaApi } from '../commissionUi';
import {
  ErrorBanner, ExportButtons, PageHeader, SuccessBanner, call, currentPeriod, exportReport, inputCls, periodText, shiftPeriod,
  type AssetCategory, type Report,
} from './assetShared';

type Preview = {
  period: string;
  total: number;
  entryCount: number;
  assets: { assetId: string; assetCode: string; assetName: string; categoryName: string; total: number; periods: { period: string; amount: number; accumulatedAfter: number; bookValueAfter: number }[] }[];
};
type HistoryRow = { id: string; assetId: string; assetCode: string; assetName: string; categoryName: string; period: string; amount: number; accumulatedAfter: number; bookValueAfter: number; journalEntryNumber: string | null };

const DepreciationPage: React.FC = () => {
  const { user } = useAuth();
  const canWrite = (user?.permissions ?? []).includes('asset:write');
  const [period, setPeriod] = useState(currentPeriod());
  const [preview, setPreview] = useState<Preview | null>(null);
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [categories, setCategories] = useState<AssetCategory[]>([]);
  const [hFilter, setHFilter] = useState({ startPeriod: shiftPeriod(currentPeriod(), -11), endPeriod: currentPeriod(), categoryId: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);

  const loadPreview = useCallback(async () => {
    try { setPreview(await call<Preview>(vyaparaApi().assetDepreciationPreview({ token: '', period }))); } catch (err: any) { setError(err.message); }
  }, [period]);

  const loadHistory = useCallback(async () => {
    try {
      setHistory(await call<HistoryRow[]>(vyaparaApi().assetDepreciationHistory({ token: '', startPeriod: hFilter.startPeriod || undefined, endPeriod: hFilter.endPeriod || undefined, categoryId: hFilter.categoryId || undefined })));
    } catch (err: any) { setError(err.message); }
  }, [hFilter]);

  useEffect(() => { void loadPreview(); }, [loadPreview]);
  useEffect(() => { void loadHistory(); }, [loadHistory]);
  useEffect(() => { void call<AssetCategory[]>(vyaparaApi().assetCategories()).then(setCategories).catch(() => undefined); }, []);

  const post = async () => {
    if (!preview || preview.entryCount === 0) return;
    if (!window.confirm(`Posting ${preview.entryCount} periode penyusutan sebesar ${money(preview.total)} sampai ${periodText(period)}?\n\nSetiap periode dijurnal: Dr Beban Penyusutan / Cr Akumulasi Penyusutan. Periode yang sudah diposting tidak akan diposting ulang.`)) return;
    setBusy(true);
    setError(null);
    try {
      const result = await call<{ entriesPosted: number; assetsProcessed: number; totalAmount: number }>(vyaparaApi().assetRunDepreciation({ token: '', period }));
      setNotice(result.entriesPosted === 0 ? 'Tidak ada penyusutan baru — semua periode sudah diposting.' : `${result.entriesPosted} periode untuk ${result.assetsProcessed} aset diposting (${money(result.totalAmount)}).`);
      await Promise.all([loadPreview(), loadHistory()]);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const doExport = async (format: 'pdf' | 'xlsx' | 'csv') => {
    try {
      const start = `${hFilter.startPeriod || '2000-01'}-01`;
      const [y, m] = (hFilter.endPeriod || currentPeriod()).split('-').map(Number) as [number, number];
      const end = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
      const report = await call<Report>(vyaparaApi().assetReport({ token: '', type: 'depreciation-schedule', startDate: start, endDate: end, categoryId: hFilter.categoryId || undefined }));
      const message = await exportReport(report, format);
      if (message) setError(message);
    } catch (err: any) { setError(err.message); }
  };

  const historyTotal = history.reduce((s, h) => s + h.amount, 0);

  return (
    <div className="font-inter text-vyapara-text">
      <PageHeader title="Manajemen Penyusutan" subtitle="Garis lurus 20%/tahun (default) • dihitung per periode bulanan • tidak pernah diposting dua kali" />
      <ErrorBanner message={error} onClose={() => setError(null)} />
      <SuccessBanner message={notice} />

      <div className="mb-5 grid grid-cols-1 gap-5 xl:grid-cols-3">
        <Panel title="Posting Penyusutan" subtitle="Semua periode yang belum diposting sampai periode terpilih (catch-up)" className="xl:col-span-2">
          <div className="mb-4 flex flex-wrap items-end gap-3">
            <label className="text-[10px] font-semibold uppercase tracking-wider text-vyapara-secondary">
              Sampai Periode
              <input type="month" max={currentPeriod()} value={period} onChange={(e) => setPeriod(e.target.value)} className={`mt-1 block ${inputCls}`} />
            </label>
            {canWrite && (
              <button type="button" onClick={post} disabled={busy || !preview || preview.entryCount === 0} className="rounded-lg bg-vyapara-navy px-5 py-2.5 text-sm font-semibold text-white hover:bg-vyapara-blue disabled:opacity-50">
                {busy ? 'Memposting…' : 'Posting Penyusutan'}
              </button>
            )}
          </div>
          <div className="mb-3 grid grid-cols-2 gap-3 md:grid-cols-3">
            <KpiCard label="Aset Terdampak" value={String(preview?.assets.length ?? 0)} tone="blue" icon={kpiIcons.store} />
            <KpiCard label="Periode Belum Diposting" value={String(preview?.entryCount ?? 0)} tone="orange" icon={kpiIcons.outstanding} />
            <KpiCard label="Total Penyusutan" value={money(preview?.total ?? 0)} tone="navy" icon={kpiIcons.commission} />
          </div>
          {preview && preview.assets.length === 0 ? (
            <p className="rounded-xl bg-emerald-50 px-4 py-6 text-center text-sm text-emerald-800">Semua penyusutan sudah diposting sampai {periodText(period)}.</p>
          ) : (
            <div className="max-h-[360px] overflow-auto rounded-xl border border-vyapara-border">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-vyapara-surface text-[10px] uppercase tracking-wider text-vyapara-secondary">
                  <tr><th className="px-3 py-2 text-left">Aset</th><th className="px-3 py-2 text-left">Kategori</th><th className="px-3 py-2 text-left">Periode</th><th className="px-3 py-2 text-right">Jumlah</th><th className="px-3 py-2 text-right">Nilai Buku Setelah</th></tr>
                </thead>
                <tbody className="divide-y divide-vyapara-border">
                  {preview?.assets.map((a) => {
                    const last = a.periods[a.periods.length - 1];
                    return (
                      <React.Fragment key={a.assetId}>
                        <tr className="cursor-pointer hover:bg-vyapara-light-blue/30" onClick={() => setExpanded(expanded === a.assetId ? null : a.assetId)}>
                          <td className="px-3 py-2"><span className="font-mono text-[11px] text-vyapara-secondary">{a.assetCode}</span> {a.assetName}</td>
                          <td className="px-3 py-2 text-xs">{a.categoryName}</td>
                          <td className="whitespace-nowrap px-3 py-2 text-xs">{a.periods.length === 1 ? periodText(a.periods[0]!.period) : `${periodText(a.periods[0]!.period)} – ${periodText(last!.period)} (${a.periods.length})`} {a.periods.length > 1 && <span className="text-vyapara-blue">{expanded === a.assetId ? '▲' : '▼'}</span>}</td>
                          <td className="whitespace-nowrap px-3 py-2 text-right font-semibold tabular-nums">{money(a.total)}</td>
                          <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{money(last?.bookValueAfter ?? 0)}</td>
                        </tr>
                        {expanded === a.assetId && a.periods.map((p) => (
                          <tr key={p.period} className="bg-vyapara-surface/50 text-xs">
                            <td className="px-3 py-1" colSpan={2} />
                            <td className="px-3 py-1">{periodText(p.period)}</td>
                            <td className="px-3 py-1 text-right tabular-nums">{money(p.amount)}</td>
                            <td className="px-3 py-1 text-right tabular-nums">{money(p.bookValueAfter)}</td>
                          </tr>
                        ))}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
        <Panel title="Kebijakan & Kontrol" subtitle="Ringkasan aturan perhitungan">
          <ul className="space-y-2 text-xs leading-relaxed text-vyapara-text">
            <li><b>Garis lurus:</b> Penyusutan/tahun = (Harga Perolehan − Nilai Residu) × Tarif. Per bulan = ÷ 12.</li>
            <li><b>Saldo menurun:</b> Nilai buku × Tarif ÷ 12; bulan terakhir masa manfaat dihabiskan sampai nilai residu.</li>
            <li><b>Pembulatan:</b> rupiah penuh dari jadwal kumulatif, sehingga total akhir tepat sama dengan nilai yang dapat disusutkan.</li>
            <li><b>Mulai:</b> bulan tanggal mulai penyusutan (konvensi bulan penuh).</li>
            <li><b>Tidak ganda:</b> satu baris per aset per periode (indeks unik database) + satu jurnal per baris.</li>
            <li><b>Berhenti otomatis:</b> setelah mencapai nilai residu, atau aset dilepas/dihentikan.</li>
            <li><b>Inventaris lama:</b> periode sebelum tanggal mulai pembukuan masuk saldo awal, tidak dijurnal ulang.</li>
          </ul>
        </Panel>
      </div>

      <Panel
        title="Riwayat Penyusutan"
        subtitle={`${history.length} baris • total ${money(historyTotal)}`}
        actions={<ExportButtons onExport={doExport} disabled={history.length === 0} />}
      >
        <div className="mb-3 flex flex-wrap items-end gap-2">
          <label className="text-[10px] font-semibold uppercase tracking-wider text-vyapara-secondary">Dari<input type="month" className={`mt-1 block ${inputCls}`} value={hFilter.startPeriod} onChange={(e) => setHFilter({ ...hFilter, startPeriod: e.target.value })} /></label>
          <label className="text-[10px] font-semibold uppercase tracking-wider text-vyapara-secondary">Sampai<input type="month" className={`mt-1 block ${inputCls}`} value={hFilter.endPeriod} onChange={(e) => setHFilter({ ...hFilter, endPeriod: e.target.value })} /></label>
          <label className="min-w-[200px] text-[10px] font-semibold uppercase tracking-wider text-vyapara-secondary">Kategori
            <select className={`mt-1 block ${inputCls}`} value={hFilter.categoryId} onChange={(e) => setHFilter({ ...hFilter, categoryId: e.target.value })}>
              <option value="">Semua kategori</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
        </div>
        <div className="max-h-[420px] overflow-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-vyapara-surface text-[10px] uppercase tracking-wider text-vyapara-secondary">
              <tr><th className="px-3 py-2 text-left">Periode</th><th className="px-3 py-2 text-left">Aset</th><th className="px-3 py-2 text-left">Kategori</th><th className="px-3 py-2 text-right">Penyusutan</th><th className="px-3 py-2 text-right">Akumulasi</th><th className="px-3 py-2 text-right">Nilai Buku</th><th className="px-3 py-2 text-left">Jurnal</th></tr>
            </thead>
            <tbody className="divide-y divide-vyapara-border">
              {history.map((h) => (
                <tr key={h.id} className="hover:bg-vyapara-surface/60">
                  <td className="whitespace-nowrap px-3 py-2">{periodText(h.period)}</td>
                  <td className="px-3 py-2"><span className="font-mono text-[11px] text-vyapara-secondary">{h.assetCode}</span> {h.assetName}</td>
                  <td className="px-3 py-2 text-xs">{h.categoryName}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{money(h.amount)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{money(h.accumulatedAfter)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{money(h.bookValueAfter)}</td>
                  <td className="px-3 py-2 font-mono text-[11px]">{h.journalEntryNumber ?? '-'}</td>
                </tr>
              ))}
              {history.length === 0 && <tr><td colSpan={7} className="px-3 py-10 text-center text-sm text-vyapara-secondary">Belum ada penyusutan diposting pada rentang ini.</td></tr>}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
};

export default DepreciationPage;
