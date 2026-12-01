import React, { useEffect, useMemo, useState } from 'react';

const vyapara = (window as any).vyapara;

type Dashboard = {
  customer: {
    id: string;
    code: string;
    name: string;
    contactPerson: string | null;
    phone: string | null;
    email: string | null;
    status: string;
    balance: number;
    receivables: { balance: number; overdue: number };
  };
  summary: {
    transactionCount: number;
    totalInvoice: number;
    totalPaid: number;
    outstanding: number;
  };
  transactions: Array<{
    id: string;
    transactionNumber: string;
    transactionDate: string;
    posAmount: number;
    invoiceAmount: number;
    resellerCommission: number;
    netAmount: number;
    paymentStatus: 'Lunas' | 'Belum Lunas';
  }>;
  invoices: Array<{
    id: string;
    transactionId: string;
    invoiceNumber: string;
    invoiceDate: number;
    dueDate: number | null;
    invoiceAmount: number;
    paidAmount: number;
    remainingBalance: number;
    status: 'lunas' | 'sebagian' | 'belum_lunas';
  }>;
  payments: Array<{
    id: string;
    paymentDate: number;
    paymentReference: string;
    paymentMethod: string;
    paymentAmount: number;
  }>;
};

const money = (value: number) => `Rp ${Math.round(value || 0).toLocaleString('id-ID')}`;
const dateText = (value: string | number) => {
  const date = new Date(typeof value === 'number' ? value : value);
  return Number.isNaN(date.getTime()) ? '-' : date.toLocaleString('id-ID');
};

const statusClass = (status: string) => {
  if (status === 'lunas' || status === 'Lunas' || status === 'paid') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  if (status === 'sebagian' || status === 'partial') return 'bg-amber-50 text-amber-700 border-amber-200';
  return 'bg-red-50 text-red-700 border-red-200';
};

const PageButton: React.FC<{ disabled?: boolean; onClick: () => void; children: React.ReactNode }> = ({ disabled, onClick, children }) => (
  <button type="button" disabled={disabled} onClick={onClick} className="rounded-lg border border-vyapara-border px-3 py-1.5 text-xs font-semibold text-vyapara-navy hover:bg-vyapara-light-blue disabled:cursor-not-allowed disabled:opacity-40">
    {children}
  </button>
);

