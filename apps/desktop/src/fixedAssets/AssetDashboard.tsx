/* Asset Valuation Dashboard — every number comes from the database (no sample data). */
import React, { useCallback, useEffect, useState } from 'react';
import { ColumnChart, HBarChart, KpiCard, Panel, SERIES, dateText, kpiIcons, money, vyaparaApi } from '../commissionUi';
import { ErrorBanner, PageHeader, call, lifeText, type Asset } from './assetShared';

type Dashboard = {
  kpis: {
    totalInventoryCapital: number; inventorySkuCount: number; totalAcquisitionCost: number; totalAccumulatedDepreciation: number; totalBookValue: number;
    oldAssets: number; newAssets: number; activeAssets: number; retiredAssets: number; depreciationThisYear: number; pendingDepreciationPeriods: number;
  };
  byCategory: { categoryId: string; categoryName: string; count: number; acquisitionCost: number; accumulatedDepreciation: number; bookValue: number }[];
  depreciationByYear: { year: string; actual: number; projected: number }[];
  bookValueTrend: { period: string; acquisitionCost: number; bookValue: number }[];
  composition: { origin: 'OLD' | 'NEW'; count: number; acquisitionCost: number; bookValue: number }[];
  topAssets: Asset[];
  nearingEndOfLife: Asset[];
  upcomingMaintenance: { id: string; assetCode: string; assetName: string; nextDueDate: string | null; description: string }[];
};

