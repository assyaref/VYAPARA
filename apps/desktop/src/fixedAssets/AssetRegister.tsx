/* Inventaris Lama / Inventaris Baru — asset register with search, filters, export and registration. */
import React, { useCallback, useEffect, useState } from 'react';
import useAuth from '../authStore';
import { KpiCard, Panel, dateText, kpiIcons, money, vyaparaApi } from '../commissionUi';
import AssetForm from './AssetForm';
import AssetImportDialog from './AssetImportDialog';
import {
  AssetStatusBadge, ErrorBanner, ExportButtons, PageHeader, SuccessBanner, call, exportReport, inputCls, lifeText, periodText,
  type Asset, type AssetCategory, type Report,
} from './assetShared';

const AssetRegister: React.FC<{ origin: 'OLD' | 'NEW' }> = ({ origin }) => {
  const { user } = useAuth();
  const canWrite = (user?.permissions ?? []).includes('asset:write');
  const [assets, setAssets] = useState<Asset[]>([]);
  const [categories, setCategories] = useState<AssetCategory[]>([]);
  const [locations, setLocations] = useState<string[]>([]);
  const [openingDate, setOpeningDate] = useState('');
  const [filters, setFilters] = useState({ search: '', categoryId: '', location: '', status: '' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [form, setForm] = useState<{ asset: Asset | null } | null>(null);
  const [settingsDraft, setSettingsDraft] = useState('');
  const [importOpen, setImportOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const api = vyaparaApi();
      const [list, cats, locs, settings] = await Promise.all([
        call<Asset[]>(api.assetList({ token: '', origin, search: filters.search || undefined, categoryId: filters.categoryId || undefined, location: filters.location || undefined, status: filters.status || undefined })),
        call<AssetCategory[]>(api.assetCategories()),
        call<string[]>(api.assetLocations()),
        call<{ openingDate: string }>(api.assetSettings()),
      ]);
      setAssets(list);
      setCategories(cats);
      setLocations(locs);
      setOpeningDate(settings.openingDate);
      setSettingsDraft(settings.openingDate);
      setError(null);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [origin, filters]);

  useEffect(() => {
    const handle = setTimeout(() => void load(), 200);
    return () => clearTimeout(handle);
  }, [load]);

  // refresh after edits made in a detail window
  useEffect(() => vyaparaApi().onAssetWindowClosed?.(() => void load()), [load]);

  const openDetail = async (asset: Asset) => {
    try { await call(vyaparaApi().assetOpenWindow({ token: '', assetId: asset.id })); } catch (err: any) { setError(err.message); }
  };

  const doExport = async (format: 'pdf' | 'xlsx' | 'csv') => {
    try {
      const report = await call<Report>(vyaparaApi().assetReport({
        token: '', type: origin === 'OLD' ? 'old-asset-register' : 'new-asset-register',
        categoryId: filters.categoryId || undefined, location: filters.location || undefined, status: filters.status || undefined,
      }));
      const message = await exportReport(report, format);
      if (message) setError(message);
    } catch (err: any) { setError(err.message); }
  };

  const saveSettings = async () => {
    try {
      await call(vyaparaApi().assetSetSettings({ token: '', openingDate: settingsDraft }));
      setNotice('Tanggal mulai pembukuan disimpan. Berlaku untuk inventaris lama yang didaftarkan berikutnya.');
      await load();
    } catch (err: any) { setError(err.message); }
  };

  const inService = assets.filter((a) => a.status === 'ACTIVE' || a.status === 'MAINTENANCE');
  const totals = {
    cost: inService.reduce((s, a) => s + a.acquisitionCost, 0),
    acc: inService.reduce((s, a) => s + a.accumulatedDepreciation, 0),
    book: inService.reduce((s, a) => s + a.bookValue, 0),
  };
  const title = origin === 'OLD' ? 'Inventaris Lama' : 'Inventaris Baru';

  return (
    <div className="font-inter text-vyapara-text">
      <PageHeader
        title={title}
        subtitle={origin === 'OLD'
          ? 'Aset yang sudah dimiliki sebelum PARKER GRAFIKA digunakan — tanggal & harga perolehan historis, akumulasi penyusutan sebagai saldo awal'
          : 'Aset yang dibeli setelah PARKER GRAFIKA digunakan — dapat diambil dari faktur pembelian, penyusutan otomatis'}
        actions={canWrite && (
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setImportOpen(true)} disabled={categories.length === 0} className="rounded-xl border border-vyapara-border bg-white px-5 py-2.5 text-sm font-semibold text-vyapara-navy shadow-sm hover:bg-vyapara-light-blue disabled:opacity-50">
              ⤒ Import / Template CSV
            </button>
            <button type="button" onClick={() => setForm({ asset: null })} disabled={categories.length === 0} className="rounded-xl bg-vyapara-navy px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-vyapara-blue disabled:opacity-50">
              + Daftarkan {title}
            </button>
          </div>
        )}
      />
      <ErrorBanner message={error} onClose={() => setError(null)} />
      <SuccessBanner message={notice} />

      <div className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <KpiCard label="Jumlah Aset Aktif" value={String(inService.length)} sub={`${assets.length - inService.length} dilepas/dihentikan`} tone="navy" icon={kpiIcons.store} />
        <KpiCard label="Harga Perolehan" value={money(totals.cost)} tone="blue" icon={kpiIcons.invoice} />
        <KpiCard label="Akumulasi Penyusutan" value={money(totals.acc)} tone="orange" icon={kpiIcons.outstanding} />
        <KpiCard label="Nilai Buku" value={money(totals.book)} tone="green" icon={kpiIcons.paid} />
      </div>

      {origin === 'OLD' && (
        <div className="mb-5 flex flex-wrap items-end gap-3 rounded-2xl border border-vyapara-border bg-white p-4 shadow-sm">
          <div className="min-w-[260px] flex-1">
            <p className="text-sm font-bold text-vyapara-navy">Tanggal Mulai Pembukuan Aset di PARKER GRAFIKA</p>
            <p className="text-xs text-vyapara-secondary">Penyusutan sebelum tanggal ini dihitung sebagai akumulasi saldo awal (tidak dijurnal ulang). Saat ini: <b>{dateText(openingDate)}</b></p>
          </div>
          {canWrite && (
            <>
              <input type="date" aria-label="Tanggal mulai pembukuan" className="rounded-lg border border-vyapara-border px-3 py-2 text-sm" value={settingsDraft} onChange={(e) => setSettingsDraft(e.target.value)} />
              <button type="button" onClick={saveSettings} disabled={!settingsDraft || settingsDraft === openingDate} className="rounded-lg border border-vyapara-border px-4 py-2 text-sm font-semibold text-vyapara-navy hover:bg-vyapara-light-blue disabled:opacity-40">Simpan</button>
            </>
          )}
        </div>
      )}

      <Panel
        title={`Daftar ${title}`}
        subtitle={`${assets.length} aset • klik baris untuk membuka detail di jendela terpisah`}
        actions={<ExportButtons onExport={doExport} disabled={assets.length === 0} />}
      >
        <div className="mb-3 grid grid-cols-1 gap-2 md:grid-cols-4">
          <input type="search" className={inputCls} placeholder="Cari kode, nama, no. seri, merek, PJ…" value={filters.search} onChange={(e) => setFilters({ ...filters, search: e.target.value })} aria-label="Cari aset" />
          <select className={inputCls} value={filters.categoryId} onChange={(e) => setFilters({ ...filters, categoryId: e.target.value })} aria-label="Filter kategori">
            <option value="">Semua kategori</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select className={inputCls} value={filters.location} onChange={(e) => setFilters({ ...filters, location: e.target.value })} aria-label="Filter lokasi">
            <option value="">Semua lokasi</option>
            {locations.map((l) => <option key={l} value={l}>{l}</option>)}
          </select>
          <select className={inputCls} value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })} aria-label="Filter status">
            <option value="">Semua status</option>
            <option value="ACTIVE">Aktif</option><option value="MAINTENANCE">Perbaikan</option><option value="INACTIVE">Dilepas / Dihentikan</option>
          </select>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-vyapara-surface text-[10px] uppercase tracking-wider text-vyapara-secondary">
              <tr>
                <th className="px-3 py-2 text-left">Kode</th>
                <th className="px-3 py-2 text-left">Nama / Merek</th>
                <th className="px-3 py-2 text-left">Kategori</th>
                <th className="px-3 py-2 text-left">Lokasi / PJ</th>
                <th className="px-3 py-2 text-left">{origin === 'OLD' ? 'Diperoleh' : 'Dibeli'}</th>
                <th className="px-3 py-2 text-right">Harga Perolehan</th>
                <th className="px-3 py-2 text-right">Akum. Penyusutan</th>
                <th className="px-3 py-2 text-right">Nilai Buku</th>
                <th className="px-3 py-2 text-left">Sisa Manfaat</th>
                <th className="px-3 py-2 text-left">Status</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-vyapara-border">
              {loading && assets.length === 0 && <tr><td colSpan={11} className="px-3 py-10 text-center text-vyapara-secondary">Memuat…</td></tr>}
              {!loading && assets.length === 0 && (
                <tr><td colSpan={11} className="px-3 py-12 text-center text-sm text-vyapara-secondary">
                  Belum ada {title.toLowerCase()}.{canWrite ? ' Klik "Daftarkan" untuk mencatat aset pertama.' : ''}
                </td></tr>
              )}
              {assets.map((a) => (
                <tr key={a.id} className="cursor-pointer hover:bg-vyapara-light-blue/30" onClick={() => void openDetail(a)}>
                  <td className="whitespace-nowrap px-3 py-2 font-mono text-xs font-semibold text-vyapara-navy">{a.assetCode}</td>
                  <td className="px-3 py-2"><p className="font-medium">{a.name}</p><p className="text-[11px] text-vyapara-secondary">{[a.brand, a.model, a.serialNumber].filter(Boolean).join(' • ') || '-'}</p></td>
                  <td className="px-3 py-2 text-xs">{a.categoryName}</td>
                  <td className="px-3 py-2 text-xs">{a.location ?? '-'}<p className="text-[11px] text-vyapara-secondary">{a.responsiblePerson ?? ''}</p></td>
                  <td className="whitespace-nowrap px-3 py-2 text-xs">{dateText(a.acquisitionDate)}{origin === 'OLD' && <p className="text-[11px] text-vyapara-secondary">buku: {periodText(a.openingPeriod)}</p>}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{money(a.acquisitionCost)}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-amber-700">{money(a.accumulatedDepreciation)}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-right font-semibold tabular-nums text-vyapara-navy">{money(a.bookValue)}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-xs">{a.fullyDepreciated ? 'Habis disusutkan' : a.status === 'ACTIVE' || a.status === 'MAINTENANCE' ? lifeText(a.remainingLifeMonths) : '-'}</td>
                  <td className="px-3 py-2"><AssetStatusBadge status={a.status} /></td>
                  <td className="whitespace-nowrap px-3 py-2 text-right" onClick={(e) => e.stopPropagation()}>
                    <button type="button" onClick={() => void openDetail(a)} className="mr-1 rounded-md border border-vyapara-border px-2.5 py-1 text-xs font-semibold text-vyapara-navy hover:bg-vyapara-light-blue">Detail</button>
                    {canWrite && (a.status === 'ACTIVE' || a.status === 'MAINTENANCE') && (
                      <button type="button" onClick={() => setForm({ asset: a })} className="rounded-md bg-vyapara-navy px-2.5 py-1 text-xs font-semibold text-white hover:bg-vyapara-blue">Ubah</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      {form && (
        <AssetForm
          origin={origin}
          categories={categories}
          locations={locations}
          defaultOpeningDate={openingDate}
          asset={form.asset}
          onClose={() => setForm(null)}
          onSaved={(saved) => {
            setForm(null);
            setNotice(`${saved.assetCode} — ${saved.name} tersimpan. Nilai buku ${money(saved.bookValue)}.`);
            void load();
          }}
        />
      )}

      {importOpen && (
        <AssetImportDialog
          origin={origin}
          onClose={() => setImportOpen(false)}
          onImported={(report) => {
            setImportOpen(false);
            setNotice(`Import selesai: ${report.imported} aset didaftarkan (total harga perolehan ${money(report.totals.acquisitionCost)}), ${report.skipped} dilewati, ${report.errors.length} error.`);
            void load();
          }}
        />
      )}
    </div>
  );
};

export default AssetRegister;
