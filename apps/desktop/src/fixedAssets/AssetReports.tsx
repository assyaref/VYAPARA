/* Asset Reports — 10 inventory & asset reports with period / category / location / status filters and PDF, Excel, CSV export. */
import React, { useEffect, useState } from 'react';
import useAuth from '../authStore';
import { Panel, vyaparaApi } from '../commissionUi';
import { ErrorBanner, ExportButtons, PageHeader, ReportTable, call, exportReport, inputCls, type AssetCategory, type Report } from './assetShared';

const REPORTS: { type: string; label: string; stock?: boolean; uses: ('period' | 'asOf' | 'category' | 'location' | 'status' | 'opname')[] }[] = [
  { type: 'stock-valuation', label: 'Stock Valuation Report — Valuasi Persediaan', stock: true, uses: ['category'] },
  { type: 'stock-opname', label: 'Stock Opname Report', stock: true, uses: ['period', 'opname', 'category'] },
  { type: 'old-asset-register', label: 'Old Asset Register — Inventaris Lama', uses: ['period', 'category', 'location', 'status'] },
  { type: 'new-asset-register', label: 'New Asset Register — Inventaris Baru', uses: ['period', 'category', 'location', 'status'] },
  { type: 'fixed-asset-register', label: 'Fixed Asset Register — Seluruh Aset Tetap', uses: ['period', 'category', 'location', 'status'] },
  { type: 'depreciation-schedule', label: 'Depreciation Schedule — Jadwal Penyusutan', uses: ['period', 'category', 'location', 'status'] },
  { type: 'accumulated-depreciation', label: 'Accumulated Depreciation Report', uses: ['period', 'category', 'location', 'status'] },
  { type: 'book-value', label: 'Asset Book Value Report — Nilai Buku', uses: ['asOf', 'category', 'location', 'status'] },
  { type: 'asset-movement', label: 'Asset Movement Report — Mutasi Aset', uses: ['period', 'category', 'location'] },
  { type: 'asset-disposal', label: 'Asset Disposal Report — Pelepasan Aset', uses: ['period', 'category'] },
];

type Option = { id: string; name: string };