const CustomerTransactionWindow: React.FC<{ customerId: string }> = ({ customerId }) => {
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [transactionPage, setTransactionPage] = useState(1);
  const [invoicePage, setInvoicePage] = useState(1);
  const [selectedTransactionId, setSelectedTransactionId] = useState<string | null>(null);
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string | null>(null);
  const pageSize = 8;

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        await vyapara.authSession?.();
        const result = await vyapara.getCustomerWindowDashboard({ token: '', id: customerId });
        if (!result?.ok) throw new Error(result?.error?.message ?? 'Gagal memuat data pelanggan');
        if (!cancelled) setDashboard(result.data);
      } catch (err: any) {
        if (!cancelled) setError(err?.message || 'Gagal memuat data pelanggan');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => { cancelled = true; };
  }, [customerId]);

  const filteredTransactions = useMemo(() => {
    if (!dashboard) return [];
    const query = search.trim().toLowerCase();
    const start = startDate ? new Date(`${startDate}T00:00:00`).getTime() : null;
    const end = endDate ? new Date(`${endDate}T23:59:59`).getTime() : null;
    return dashboard.transactions.filter((transaction) => {
      const stamp = new Date(transaction.transactionDate).getTime();
      if (query && !`${transaction.transactionNumber} ${transaction.paymentStatus}`.toLowerCase().includes(query)) return false;
      if (start !== null && stamp < start) return false;
      if (end !== null && stamp > end) return false;
      return true;
    });
  }, [dashboard, endDate, search, startDate]);

  const filteredInvoices = useMemo(() => {
    if (!dashboard) return [];
    const query = search.trim().toLowerCase();
    const start = startDate ? new Date(`${startDate}T00:00:00`).getTime() : null;
    const end = endDate ? new Date(`${endDate}T23:59:59`).getTime() : null;
    return dashboard.invoices.filter((invoice) => {
      const stamp = invoice.invoiceDate;
      if (query && !`${invoice.invoiceNumber} ${invoice.status}`.toLowerCase().includes(query)) return false;
      if (start !== null && stamp < start) return false;
      if (end !== null && stamp > end) return false;
      return true;
    });
  }, [dashboard, endDate, search, startDate]);

  const transactionPages = Math.max(1, Math.ceil(filteredTransactions.length / pageSize));
  const invoicePages = Math.max(1, Math.ceil(filteredInvoices.length / pageSize));
  const pagedTransactions = filteredTransactions.slice((transactionPage - 1) * pageSize, transactionPage * pageSize);
  const pagedInvoices = filteredInvoices.slice((invoicePage - 1) * pageSize, invoicePage * pageSize);

  useEffect(() => { setTransactionPage(1); }, [search, startDate, endDate]);
  useEffect(() => { setInvoicePage(1); }, [search, startDate, endDate]);

  const openInvoice = async (transactionId: string) => {
    try {
      setError(null);
      const payloadResult = await vyapara.getTransactionInvoicePayload({ token: '', transactionId });
      if (!payloadResult?.ok) throw new Error(payloadResult?.error?.message ?? 'Gagal memuat invoice');
      const preview = await vyapara.printPreview({ token: '', document: 'invoice', payload: { ...payloadResult.data, dueDate: null } });
      if (!preview?.ok) throw new Error(preview?.error?.message ?? 'Gagal menyiapkan invoice');
      setSelectedInvoiceId(transactionId);
      window.requestAnimationFrame(() => {
        const frame = document.getElementById('customer-invoice-preview') as HTMLIFrameElement | null;
        if (frame) frame.srcdoc = preview.data.html;
      });
    } catch (err: any) {
      setError(err?.message || 'Gagal membuka invoice');
    }
  };

  const printInvoice = async (transactionId: string) => {
    try {
      setError(null);
      const payloadResult = await vyapara.getTransactionInvoicePayload({ token: '', transactionId });
      if (!payloadResult?.ok) throw new Error(payloadResult?.error?.message ?? 'Gagal memuat invoice');
      const result = await vyapara.printInvoice({ token: '', payload: { ...payloadResult.data, dueDate: null } });
      if (!result?.ok) throw new Error(result?.error?.message ?? 'Gagal mencetak invoice');
    } catch (err: any) {
      setError(err?.message || 'Gagal mencetak invoice');
    }
  };

  const exportInvoicePdf = async (transactionId: string) => {
    try {
      setError(null);
      const payloadResult = await vyapara.getTransactionInvoicePayload({ token: '', transactionId });
      if (!payloadResult?.ok) throw new Error(payloadResult?.error?.message ?? 'Gagal memuat invoice');
      const data = payloadResult.data;
      const result = await vyapara.exportReportPdf({
        token: '',
        filename: `${data.transactionNumber}.pdf`,
        title: `Invoice ${data.transactionNumber}`,
        subtitle: `${data.customerName || dashboard?.customer.name || 'Pelanggan'} • ${data.date}`,
        headers: ['Keterangan', 'Nominal'],
        rows: [
          ['Nilai POS', data.posAmount ?? data.total],
          ['Nilai Invoice Perusahaan', data.invoiceAmount ?? data.total],
          ['Komisi Reseller', data.resellerCommission ?? 0],
          ['Nilai Bersih Toko', data.netAmount ?? data.total],
        ],
        totals: [],
      });
      if (!result?.ok) throw new Error(result?.error?.message ?? 'Gagal mengekspor invoice');
    } catch (err: any) {
      setError(err?.message || 'Gagal mengekspor invoice');
    }
  };

  if (loading) {
    return <div className="flex min-h-screen items-center justify-center bg-vyapara-surface font-inter text-sm text-vyapara-secondary">Memuat transaksi & piutang pelanggan…</div>;
  }
  if (error && !dashboard) {
    return <div className="flex min-h-screen items-center justify-center bg-vyapara-surface p-8 font-inter"><div className="max-w-md rounded-xl border border-red-200 bg-white p-6 text-center text-sm text-red-700">{error}</div></div>;
  }
  if (!dashboard) return null;

  const selectedTransaction = dashboard.transactions.find((transaction) => transaction.id === selectedTransactionId);

  return (
    <main className="min-h-screen bg-vyapara-surface font-inter text-vyapara-text">
      <header className="border-b border-vyapara-border bg-white px-6 py-4">
        <div className="mx-auto flex max-w-[1060px] items-center justify-between">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-vyapara-secondary">VYAPARA Customer Center</p>
            <h1 className="mt-1 text-xl font-extrabold text-vyapara-navy">Transaksi &amp; Piutang Pelanggan</h1>
          </div>
          <button type="button" onClick={() => window.close()} className="rounded-lg border border-vyapara-border px-3 py-2 text-xs font-semibold text-vyapara-secondary hover:bg-vyapara-surface">Tutup</button>
        </div>
      </header>

      <div className="mx-auto max-w-[1060px] space-y-5 p-6">
        {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

        <section className="grid grid-cols-1 gap-4 lg:grid-cols-[280px_1fr]">
          <div className="rounded-xl border border-vyapara-border bg-white p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] uppercase tracking-wider text-vyapara-secondary">Profil Pelanggan</p>
                <h2 className="mt-1 text-lg font-extrabold text-vyapara-navy">{dashboard.customer.name}</h2>
                <p className="font-mono text-xs text-vyapara-secondary">{dashboard.customer.code}</p>
              </div>
              <span className={`rounded-full border px-2 py-1 text-[10px] font-bold ${dashboard.customer.status === 'active' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-red-200 bg-red-50 text-red-700'}`}>
                {dashboard.customer.status === 'active' ? 'Aktif' : 'Nonaktif'}
              </span>
            </div>
            <dl className="mt-4 space-y-2 text-xs">
              <div className="flex justify-between gap-3"><dt className="text-vyapara-secondary">Contact Person</dt><dd className="text-right font-semibold">{dashboard.customer.contactPerson || '-'}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-vyapara-secondary">Telepon</dt><dd className="text-right font-semibold">{dashboard.customer.phone || '-'}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-vyapara-secondary">Email</dt><dd className="text-right font-semibold">{dashboard.customer.email || '-'}</dd></div>
            </dl>
          </div>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              ['Total Transaksi', dashboard.summary.transactionCount.toLocaleString('id-ID')],
              ['Total Invoice', money(dashboard.summary.totalInvoice)],
              ['Total Dibayar', money(dashboard.summary.totalPaid)],
              ['Piutang Outstanding', money(dashboard.summary.outstanding)],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl border border-vyapara-border bg-white p-4">
                <p className="text-[10px] uppercase tracking-wider text-vyapara-secondary">{label}</p>
                <p className="mt-2 text-lg font-extrabold text-vyapara-navy">{value}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-xl border border-vyapara-border bg-white p-4">
          <div className="mb-3 flex flex-col gap-2 md:flex-row md:items-end">
            <label className="flex-1 text-[10px] font-bold uppercase tracking-wider text-vyapara-secondary">Pencarian
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Nomor transaksi atau invoice" className="mt-1 w-full rounded-lg border border-vyapara-border px-3 py-2 text-sm font-normal normal-case outline-none focus:border-vyapara-blue" />
            </label>
            <label className="text-[10px] font-bold uppercase tracking-wider text-vyapara-secondary">Tanggal mulai
              <input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} className="mt-1 rounded-lg border border-vyapara-border px-3 py-2 text-sm normal-case" />
            </label>
            <label className="text-[10px] font-bold uppercase tracking-wider text-vyapara-secondary">Tanggal akhir
              <input type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} className="mt-1 rounded-lg border border-vyapara-border px-3 py-2 text-sm normal-case" />
            </label>
          </div>
        </section>

        <section className="overflow-hidden rounded-xl border border-vyapara-border bg-white">
          <div className="border-b border-vyapara-border px-5 py-3"><h2 className="text-sm font-extrabold text-vyapara-navy">Riwayat Transaksi</h2></div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-vyapara-surface text-[10px] uppercase tracking-wider text-vyapara-secondary">
                <tr><th className="px-4 py-3">Nomor</th><th className="px-4 py-3">Tanggal</th><th className="px-4 py-3 text-right">POS</th><th className="px-4 py-3 text-right">Invoice</th><th className="px-4 py-3 text-right">Komisi</th><th className="px-4 py-3 text-right">Bersih</th><th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Aksi</th></tr>
              </thead>
              <tbody className="divide-y divide-vyapara-border">
                {pagedTransactions.map((transaction) => (
                  <tr key={transaction.id}>
                    <td className="px-4 py-3 font-mono font-bold">{transaction.transactionNumber}</td>
                    <td className="px-4 py-3">{dateText(transaction.transactionDate)}</td>
                    <td className="px-4 py-3 text-right font-semibold">{money(transaction.posAmount)}</td>
                    <td className="px-4 py-3 text-right">{money(transaction.invoiceAmount)}</td>
                    <td className="px-4 py-3 text-right text-red-700">{money(transaction.resellerCommission)}</td>
                    <td className="px-4 py-3 text-right font-bold text-emerald-700">{money(transaction.netAmount)}</td>
                    <td className="px-4 py-3"><span className={`rounded-full border px-2 py-1 text-[10px] font-bold ${statusClass(transaction.paymentStatus)}`}>{transaction.paymentStatus}</span></td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        <button type="button" onClick={() => setSelectedTransactionId(transaction.id)} className="rounded border border-vyapara-border px-2 py-1 text-[10px] font-bold text-vyapara-navy hover:bg-vyapara-light-blue">Detail</button>
                        <button type="button" onClick={() => void openInvoice(transaction.id)} className="rounded border border-vyapara-border px-2 py-1 text-[10px] font-bold text-vyapara-navy hover:bg-vyapara-light-blue">Invoice</button>
                      </div>
                    </td>
                  </tr>
                ))}
                {filteredTransactions.length === 0 && <tr><td colSpan={8} className="px-4 py-10 text-center text-vyapara-secondary">Tidak ada riwayat transaksi</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-end gap-2 border-t border-vyapara-border px-4 py-3">
            <span className="mr-auto text-[10px] text-vyapara-secondary">Halaman {transactionPage} dari {transactionPages}</span>
            <PageButton disabled={transactionPage <= 1} onClick={() => setTransactionPage((page) => page - 1)}>Sebelumnya</PageButton>
            <PageButton disabled={transactionPage >= transactionPages} onClick={() => setTransactionPage((page) => page + 1)}>Berikutnya</PageButton>
          </div>
        </section>

        <section className="overflow-hidden rounded-xl border border-vyapara-border bg-white">
          <div className="border-b border-vyapara-border px-5 py-3"><h2 className="text-sm font-extrabold text-vyapara-navy">Riwayat Invoice</h2></div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-vyapara-surface text-[10px] uppercase tracking-wider text-vyapara-secondary">
                <tr><th className="px-4 py-3">Nomor</th><th className="px-4 py-3">Tanggal</th><th className="px-4 py-3">Jatuh Tempo</th><th className="px-4 py-3 text-right">Invoice</th><th className="px-4 py-3 text-right">Dibayar</th><th className="px-4 py-3 text-right">Sisa</th><th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Aksi</th></tr>
              </thead>
              <tbody className="divide-y divide-vyapara-border">
                {pagedInvoices.map((invoice) => (
                  <tr key={invoice.id}>
                    <td className="px-4 py-3 font-mono font-bold">{invoice.invoiceNumber}</td>
                    <td className="px-4 py-3">{dateText(invoice.invoiceDate)}</td>
                    <td className="px-4 py-3">{invoice.dueDate ? dateText(invoice.dueDate) : '-'}</td>
                    <td className="px-4 py-3 text-right font-semibold">{money(invoice.invoiceAmount)}</td>
                    <td className="px-4 py-3 text-right text-emerald-700">{money(invoice.paidAmount)}</td>
                    <td className="px-4 py-3 text-right font-bold text-red-700">{money(invoice.remainingBalance)}</td>
                    <td className="px-4 py-3"><span className={`rounded-full border px-2 py-1 text-[10px] font-bold ${statusClass(invoice.status)}`}>{invoice.status === 'lunas' ? 'Lunas' : invoice.status === 'sebagian' ? 'Sebagian' : 'Belum Lunas'}</span></td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        <button type="button" onClick={() => void openInvoice(invoice.transactionId)} className="rounded border border-vyapara-border px-2 py-1 text-[10px] font-bold text-vyapara-navy hover:bg-vyapara-light-blue">Lihat</button>
                      </div>
                    </td>
                  </tr>
                ))}
                {filteredInvoices.length === 0 && <tr><td colSpan={8} className="px-4 py-10 text-center text-vyapara-secondary">Tidak ada riwayat invoice</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-end gap-2 border-t border-vyapara-border px-4 py-3">
            <span className="mr-auto text-[10px] text-vyapara-secondary">Halaman {invoicePage} dari {invoicePages}</span>
            <PageButton disabled={invoicePage <= 1} onClick={() => setInvoicePage((page) => page - 1)}>Sebelumnya</PageButton>
            <PageButton disabled={invoicePage >= invoicePages} onClick={() => setInvoicePage((page) => page + 1)}>Berikutnya</PageButton>
          </div>
        </section>

        <section className="overflow-hidden rounded-xl border border-vyapara-border bg-white">
          <div className="border-b border-vyapara-border px-5 py-3"><h2 className="text-sm font-extrabold text-vyapara-navy">Riwayat Pembayaran</h2></div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-vyapara-surface text-[10px] uppercase tracking-wider text-vyapara-secondary"><tr><th className="px-4 py-3">Tanggal</th><th className="px-4 py-3">Referensi</th><th className="px-4 py-3">Metode</th><th className="px-4 py-3 text-right">Nominal</th></tr></thead>
              <tbody className="divide-y divide-vyapara-border">
                {dashboard.payments.map((payment) => (
                  <tr key={payment.id}><td className="px-4 py-3">{dateText(payment.paymentDate)}</td><td className="px-4 py-3 font-mono">{payment.paymentReference}</td><td className="px-4 py-3">{payment.paymentMethod}</td><td className="px-4 py-3 text-right font-bold text-emerald-700">{money(payment.paymentAmount)}</td></tr>
                ))}
                {dashboard.payments.length === 0 && <tr><td colSpan={4} className="px-4 py-10 text-center text-vyapara-secondary">Belum ada riwayat pembayaran</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {selectedTransaction && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/30">
          <aside className="h-full w-full max-w-md overflow-y-auto bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between"><div><p className="text-[10px] uppercase tracking-wider text-vyapara-secondary">Detail Transaksi</p><h2 className="mt-1 font-mono text-lg font-extrabold text-vyapara-navy">{selectedTransaction.transactionNumber}</h2></div><button type="button" onClick={() => setSelectedTransactionId(null)} className="text-xl text-vyapara-secondary">×</button></div>
            <dl className="mt-5 space-y-3 text-sm">
              <div className="flex justify-between"><dt className="text-vyapara-secondary">Tanggal</dt><dd className="font-semibold">{dateText(selectedTransaction.transactionDate)}</dd></div>
              <div className="flex justify-between"><dt className="text-vyapara-secondary">POS Amount</dt><dd className="font-bold text-vyapara-navy">{money(selectedTransaction.posAmount)}</dd></div>
              <div className="flex justify-between"><dt className="text-vyapara-secondary">Invoice Amount</dt><dd className="font-semibold">{money(selectedTransaction.invoiceAmount)}</dd></div>
              <div className="flex justify-between"><dt className="text-vyapara-secondary">Reseller Commission</dt><dd className="font-semibold text-red-700">− {money(selectedTransaction.resellerCommission)}</dd></div>
              <div className="flex justify-between border-t border-vyapara-border pt-3"><dt className="font-bold text-vyapara-navy">Net Store Amount</dt><dd className="font-extrabold text-emerald-700">{money(selectedTransaction.netAmount)}</dd></div>
            </dl>
          </aside>
        </div>
      )}

      {selectedInvoiceId && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-6">
          <section className="flex h-[90vh] w-[900px] max-w-full flex-col overflow-hidden rounded-xl bg-white shadow-2xl">
            <header className="flex items-center justify-between border-b border-vyapara-border px-4 py-3">
              <h2 className="font-extrabold text-vyapara-navy">Pratinjau Invoice</h2>
              <div className="flex gap-2">
                <button type="button" onClick={() => void printInvoice(selectedInvoiceId)} className="rounded-lg border border-vyapara-border px-3 py-2 text-xs font-bold text-vyapara-navy">Cetak Invoice</button>
                <button type="button" onClick={() => void exportInvoicePdf(selectedInvoiceId)} className="rounded-lg bg-vyapara-navy px-3 py-2 text-xs font-bold text-white">Export PDF</button>
                <button type="button" onClick={() => setSelectedInvoiceId(null)} className="rounded-lg border border-vyapara-border px-3 py-2 text-xs font-bold text-vyapara-secondary">Tutup</button>
              </div>
            </header>
            <iframe id="customer-invoice-preview" title="Invoice preview" className="flex-1 border-0 bg-vyapara-surface" />
          </section>
        </div>
      )}
    </main>
  );
};

export default CustomerTransactionWindow;