const AssetDashboard: React.FC<{ onNavigate?: (view: 'depreciation' | 'assetsOld' | 'assetsNew' | 'inventoryValuation') => void }> = ({ onNavigate }) => {
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await call<Dashboard>(vyaparaApi().assetDashboard()));
      setError(null);
    } catch (err: any) {
      setError(err.message);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => vyaparaApi().onAssetWindowClosed?.(() => void load()), [load]);

  const openAsset = (id: string) => void vyaparaApi().assetOpenWindow({ token: '', assetId: id });

  if (!data) {
    return (
      <div className="font-inter">
        <PageHeader title="Asset Dashboard" subtitle="Valuasi persediaan dan aset tetap" />
        <ErrorBanner message={error} />
        {!error && <p className="py-16 text-center text-sm text-vyapara-secondary">Memuat dashboard…</p>}
      </div>
    );
  }
  const k = data.kpis;
  const hasAssets = k.activeAssets + k.retiredAssets > 0;
  const old = data.composition.find((c) => c.origin === 'OLD');
  const fresh = data.composition.find((c) => c.origin === 'NEW');

  return (
    <div className="font-inter text-vyapara-text">
      <PageHeader
        title="Asset Dashboard"
        subtitle="Modal persediaan barang dagang dan nilai aset tetap — dipisahkan, tidak dicampur"
        actions={<button type="button" onClick={() => void load()} className="rounded-lg border border-vyapara-border px-3 py-2 text-xs font-semibold text-vyapara-navy hover:bg-vyapara-light-blue">↻ Muat ulang</button>}
      />
      <ErrorBanner message={error} onClose={() => setError(null)} />

      {k.pendingDepreciationPeriods > 0 && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <span><b>{k.pendingDepreciationPeriods}</b> periode penyusutan belum diposting sampai bulan ini.</span>
          {onNavigate && <button type="button" onClick={() => onNavigate('depreciation')} className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700">Buka Manajemen Penyusutan</button>}
        </div>
      )}

      <section aria-label="Ringkasan nilai" className="mb-3 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <KpiCard label="Total Modal Persediaan" value={money(k.totalInventoryCapital)} sub={`${k.inventorySkuCount} SKU • stok × HPP`} tone="navy" icon={kpiIcons.store} />
        <KpiCard label="Harga Perolehan Aset Tetap" value={money(k.totalAcquisitionCost)} sub={`${k.activeAssets} aset aktif`} tone="blue" icon={kpiIcons.invoice} />
        <KpiCard label="Akumulasi Penyusutan" value={money(k.totalAccumulatedDepreciation)} sub={`Tahun ini ${money(k.depreciationThisYear)}`} tone="orange" icon={kpiIcons.outstanding} />
        <KpiCard label="Nilai Buku Aset Tetap" value={money(k.totalBookValue)} sub="Harga perolehan − akumulasi" tone="green" icon={kpiIcons.paid} />
      </section>
      <section aria-label="Ringkasan jumlah aset" className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <KpiCard label="Inventaris Lama" value={String(k.oldAssets)} sub={old ? `Nilai buku ${money(old.bookValue)}` : undefined} tone="purple" icon={kpiIcons.outstanding} />
        <KpiCard label="Inventaris Baru" value={String(k.newAssets)} sub={fresh ? `Nilai buku ${money(fresh.bookValue)}` : undefined} tone="blue" icon={kpiIcons.sales} />
        <KpiCard label="Aset Aktif" value={String(k.activeAssets)} sub="Aktif + dalam perbaikan" tone="green" icon={kpiIcons.paid} />
        <KpiCard label="Aset Dilepas / Dihentikan" value={String(k.retiredAssets)} sub="Tidak lagi disusutkan" tone="red" icon={kpiIcons.commission} />
      </section>

      {!hasAssets ? (
        <div className="rounded-2xl border border-dashed border-vyapara-border bg-white p-10 text-center shadow-sm">
          <p className="text-base font-bold text-vyapara-navy">Belum ada aset tetap tercatat</p>
          <p className="mt-1 text-sm text-vyapara-secondary">Daftarkan aset yang sudah dimiliki sebagai Inventaris Lama, dan pembelian baru sebagai Inventaris Baru.</p>
          {onNavigate && (
            <div className="mt-4 flex justify-center gap-2">
              <button type="button" onClick={() => onNavigate('assetsOld')} className="rounded-lg bg-vyapara-navy px-4 py-2 text-sm font-semibold text-white hover:bg-vyapara-blue">Inventaris Lama</button>
              <button type="button" onClick={() => onNavigate('assetsNew')} className="rounded-lg border border-vyapara-border px-4 py-2 text-sm font-semibold text-vyapara-navy hover:bg-vyapara-light-blue">Inventaris Baru</button>
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="mb-5 grid grid-cols-1 gap-5 xl:grid-cols-2">
            <Panel title="Nilai Buku per Kategori" subtitle="Aset aktif, diurutkan dari nilai terbesar">
              <HBarChart
                valueLabel="Nilai buku"
                data={data.byCategory.map((c) => ({ label: c.categoryName, value: c.bookValue, extra: `${c.count} aset • perolehan ${money(c.acquisitionCost)}` }))}
              />
            </Panel>
            <Panel title="Penyusutan per Tahun" subtitle="Realisasi (diposting) dan proyeksi dari jadwal penyusutan">
              <ColumnChart
                ariaLabel="Penyusutan per tahun"
                periods={data.depreciationByYear.map((y) => y.year)}
                formatLabel={(year) => year}
                series={[
                  { name: 'Realisasi', color: SERIES.primary, values: data.depreciationByYear.map((y) => y.actual) },
                  { name: 'Proyeksi', color: SERIES.secondary, values: data.depreciationByYear.map((y) => y.projected) },
                ]}
              />
            </Panel>
          </div>

          <div className="mb-5 grid grid-cols-1 gap-5 xl:grid-cols-3">
            <Panel title="Harga Perolehan vs Nilai Buku" subtitle="Posisi akhir bulan, 12 bulan terakhir" className="xl:col-span-2">
              <ColumnChart
                ariaLabel="Harga perolehan dan nilai buku 12 bulan terakhir"
                periods={data.bookValueTrend.map((p) => p.period)}
                series={[
                  { name: 'Harga Perolehan', color: '#90CAF9', values: data.bookValueTrend.map((p) => p.acquisitionCost) },
                  { name: 'Nilai Buku', color: SERIES.primary, values: data.bookValueTrend.map((p) => p.bookValue) },
                ]}
              />
            </Panel>
            <Panel title="Komposisi Inventaris" subtitle="Lama vs baru (aset aktif)">
              <div className="space-y-4 pt-2">
                {data.composition.map((c) => {
                  const total = data.composition.reduce((s, x) => s + x.bookValue, 0) || 1;
                  const pct = Math.round((c.bookValue / total) * 100);
                  return (
                    <div key={c.origin}>
                      <div className="mb-1 flex justify-between text-xs">
                        <span className="font-semibold">{c.origin === 'OLD' ? 'Inventaris Lama' : 'Inventaris Baru'} <span className="font-normal text-vyapara-secondary">({c.count} aset)</span></span>
                        <span className="tabular-nums">{pct}%</span>
                      </div>
                      <div className="h-3 overflow-hidden rounded-full bg-vyapara-surface" role="img" aria-label={`${pct}% nilai buku`}>
                        <div className="h-full rounded-full" style={{ width: `${pct}%`, background: c.origin === 'OLD' ? SERIES.secondary : SERIES.primary }} />
                      </div>
                      <p className="mt-1 text-[11px] text-vyapara-secondary">Nilai buku {money(c.bookValue)} • perolehan {money(c.acquisitionCost)}</p>
                    </div>
                  );
                })}
              </div>
            </Panel>
          </div>

          <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
            <Panel title="Aset dengan Nilai Buku Tertinggi" subtitle="10 teratas">
              <table className="w-full text-sm">
                <thead className="text-[10px] uppercase tracking-wider text-vyapara-secondary"><tr><th className="py-1.5 text-left">Aset</th><th className="py-1.5 text-left">Kategori</th><th className="py-1.5 text-right">Perolehan</th><th className="py-1.5 text-right">Nilai Buku</th></tr></thead>
                <tbody className="divide-y divide-vyapara-border">
                  {data.topAssets.map((a) => (
                    <tr key={a.id} className="cursor-pointer hover:bg-vyapara-light-blue/30" onClick={() => openAsset(a.id)}>
                      <td className="py-1.5"><span className="font-mono text-[11px] text-vyapara-secondary">{a.assetCode}</span><p className="font-medium">{a.name}</p></td>
                      <td className="py-1.5 text-xs">{a.categoryName}</td>
                      <td className="py-1.5 text-right tabular-nums">{money(a.acquisitionCost)}</td>
                      <td className="py-1.5 text-right font-semibold tabular-nums text-vyapara-navy">{money(a.bookValue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Panel>
            <Panel title="Mendekati Akhir Masa Manfaat" subtitle="Sisa manfaat ≤ 12 bulan — rencanakan penggantian">
              {data.nearingEndOfLife.length === 0 ? (
                <p className="py-8 text-center text-sm text-vyapara-secondary">Tidak ada aset yang mendekati akhir masa manfaat.</p>
              ) : (
                <table className="w-full text-sm">
                  <thead className="text-[10px] uppercase tracking-wider text-vyapara-secondary"><tr><th className="py-1.5 text-left">Aset</th><th className="py-1.5 text-left">Lokasi</th><th className="py-1.5 text-right">Nilai Buku</th><th className="py-1.5 text-right">Sisa</th></tr></thead>
                  <tbody className="divide-y divide-vyapara-border">
                    {data.nearingEndOfLife.map((a) => (
                      <tr key={a.id} className="cursor-pointer hover:bg-vyapara-light-blue/30" onClick={() => openAsset(a.id)}>
                        <td className="py-1.5"><span className="font-mono text-[11px] text-vyapara-secondary">{a.assetCode}</span><p className="font-medium">{a.name}</p></td>
                        <td className="py-1.5 text-xs">{a.location ?? '-'}</td>
                        <td className="py-1.5 text-right tabular-nums">{money(a.bookValue)}</td>
                        <td className="py-1.5 text-right"><span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">{lifeText(a.remainingLifeMonths)}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {data.upcomingMaintenance.length > 0 && (
                <div className="mt-4 border-t border-vyapara-border pt-3">
                  <p className="mb-2 text-xs font-bold text-vyapara-navy">Jadwal Pemeliharaan Berikutnya</p>
                  <ul className="space-y-1 text-xs">
                    {data.upcomingMaintenance.map((m) => (
                      <li key={m.id} className="flex justify-between gap-2"><span>{m.assetCode} — {m.description}</span><span className="whitespace-nowrap text-vyapara-secondary">{dateText(m.nextDueDate)}</span></li>
                    ))}
                  </ul>
                </div>
              )}
            </Panel>
          </div>
        </>
      )}
    </div>
  );
};

export default AssetDashboard;
