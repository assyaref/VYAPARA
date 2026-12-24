/* src/InventoryDashboard.tsx — Dashboard persediaan bahan produksi dengan low-stock alert. */
import React, { useEffect, useState, useCallback } from 'react';
import useAuth from './authStore';
import { KpiCard, kpiIcons, money } from './commissionUi';
import { ErrorBanner, PageHeader } from './fixedAssets/assetShared';

const vyapara = (window as any).vyapara;

type Product = { id: string; name: string; stock: number; itemType: string; price: number; cost: number; unitName?: string | null };
type Movement = {
  id: string; productId: string; productName: string; movementType: string;
  quantityChange: number; quantityAfter: number; createdAt: string;
};
type LowStock = { productId: string; productName: string; currentStock: number; minimumStock: number; unitName?: string | null };

const idr = (n: number) => Math.round(n).toLocaleString('id-ID');
const fmtDate = (s: string) => new Date(s).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });

const InventoryDashboard: React.FC = () => {
  const { isAuthenticated } = useAuth();

  const [products, setProducts] = useState<Product[]>([]);
  const [movements, setMovements] = useState<Movement[]>([]);
  const [lowStock, setLowStock] = useState<LowStock[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    try {
      const [prodRes, movRes, alertRes] = await Promise.all([
        vyapara.getProducts({ token: '', includeInactive: false }),
        vyapara.getStockMovements({ token: '', limit: 20 }),
        vyapara.getLowStockAlerts({ token: '' }),
      ]);
      const prodList = Array.isArray(prodRes?.data) ? prodRes.data : [];
      setProducts(prodList.filter((p: Product) => p.itemType === 'production' || p.itemType === 'both'));
      if (movRes?.ok) setMovements(Array.isArray(movRes.data) ? movRes.data : []);
      if (alertRes?.ok) setLowStock(Array.isArray(alertRes.data) ? alertRes.data : []);
    } catch (err: any) {
      setError(err.message || 'Gagal memuat dashboard');
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => { void load(); }, [load]);

  const productionProducts = products.filter((p) => p.itemType === 'production' || p.itemType === 'both');
  const totalStockValue = productionProducts.reduce((s, p) => s + (p.stock * (p.cost || 0)), 0);
  const lowCount = lowStock.filter((l) => productionProducts.some((p) => p.id === l.productId)).length;

  return (
    <div className="space-y-6">
      <PageHeader title="Dashboard Persediaan" subtitle="Ringkasan stok bahan baku produksi, peringatan stok rendah, dan pergerakan terbaru." />

      <ErrorBanner message={error} onClose={() => setError(null)} />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <KpiCard label="Jenis Bahan Baku" value={String(productionProducts.length)} sub="produk dengan tipe production atau both" tone="blue" icon={kpiIcons.store} />
        <KpiCard label="Total Nilai Stok" value={money(totalStockValue)} sub="berdasarkan HPP Moving Weighted Average" tone="purple" icon={kpiIcons.sales} />
        <KpiCard label="Peringatan Stok Rendah" value={String(lowCount)} sub={lowCount > 0 ? `${lowCount} item perlu restok` : 'Semua aman'} tone={lowCount > 0 ? 'red' : 'green'} icon={kpiIcons.outstanding} />
        <KpiCard label="Pergerakan Terbaru" value={String(movements.length)} sub="20 pergerakan stok terakhir" tone="navy" icon={kpiIcons.outstanding} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8">
          <div className="rounded-xl border border-vyapara-border bg-white overflow-hidden">
            <div className="border-b border-vyapara-border px-4 py-3">
              <h3 className="text-sm font-semibold text-vyapara-navy">Daftar Bahan Baku Produksi</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-vyapara-surface">
                  <tr>
                    <th className="whitespace-nowrap px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-vyapara-secondary text-left">Produk</th>
                    <th className="whitespace-nowrap px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-vyapara-secondary text-right">Stok</th>
                    <th className="whitespace-nowrap px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-vyapara-secondary text-right">HPP (Rp)</th>
                    <th className="whitespace-nowrap px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-vyapara-secondary text-right">Nilai (Rp)</th>
                    <th className="whitespace-nowrap px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-vyapara-secondary text-left">Tipe</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-vyapara-border">
                  {productionProducts.length === 0 && (
                    <tr><td colSpan={5} className="px-3 py-10 text-center text-sm text-vyapara-secondary">Tidak ada bahan baku produksi.</td></tr>
                  )}
                  {productionProducts.map((p) => (
                    <tr key={p.id} className="hover:bg-vyapara-surface/60">
                      <td className="px-3 py-2 whitespace-nowrap">{p.name}</td>
                      <td className="px-3 py-2 whitespace-nowrap text-right tabular-nums">{idr(p.stock)} {p.unitName ?? ''}</td>
                      <td className="px-3 py-2 whitespace-nowrap text-right tabular-nums">{idr(p.cost || 0)}</td>
                      <td className="px-3 py-2 whitespace-nowrap text-right tabular-nums">{idr(p.stock * (p.cost || 0))}</td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${p.itemType === 'production' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-800 border-amber-200'}`}>
                          {p.itemType === 'production' ? 'Bahan Baku' : 'Jual & Baku'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="lg:col-span-4 space-y-4">
          <div className="rounded-xl border border-vyapara-border bg-white p-4">
            <h3 className="mb-3 text-sm font-semibold text-vyapara-navy">Peringatan Stok Rendah</h3>
            {lowStock.length === 0 ? (
              <p className="text-xs text-vyapara-secondary text-center">Tidak ada peringatan stok rendah.</p>
            ) : (
              <div className="space-y-2">
                {lowStock.slice(0, 8).map((l) => (
                  <div key={l.productId} className="flex items-start gap-2 text-xs">
                    <span className="flex-shrink-0 w-2 h-2 rounded-full bg-red-500 mt-[3px]" />
                    <div>
                      <div className="font-semibold text-vyapara-navy">{l.productName}</div>
                      <div className="text-vyapara-secondary">Stok: {idr(l.currentStock)} • Min: {idr(l.minimumStock)}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-vyapara-border bg-white p-4">
            <h3 className="mb-3 text-sm font-semibold text-vyapara-navy">Pergerakan Terbaru</h3>
            {movements.length === 0 ? (
              <p className="text-xs text-vyapara-secondary text-center">Belum ada pergerakan stok.</p>
            ) : (
              <div className="space-y-2">
                {movements.slice(0, 8).map((m) => (
                  <div key={m.id} className="flex items-start gap-2 text-xs">
                    <span className="flex-shrink-0 w-2 h-2 rounded-full bg-vyapara-navy mt-[3px]" />
                    <div>
                      <div className="font-semibold text-vyapara-navy">{m.productName}</div>
                      <div className="text-vyapara-secondary">
                        {m.movementType} {m.quantityChange > 0 ? '+' : ''}{idr(m.quantityChange)} • {fmtDate(m.createdAt)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default InventoryDashboard;
