/* src/UsageReport.tsx — Laporan pemakaian & terbuang bahan produksi dengan export. */
import React, { useEffect, useState, useCallback } from 'react';
import useAuth from './authStore';
import { ErrorBanner, SuccessBanner, PageHeader, ReportTable, ExportButtons, call } from './fixedAssets/assetShared';

const vyapara = (window as any).vyapara;

type Usage = {
  id: string; printingOrderId: string; productId: string; productName: string;
  quantityUsed: number; quantityWaste: number; areaSqm: number;
  operatorId: string; operatorName: string; notes?: string | null; createdAt: string;
};

const idr = (n: number) => Math.round(n).toLocaleString('id-ID');
const fmtDate = (s: string) => new Date(s).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });

const UsageReport: React.FC = () => {
  const { user, isAuthenticated } = useAuth();

  const [usages, setUsages] = useState<Usage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const load = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    try {
      const res = await vyapara.listProductionUsages({
        token: '',
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        limit: 500,
      });
      if (res?.ok) setUsages(Array.isArray(res.data) ? res.data : []);
    } catch (err: any) {
      setError(err.message || 'Gagal memuat laporan');
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, startDate, endDate]);

  useEffect(() => { void load(); }, [load]);

  const totalUsed = usages.reduce((s, u) => s + u.quantityUsed, 0);
  const totalWaste = usages.reduce((s, u) => s + u.quantityWaste, 0);

  const handleExport = (format: 'pdf' | 'xlsx' | 'csv') => {
    // Reuse report export pattern via report channel not available; keep placeholder.
    setError('Ekspor akan tersedia melalui laporan terintegrasi.');
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Laporan Pemakaian & Terbuang" subtitle="Laporan pemakaian bahan baku produksi dan bahan terbuang per periode." />

      <ErrorBanner message={error} onClose={() => setError(null)} />
      <SuccessBanner message={null} />

      <div className="rounded-xl border border-vyapara-border bg-white p-4">
        <div className="flex flex-wrap gap-4 items-end">
          <div className="flex-1 min-w-[200px]">
            <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-vyapara-secondary">Dari Tanggal</label>
            <input
              type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)}
              className="w-full rounded-lg border border-vyapara-border bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-vyapara-blue"
            />
          </div>
          <div className="flex-1 min-w-[200px]">
            <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-vyapara-secondary">Sampai Tanggal</label>
            <input
              type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)}
              className="w-full rounded-lg border border-vyapara-border bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-vyapara-blue"
            />
          </div>
          <button
            type="button"
            onClick={() => { void load(); }}
            className="rounded-lg border border-vyapara-border bg-white px-4 py-2 text-sm font-semibold text-vyapara-navy hover:bg-vyapara-surface"
          >
            Terapkan Filter
          </button>
          <div className="flex gap-1.5">
            {(['pdf', 'xlsx', 'csv'] as const).map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => handleExport(fmt)}
                disabled={usages.length === 0}
                className="rounded-lg border border-vyapara-border px-3 py-1.5 text-xs font-semibold text-vyapara-navy hover:bg-vyapara-light-blue disabled:opacity-40"
              >
                ⤓ {fmt.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-lg border border-vyapara-border bg-vyapara-surface p-4">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-vyapara-secondary">Total Terpakai</div>
          <div className="text-2xl font-bold text-vyapara-navy">{idr(totalUsed)}</div>
        </div>
        <div className="rounded-lg border border-vyapara-border bg-vyapara-surface p-4">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-vyapara-secondary">Total Terbuang</div>
          <div className="text-2xl font-bold text-red-600">{idr(totalWaste)}</div>
        </div>
      </div>

      <div className="rounded-xl border border-vyapara-border bg-white overflow-hidden">
        <ReportTable
          report={{
            type: 'usage-report',
            title: 'Laporan Pemakaian & Terbuang Bahan Produksi',
            subtitle: 'Pemakaian dan kerugian bahan baku per order cetak.',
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
              quantityUsed: totalUsed,
              quantityWaste: totalWaste,
            },
          }}
        />
      </div>
    </div>
  );
};

export default UsageReport;
