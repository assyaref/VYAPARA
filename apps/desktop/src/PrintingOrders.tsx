import React, { useCallback, useEffect, useState } from 'react';

const vyapara = (window as any).vyapara;
const STATUSES = [
  'Menunggu Pembayaran',
  'Menunggu Desain',
  'Menunggu Persetujuan Desain',
  'Dalam Proses Produksi',
  'Siap Diambil',
  'Selesai',
  'Dibatalkan',
] as const;

type PrintingOrder = {
  id: string;
  transactionNumber: string;
  productName: string;
  customerName: string | null;
  category: 'banner' | 'sticker' | 'invoice';
  status: (typeof STATUSES)[number];
  specification: Record<string, unknown>;
  productionCost: number;
  saleAmount: number;
  initialPayment: number;
  remainingBalance: number;
  createdAt: string;
};

function specificationLabel(order: PrintingOrder): string {
  const specification = order.specification.specification;
  if (!specification || typeof specification !== 'object') return 'Rincian tidak tersedia';
  const spec = specification as Record<string, unknown>;
  if (order.category === 'banner') return `${spec.widthCm} × ${spec.heightCm} cm · ${spec.quantity} lembar`;
  if (order.category === 'sticker') {
    const area = spec.method === 'area' ? ` · ${spec.widthCm} × ${spec.heightCm} cm` : '';
    return `${String(spec.method ?? 'stiker')} · ${spec.quantity} pesanan${area}`;
  }
  return `${spec.quantity} buku`;
}

const PrintingOrders: React.FC = () => {
  const [orders, setOrders] = useState<PrintingOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updating, setUpdating] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await vyapara.getPrintingOrders({ token: '', limit: 2000 });
      if (!result?.ok) throw new Error(result?.error?.message ?? 'Gagal memuat pesanan cetakan');
      setOrders(Array.isArray(result.data) ? result.data : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat pesanan cetakan');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const updateStatus = async (order: PrintingOrder, status: PrintingOrder['status']) => {
    setUpdating(order.id);
    setError(null);
    try {
      const result = await vyapara.updatePrintingOrderStatus({ token: '', id: order.id, status });
      if (!result?.ok) throw new Error(result?.error?.message ?? 'Gagal memperbarui status');
      setOrders((current) => current.map((item) => item.id === order.id ? result.data : item));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui status pesanan');
    } finally {
      setUpdating(null);
    }
  };

  const money = (amount: number) => `Rp ${Math.round(amount || 0).toLocaleString('id-ID')}`;
  const categoryLabel = (category: PrintingOrder['category']) => ({
    banner: 'Cetakan Banner',
    sticker: 'Cetakan Stiker',
    invoice: 'Cetakan Faktur',
  })[category];

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-vyapara-navy">Pesanan Cetakan</h1>
          <p className="mt-1 text-sm text-vyapara-secondary">Pantau pembayaran, desain, dan proses produksi.</p>
        </div>
        <button onClick={() => void load()} disabled={loading} className="rounded-lg border border-vyapara-border bg-white px-4 py-2 text-sm font-semibold text-vyapara-navy disabled:opacity-50">
          Muat ulang
        </button>
      </header>
      {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>}
      <div className="overflow-x-auto rounded-2xl border border-vyapara-border bg-white shadow-sm">
        <table className="w-full min-w-[980px] text-left text-sm">
          <thead className="bg-vyapara-surface text-xs font-semibold uppercase tracking-wide text-vyapara-secondary">
            <tr>
              <th className="px-4 py-3">Pesanan</th>
              <th className="px-4 py-3">Spesifikasi</th>
              <th className="px-4 py-3 text-right">Biaya produksi</th>
              <th className="px-4 py-3 text-right">Nilai pesanan</th>
              <th className="px-4 py-3 text-right">DP / piutang</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-vyapara-border">
            {loading ? (
              <tr><td colSpan={6} className="px-4 py-12 text-center text-vyapara-secondary">Memuat pesanan cetakan…</td></tr>
            ) : orders.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-12 text-center text-vyapara-secondary">Belum ada pesanan cetakan.</td></tr>
            ) : orders.map((order) => (
              <tr key={order.id} className="align-top hover:bg-vyapara-surface/50">
                <td className="px-4 py-3">
                  <p className="font-bold text-vyapara-navy">{order.productName}</p>
                  <p className="text-xs text-vyapara-secondary">{categoryLabel(order.category)} · {order.transactionNumber}</p>
                  <p className="text-xs text-vyapara-secondary">{order.customerName ?? 'Pelanggan umum'} · {new Date(order.createdAt).toLocaleString('id-ID')}</p>
                </td>
                <td className="px-4 py-3 text-xs text-vyapara-text">{specificationLabel(order)}</td>
                <td className="px-4 py-3 text-right">{money(order.productionCost)}</td>
                <td className="px-4 py-3 text-right font-semibold">{money(order.saleAmount)}</td>
                <td className="px-4 py-3 text-right">
                  <p>{money(order.initialPayment)} DP</p>
                  <p className={order.remainingBalance > 0 ? 'text-amber-800' : 'text-emerald-700'}>{money(order.remainingBalance)} tersisa</p>
                </td>
                <td className="px-4 py-3">
                  <select
                    aria-label={`Status ${order.productName}`}
                    disabled={updating === order.id}
                    value={order.status}
                    onChange={(event) => void updateStatus(order, event.target.value as PrintingOrder['status'])}
                    className="max-w-[220px] rounded-lg border border-vyapara-border bg-white px-2 py-1.5 text-xs font-semibold text-vyapara-navy disabled:opacity-50"
                  >
                    {STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default PrintingOrders;
