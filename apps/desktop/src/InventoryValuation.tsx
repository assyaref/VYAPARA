/* Inventory Valuation — total merchandise capital = Σ stock × HPP (never selling price). */
import React, { useCallback, useEffect, useState } from 'react';
import useAuth from './authStore';
import { HBarChart, KpiCard, Panel, dateTimeText, kpiIcons, money, vyaparaApi } from './commissionUi';
import { ErrorBanner, ExportButtons, PageHeader, SuccessBanner, call, exportReport, inputCls, type Report } from './fixedAssets/assetShared';

type Row = { productId: string; productCode: string | null; productName: string; categoryName: string | null; unitName: string | null; stock: number; unitCost: number; totalValue: number };
type Valuation = {
  rows: Row[];
  summary: { totalSku: number; totalQuantity: number; totalInventoryValue: number; zeroCostSku: number; negativeStockSku: number };
  categories: { categoryId: string | null; categoryName: string; sku: number; quantity: number; value: number }[];
};
type Snapshot = { id: string; valuationDate: string; totalItems: number; totalCostValue: number; notes: string | null; userName: string | null; createdAt: string };

const InventoryValuation: React.FC = () => {
  const { user } = useAuth();
  const canSnapshot = (user?.permissions ?? []).includes('inventory:write');
  const [data, setData] = useState<Valuation | null>(null);
  const [categories, setCategories] = useState<{ id: string; name: string }[]>([]);
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const [filters, setFilters] = useState({ categoryId: '', search: '' });
  const [sort, setSort] = useState<'value' | 'name' | 'stock'>('value');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const api = vyaparaApi();
      const [valuation, snaps] = await Promise.all([
        call<Valuation>(api.stockValuation({ token: '', categoryId: filters.categoryId || undefined, search: filters.search || undefined })),
        call<Snapshot[]>(api.valuationSnapshots()),
      ]);
      setData(valuation);
      setSnapshots(snaps);
    } catch (err: any) { setError(err.message); }
  }, [filters]);

  useEffect(() => { const h = setTimeout(() => void load(), 200); return () => clearTimeout(h); }, [load]);
  useEffect(() => { void vyaparaApi().getCategories().then((res: any) => res?.ok && setCategories(res.data ?? [])).catch(() => undefined); }, []);

  const doExport = async (format: 'pdf' | 'xlsx' | 'csv') => {
    try {
      const report = await call<Report>(vyaparaApi().assetReport({ token: '', type: 'stock-valuation', categoryId: filters.categoryId || undefined }));
      const message = await exportReport(report, format);
      if (message) setError(message);
    } catch (err: any) { setError(err.message); }
  };

  const saveSnapshot = async () => {
    setBusy(true);
    try {
      const snap = await call<Snapshot>(vyaparaApi().saveValuationSnapshot({ token: '', notes: 'Snapshot valuasi persediaan' }));
      setNotice(`Snapshot valuasi ${money(snap.totalCostValue)} (${snap.totalItems} SKU) disimpan. Nilainya tidak berubah walau HPP produk diubah kemudian.`);
      await load();
    } catch (err: any) { setError(err.message); } finally { setBusy(false); }
  };

  const exportSnapshot = async (snap: Snapshot) => {
    try {
      const detail = await call<{ rows: Row[] }>(vyaparaApi().valuationSnapshot({ token: '', snapshotId: snap.id }));
      const report: Report = {
        type: 'stock-valuation',
        title: `Snapshot Valuasi Persediaan ${snap.valuationDate}`,
        subtitle: `Disimpan ${dateTimeText(snap.createdAt)} oleh ${snap.userName ?? '-'}`,
        columns: [
          { key: 'code', label: 'Kode', type: 'text' }, { key: 'name', label: 'Produk', type: 'text' }, { key: 'category', label: 'Kategori', type: 'text' },
          { key: 'stock', label: 'Stok', type: 'number' }, { key: 'unitCost', label: 'HPP', type: 'money' }, { key: 'totalValue', label: 'Nilai', type: 'money' },
        ],
        rows: detail.rows.map((r) => ({ code: r.productCode ?? '-', name: r.productName, category: r.categoryName ?? '-', stock: r.stock, unitCost: r.unitCost, totalValue: r.totalValue })),
        totals: { stock: detail.rows.reduce((s, r) => s + r.stock, 0), totalValue: detail.rows.reduce((s, r) => s + r.totalValue, 0) },
      };
      const message = await exportReport(report, 'xlsx');
      if (message) setError(message);
    } catch (err: any) { setError(err.message); }
  };

  const rows = [...(data?.rows ?? [])].sort((a, b) => (sort === 'value' ? b.totalValue - a.totalValue : sort === 'stock' ? b.stock - a.stock : a.productName.localeCompare(b.productName)));
  const s = data?.summary;

  return (
    <div className="font-inter text-vyapara-text">
      <PageHeader title="Inventory Valuation" subtitle="Total modal persediaan barang dagang = Σ stok × HPP (harga pokok di master produk). Harga jual tidak dipakai." />
      <ErrorBanner message={error} onClose={() => setError(null)} />
      <SuccessBanner message={notice} />

      <div className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <KpiCard label="Total Modal Persediaan" value={money(s?.totalInventoryValue ?? 0)} sub="Stok × HPP" tone="navy" icon={kpiIcons.store} />
        <KpiCard label="Total SKU" value={String(s?.totalSku ?? 0)} sub="Produk aktif" tone="blue" icon={kpiIcons.invoice} />
        <KpiCard label="Total Kuantitas" value={(s?.totalQuantity ?? 0).toLocaleString('id-ID')} sub="Seluruh satuan" tone="green" icon={kpiIcons.sales} />
        <KpiCard label="Perlu Dicek" value={String((s?.zeroCostSku ?? 0) + (s?.negativeStockSku ?? 0))} sub={`${s?.zeroCostSku ?? 0} HPP kosong • ${s?.negativeStockSku ?? 0} stok minus`} tone={(s?.zeroCostSku ?? 0) + (s?.negativeStockSku ?? 0) > 0 ? 'red' : 'purple'} icon={kpiIcons.outstanding} />
      </div>

      <div className="mb-5 grid grid-cols-1 gap-5 xl:grid-cols-3">
        <Panel title="Modal per Kategori" subtitle="Nilai persediaan (HPP)" className="xl:col-span-2">
          <HBarChart valueLabel="Nilai persediaan" data={(data?.categories ?? []).slice(0, 12).map((c) => ({ label: c.categoryName, value: c.value, extra: `${c.sku} SKU • ${c.quantity.toLocaleString('id-ID')} unit` }))} />
        </Panel>
        <Panel title="Snapshot Valuasi" subtitle="Nilai tersimpan untuk tutup buku / pembanding" actions={canSnapshot ? <button type="button" disabled={busy} onClick={saveSnapshot} className="rounded-lg bg-vyapara-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-vyapara-blue disabled:opacity-50">Simpan Snapshot</button> : undefined}>
          {snapshots.length === 0 ? <p className="py-6 text-center text-sm text-vyapara-secondary">Belum ada snapshot.</p> : (
            <ul className="max-h-[260px] divide-y divide-vyapara-border overflow-auto text-sm">
              {snapshots.map((snap) => (
                <li key={snap.id} className="flex items-center justify-between gap-2 py-2">
                  <span><b className="tabular-nums">{money(snap.totalCostValue)}</b><span className="block text-[11px] text-vyapara-secondary">{dateTimeText(snap.createdAt)} • {snap.totalItems} SKU • {snap.userName ?? '-'}</span></span>
                  <button type="button" onClick={() => void exportSnapshot(snap)} className="rounded-md border border-vyapara-border px-2 py-1 text-[11px] font-semibold text-vyapara-navy hover:bg-vyapara-light-blue">Excel</button>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <Panel title="Valuasi per Produk" subtitle={`${rows.length} produk`} actions={<ExportButtons onExport={doExport} disabled={rows.length === 0} />}>
        <div className="mb-3 grid grid-cols-1 gap-2 md:grid-cols-3">
          <input type="search" className={inputCls} placeholder="Cari nama, SKU, barcode…" value={filters.search} onChange={(e) => setFilters({ ...filters, search: e.target.value })} aria-label="Cari produk" />
          <select className={inputCls} value={filters.categoryId} onChange={(e) => setFilters({ ...filters, categoryId: e.target.value })} aria-label="Filter kategori">
            <option value="">Semua kategori</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select className={inputCls} value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} aria-label="Urutkan">
            <option value="value">Urut: nilai terbesar</option><option value="stock">Urut: stok terbanyak</option><option value="name">Urut: nama</option>
          </select>
        </div>
        <div className="max-h-[520px] overflow-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-vyapara-surface text-[10px] uppercase tracking-wider text-vyapara-secondary">
              <tr><th className="px-3 py-2 text-left">Kode</th><th className="px-3 py-2 text-left">Produk</th><th className="px-3 py-2 text-left">Kategori</th><th className="px-3 py-2 text-left">Satuan</th><th className="px-3 py-2 text-right">Stok</th><th className="px-3 py-2 text-right">HPP / Unit</th><th className="px-3 py-2 text-right">Nilai Persediaan</th></tr>
            </thead>
            <tbody className="divide-y divide-vyapara-border">
              {rows.map((r) => (
                <tr key={r.productId} className="hover:bg-vyapara-surface/60">
                  <td className="px-3 py-2 font-mono text-xs">{r.productCode ?? '-'}</td>
                  <td className="px-3 py-2">{r.productName}</td>
                  <td className="px-3 py-2 text-xs">{r.categoryName ?? 'Tanpa Kategori'}</td>
                  <td className="px-3 py-2 text-xs">{r.unitName ?? 'pcs'}</td>
                  <td className={`px-3 py-2 text-right tabular-nums ${r.stock < 0 ? 'text-red-600' : ''}`}>{r.stock.toLocaleString('id-ID')}</td>
                  <td className={`px-3 py-2 text-right tabular-nums ${r.unitCost <= 0 ? 'text-red-600' : ''}`}>{r.unitCost <= 0 ? 'HPP kosong' : money(r.unitCost)}</td>
                  <td className="px-3 py-2 text-right font-semibold tabular-nums text-vyapara-navy">{money(r.totalValue)}</td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={7} className="px-3 py-10 text-center text-sm text-vyapara-secondary">Tidak ada produk.</td></tr>}
            </tbody>
            {rows.length > 0 && (
              <tfoot className="border-t-2 border-vyapara-navy bg-vyapara-light-blue/40 font-bold">
                <tr><td className="px-3 py-2" colSpan={4}>TOTAL</td><td className="px-3 py-2 text-right tabular-nums">{(s?.totalQuantity ?? 0).toLocaleString('id-ID')}</td><td /><td className="px-3 py-2 text-right tabular-nums">{money(s?.totalInventoryValue ?? 0)}</td></tr>
              </tfoot>
            )}
          </table>
        </div>
      </Panel>
    </div>
  );
};

export default InventoryValuation;
