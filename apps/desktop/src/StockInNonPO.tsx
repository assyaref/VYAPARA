/* src/StockInNonPO.tsx — Catat barang masuk tanpa PO dengan konversi satuan dan MWA. */
import React, { useEffect, useState, useCallback } from 'react';
import useAuth from './authStore';
import { money } from './commissionUi';
import { ErrorBanner, SuccessBanner, PageHeader, ReportTable, call } from './fixedAssets/assetShared';

const vyapara = (window as any).vyapara;

type Product = { id: string; name: string; stock: number; itemType: string; unitName?: string | null };
type Unit = { id: string; name: string; symbol?: string | null };
type Movement = {
  id: string; productId: string; productName: string; movementType: string;
  quantityChange: number; quantityBefore: number; quantityAfter: number;
  notes?: string | null; userName?: string | null; createdAt: string;
};

const idr = (n: number) => Math.round(n).toLocaleString('id-ID');
const fmtDate = (s: string) => new Date(s).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });

const StockInNonPO: React.FC = () => {
  const { user, isAuthenticated } = useAuth();
  const canWrite = (user?.permissions ?? []).includes('inventory:write');

  const [products, setProducts] = useState<Product[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [movements, setMovements] = useState<Movement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [productId, setProductId] = useState('');
  const [unitId, setUnitId] = useState('');
  const [quantity, setQuantity] = useState('');
  const [unitPrice, setUnitPrice] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [notes, setNotes] = useState('');

  const load = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    try {
      const [prodRes, unitRes, movRes] = await Promise.all([
        vyapara.getProducts({ token: '', includeInactive: false }),
        vyapara.getUnits(),
        vyapara.getStockMovements({ token: '', movementType: 'stock_in_non_po', limit: 50 }),
      ]);
      setProducts(Array.isArray(prodRes?.data) ? prodRes.data : []);
      setUnits(Array.isArray(unitRes?.data) ? unitRes.data : []);
      if (movRes?.ok) setMovements(Array.isArray(movRes.data) ? movRes.data : []);
    } catch (err: any) {
      setError(err.message || 'Gagal memuat data');
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => { void load(); }, [load]);

  const handleRecord = async () => {
    if (!productId || !unitId || !quantity || !unitPrice) {
      setError('Produk, satuan, jumlah, dan harga satuan wajib diisi.');
      return;
    }
    const qty = Number(quantity);
    const price = Math.round(Number(unitPrice));
    if (qty <= 0) {
      setError('Jumlah harus lebih dari 0.');
      return;
    }
    if (price < 0) {
      setError('Harga satuan tidak boleh negatif.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const idempotencyKey = crypto.randomUUID();
      await call(vyapara.recordStockInNonPO({
        productId,
        quantity: qty,
        unitId,
        unitPrice: price,
        supplierId: supplierId || undefined,
        notes: notes || undefined,
        idempotencyKey,
      }));
      setNotice('Barang masuk non-PO berhasil dicatat dan nilai stok diperbarui.');
      setProductId(''); setUnitId(''); setQuantity(''); setUnitPrice(''); setSupplierId(''); setNotes('');
      void load();
    } catch (err: any) {
      setError(err.message || 'Gagal mencatat barang masuk.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Barang Masuk Non-PO" subtitle="Catat penerimaan bahan baku tanpa purchase order. Nilai stok akan diupdate dengan Moving Weighted Average." />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 space-y-4">
          <ErrorBanner message={error} onClose={() => setError(null)} />
          <SuccessBanner message={notice} />
          <div className="rounded-xl border border-vyapara-border bg-white p-4">
            <h3 className="mb-3 text-sm font-semibold text-vyapara-navy">Terima Barang Masuk</h3>
            <div className="space-y-3">
              <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-vyapara-secondary">Produk</label>
              <select
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
                className="w-full rounded-lg border border-vyapara-border bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-vyapara-blue"
                disabled={!canWrite || busy}
              >
                <option value="">Pilih produk</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.itemType === 'production' ? 'Bahan Baku' : p.itemType === 'both' ? 'Jual & Baku' : 'Jual'})
                  </option>
                ))}
              </select>
              <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-vyapara-secondary">Satuan Beli</label>
              <select
                value={unitId}
                onChange={(e) => setUnitId(e.target.value)}
                className="w-full rounded-lg border border-vyapara-border bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-vyapara-blue"
                disabled={!canWrite || busy}
              >
                <option value="">Pilih satuan</option>
                {units.map((u) => (
                  <option key={u.id} value={u.id}>{u.name} ({u.symbol ?? '-'})</option>
                ))}
              </select>
              <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-vyapara-secondary">Jumlah</label>
              <input
                type="number" value={quantity} onChange={(e) => setQuantity(e.target.value)}
                placeholder="0" min="0" step="any"
                className="w-full rounded-lg border border-vyapara-border bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-vyapara-blue"
                disabled={!canWrite || busy}
              />
              <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-vyapara-secondary">Harga Satuan (Rp)</label>
              <input
                type="number" value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)}
                placeholder="0" min="0" step="1"
                className="w-full rounded-lg border border-vyapara-border bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-vyapara-blue"
                disabled={!canWrite || busy}
              />
              <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-vyapara-secondary">Supplier (opsional)</label>
              <input
                type="text" value={supplierId} onChange={(e) => setSupplierId(e.target.value)}
                placeholder="Nama supplier"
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
                disabled={!canWrite || busy || !productId || !unitId || !quantity || !unitPrice}
                className="w-full rounded-lg bg-vyapara-navy px-4 py-2 text-sm font-semibold text-white hover:bg-vyapara-blue disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {busy ? 'Mencatat…' : 'Terima Barang'}
              </button>
            </div>
          </div>
        </div>

        <div className="lg:col-span-8">
          <div className="rounded-xl border border-vyapara-border bg-white overflow-hidden">
            <ReportTable
              report={{
                type: 'stock-in-non-po',
                title: 'Riwayat Barang Masuk Non-PO',
                subtitle: 'Penerimaan bahan baku tanpa PO.',
                columns: [
                  { key: 'createdAt', label: 'Tanggal', type: 'date' },
                  { key: 'productName', label: 'Produk', type: 'text' },
                  { key: 'quantityChange', label: 'Jumlah Masuk', type: 'number' },
                  { key: 'quantityAfter', label: 'Stok Setelah', type: 'number' },
                  { key: 'notes', label: 'Catatan', type: 'text' },
                  { key: 'userName', label: 'Petugas', type: 'text' },
                ],
                rows: movements.map((m) => ({
                  createdAt: fmtDate(m.createdAt),
                  productName: m.productName,
                  quantityChange: m.quantityChange,
                  quantityAfter: m.quantityAfter,
                  notes: m.notes ?? '-',
                  userName: m.userName ?? '-',
                })),
                totals: {},
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};

export default StockInNonPO;
