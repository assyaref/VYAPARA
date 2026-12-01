/* Reseller Settlement & Commission Management — submenu of Keuangan. All figures come from the main-process DB services. */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import useAuth from './authStore';
import PrintPreviewDialog from './PrintPreviewDialog';
import ReasonDialog, { type ReasonRequest } from './ReasonDialog';
import {
  ColumnChart, FilterBar, HBarChart, KpiCard, Panel, SERIES, StatusBadge,
  btn, btnPrimary, dateText, exportCsv, kpiIcons, money, paymentMethodLabel, periodLabel, td, tdR, th, thR, todayIso, vyaparaApi,
  type Filters, type ResellerOption,
} from './commissionUi';

type Tab = 'dashboard' | 'performance' | 'settlement' | 'reconciliation' | 'profitability';

const TABS: { id: Tab; label: string }[] = [
  { id: 'dashboard', label: 'Dashboard Komisi' },
  { id: 'performance', label: 'Penjualan per Reseller' },
  { id: 'settlement', label: 'Settlement Komisi' },
  { id: 'reconciliation', label: 'Rekonsiliasi' },
  { id: 'profitability', label: 'Profitabilitas' },
];

const defaultFilters = (): Filters => {
  const start = new Date();
  start.setUTCDate(1);
  return { startDate: start.toISOString().slice(0, 10), endDate: todayIso(), resellerId: '', search: '' };
};

/** Small hook: call an IPC read with the current filters, debounced for the search box. */
function useIpc<T>(call: (input: any) => Promise<any>, input: Record<string, unknown>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await call({ token: '', ...input });
        if (cancelled) return;
        if (res?.ok) setData(res.data as T);
        else setError(res?.error?.message ?? 'Gagal memuat data');
      } catch (err: any) {
        if (!cancelled) setError(err?.message ?? 'Gagal memuat data');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 200);
    return () => { cancelled = true; clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, nonce]);
  return { data, loading, error, reload: () => setNonce((n) => n + 1) };
}

const cleanFilters = (f: Filters) => ({
  startDate: f.startDate || undefined,
  endDate: f.endDate || undefined,
  resellerId: f.resellerId || undefined,
  search: f.search.trim() || undefined,
});

const ErrorBox: React.FC<{ message: string | null }> = ({ message }) =>
  message ? <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800" role="alert">{message}</div> : null;

const ResellerCommission: React.FC = () => {
  const { user } = useAuth();
  const canWrite = (user?.permissions ?? []).includes('finance:write');
  const [tab, setTab] = useState<Tab>('dashboard');
  const [filters, setFilters] = useState<Filters>(defaultFilters);
  const [resellers, setResellers] = useState<ResellerOption[]>([]);

  const loadResellers = useCallback(async () => {
    try {
      const res = await vyaparaApi().commissionResellers({ token: '' });
      if (res?.ok) setResellers(res.data);
    } catch {
      // keep previous list
    }
  }, []);
  useEffect(() => { void loadResellers(); }, [loadResellers]);

  return (
    <div className="space-y-4">
      <div>
        <p className="text-[10px] uppercase tracking-[0.2em] text-vyapara-secondary">Keuangan / Reseller</p>
        <h2 className="text-2xl font-extrabold leading-tight text-vyapara-navy">Reseller Settlement &amp; Commission Management</h2>
        <p className="text-xs text-vyapara-secondary">Komisi diambil dari transaksi Dual Value yang tersimpan — tidak dihitung ulang.</p>
      </div>
      <nav className="flex flex-wrap gap-1 rounded-xl border border-vyapara-border bg-white p-1 shadow-sm" aria-label="Sub menu komisi reseller">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            aria-current={tab === t.id ? 'page' : undefined}
            className={`rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${tab === t.id ? 'bg-vyapara-navy text-white shadow' : 'text-vyapara-text hover:bg-vyapara-light-blue'}`}
          >
            {t.label}
          </button>
        ))}
      </nav>
      {tab !== 'settlement' && <FilterBar filters={filters} onChange={setFilters} resellers={resellers} />}
      {tab === 'dashboard' && <DashboardTab filters={filters} />}
      {tab === 'performance' && <PerformanceTab filters={filters} />}
      {tab === 'settlement' && <SettlementTab resellers={resellers} canWrite={canWrite} onChanged={loadResellers} />}
      {tab === 'reconciliation' && <ReconciliationTab filters={filters} />}
      {tab === 'profitability' && <ProfitabilityTab filters={filters} />}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------

type DashboardData = {
  kpis: { totalResellerSales: number; totalPosAmount: number; totalInvoices: number; totalCommission: number; outstandingCommission: number; paidCommission: number; totalNetStoreAmount: number; resellerCount: number };
  granularity: 'day' | 'month';
  salesByReseller: { resellerId: string; resellerCode: string; resellerName: string; invoiceAmount: number; commission: number }[];
  commissionByPeriod: { period: string; commission: number; paid: number }[];
  commissionPayments: { period: string; amount: number; count: number }[];
};