const AssetReports: React.FC = () => {
  const { user } = useAuth();
  const perms = user?.permissions ?? [];
  const available = REPORTS.filter((r) => perms.includes(r.stock ? 'inventory:read' : 'asset:read'));
  const [type, setType] = useState(available[0]?.type ?? 'fixed-asset-register');
  const [filters, setFilters] = useState({ startDate: '', endDate: '', categoryId: '', location: '', status: '', opnameId: '' });
  const [assetCategories, setAssetCategories] = useState<AssetCategory[]>([]);
  const [productCategories, setProductCategories] = useState<Option[]>([]);
  const [locations, setLocations] = useState<string[]>([]);
  const [opnames, setOpnames] = useState<{ id: string; opnameNumber: string; opnameDate: string; status: string }[]>([]);
  const [report, setReport] = useState<Report | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const meta = REPORTS.find((r) => r.type === type)!;

  useEffect(() => {
    const api = vyaparaApi();
    if (perms.includes('asset:read')) {
      void call<AssetCategory[]>(api.assetCategories()).then(setAssetCategories).catch(() => undefined);
      void call<string[]>(api.assetLocations()).then(setLocations).catch(() => undefined);
    }
    if (perms.includes('inventory:read')) {
      void api.getCategories().then((res: any) => res?.ok && setProductCategories(res.data ?? [])).catch(() => undefined);
      void call<any[]>(api.opnameHistory({ token: '', limit: 200 })).then(setOpnames).catch(() => undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      const uses = new Set(meta.uses);
      setReport(await call<Report>(vyaparaApi().assetReport({
        token: '',
        type,
        startDate: uses.has('period') ? filters.startDate || undefined : undefined,
        endDate: uses.has('period') || uses.has('asOf') ? filters.endDate || undefined : undefined,
        categoryId: uses.has('category') ? filters.categoryId || undefined : undefined,
        location: uses.has('location') ? filters.location || undefined : undefined,
        status: uses.has('status') ? filters.status || undefined : undefined,
        opnameId: uses.has('opname') ? filters.opnameId || undefined : undefined,
      })));
    } catch (err: any) { setError(err.message); } finally { setBusy(false); }
  };

  useEffect(() => { setReport(null); setFilters((f) => ({ ...f, categoryId: '' })); }, [type]);

  const doExport = async (format: 'pdf' | 'xlsx' | 'csv') => {
    if (!report) return;
    const message = await exportReport(report, format);
    if (message) setError(message);
  };

  const categories: Option[] = meta.stock ? productCategories : assetCategories;
  const label = 'text-[10px] font-semibold uppercase tracking-wider text-vyapara-secondary';

  return (
    <div className="font-inter text-vyapara-text">
      <PageHeader title="Laporan Aset & Persediaan" subtitle="Semua laporan dihitung dari database • ekspor PDF, Excel (.xlsx) dan CSV" />
      <ErrorBanner message={error} onClose={() => setError(null)} />
      <Panel title="Pilih Laporan" className="mb-5">
        <div className="flex flex-wrap items-end gap-3">
          <label className={`min-w-[300px] flex-1 ${label}`}>Jenis Laporan
            <select className={`mt-1 block ${inputCls}`} value={type} onChange={(e) => setType(e.target.value)}>
              {available.map((r) => <option key={r.type} value={r.type}>{r.label}</option>)}
            </select>
          </label>
          {meta.uses.includes('period') && (
            <>
              <label className={label}>Dari<input type="date" className={`mt-1 block ${inputCls}`} value={filters.startDate} onChange={(e) => setFilters({ ...filters, startDate: e.target.value })} /></label>
              <label className={label}>Sampai<input type="date" className={`mt-1 block ${inputCls}`} value={filters.endDate} onChange={(e) => setFilters({ ...filters, endDate: e.target.value })} /></label>
            </>
          )}
          {meta.uses.includes('asOf') && (
            <label className={label}>Per Tanggal<input type="date" className={`mt-1 block ${inputCls}`} value={filters.endDate} onChange={(e) => setFilters({ ...filters, endDate: e.target.value })} /></label>
          )}
          {meta.uses.includes('opname') && (
            <label className={`min-w-[220px] ${label}`}>Sesi Opname
              <select className={`mt-1 block ${inputCls}`} value={filters.opnameId} onChange={(e) => setFilters({ ...filters, opnameId: e.target.value })}>
                <option value="">Riwayat semua sesi</option>
                {opnames.map((o) => <option key={o.id} value={o.id}>{o.opnameNumber} • {o.opnameDate} • {o.status}</option>)}
              </select>
            </label>
          )}
          {meta.uses.includes('category') && (
            <label className={`min-w-[200px] ${label}`}>Kategori
              <select className={`mt-1 block ${inputCls}`} value={filters.categoryId} onChange={(e) => setFilters({ ...filters, categoryId: e.target.value })}>
                <option value="">Semua kategori</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
          )}
          {meta.uses.includes('location') && (
            <label className={`min-w-[160px] ${label}`}>Lokasi
              <select className={`mt-1 block ${inputCls}`} value={filters.location} onChange={(e) => setFilters({ ...filters, location: e.target.value })}>
                <option value="">Semua lokasi</option>
                {locations.map((l) => <option key={l} value={l}>{l}</option>)}
              </select>
            </label>
          )}
          {meta.uses.includes('status') && (
            <label className={`min-w-[160px] ${label}`}>Status Aset
              <select className={`mt-1 block ${inputCls}`} value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}>
                <option value="">Semua status</option><option value="ACTIVE">Aktif</option><option value="MAINTENANCE">Perbaikan</option><option value="INACTIVE">Dilepas / Dihentikan</option>
              </select>
            </label>
          )}
          <button type="button" onClick={run} disabled={busy} className="rounded-lg bg-vyapara-navy px-5 py-2.5 text-sm font-semibold text-white hover:bg-vyapara-blue disabled:opacity-50">{busy ? 'Memuat…' : 'Tampilkan'}</button>
        </div>
      </Panel>

      {report && (
        <Panel title={report.title} subtitle={report.subtitle} actions={<ExportButtons onExport={doExport} disabled={report.rows.length === 0} />}>
          <ReportTable report={report} />
        </Panel>
      )}
    </div>
  );
};

export default AssetReports;
