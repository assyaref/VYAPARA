/* src/ProductionUsage.tsx — Catat pemakaian bahan baku produksi dan daftar riwayat. */
import React, { useEffect, useState, useCallback } from 'react';
import useAuth from './authStore';
import { KpiCard, kpiIcons, money } from './commissionUi';
import { ErrorBanner, SuccessBanner, ExportButtons, PageHeader, ReportTable, call } from './fixedAssets/assetShared';

const vyapara = (window as any).vyapara;

type Product = { id: string; name: string; stock: number; itemType: string; unitName?: string | null };
type Usage = {
  id: string; printingOrderId: string; productId: string; productName: string;
  quantityUsed: number; quantityWaste: number; areaSqm: number;
  operatorId: string; operatorName: string; notes?: string | null; createdAt: string;
};

const idr = (n: number) => Math.round(n).toLocaleString('id-ID');
const fmtDate = (s: string) => new Date(s).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });

const ProductionUsage: React.FC = () => {
  const { user, isAuthenticated } = useAuth();
  const canWrite = (user?.permissions ?? []).includes('inventory:write');

  const [tab, setTab] = useState<'catat' | 'riwayat'>('catat');
  const [products, setProducts] = useState<Product[]>([]);
  const [usages, setUsages] = useState<Usage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [productId, setProductId] = useState('');
  const [quantityUsed, setQuantityUsed] = useState('');
  const [quantityWaste, setQuantityWaste] = useState('');
  const [printingOrderId, setPrintingOrderId] = useState('');
  const [notes, setNotes] = useState('');

  const load = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    try {
      const [prodRes, usageRes] = await Promise.all([
        vyapara.getProducts({ token: '', includeInactive: false }),
        vyapara.listProductionUsages({ token: '', limit: 50 }),
      ]);
      const prodList = Array.isArray(prodRes?.data) ? prodRes.data : [];
      setProducts(
        prodList.filter((p: Product) => p.itemType === 'production' || p.itemType === 'both')
      );
      if (usageRes?.ok) setUsages(Array.isArray(usageRes.data) ? usageRes.data : []);
    } catch (err: any) {
      setError(err.message || 'Gagal memuat data');
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => { void load(); }, [load]);

  const availableStock = products.find((p) => p.id === productId)?.stock ?? 0;

  const handleRecord = async () => {
    if (!productId || !quantityUsed || !printingOrderId) {
      setError('Produk, jumlah terpakai, dan nomor order cetak wajib diisi.');
      return;
    }
    const qtyUsed = Number(quantityUsed);
    const qtyWaste = Number(quantityWaste || 0);
    if (qtyUsed <= 0) {
      setError('Jumlah terpakai harus lebih dari 0.');
      return;
    }
    if (qtyWaste < 0) {
      setError('Jumlah terbuang tidak boleh negatif.');
      return;
    }
    if (availableStock - qtyUsed - qtyWaste < 0) {
      setError(`Stok tidak mencukupi. Tersedia: ${idr(availableStock)}.`);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const idempotencyKey = crypto.randomUUID();
      const res = await call(vyapara.recordProductionUsage({
        productId,
        quantityUsed: qtyUsed,
        quantityWaste: qtyWaste,
        printingOrderId,
        notes: notes || undefined,
        idempotencyKey,
      }));
      setNotice('Pemakaian produksi berhasil dicatat.');
      setProductId(''); setQuantityUsed(''); setQuantityWaste(''); setPrintingOrderId(''); setNotes('');
      void load();
    } catch (err: any) {
      setError(err.message || 'Gagal mencatat pemakaian produksi.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Pemakaian Bahan Produksi" subtitle="Catat pemakaian bahan baku cetakan dan lihat riwayat penggunaan." />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 space-y-4">
          <ErrorBanner message={error} onClose={() => setError(null)} />
          <SuccessBanner message={notice} />
          <div className="rounded-xl border border-vyapara-border bg-white p-4">
            <h3 className="mb-3 text-sm font-semibold text-vyapara-navy">Catat Pemakaian</h3>
            <div className="space-y-3">
              <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-vyapara-secondary">Produk Bahan Baku</label>
              <select
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
                className="w-full rounded-lg border border-vyapara-border bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-vyapara-blue"
                disabled={!canWrite || busy}
              >
                <option value="">Pilih produk</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} (stok: {idr(p.stock)} {p.unitName ?? ''})
                  </option>
                ))}
              </select>
              {productId && availableStock !== undefined && (
                <p className="text-xs text-vyapara-secondary">Stok tersedia: <span className="font-semibold">{idr(availableStock)}</span></p>
              )}
              <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-vyapara-secondary">Jumlah Terpakai (satuan dasar)</label>
              <input
                type="number" value={quantityUsed} onChange={(e) => setQuantityUsed(e.target.value)}
                placeholder="0" min="0" step="any"
                className="w-full rounded-lg border border-vyapara-border bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-vyapara-blue"
                disabled={!canWrite || busy}
              />
              <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-vyapara-secondary">Bahan Terbuang / Rusak</label>
              <input
                type="number" value={quantityWaste} onChange={(e) => setQuantityWaste(e.target.value)}
                placeholder="0" min="0" step="any"
                className="w-full rounded-lg border border-vyapara-border bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-vyapara-blue"
                disabled={!canWrite || busy}
              />
              <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-vyapara-secondary">Nomor Order Cetak</label>
              <input
                type="text" value={printingOrderId} onChange={(e) => setPrintingOrderId(e.target.value)}
                placeholder="Nomor order cetakan"
                className="w-full rounded-lg border border-vyapara-border bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-vyapara-blue"
                disabled={!canWrite || busy}
              />
              <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-vyapara-secondary">Catatan</label>
              <textarea
                value={notes} onChange={(e) => setNotes(e.target.value)}
                rows={2}
                className="w-full rounded-lg border border-vyapara-border bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-vyapara-blue"
                disabled={!canWrite || busy}
              />
              <button
                type="button"
                onClick={handleRecord}
                disabled={!canWrite || busy || !productId || !quantityUsed}
                className="w-full rounded-lg bg-vyapara-navy px-4 py-2 text-sm font-semibold text-white hover:bg-vyapara-blue disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {busy ? 'Mencatat…' : 'Catat Pemakaian'}
              </button>
            </div>
          </div>
        </div>

        <div className="lg:col-span-8 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-vyapara-navy">Riwayat Pemakaian Produksi</h3>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setTab('catat')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${tab === 'catat' ? 'bg-vyapara-navy text-white' : 'bg-vyapara-surface text-vyapara-navy border border-vyapara-border'}`}
              >
                Catat
              </button>
              <button
                type="button"
                onClick={() => setTab('riwayat')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${tab === 'riwayat' ? 'bg-vyapara-navy text-white' : 'bg-vyapara-surface text-vyapara-navy border border-vyapara-border'}`}
              >
                Riwayat
              </button>
            </div>
          </div>

          {tab === 'catat' ? (
            <div className="rounded-xl border border-vyapara-border bg-white p-4 text-center text-vyapara-secondary text-sm">
              Pilih tab "Catat" untuk mencatat pemakaian bahan baku produksi.
            </div>
          ) : (
            <div className="rounded-xl border border-vyapara-border bg-white overflow-hidden">
              <ReportTable
                report={{
                  type: 'production-usage',
                  title: 'Riwayat Pemakaian Produksi',
                  subtitle: 'Daftar pemakaian bahan baku dan bahan terbuang.',
                  columns: [
                    { key: 'createdAt', label: 'Tanggal', type: 'date' },
                    { key: 'productName', label: 'Produk', type: 'text' },
                    { key: 'printingOrderId', label: 'Order Cetak', type: 'text' },
                    { key: 'quantityUsed', label: 'Terpakai', type: 'number' },
                    { key: 'quantityWaste', label: 'Terbuang', type: 'number' },
                    { key: 'operatorName', label: 'Operator', type: 'text' },
                  ],
                  rows: usages.map((u) => ({
                    createdAt: fmtDate(u.createdAt),
                    productName: u.productName,
                    printingOrderId: u.printingOrderId,
                    quantityUsed: u.quantityUsed,
                    quantityWaste: u.quantityWaste,
                    operatorName: u.operatorName,
                  })),
                  totals: {
                    quantityUsed: usages.reduce((s, u) => s + u.quantityUsed, 0),
                    quantityWaste: usages.reduce((s, u) => s + u.quantityWaste, 0),
                  },
                }}
              />
              <div className="border-t border-vyapara-border px-4 py-3 flex justify-end">
                <ExportButtons onExport={() => {}} disabled={usages.length === 0} />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ProductionUsage;
