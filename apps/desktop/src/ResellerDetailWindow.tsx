/* Separate BrowserWindow: reseller detail, transactions and commission history (opened from Sales by Reseller). */
import React, { useEffect, useState } from 'react';
import { KpiCard, Panel, StatusBadge, dateText, exportCsv, kpiIcons, money, paymentMethodLabel, td, tdR, th, thR, todayIso, vyaparaApi } from './commissionUi';

type Tab = 'detail' | 'transactions' | 'history';

type Detail = {
  reseller: { id: string; code: string; name: string; status: string; createdAt: number };
  summary: {
    transactionCount: number; totalPosAmount: number; totalInvoiceAmount: number; totalCommission: number;
    paidCommission: number; outstandingCommission: number; netStoreAmount: number;
  } | null;
  transactions: {
    id: string; invoiceNumber: string; transactionNumber: string; transactionDate: number; customerName: string | null; posAmount: number;
    invoiceAmount: number; netAmount: number; commissionAmount: number; paidAmount: number; outstandingAmount: number; status: string;
  }[];
  commissionHistory: {
    settlementId: string; settlementNumber: string; settlementDate: number; paymentMethod: string; paymentReference: string; status: string; invoiceNumber: string; amount: number;
  }[];
};

const ResellerDetailWindow: React.FC<{ resellerId: string; initialTab: Tab }> = ({ resellerId, initialTab }) => {
  const [tab, setTab] = useState<Tab>(initialTab);
  const [data, setData] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => vyaparaApi().onResellerWindowTab?.((next: string) => {
    if (next === 'detail' || next === 'transactions' || next === 'history') setTab(next);
  }), []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        await vyaparaApi().authSession?.();
        const res = await vyaparaApi().commissionResellerDetail({ token: '', resellerId });
        if (cancelled) return;
        if (res?.ok) setData(res.data);
        else setError(res?.error?.message ?? 'Gagal memuat data reseller');
      } catch (err: any) {
        if (!cancelled) setError(err?.message ?? 'Gagal memuat data reseller');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [resellerId]);

  useEffect(() => {
    if (data) document.title = `${data.reseller.name} (${data.reseller.code}) - Komisi Reseller - PARKER GRAFIKA`;
  }, [data]);

  const s = data?.summary;
  const tabs: { id: Tab; label: string }[] = [
    { id: 'detail', label: 'Detail' },
    { id: 'transactions', label: `Transaksi (${data?.transactions.length ?? 0})` },
    { id: 'history', label: `Riwayat Komisi (${data?.commissionHistory.length ?? 0})` },
  ];

  return (
    <div className="min-h-screen bg-[#F5F7FA] p-5 font-inter text-vyapara-text">
      <header className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[10px] uppercase tracking-[0.2em] text-vyapara-secondary">Keuangan / Komisi Reseller</p>
          <h1 className="text-2xl font-extrabold text-vyapara-navy">{data?.reseller.name ?? 'Reseller'}</h1>
          <p className="font-mono text-xs text-vyapara-secondary">{data?.reseller.code} · terdaftar {dateText(data?.reseller.createdAt)}</p>
        </div>
        <nav className="flex rounded-xl border border-vyapara-border bg-white p-1 shadow-sm">
          {tabs.map((t) => (
            <button key={t.id} type="button" onClick={() => setTab(t.id)} className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${tab === t.id ? 'bg-vyapara-navy text-white' : 'hover:bg-vyapara-light-blue'}`}>{t.label}</button>
          ))}
        </nav>
      </header>
      {error && <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</div>}
      {loading && !data && <p className="text-sm text-vyapara-secondary">Memuat…</p>}

      {data && tab === 'detail' && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          <KpiCard label="Jumlah Transaksi" value={String(s?.transactionCount ?? 0)} tone="navy" icon={kpiIcons.invoice} />
          <KpiCard label="Total POS" value={money(s?.totalPosAmount ?? 0)} tone="blue" icon={kpiIcons.sales} />
          <KpiCard label="Total Invoice" value={money(s?.totalInvoiceAmount ?? 0)} tone="blue" icon={kpiIcons.sales} />
          <KpiCard label="Total Komisi" value={money(s?.totalCommission ?? 0)} tone="purple" icon={kpiIcons.commission} />
          <KpiCard label="Komisi Dibayar" value={money(s?.paidCommission ?? 0)} tone="green" icon={kpiIcons.paid} />
          <KpiCard label="Komisi Outstanding" value={money(s?.outstandingCommission ?? 0)} tone="orange" icon={kpiIcons.outstanding} />
        </div>
      )}

      {data && tab === 'transactions' && (
        <Panel
          title="Transaksi Reseller"
          actions={
            <button type="button" className="rounded-lg border border-vyapara-border px-3 py-1.5 text-xs font-semibold text-vyapara-navy hover:bg-vyapara-light-blue"
              onClick={async () => { const msg = await exportCsv(`transaksi-${data.reseller.code}-${todayIso()}.csv`, data.transactions.map((t) => ({ invoice: t.invoiceNumber, transaksi: t.transactionNumber, tanggal: dateText(t.transactionDate), pelanggan: t.customerName ?? '', pos: t.posAmount, invoice_amount: t.invoiceAmount, komisi: t.commissionAmount, dibayar: t.paidAmount, outstanding: t.outstandingAmount, net_store: t.netAmount, status: t.status }))); if (msg) setError(msg); }}>
              Export Excel / CSV
            </button>
          }
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px]">
              <thead className="bg-vyapara-surface"><tr><th className={th}>Invoice</th><th className={th}>Tanggal</th><th className={th}>Pelanggan</th><th className={thR}>POS</th><th className={thR}>Invoice</th><th className={thR}>Komisi</th><th className={thR}>Dibayar</th><th className={thR}>Outstanding</th><th className={thR}>Net Store</th><th className={th}>Status</th></tr></thead>
              <tbody className="divide-y divide-vyapara-border">
                {data.transactions.length === 0 ? <tr><td colSpan={10} className="px-3 py-8 text-center text-sm text-vyapara-secondary">Belum ada transaksi.</td></tr> : data.transactions.map((t) => (
                  <tr key={t.id} className="hover:bg-vyapara-surface/60">
                    <td className={td}><div className="font-semibold text-vyapara-navy">{t.invoiceNumber}</div><div className="text-[10px] text-vyapara-secondary">{t.transactionNumber}</div></td>
                    <td className={td}>{dateText(t.transactionDate)}</td><td className={td}>{t.customerName ?? 'Umum'}</td>
                    <td className={tdR}>{money(t.posAmount)}</td><td className={tdR}>{money(t.invoiceAmount)}</td><td className={tdR}>{money(t.commissionAmount)}</td>
                    <td className={tdR}>{money(t.paidAmount)}</td><td className={tdR}>{money(t.outstandingAmount)}</td><td className={tdR}>{money(t.netAmount)}</td>
                    <td className={td}><StatusBadge status={t.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      {data && tab === 'history' && (
        <Panel title="Riwayat Pembayaran Komisi">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[800px]">
              <thead className="bg-vyapara-surface"><tr><th className={th}>Settlement</th><th className={th}>Tanggal Bayar</th><th className={th}>Invoice</th><th className={th}>Metode</th><th className={th}>Referensi</th><th className={thR}>Jumlah</th><th className={th}>Status</th></tr></thead>
              <tbody className="divide-y divide-vyapara-border">
                {data.commissionHistory.length === 0 ? <tr><td colSpan={7} className="px-3 py-8 text-center text-sm text-vyapara-secondary">Belum ada pembayaran komisi.</td></tr> : data.commissionHistory.map((h, i) => (
                  <tr key={`${h.settlementId}-${i}`} className={h.status === 'CANCELLED' ? 'text-vyapara-secondary line-through' : 'hover:bg-vyapara-surface/60'}>
                    <td className={`${td} font-semibold`}>{h.settlementNumber}</td><td className={td}>{dateText(h.settlementDate)}</td><td className={td}>{h.invoiceNumber}</td>
                    <td className={td}>{paymentMethodLabel(h.paymentMethod)}</td><td className={td}>{h.paymentReference}</td><td className={tdR}>{money(h.amount)}</td>
                    <td className={td}><StatusBadge status={h.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
    </div>
  );
};

export default ResellerDetailWindow;