const DashboardTab: React.FC<{ filters: Filters }> = ({ filters }) => {
  const f = cleanFilters(filters);
  const { data, loading, error } = useIpc<DashboardData>((i) => vyaparaApi().commissionDashboard(i), f, [JSON.stringify(f)]);
  const [showTable, setShowTable] = useState(false);
  const k = data?.kpis;
  const unit = data?.granularity === 'day' ? 'harian' : 'bulanan';
  return (
    <div className="space-y-4">
      <ErrorBox message={error} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 2xl:grid-cols-6">
        <KpiCard label="Total Reseller Sales" value={money(k?.totalResellerSales ?? 0)} sub={`POS ${money(k?.totalPosAmount ?? 0)}`} tone="blue" icon={kpiIcons.sales} />
        <KpiCard label="Total Invoice" value={String(k?.totalInvoices ?? 0)} sub={`${k?.resellerCount ?? 0} reseller aktif`} tone="navy" icon={kpiIcons.invoice} />
        <KpiCard label="Total Commission" value={money(k?.totalCommission ?? 0)} sub="komisi diakui" tone="purple" icon={kpiIcons.commission} />
        <KpiCard label="Outstanding Commission" value={money(k?.outstandingCommission ?? 0)} sub="belum dibayar" tone="orange" icon={kpiIcons.outstanding} />
        <KpiCard label="Paid Commission" value={money(k?.paidCommission ?? 0)} sub="sudah dibayar" tone="green" icon={kpiIcons.paid} />
        <KpiCard label="Total Net Store Amount" value={money(k?.totalNetStoreAmount ?? 0)} sub="invoice − komisi" tone="blue" icon={kpiIcons.store} />
      </div>
      {loading && !data && <p className="text-sm text-vyapara-secondary">Memuat…</p>}
      {data && (
        <>
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <Panel title="Penjualan per Reseller" subtitle="Nilai invoice, 10 reseller teratas">
              <HBarChart valueLabel="Penjualan" data={data.salesByReseller.map((r) => ({ label: r.resellerName, value: r.invoiceAmount, extra: `Komisi: ${money(r.commission)}` }))} />
            </Panel>
            <Panel title={`Komisi per Periode (${unit})`} subtitle="Komisi diakui vs sudah dibayar, berdasarkan tanggal transaksi">
              <ColumnChart
                ariaLabel="Grafik komisi per periode"
                periods={data.commissionByPeriod.map((p) => p.period)}
                series={[
                  { name: 'Komisi', color: SERIES.primary, values: data.commissionByPeriod.map((p) => p.commission) },
                  { name: 'Dibayar', color: SERIES.secondary, values: data.commissionByPeriod.map((p) => p.paid) },
                ]}
              />
            </Panel>
          </div>
          <Panel
            title={`Pembayaran Komisi (${unit})`}
            subtitle="Total settlement aktif berdasarkan tanggal pembayaran"
            actions={<button type="button" className={btn} onClick={() => setShowTable((v) => !v)}>{showTable ? 'Sembunyikan tabel' : 'Lihat sebagai tabel'}</button>}
          >
            <ColumnChart ariaLabel="Grafik pembayaran komisi" periods={data.commissionPayments.map((p) => p.period)} series={[{ name: 'Dibayar', color: SERIES.primary, values: data.commissionPayments.map((p) => p.amount) }]} />
            {showTable && (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-vyapara-surface"><tr><th className={th}>Periode</th><th className={thR}>Komisi</th><th className={thR}>Komisi Dibayar</th><th className={thR}>Pembayaran (tgl bayar)</th></tr></thead>
                  <tbody className="divide-y divide-vyapara-border">
                    {[...new Set([...data.commissionByPeriod.map((p) => p.period), ...data.commissionPayments.map((p) => p.period)])].sort().map((period) => {
                      const c = data.commissionByPeriod.find((p) => p.period === period);
                      const p = data.commissionPayments.find((x) => x.period === period);
                      return (
                        <tr key={period}><td className={td}>{periodLabel(period)}</td><td className={tdR}>{money(c?.commission ?? 0)}</td><td className={tdR}>{money(c?.paid ?? 0)}</td><td className={tdR}>{money(p?.amount ?? 0)}{p ? ` (${p.count}x)` : ''}</td></tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </>
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Sales by reseller
// ---------------------------------------------------------------------------

type PerformanceRow = {
  resellerId: string; resellerCode: string; resellerName: string; transactionCount: number; totalPosAmount: number; totalInvoiceAmount: number;
  totalCommission: number; paidCommission: number; outstandingCommission: number; netStoreAmount: number; salesSharePct: number; rank: number;
};

const openReseller = async (resellerId: string, tabName: 'detail' | 'transactions' | 'history') => {
  const res = await vyaparaApi().openResellerWindow({ token: '', resellerId, tab: tabName });
  if (!res?.ok) window.alert(res?.error?.message ?? 'Gagal membuka jendela reseller');
};

const PerformanceTab: React.FC<{ filters: Filters }> = ({ filters }) => {
  const f = cleanFilters(filters);
  const { data, loading, error } = useIpc<PerformanceRow[]>((i) => vyaparaApi().commissionPerformance(i), f, [JSON.stringify(f)]);
  const [exportMsg, setExportMsg] = useState<string | null>(null);
  const rows = data ?? [];
  const totals = rows.reduce(
    (acc, r) => ({
      tx: acc.tx + r.transactionCount, pos: acc.pos + r.totalPosAmount, inv: acc.inv + r.totalInvoiceAmount, com: acc.com + r.totalCommission,
      paid: acc.paid + r.paidCommission, out: acc.out + r.outstandingCommission, net: acc.net + r.netStoreAmount,
    }),
    { tx: 0, pos: 0, inv: 0, com: 0, paid: 0, out: 0, net: 0 },
  );
  const doExport = async () => {
    setExportMsg(await exportCsv(`penjualan-per-reseller-${todayIso()}.csv`, rows.map((r) => ({
      kode_reseller: r.resellerCode, nama_reseller: r.resellerName, jumlah_transaksi: r.transactionCount, total_pos: r.totalPosAmount,
      total_invoice: r.totalInvoiceAmount, total_komisi: r.totalCommission, komisi_dibayar: r.paidCommission, komisi_outstanding: r.outstandingCommission,
      net_store_amount: r.netStoreAmount, kontribusi_penjualan_pct: r.salesSharePct, peringkat: r.rank,
    }))));
  };
  return (
    <Panel
      title="Sales by Reseller"
      subtitle="Performa reseller berdasarkan filter. Performance = kontribusi terhadap total penjualan reseller."
      actions={<button type="button" className={btn} onClick={doExport} disabled={rows.length === 0}>Export Excel / CSV</button>}
    >
      <ErrorBox message={error ?? exportMsg} />
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1100px]">
          <thead className="bg-vyapara-surface">
            <tr>
              <th className={th}>Kode</th><th className={th}>Nama Reseller</th><th className={thR}>Transaksi</th><th className={thR}>Total POS</th>
              <th className={thR}>Total Invoice</th><th className={thR}>Komisi</th><th className={thR}>Dibayar</th><th className={thR}>Outstanding</th>
              <th className={thR}>Net Store</th><th className={th}>Performance</th><th className={th}>Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-vyapara-border">
            {rows.length === 0 ? (
              <tr><td colSpan={11} className="px-3 py-8 text-center text-sm text-vyapara-secondary">{loading ? 'Memuat…' : 'Tidak ada penjualan reseller pada filter ini.'}</td></tr>
            ) : rows.map((r) => (
              <tr key={r.resellerId} className="hover:bg-vyapara-surface/60">
                <td className={`${td} font-mono text-xs`}>{r.resellerCode}</td>
                <td className={`${td} font-semibold text-vyapara-navy`}>{r.resellerName}</td>
                <td className={tdR}>{r.transactionCount}</td>
                <td className={tdR}>{money(r.totalPosAmount)}</td>
                <td className={tdR}>{money(r.totalInvoiceAmount)}</td>
                <td className={tdR}>{money(r.totalCommission)}</td>
                <td className={tdR}>{money(r.paidCommission)}</td>
                <td className={`${tdR} ${r.outstandingCommission > 0 ? 'font-semibold text-amber-700' : ''}`}>{money(r.outstandingCommission)}</td>
                <td className={tdR}>{money(r.netStoreAmount)}</td>
                <td className={td}>
                  <div className="flex items-center gap-2" title={`Peringkat #${r.rank}`}>
                    <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-[#1976D2]" style={{ width: `${Math.min(100, r.salesSharePct)}%` }} /></div>
                    <span className="text-xs tabular-nums text-vyapara-text">#{r.rank} · {r.salesSharePct.toLocaleString('id-ID')}%</span>
                  </div>
                </td>
                <td className={td}>
                  <div className="flex gap-1">
                    <button type="button" className={btn} onClick={() => openReseller(r.resellerId, 'detail')}>Detail</button>
                    <button type="button" className={btn} onClick={() => openReseller(r.resellerId, 'transactions')}>Transaksi</button>
                    <button type="button" className={btn} onClick={() => openReseller(r.resellerId, 'history')}>Riwayat Komisi</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
          {rows.length > 0 && (
            <tfoot className="border-t-2 border-vyapara-border bg-vyapara-surface font-semibold">
              <tr>
                <td className={td} colSpan={2}>Total</td><td className={tdR}>{totals.tx}</td><td className={tdR}>{money(totals.pos)}</td><td className={tdR}>{money(totals.inv)}</td>
                <td className={tdR}>{money(totals.com)}</td><td className={tdR}>{money(totals.paid)}</td><td className={tdR}>{money(totals.out)}</td><td className={tdR}>{money(totals.net)}</td><td className={td} colSpan={2} />
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </Panel>
  );
};

// ---------------------------------------------------------------------------
// Settlement
// ---------------------------------------------------------------------------

type CommissionRow = {
  id: string; invoiceNumber: string; transactionNumber: string; transactionDate: number; resellerId: string; resellerCode: string; resellerName: string;
  customerName: string | null; invoiceAmount: number; commissionAmount: number; paidAmount: number; outstandingAmount: number; status: string; cancelReason: string | null;
};
type SettlementRow = {
  id: string; settlementNumber: string; resellerCode: string; resellerName: string; settlementDate: number; paymentMethod: string; paymentReference: string;
  totalAmount: number; status: string; journalEntryNumber: string | null; reversalJournalEntryNumber: string | null; itemCount: number; createdByName: string | null; cancelReason: string | null; notes: string | null;
};

const newKey = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);

const SettlementTab: React.FC<{ resellers: ResellerOption[]; canWrite: boolean; onChanged: () => void }> = ({ resellers, canWrite, onChanged }) => {
  const [resellerId, setResellerId] = useState('');
  const [listView, setListView] = useState<'unpaid' | 'paid'>('unpaid');
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [form, setForm] = useState({ paymentMethod: 'transfer', paymentDate: todayIso(), paymentReference: '', notes: '' });
  const [idempotencyKey, setIdempotencyKey] = useState(newKey);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [preview, setPreview] = useState<{ id: string; number: string; html: string } | null>(null);
  const [printBusy, setPrintBusy] = useState(false);
  const [printError, setPrintError] = useState<string | null>(null);
  const [reasonRequest, setReasonRequest] = useState<ReasonRequest | null>(null);

  const listInput = { resellerId: resellerId || undefined, view: listView };
  const commissions = useIpc<CommissionRow[]>((i) => vyaparaApi().commissionList(i), listInput, [resellerId, listView]);
  const settlements = useIpc<SettlementRow[]>((i) => vyaparaApi().commissionSettlements(i), { resellerId: resellerId || undefined }, [resellerId]);

  const rows = useMemo(() => commissions.data ?? [], [commissions.data]);
  const chosen = useMemo(
    () => rows.filter((r) => selected[r.id] !== undefined).map((r) => ({ row: r, amount: Math.round(Number(String(selected[r.id]).replace(/\D/g, '')) || 0) })),
    [rows, selected],
  );
  const total = chosen.reduce((s, c) => s + c.amount, 0);
  const invalid = chosen.find((c) => c.amount <= 0 || c.amount > c.row.outstandingAmount);

  const resetForm = () => {
    setSelected({});
    setForm((f) => ({ ...f, paymentReference: '', notes: '' }));
    setIdempotencyKey(newKey());
  };

  const toggle = (row: CommissionRow) =>
    setSelected((prev) => {
      const next = { ...prev };
      if (next[row.id] !== undefined) delete next[row.id];
      else next[row.id] = String(row.outstandingAmount);
      return next;
    });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setMessage(null);
    if (!resellerId) return setMessage({ kind: 'err', text: 'Pilih reseller terlebih dahulu.' });
    if (chosen.length === 0) return setMessage({ kind: 'err', text: 'Pilih minimal satu transaksi.' });
    if (invalid) return setMessage({ kind: 'err', text: `Nominal untuk ${invalid.row.invoiceNumber} harus 1 s.d. ${money(invalid.row.outstandingAmount)}.` });
    if (!form.paymentReference.trim()) return setMessage({ kind: 'err', text: 'Nomor referensi pembayaran wajib diisi.' });
    if (!window.confirm(`Bayar komisi ${money(total)} untuk ${chosen.length} transaksi?`)) return;
    setBusy(true);
    try {
      const res = await vyaparaApi().commissionCreateSettlement({
        token: '',
        resellerId,
        items: chosen.map((c) => ({ commissionId: c.row.id, amount: c.amount })),
        paymentMethod: form.paymentMethod,
        paymentDate: form.paymentDate,
        paymentReference: form.paymentReference.trim(),
        notes: form.notes.trim() || undefined,
        idempotencyKey,
      });
      if (!res?.ok) {
        setMessage({ kind: 'err', text: res?.error?.message ?? 'Gagal menyimpan pembayaran' });
        return;
      }
      setMessage({ kind: 'ok', text: `Settlement ${res.data.settlementNumber} tersimpan (${money(res.data.totalAmount)}). Jurnal ${res.data.journalEntryNumber}.` });
      resetForm();
      commissions.reload();
      settlements.reload();
      onChanged();
      void openPreview(res.data.id, res.data.settlementNumber);
    } catch (err: any) {
      setMessage({ kind: 'err', text: err?.message ?? 'Gagal menyimpan pembayaran' });
    } finally {
      setBusy(false);
    }
  };

  const openPreview = async (id: string, number: string) => {
    setPrintError(null);
    const res = await vyaparaApi().commissionSettlementReceiptHtml({ token: '', settlementId: id });
    if (res?.ok) setPreview({ id, number, html: res.data });
    else setMessage({ kind: 'err', text: res?.error?.message ?? 'Gagal memuat bukti pembayaran' });
  };

  const print = async () => {
    if (!preview) return;
    setPrintBusy(true);
    setPrintError(null);
    try {
      const res = await vyaparaApi().commissionPrintSettlement({ token: '', settlementId: preview.id });
      if (res?.ok) setPreview(null);
      else setPrintError(res?.error?.message ?? 'Gagal mencetak');
    } finally {
      setPrintBusy(false);
    }
  };

  // Electron does not implement window.prompt(), so reasons are collected with an in-app dialog.
  const cancelSettlement = (row: SettlementRow) =>
    setReasonRequest({
      title: `Batalkan settlement ${row.settlementNumber}`,
      message: 'Jurnal pembalik akan dibuat dan komisi kembali menjadi outstanding.',
      confirmLabel: 'Batalkan Settlement',
      onConfirm: async (reason) => {
        const res = await vyaparaApi().commissionCancelSettlement({ token: '', settlementId: row.id, reason });
        setMessage(res?.ok ? { kind: 'ok', text: `Settlement ${row.settlementNumber} dibatalkan. Jurnal pembalik ${res.data.reversalJournalEntryNumber}.` } : { kind: 'err', text: res?.error?.message ?? 'Gagal membatalkan' });
        commissions.reload();
        settlements.reload();
      },
    });

  const cancelCommission = (row: CommissionRow) =>
    setReasonRequest({
      title: `Batalkan komisi ${row.invoiceNumber}`,
      message: `Komisi ${money(row.commissionAmount)} dibatalkan dan jurnal pengakuannya dibalik.`,
      confirmLabel: 'Batalkan Komisi',
      onConfirm: async (reason) => {
        const res = await vyaparaApi().commissionCancel({ token: '', commissionId: row.id, reason });
        setMessage(res?.ok ? { kind: 'ok', text: `Komisi ${row.invoiceNumber} dibatalkan.` } : { kind: 'err', text: res?.error?.message ?? 'Gagal membatalkan komisi' });
        commissions.reload();
      },
    });

  const input = 'mt-1 block w-full rounded-lg border border-vyapara-border bg-white px-3 py-2 text-sm text-vyapara-text outline-none focus:ring-2 focus:ring-vyapara-blue';
  const label = 'text-[10px] font-semibold uppercase tracking-wider text-vyapara-secondary';

  return (
    <div className="space-y-4">
      {message && (
        <div role="status" className={`rounded-lg border p-3 text-sm ${message.kind === 'ok' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-red-200 bg-red-50 text-red-800'}`}>{message.text}</div>
      )}
      <div className="grid grid-cols-1 gap-4 2xl:grid-cols-3">
        <Panel
          className="2xl:col-span-2"
          title={listView === 'unpaid' ? 'Komisi Belum Dibayar' : 'Komisi Sudah Dibayar'}
          subtitle={listView === 'unpaid' ? 'Centang transaksi lalu ubah nominal untuk pembayaran sebagian.' : 'Komisi berstatus lunas.'}
          actions={
            <div className="flex flex-wrap gap-2">
              <select value={resellerId} onChange={(e) => { setResellerId(e.target.value); setSelected({}); }} className="rounded-lg border border-vyapara-border px-3 py-1.5 text-sm" aria-label="Pilih reseller">
                <option value="">Semua reseller</option>
                {resellers.map((r) => <option key={r.id} value={r.id}>{r.code} — {r.name}</option>)}
              </select>
              <div className="flex rounded-lg border border-vyapara-border p-0.5">
                {(['unpaid', 'paid'] as const).map((v) => (
                  <button key={v} type="button" onClick={() => { setListView(v); setSelected({}); }} className={`rounded-md px-3 py-1 text-xs font-semibold ${listView === v ? 'bg-vyapara-navy text-white' : 'text-vyapara-text'}`}>
                    {v === 'unpaid' ? 'Belum Dibayar' : 'Sudah Dibayar'}
                  </button>
                ))}
              </div>
            </div>
          }
        >
          <ErrorBox message={commissions.error} />
          <div className="max-h-[440px] overflow-auto">
            <table className="w-full min-w-[820px]">
              <thead className="sticky top-0 bg-vyapara-surface">
                <tr>
                  {listView === 'unpaid' && <th className={th}><span className="sr-only">Pilih</span></th>}
                  <th className={th}>Invoice</th><th className={th}>Tanggal</th><th className={th}>Reseller</th><th className={thR}>Komisi</th><th className={thR}>Dibayar</th>
                  <th className={thR}>Outstanding</th><th className={th}>Status</th>{listView === 'unpaid' && <th className={thR}>Bayar</th>}{listView === 'unpaid' && canWrite && <th className={th} />}
                </tr>
              </thead>
              <tbody className="divide-y divide-vyapara-border">
                {rows.length === 0 ? (
                  <tr><td colSpan={10} className="px-3 py-8 text-center text-sm text-vyapara-secondary">{commissions.loading ? 'Memuat…' : 'Tidak ada data.'}</td></tr>
                ) : rows.map((r) => {
                  const isSel = selected[r.id] !== undefined;
                  const selectable = canWrite && !!resellerId && r.resellerId === resellerId;
                  return (
                    <tr key={r.id} className={isSel ? 'bg-vyapara-light-blue/50' : 'hover:bg-vyapara-surface/60'}>
                      {listView === 'unpaid' && (
                        <td className={td}>
                          <input type="checkbox" checked={isSel} disabled={!selectable} onChange={() => toggle(r)} title={selectable ? 'Pilih transaksi' : 'Pilih reseller terlebih dahulu'} aria-label={`Pilih ${r.invoiceNumber}`} />
                        </td>
                      )}
                      <td className={td}><div className="font-semibold text-vyapara-navy">{r.invoiceNumber}</div><div className="text-[10px] text-vyapara-secondary">{r.transactionNumber}</div></td>
                      <td className={td}>{dateText(r.transactionDate)}</td>
                      <td className={td}>{r.resellerName}<div className="font-mono text-[10px] text-vyapara-secondary">{r.resellerCode}</div></td>
                      <td className={tdR}>{money(r.commissionAmount)}</td>
                      <td className={tdR}>{money(r.paidAmount)}</td>
                      <td className={`${tdR} font-semibold`}>{money(r.outstandingAmount)}</td>
                      <td className={td}><StatusBadge status={r.status} /></td>
                      {listView === 'unpaid' && (
                        <td className={tdR}>
                          {isSel ? (
                            <input
                              inputMode="numeric"
                              value={Number(String(selected[r.id]).replace(/\D/g, '') || 0).toLocaleString('id-ID')}
                              onChange={(e) => setSelected((p) => ({ ...p, [r.id]: e.target.value.replace(/\D/g, '') }))}
                              className={`w-28 rounded border px-2 py-1 text-right text-sm ${(() => { const v = Number(String(selected[r.id]).replace(/\D/g, '')) || 0; return v <= 0 || v > r.outstandingAmount ? 'border-red-400 bg-red-50' : 'border-vyapara-border'; })()}`}
                              aria-label={`Nominal bayar ${r.invoiceNumber}`}
                            />
                          ) : '-'}
                        </td>
                      )}
                      {listView === 'unpaid' && canWrite && (
                        <td className={td}>{r.paidAmount === 0 && <button type="button" className={`${btn} text-red-700`} onClick={() => cancelCommission(r)}>Batalkan</button>}</td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>

        <Panel title="Pembayaran Komisi" subtitle={canWrite ? 'Disimpan atomik bersama jurnal Dr Utang Komisi / Cr Kas-Bank.' : 'Anda hanya memiliki akses baca.'}>
          <form onSubmit={submit} className="space-y-3">
            <label className={`block ${label}`}>Reseller *
              <select value={resellerId} onChange={(e) => { setResellerId(e.target.value); setSelected({}); setListView('unpaid'); }} className={input} required disabled={!canWrite}>
                <option value="">— Pilih reseller —</option>
                {resellers.map((r) => <option key={r.id} value={r.id}>{r.code} — {r.name}</option>)}
              </select>
            </label>
            <div className="rounded-lg bg-vyapara-surface p-3 text-sm">
              <div className="flex justify-between"><span className="text-vyapara-secondary">Transaksi dipilih</span><b>{chosen.length}</b></div>
              <div className="flex justify-between"><span className="text-vyapara-secondary">Total dibayar</span><b className="text-vyapara-navy">{money(total)}</b></div>
              {chosen.some((c) => c.amount < c.row.outstandingAmount) && <p className="mt-1 text-xs text-amber-700">Termasuk pembayaran sebagian.</p>}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className={`block ${label}`}>Metode *
                <select value={form.paymentMethod} onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })} className={input} disabled={!canWrite}>
                  {['transfer', 'cash', 'qris', 'ewallet', 'other'].map((m) => <option key={m} value={m}>{paymentMethodLabel(m)}</option>)}
                </select>
              </label>
              <label className={`block ${label}`}>Tanggal *
                <input type="date" value={form.paymentDate} max={todayIso()} onChange={(e) => setForm({ ...form, paymentDate: e.target.value })} className={input} required disabled={!canWrite} />
              </label>
            </div>
            <label className={`block ${label}`}>No. Referensi Pembayaran *
              <input value={form.paymentReference} onChange={(e) => setForm({ ...form, paymentReference: e.target.value })} maxLength={100} className={input} placeholder="No. transfer / kuitansi" required disabled={!canWrite} />
            </label>
            <label className={`block ${label}`}>Catatan
              <textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} maxLength={500} rows={2} className={input} disabled={!canWrite} />
            </label>
            <button type="submit" className={`${btnPrimary} w-full`} disabled={!canWrite || busy || chosen.length === 0 || !!invalid}>
              {busy ? 'Menyimpan…' : `Bayar Komisi ${total > 0 ? money(total) : ''}`}
            </button>
          </form>
        </Panel>
      </div>

      <Panel title="Riwayat Settlement" subtitle="Setiap settlement memiliki nomor, referensi dan jurnal. Pembatalan membuat jurnal pembalik.">
        <ErrorBox message={settlements.error} />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1000px]">
            <thead className="bg-vyapara-surface">
              <tr><th className={th}>No. Settlement</th><th className={th}>Tanggal</th><th className={th}>Reseller</th><th className={th}>Metode</th><th className={th}>Referensi</th><th className={thR}>Jumlah</th><th className={th}>Jurnal</th><th className={th}>Status</th><th className={th}>Aksi</th></tr>
            </thead>
            <tbody className="divide-y divide-vyapara-border">
              {(settlements.data ?? []).length === 0 ? (
                <tr><td colSpan={9} className="px-3 py-8 text-center text-sm text-vyapara-secondary">{settlements.loading ? 'Memuat…' : 'Belum ada settlement.'}</td></tr>
              ) : (settlements.data ?? []).map((s) => (
                <tr key={s.id} className="hover:bg-vyapara-surface/60">
                  <td className={`${td} font-semibold text-vyapara-navy`}>{s.settlementNumber}<div className="text-[10px] font-normal text-vyapara-secondary">{s.itemCount} transaksi · {s.createdByName ?? '-'}</div></td>
                  <td className={td}>{dateText(s.settlementDate)}</td>
                  <td className={td}>{s.resellerName}<div className="font-mono text-[10px] text-vyapara-secondary">{s.resellerCode}</div></td>
                  <td className={td}>{paymentMethodLabel(s.paymentMethod)}</td>
                  <td className={td}>{s.paymentReference}</td>
                  <td className={`${tdR} font-semibold`}>{money(s.totalAmount)}</td>
                  <td className={`${td} font-mono text-[11px]`}>{s.journalEntryNumber ?? '-'}{s.reversalJournalEntryNumber && <div className="text-red-700">↩ {s.reversalJournalEntryNumber}</div>}</td>
                  <td className={td}><StatusBadge status={s.status} />{s.cancelReason && <div className="max-w-[160px] truncate text-[10px] text-vyapara-secondary" title={s.cancelReason}>{s.cancelReason}</div>}</td>
                  <td className={td}>
                    <div className="flex gap-1">
                      <button type="button" className={btn} onClick={() => openPreview(s.id, s.settlementNumber)}>Cetak Bukti</button>
                      {canWrite && s.status === 'ACTIVE' && <button type="button" className={`${btn} text-red-700`} onClick={() => cancelSettlement(s)}>Batalkan</button>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
      {reasonRequest && <ReasonDialog request={reasonRequest} onClose={() => setReasonRequest(null)} />}
      {preview && (
        <PrintPreviewDialog title={`Bukti Pembayaran Komisi ${preview.number}`} html={preview.html} busy={printBusy} error={printError} onClose={() => setPreview(null)} onPrint={print} />
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Reconciliation
// ---------------------------------------------------------------------------

type ReconRow = {
  invoiceId: string; invoiceNumber: string; transactionNumber: string; transactionDate: number; customerName: string | null; resellerName: string | null; resellerCode: string | null;
  invoiceAmount: number; companyPaid: number; companyOutstanding: number; companyStatus: string; commissionAmount: number; commissionPaid: number; commissionOutstanding: number;
  commissionStatus: string; netStoreAmount: number; valueConsistent: boolean; indicator: string;
};
type Recon = {
  rows: ReconRow[];
  summary: Record<'MATCHED' | 'PARTIALLY_MATCHED' | 'UNMATCHED', number> & { invoiceTotal: number; companyPaidTotal: number; commissionTotal: number; commissionPaidTotal: number; commissionOutstandingTotal: number; netStoreTotal: number; inconsistentCount: number };
  ledger: { balanced: boolean; commissionPayableBalance: number; unbalancedEntries: string[] };
};

const ReconciliationTab: React.FC<{ filters: Filters }> = ({ filters }) => {
  const [indicator, setIndicator] = useState('');
  const [resellerOnly, setResellerOnly] = useState(true);
  const f = { ...cleanFilters(filters), indicator: indicator || undefined, resellerOnly };
  const { data, loading, error } = useIpc<Recon>((i) => vyaparaApi().commissionReconciliation(i), f, [JSON.stringify(f)]);
  const [exportMsg, setExportMsg] = useState<string | null>(null);
  const s = data?.summary;
  const doExport = async () => {
    setExportMsg(await exportCsv(`rekonsiliasi-komisi-${todayIso()}.csv`, (data?.rows ?? []).map((r) => ({
      invoice: r.invoiceNumber, transaksi: r.transactionNumber, tanggal: dateText(r.transactionDate), pelanggan: r.customerName ?? '', reseller: r.resellerName ?? '',
      invoice_perusahaan: r.invoiceAmount, pembayaran_perusahaan: r.companyPaid, status_invoice: r.companyStatus, komisi: r.commissionAmount, komisi_dibayar: r.commissionPaid,
      komisi_outstanding: r.commissionOutstanding, status_komisi: r.commissionStatus, net_store_amount: r.netStoreAmount, indikator: r.indicator,
    }))));
  };
  return (
    <div className="space-y-4">
      <ErrorBox message={error ?? exportMsg} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="Matched" value={String(s?.MATCHED ?? 0)} sub="invoice & komisi tuntas" tone="green" icon={kpiIcons.paid} />
        <KpiCard label="Partially Matched" value={String(s?.PARTIALLY_MATCHED ?? 0)} sub="sebagian terbayar" tone="orange" icon={kpiIcons.outstanding} />
        <KpiCard label="Unmatched" value={String(s?.UNMATCHED ?? 0)} sub="belum ada pembayaran" tone="red" icon={kpiIcons.invoice} />
        <KpiCard label="Saldo Utang Komisi (GL)" value={money(data?.ledger.commissionPayableBalance ?? 0)} sub={data ? (data.ledger.balanced ? 'Jurnal seimbang ✓' : `Jurnal TIDAK seimbang: ${data.ledger.unbalancedEntries.join(', ')}`) : ''} tone="purple" icon={kpiIcons.commission} />
      </div>
      {data && data.summary.commissionOutstandingTotal >= 0 && (
        <p className="text-xs text-vyapara-secondary">
          Invoice perusahaan {money(s!.invoiceTotal)} · dibayar perusahaan {money(s!.companyPaidTotal)} · komisi {money(s!.commissionTotal)} · komisi dibayar {money(s!.commissionPaidTotal)} · outstanding {money(s!.commissionOutstandingTotal)} · net store {money(s!.netStoreTotal)}
          {s!.inconsistentCount > 0 && <span className="ml-2 font-semibold text-red-700">⚠ {s!.inconsistentCount} invoice tidak konsisten (invoice − komisi ≠ net)</span>}
        </p>
      )}
      <Panel
        title="Rekonsiliasi Invoice Perusahaan vs Komisi Reseller"
        subtitle="Pembayaran invoice perusahaan dan pembayaran komisi reseller dicatat terpisah."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 text-xs text-vyapara-text"><input type="checkbox" checked={resellerOnly} onChange={(e) => setResellerOnly(e.target.checked)} /> Hanya transaksi reseller</label>
            <select value={indicator} onChange={(e) => setIndicator(e.target.value)} className="rounded-lg border border-vyapara-border px-2 py-1.5 text-xs" aria-label="Filter indikator">
              <option value="">Semua indikator</option><option value="MATCHED">Matched</option><option value="PARTIALLY_MATCHED">Partially Matched</option><option value="UNMATCHED">Unmatched</option>
            </select>
            <button type="button" className={btn} onClick={doExport} disabled={!data?.rows.length}>Export Excel / CSV</button>
          </div>
        }
      >
        <div className="max-h-[560px] overflow-auto">
          <table className="w-full min-w-[1250px]">
            <thead className="sticky top-0 bg-vyapara-surface">
              <tr>
                <th className={th}>Invoice</th><th className={th}>Reseller</th><th className={thR}>Invoice Perusahaan</th><th className={thR}>Pembayaran Perusahaan</th><th className={th}>Status Invoice</th>
                <th className={thR}>Komisi</th><th className={thR}>Komisi Dibayar</th><th className={thR}>Outstanding</th><th className={th}>Status Komisi</th><th className={thR}>Net Store</th><th className={th}>Indikator</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-vyapara-border">
              {(data?.rows ?? []).length === 0 ? (
                <tr><td colSpan={11} className="px-3 py-8 text-center text-sm text-vyapara-secondary">{loading ? 'Memuat…' : 'Tidak ada invoice pada filter ini.'}</td></tr>
              ) : data!.rows.map((r) => (
                <tr key={r.invoiceId} className={r.valueConsistent ? 'hover:bg-vyapara-surface/60' : 'bg-red-50'}>
                  <td className={td}><div className="font-semibold text-vyapara-navy">{r.invoiceNumber}</div><div className="text-[10px] text-vyapara-secondary">{dateText(r.transactionDate)} · {r.customerName ?? 'Umum'}</div></td>
                  <td className={td}>{r.resellerName ?? '-'}</td>
                  <td className={tdR}>{money(r.invoiceAmount)}</td>
                  <td className={tdR}>{money(r.companyPaid)}</td>
                  <td className={td}><StatusBadge status={r.companyStatus} label={r.companyStatus === 'PAID' ? 'Lunas' : undefined} /></td>
                  <td className={tdR}>{r.commissionAmount > 0 ? money(r.commissionAmount) : '-'}</td>
                  <td className={tdR}>{r.commissionAmount > 0 ? money(r.commissionPaid) : '-'}</td>
                  <td className={tdR}>{r.commissionAmount > 0 ? money(r.commissionOutstanding) : '-'}</td>
                  <td className={td}>{r.commissionAmount > 0 ? <StatusBadge status={r.commissionStatus} /> : '-'}</td>
                  <td className={tdR}>{money(r.netStoreAmount)}</td>
                  <td className={td}><StatusBadge status={r.indicator} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Profitability
// ---------------------------------------------------------------------------

type ProfitRow = {
  resellerId?: string; resellerCode?: string; resellerName?: string; transactionCount: number; grossInvoiceSales: number; posAmount: number; resellerCommission: number;
  cogs: number | null; grossProfitBeforeCommission: number | null; grossProfitAfterCommission: number | null; profitMarginPct: number | null; missingCostItems: number;
};

const pct = (v: number | null) => (v === null ? 'N/A' : `${v.toLocaleString('id-ID')}%`);

const ProfitabilityTab: React.FC<{ filters: Filters }> = ({ filters }) => {
  const f = cleanFilters(filters);
  const { data, loading, error } = useIpc<{ rows: ProfitRow[]; totals: ProfitRow }>((i) => vyaparaApi().commissionProfitability(i), f, [JSON.stringify(f)]);
  const [exportMsg, setExportMsg] = useState<string | null>(null);
  const rows = data?.rows ?? [];
  const doExport = async () => {
    setExportMsg(await exportCsv(`profitabilitas-reseller-${todayIso()}.csv`, rows.map((r) => ({
      kode_reseller: r.resellerCode, nama_reseller: r.resellerName, transaksi: r.transactionCount, gross_invoice_sales: r.grossInvoiceSales, pos_amount: r.posAmount,
      komisi_reseller: r.resellerCommission, hpp: r.cogs ?? 'N/A', laba_kotor_sebelum_komisi: r.grossProfitBeforeCommission ?? 'N/A',
      laba_kotor_setelah_komisi: r.grossProfitAfterCommission ?? 'N/A', margin_pct: r.profitMarginPct ?? 'N/A',
    }))));
  };
  const cells = (r: ProfitRow) => (
    <>
      <td className={tdR}>{r.transactionCount}</td>
      <td className={tdR}>{money(r.grossInvoiceSales)}</td>
      <td className={tdR}>{money(r.posAmount)}</td>
      <td className={tdR}>{money(r.resellerCommission)}</td>
      <td className={tdR} title={r.cogs === null ? `${r.missingCostItems} item tanpa HPP` : undefined}>{money(r.cogs)}</td>
      <td className={tdR}>{money(r.grossProfitBeforeCommission)}</td>
      <td className={`${tdR} ${(r.grossProfitAfterCommission ?? 0) < 0 ? 'text-red-700' : ''}`}>{money(r.grossProfitAfterCommission)}</td>
      <td className={tdR}>{pct(r.profitMarginPct)}</td>
    </>
  );
  return (
    <Panel
      title="Reseller Profitability"
      subtitle="Laba Kotor Sebelum Komisi = Gross Invoice − HPP · Setelah Komisi = Gross Invoice − HPP − Komisi. HPP dari biaya historis per item penjualan; N/A bila ada item tanpa HPP."
      actions={<button type="button" className={btn} onClick={doExport} disabled={rows.length === 0}>Export Excel / CSV</button>}
    >
      <ErrorBox message={error ?? exportMsg} />
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1050px]">
          <thead className="bg-vyapara-surface">
            <tr><th className={th}>Reseller</th><th className={thR}>Transaksi</th><th className={thR}>Gross Invoice Sales</th><th className={thR}>POS Amount</th><th className={thR}>Komisi</th><th className={thR}>HPP (COGS)</th><th className={thR}>Laba Sblm Komisi</th><th className={thR}>Laba Stlh Komisi</th><th className={thR}>Margin</th></tr>
          </thead>
          <tbody className="divide-y divide-vyapara-border">
            {rows.length === 0 ? (
              <tr><td colSpan={9} className="px-3 py-8 text-center text-sm text-vyapara-secondary">{loading ? 'Memuat…' : 'Tidak ada data.'}</td></tr>
            ) : rows.map((r) => (
              <tr key={r.resellerId} className="hover:bg-vyapara-surface/60">
                <td className={td}><span className="font-semibold text-vyapara-navy">{r.resellerName}</span> <span className="font-mono text-[10px] text-vyapara-secondary">{r.resellerCode}</span>{r.cogs === null && <div className="text-[10px] text-amber-700">⚠ {r.missingCostItems} item tanpa HPP</div>}</td>
                {cells(r)}
              </tr>
            ))}
          </tbody>
          {data && rows.length > 0 && (
            <tfoot className="border-t-2 border-vyapara-border bg-vyapara-surface font-semibold"><tr><td className={td}>Total</td>{cells(data.totals)}</tr></tfoot>
          )}
        </table>
      </div>
    </Panel>
  );
};

export default ResellerCommission;
