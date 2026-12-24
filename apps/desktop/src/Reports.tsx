import React, { useState, useEffect, useCallback } from 'react';
import useAuth from './authStore';
import PrintPreviewDialog from './PrintPreviewDialog';

const vyapara = (window as any).vyapara;

type SalesRow = { date: string; count: number; total: number; posAmount: number; invoiceAmount: number; resellerCommission: number; netAmount: number };
type BestSellingRow = { productId: string; productName: string; quantity: number; revenue: number };
type SlowMovingRow = { productId: string; productName: string; stock: number; lastSold: string | null };
type GrossProfitRow = { period: string; revenue: number; cogs: number; grossProfit: number; posAmount?: number; invoiceAmount?: number; resellerCommission?: number; netAmount?: number };
type ValuationRow = { productId: string; productName: string; quantity: number; unitCost: number; costValue: number; unitRetail: number; retailValue: number };
type PurchaseRow = { date: string; poNumber: string; supplierName: string; totalAmount: number };
type ExpenseRow = { date: string; category: string; amount: number };
type CashierRow = { userId: string; userName: string; count: number; total: number };
type TransactionRow = { id: string; transactionNumber: string; userName: string; totalAmount: number; posAmount?: number; invoiceAmount?: number; resellerCommission?: number; netAmount?: number; paymentMethod: string; createdAt: string };
type PrintDocument = 'receipt' | 'invoice' | 'deliveryOrder';
type PrintDraft = {
  document: PrintDocument;
  title: string;
  payload: Record<string, unknown>;
  recipient: string;
  date: string;
};
type ShiftRecapRow = { id: string; userName: string; openedAt: number; closedAt: number | null; status: string; openingBalance: number; closingBalance: number | null; cashSales: number; transactionCount: number; expectedCash: number; variance: number | null };
type ReceivablesRow = { id: string; code: string; name: string; balance: number; oldestSaleDate: number | null; daysOutstanding: number; bucket: '0-30' | '31-60' | '61-90' | '>90'; lastActivity: number | null };
type TransactionDetail = {
  id: string;
  transactionNumber: string;
  createdAt: string;
  cashier: string;
  customerName: string | null;
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  posAmount: number;
  invoiceAmount: number;
  resellerCommission: number;
  netAmount: number;
  paymentMethod: string;
  payments: { method: string; amount: number }[];
  change: number;
  notes: string | null;
  items: { productName: string; quantity: number; unitPrice: number; subtotal: number }[];
};
type ReceivableDetail = {
  id: string;
  code: string;
  name: string;
  phone: string | null;
  address: string | null;
  balance: number;
  oldestSaleDate: number | null;
  daysOutstanding: number;
  bucket: ReceivablesRow['bucket'];
  lastActivity: number | null;
  transactions: {
    id: string;
    transactionType: string;
    referenceType: string | null;
    referenceId: string | null;
    amount: number;
    balanceAfter: number;
    description: string | null;
    date: number;
  }[];
};

const paymentMethodLabel = (method: string) => {
  const labels: Record<string, string> = {
    cash: 'Tunai',
    transfer: 'Transfer',
    qris: 'QRIS',
    debit: 'Debit',
    credit: 'Kredit',
    split: 'Kombinasi',
  };
  return labels[method.toLowerCase()] ?? method;
};

const TAB_LABELS: Record<string, string> = {
  sales: 'Penjualan Harian',
  bestselling: 'Produk Terlaris',
  slowmoving: 'Produk Lambat Gerak',
  grossprofit: 'Laba Kotor',
  valuation: 'Nilai Inventaris',
  purchase: 'Pembelian',
  expense: 'Pengeluaran',
  cashier: 'Kinerja Kasir',
  transactions: 'Transaksi',
  shift: 'Rekap Shift',
  piutang: 'Piutang Pelanggan',
  printing: 'Produk Cetakan',
};

type PrintingReport = {
  totalSales: number;
  productionCost: number;
  profit: number;
  bannerSales: number;
  stickerSales: number;
  invoiceSales: number;
  unfinishedOrders: number;
  customerReceivables: number;
};

const Reports: React.FC = () => {
  const { isAuthenticated, user } = useAuth();
  const userPermissions = user?.permissions ?? [];
  const canRead = userPermissions.includes('reports:read');
  const canPrintTransactions = userPermissions.includes('transaction:write');

  const [tab, setTab] = useState<'sales' | 'bestselling' | 'slowmoving' | 'grossprofit' | 'valuation' | 'purchase' | 'expense' | 'cashier' | 'transactions' | 'shift' | 'piutang' | 'printing'>('sales');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [sales, setSales] = useState<SalesRow[]>([]);
  const [bestSelling, setBestSelling] = useState<BestSellingRow[]>([]);
  const [slowMoving, setSlowMoving] = useState<SlowMovingRow[]>([]);
  const [grossProfit, setGrossProfit] = useState<GrossProfitRow[]>([]);
  const [valuation, setValuation] = useState<ValuationRow[]>([]);
  const [purchases, setPurchases] = useState<PurchaseRow[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRow[]>([]);
  const [cashiers, setCashiers] = useState<CashierRow[]>([]);
  const [transactions, setTransactions] = useState<TransactionRow[]>([]);
  const [printingTransactionId, setPrintingTransactionId] = useState<string | null>(null);
  const [printDraft, setPrintDraft] = useState<PrintDraft | null>(null);
  const [draftPreviewHtml, setDraftPreviewHtml] = useState<string | null>(null);
  const [draftPreviewLoading, setDraftPreviewLoading] = useState(false);
  const [draftPrinting, setDraftPrinting] = useState(false);
  const [shiftRecap, setShiftRecap] = useState<ShiftRecapRow[]>([]);
  const [receivables, setReceivables] = useState<ReceivablesRow[]>([]);
  const [transactionDetail, setTransactionDetail] = useState<TransactionDetail | null>(null);
  const [receivableDetail, setReceivableDetail] = useState<ReceivableDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [printingReport, setPrintingReport] = useState<PrintingReport | null>(null);

  const defaultStart = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]!;
  const defaultEnd = new Date().toISOString().split('T')[0]!;

  useEffect(() => {
    setStartDate(defaultStart);
    setEndDate(defaultEnd);
  }, [defaultStart, defaultEnd]);

  const fetchReport = useCallback(async () => {
    if (!isAuthenticated || !canRead) return;
    setLoading(true);
    setError(null);
    const start = startDate ? new Date(`${startDate}T00:00:00.000Z`).getTime() : 0;
    const end = endDate ? new Date(`${endDate}T23:59:59.999Z`).getTime() : 0;

    try {
      switch (tab) {
        case 'sales': {
          const result = await vyapara.reportSales({ token: '', startDate: start, endDate: end });
          if (result.ok) setSales(result.data);
          else setError(result.error.message);
          break;
        }
        case 'bestselling': {
          const result = await vyapara.reportBestSelling({ token: '', startDate: start, endDate: end, limit: 50 });
          if (result.ok) setBestSelling(result.data);
          else setError(result.error.message);
          break;
        }
        case 'slowmoving': {
          const result = await vyapara.reportSlowMoving({ token: '', startDate: start, endDate: end });
          if (result.ok) setSlowMoving(result.data);
          else setError(result.error.message);
          break;
        }
        case 'grossprofit': {
          const result = await vyapara.reportGrossProfit({ token: '', startDate: start, endDate: end });
          if (result.ok) setGrossProfit(result.data);
          else setError(result.error.message);
          break;
        }
        case 'valuation': {
          const result = await vyapara.reportInventoryValuation({ token: '', startDate: start, endDate: end });
          if (result.ok) setValuation(result.data);
          else setError(result.error.message);
          break;
        }
        case 'purchase': {
          const result = await vyapara.reportPurchase({ token: '', startDate: start, endDate: end });
          if (result.ok) setPurchases(result.data);
          else setError(result.error.message);
          break;
        }
        case 'expense': {
          const result = await vyapara.reportExpense({ token: '', startDate: start, endDate: end });
          if (result.ok) setExpenses(result.data);
          else setError(result.error.message);
          break;
        }
        case 'cashier': {
          const result = await vyapara.reportCashierPerformance({ token: '', startDate: start, endDate: end });
          if (result.ok) setCashiers(result.data);
          else setError(result.error.message);
          break;
        }
        case 'transactions': {
          const result = await vyapara.reportTransaction({ token: '', startDate: start, endDate: end, limit: 200 });
          if (result.ok) setTransactions(result.data);
          else setError(result.error.message);
          break;
        }
        case 'shift': {
          const result = await vyapara.reportShiftRecap({ token: '', startDate: start, endDate: end });
          if (result.ok) setShiftRecap(result.data);
          else setError(result.error.message);
          break;
        }
        case 'piutang': {
          const result = await vyapara.reportReceivables({ token: '' });
          if (result.ok) setReceivables(result.data);
          else setError(result.error.message);
          break;
        }
        case 'printing': {
          const result = await vyapara.reportPrinting({ token: '', startDate: start, endDate: end });
          if (result.ok) setPrintingReport(result.data);
          else setError(result.error.message);
          break;
        }
      }
    } catch (err: any) {
      setError(err.message || 'Gagal memuat laporan');
    } finally {
      setLoading(false);
    }
  }, [tab, startDate, endDate, isAuthenticated, canRead]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  const openTransactionDetail = async (row: TransactionRow) => {
    setError(null);
    setDetailLoading(true);
    setTransactionDetail(null);
    try {
      const result = await vyapara.reportTransactionDetail({ token: '', id: row.id });
      if (result?.ok) setTransactionDetail(result.data);
      else setError(result?.error?.message || 'Gagal memuat detail transaksi');
    } catch (err: any) {
      setError(err?.message || 'Gagal memuat detail transaksi');
    } finally {
      setDetailLoading(false);
    }
  };

  const openReceivableDetail = async (row: ReceivablesRow) => {
    setError(null);
    setDetailLoading(true);
    setReceivableDetail(null);
    try {
      const result = await vyapara.reportReceivableDetail({ token: '', id: row.id });
      if (result?.ok) setReceivableDetail(result.data);
      else setError(result?.error?.message || 'Gagal memuat detail piutang');
    } catch (err: any) {
      setError(err?.message || 'Gagal memuat detail piutang');
    } finally {
      setDetailLoading(false);
    }
  };

  const closeDetail = () => {
    setTransactionDetail(null);
    setReceivableDetail(null);
    setDetailLoading(false);
    setError(null);
  };

  const money = (value: number) => Number(value || 0).toLocaleString('id-ID');
  const formatDate = (value: string | number | null | undefined) => {
    if (value === null || value === undefined || value === '') return '—';
    const stamp = typeof value === 'number' ? value : new Date(value).getTime();
    return Number.isFinite(stamp) ? new Date(stamp).toLocaleString('id-ID') : String(value);
  };

  const csvCell = (v: unknown) => {
    const str = String(v ?? '');
    return /[",\r\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  const toCsv = (rows: Record<string, unknown>[]) => {
    if (rows.length === 0) return '';
    const headers = Object.keys(rows[0] ?? {});
    const lines = [headers.map(csvCell).join(',')];
    for (const row of rows) lines.push(headers.map((h) => csvCell(row[h])).join(','));
    return lines.join('\r\n');
  };
  const tabData: Record<string, () => Record<string, unknown>[]> = {
    sales: () => sales.map((r) => ({ tanggal: r.date, jumlah_transaksi: r.count, total: r.total })),
    bestselling: () => bestSelling.map((r) => ({ produk: r.productName, terjual: r.quantity, pendapatan: r.revenue })),
    slowmoving: () => slowMoving.map((r) => ({ produk: r.productName, stok: r.stock, terakhir_terjual: r.lastSold ?? '' })),
    grossprofit: () => grossProfit.map((r) => ({ periode: r.period, pendapatan: r.revenue, hpp: r.cogs, laba_kotor: r.grossProfit })),
    valuation: () => valuation.map((r) => ({ produk: r.productName, qty: r.quantity, hpp: r.unitCost, nilai_hpp: r.costValue, harga_jual: r.unitRetail, nilai_jual: r.retailValue })),
    purchase: () => purchases.map((r) => ({ tanggal: r.date, no_po: r.poNumber, pemasok: r.supplierName, total: r.totalAmount })),
    expense: () => expenses.map((r) => ({ tanggal: r.date, kategori: r.category, jumlah: r.amount })),
    cashier: () => cashiers.map((r) => ({ kasir: r.userName, jumlah_transaksi: r.count, total: r.total })),
    transactions: () => transactions.map((r) => ({ no: r.transactionNumber, kasir: r.userName, total: r.totalAmount, metode: r.paymentMethod, tanggal: r.createdAt })),
    piutang: () => receivables.map((r) => ({ kode: r.code, nama: r.name, total_piutang: r.balance, hari_belum_bayar: r.daysOutstanding, bucket: r.bucket, terakhir_aktiv: r.lastActivity ? new Date(r.lastActivity).toLocaleString('id-ID') : '' })),
    printing: () => printingReport ? [
      { metrik: 'Total Penjualan Cetakan', nilai: printingReport.totalSales },
      { metrik: 'Total Biaya Produksi', nilai: printingReport.productionCost },
      { metrik: 'Total Keuntungan', nilai: printingReport.profit },
      { metrik: 'Penjualan Banner', nilai: printingReport.bannerSales },
      { metrik: 'Penjualan Stiker', nilai: printingReport.stickerSales },
      { metrik: 'Penjualan Faktur', nilai: printingReport.invoiceSales },
      { metrik: 'Pesanan Belum Selesai', nilai: printingReport.unfinishedOrders },
      { metrik: 'Piutang Pelanggan', nilai: printingReport.customerReceivables },
    ] : [],
    shift: () => shiftRecap.map((r) => ({ kasir: r.userName, dibuka: new Date(r.openedAt).toLocaleString('id-ID'), ditutup: r.closedAt ? new Date(r.closedAt).toLocaleString('id-ID') : '', status: r.status, saldo_awal: r.openingBalance, saldo_akhir: r.closingBalance ?? '', penjualan_tunai: r.cashSales, jumlah_transaksi: r.transactionCount, perkiraan_kas: r.expectedCash, selisih: r.variance ?? '' })),
  };

  const printTransactionDocument = async (row: TransactionRow, document: PrintDocument) => {
    if (!canPrintTransactions) return;
    setError(null);
    setPrintingTransactionId(row.id);
    try {
      const invoice = await vyapara.getTransactionInvoicePayload({ token: '', transactionId: row.id });
      if (!invoice?.ok || !invoice.data) {
        setError(invoice?.error?.message ?? 'Gagal memuat data transaksi');
        return;
      }
      const data = invoice.data;
      const commonPayload = {
        storeName: data.storeName,
        tagline: data.tagline,
        footer: data.footer,
        transactionNumber: data.transactionNumber,
        date: data.date,
        cashier: row.userName,
        customerName: data.customerName,
        items: (data.items ?? []).map((item: any) => ({
          name: item.productName ?? 'Item',
          qty: item.quantity ?? 1,
          unitPrice: item.unitPrice ?? 0,
          subtotal: item.subtotal ?? 0,
        })),
        subtotal: data.subtotal,
        discount: data.discount,
        total: data.total,
        invoiceAmount: data.invoiceAmount,
        resellerCommission: data.resellerCommission,
        netAmount: data.netAmount,
        payments: data.payments?.length ? data.payments : [{ method: row.paymentMethod, amount: data.total }],
        change: data.change ?? 0,
      };
      let payload: Record<string, unknown> = commonPayload;
      if (document === 'receipt') {
        payload = commonPayload;
      } else if (document === 'invoice') {
        payload = { ...commonPayload, dueDate: null };
      } else {
        const delivery = await vyapara.getDeliveryOrder({ token: '', transactionId: row.id });
        if (!delivery?.ok || !delivery.data) {
          setError(delivery?.error?.message ?? 'Gagal memuat delivery order');
          return;
        }
        const order = delivery.data;
        payload = {
          storeName: data.storeName,
          tagline: data.tagline,
          footer: data.footer,
          transactionNumber: order.transactionNumber,
          date: new Date(order.createdAt).toLocaleString('id-ID'),
          cashier: row.userName,
          customerName: order.customerName,
          customerPhone: order.customerPhone,
          customerAddress: order.customerAddress,
          customerCity: order.customerCity,
          items: order.items,
          subtotal: order.subtotal,
          paymentMethod: order.paymentMethod ?? row.paymentMethod,
          payments: order.payments?.length ? order.payments : commonPayload.payments,
          notes: order.notes,
        };
      }
      const title = document === 'receipt' ? 'Struk' : document === 'invoice' ? 'Invoice' : 'Delivery Order';
      setPrintDraft({
        document,
        title,
        payload,
        recipient: String(payload.customerName ?? ''),
        date: String(payload.date ?? ''),
      });
      setDraftPreviewHtml(null);
    } catch (err: any) {
      setError(err?.message || 'Gagal memuat dokumen transaksi');
    } finally {
      setPrintingTransactionId(null);
    }
  };

  const generateDraftPreview = async () => {
    if (!printDraft) return;
    setDraftPreviewLoading(true);
    setError(null);
    try {
      const payload = {
        ...printDraft.payload,
        customerName: printDraft.recipient.trim() || null,
        date: printDraft.date.trim(),
      };
      if (!payload.date) {
        setError('Tanggal dokumen wajib diisi');
        return;
      }
      const result = await vyapara.printPreview({
        token: '',
        document: printDraft.document,
        payload,
      });
      if (!result?.ok || typeof result.data?.html !== 'string') {
        setError(result?.error?.message ?? 'Gagal membuat pratinjau cetak');
        return;
      }
      setDraftPreviewHtml(result.data.html);
    } catch (err: any) {
      setError(err?.message || 'Gagal membuat pratinjau cetak');
    } finally {
      setDraftPreviewLoading(false);
    }
  };

  const printDraftDocument = async () => {
    if (!printDraft) return;
    setDraftPrinting(true);
    setError(null);
    try {
      const payload = {
        ...printDraft.payload,
        customerName: printDraft.recipient.trim() || null,
        date: printDraft.date.trim(),
      };
      if (!payload.date) {
        setError('Tanggal dokumen wajib diisi');
        return;
      }
      const request = { token: '', payload };
      const result = printDraft.document === 'receipt'
        ? await vyapara.printReceipt(request)
        : printDraft.document === 'invoice'
          ? await vyapara.printInvoice(request)
          : await vyapara.printDeliveryOrder(request);
      if (!result?.ok) {
        setError(result?.error?.message ?? 'Gagal mencetak dokumen');
        return;
      }
      setDraftPreviewHtml(null);
      setPrintDraft(null);
    } catch (err: any) {
      setError(err?.message || 'Gagal mencetak dokumen');
    } finally {
      setDraftPrinting(false);
    }
  };

  const exportCsv = async () => {
    const rows = tabData[tab]?.() ?? [];
    if (rows.length === 0) {
      setError('Tidak ada data untuk diekspor');
      return;
    }
    const content = toCsv(rows);
    setError(null);
    try {
      const res = await vyapara.saveCsv({ token: '', filename: `laporan-${tab}.csv`, content });
      if (!res?.ok) setError(res?.error?.message ?? 'Gagal menyimpan CSV');
    } catch (err: any) {
      setError(err?.message || 'Gagal menyimpan CSV');
    }
  };

  const exportPdf = async () => {
    const rows = tabData[tab]?.() ?? [];
    if (rows.length === 0) {
      setError('Tidak ada data untuk diekspor');
      return;
    }
    const headers = rows.length > 0 ? Object.keys(rows[0] ?? {}) : [];
    const dataRows = rows.map(r => headers.map(h => r[h]));
    const tabLabels: Record<string, string> = {
      sales: 'Penjualan Harian',
      bestselling: 'Produk Terlaris',
      slowmoving: 'Produk Lambat Gerak',
      grossprofit: 'Laba Kotor',
      valuation: 'Nilai Inventaris',
      purchase: 'Pembelian',
      expense: 'Pengeluaran',
      cashier: 'Kinerja Kasir',
      transactions: 'Transaksi',
      shift: 'Rekap Shift',
      piutang: 'Piutang Pelanggan',
    };
    const totals: { label: string; value: string | number }[] = [];
    if (tab === 'sales') {
      totals.push({ label: 'Total Omzet', value: sales.reduce((s, r) => s + r.total, 0).toLocaleString('id-ID') });
      totals.push({ label: 'Total Transaksi', value: sales.reduce((s, r) => s + r.count, 0) });
    } else if (tab === 'bestselling') {
      totals.push({ label: 'Total Terjual', value: bestSelling.reduce((s, r) => s + r.quantity, 0) });
      totals.push({ label: 'Total Pendapatan', value: bestSelling.reduce((s, r) => s + r.revenue, 0).toLocaleString('id-ID') });
    } else if (tab === 'grossprofit') {
      totals.push({ label: 'Total Pendapatan', value: grossProfit.reduce((s, r) => s + r.revenue, 0).toLocaleString('id-ID') });
      totals.push({ label: 'Total HPP', value: grossProfit.reduce((s, r) => s + r.cogs, 0).toLocaleString('id-ID') });
      totals.push({ label: 'Total Laba Kotor', value: grossProfit.reduce((s, r) => s + r.grossProfit, 0).toLocaleString('id-ID') });
    } else if (tab === 'valuation') {
      totals.push({ label: 'Total Nilai HPP', value: valuation.reduce((s, r) => s + r.costValue, 0).toLocaleString('id-ID') });
      totals.push({ label: 'Total Nilai Jual', value: valuation.reduce((s, r) => s + r.retailValue, 0).toLocaleString('id-ID') });
    } else if (tab === 'purchase') {
      totals.push({ label: 'Total Pembelian', value: purchases.reduce((s, r) => s + r.totalAmount, 0).toLocaleString('id-ID') });
    } else if (tab === 'expense') {
      totals.push({ label: 'Total Pengeluaran', value: expenses.reduce((s, r) => s + r.amount, 0).toLocaleString('id-ID') });
    } else if (tab === 'cashier') {
      totals.push({ label: 'Total Transaksi', value: cashiers.reduce((s, r) => s + r.count, 0) });
      totals.push({ label: 'Total Pendapatan', value: cashiers.reduce((s, r) => s + r.total, 0).toLocaleString('id-ID') });
    } else if (tab === 'piutang') {
      totals.push({ label: 'Total Piutang', value: receivables.reduce((s, r) => s + r.balance, 0).toLocaleString('id-ID') });
      totals.push({ label: 'Jumlah Pelanggan', value: receivables.length });
    } else if (tab === 'shift') {
      totals.push({ label: 'Total Transaksi', value: shiftRecap.reduce((s, r) => s + r.transactionCount, 0) });
      totals.push({ label: 'Total Penjualan Tunai', value: shiftRecap.reduce((s, r) => s + r.cashSales, 0).toLocaleString('id-ID') });
    }

    setError(null);
    try {
      const res = await vyapara.savePdf({
        token: '',
        filename: `laporan-${tab}.pdf`,
        title: `Laporan ${tabLabels[tab]}`,
        subtitle: `Periode: ${startDate} - ${endDate}`,
        headers,
        rows: dataRows,
        totals,
      });
      if (!res?.ok) setError(res?.error?.message ?? 'Gagal menyimpan PDF');
    } catch (err: any) {
      setError(err?.message || 'Gagal menyimpan PDF');
    }
  };

  return (
    <div className="min-h-screen bg-vyapara-surface text-vyapara-text font-inter">
      <header className="mb-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-vyapara-navy mb-2">Laporan & Analitik</h1>
          <p className="text-vyapara-secondary">Laporan penjualan, keuntungan, inventaris, pembelian, dan pengeluaran</p>
        </div>
        <div className="flex flex-col md:flex-row gap-3 md:gap-4 items-end">
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-vyapara-secondary uppercase tracking-wider">Dari tanggal</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="px-4 py-2 border border-vyapara-border rounded-lg focus:ring-2 focus:ring-vyapara-blue outline-none text-sm"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-vyapara-secondary uppercase tracking-wider">Sampai tanggal</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="px-4 py-2 border border-vyapara-border rounded-lg focus:ring-2 focus:ring-vyapara-blue outline-none text-sm"
            />
          </div>
        </div>
      </header>

      {error && (
        <div className="mb-4 p-4 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
        {tab === 'sales' && (
          <>
            <div className="bg-white rounded-xl p-6 shadow-sm border border-vyapara-border">
              <h3 className="text-sm font-medium text-vyapara-secondary mb-3">Total Omzet</h3>
              <div className="text-2xl font-bold text-vyapara-navy">
                {sales.reduce((s, r) => s + r.total, 0).toLocaleString('id-ID')}
              </div>
              <p className="text-vyapara-secondary text-sm mt-1">
                {sales.reduce((s, r) => s + r.count, 0)} transaksi
              </p>
            </div>
            <div className="bg-white rounded-xl p-6 shadow-sm border border-vyapara-border">
              <h3 className="text-sm font-medium text-vyapara-secondary mb-3">Rata-Rata Harian</h3>
              <div className="text-2xl font-bold text-vyapara-blue">
                {sales.length > 0 ? (sales.reduce((s, r) => s + r.total, 0) / sales.length).toLocaleString('id-ID') : '0'}
              </div>
              <p className="text-vyapara-secondary text-sm mt-1">{sales.length} hari aktif</p>
            </div>
            <div className="bg-white rounded-xl p-6 shadow-sm border border-vyapara-border">
              <h3 className="text-sm font-medium text-vyapara-secondary mb-3">Invoice / Komisi / Bersih</h3>
              <div className="space-y-1 text-sm">
                <div className="flex justify-between"><span>Penjualan invoice</span><b>{sales.reduce((s, r) => s + (r.invoiceAmount ?? 0), 0).toLocaleString('id-ID')}</b></div>
                <div className="flex justify-between text-red-700"><span>Beban komisi</span><b>- {sales.reduce((s, r) => s + (r.resellerCommission ?? 0), 0).toLocaleString('id-ID')}</b></div>
                <div className="flex justify-between text-emerald-700"><span>Penerimaan bersih</span><b>{sales.reduce((s, r) => s + (r.netAmount ?? r.total ?? 0), 0).toLocaleString('id-ID')}</b></div>
              </div>
            </div>
          </>
        )}
        {tab === 'bestselling' && (
          <>
            <div className="bg-white rounded-xl p-6 shadow-sm border border-vyapara-border">
              <h3 className="text-sm font-medium text-vyapara-secondary mb-3">Total Terjual</h3>
              <div className="text-2xl font-bold text-vyapara-navy">
                {bestSelling.reduce((s, r) => s + r.quantity, 0)}
              </div>
              <p className="text-vyapara-secondary text-sm mt-1">{bestSelling.length} produk</p>
            </div>
            <div className="bg-white rounded-xl p-6 shadow-sm border border-vyapara-border">
              <h3 className="text-sm font-medium text-vyapara-secondary mb-3">Total Pendapatan</h3>
              <div className="text-2xl font-bold text-vyapara-blue">
                {bestSelling.reduce((s, r) => s + r.revenue, 0).toLocaleString('id-ID')}
              </div>
            </div>
          </>
        )}
        {tab === 'grossprofit' && (
          <>
            <div className="bg-white rounded-xl p-6 shadow-sm border border-vyapara-border">
              <h3 className="text-sm font-medium text-vyapara-secondary mb-3">Total Pendapatan</h3>
              <div className="text-2xl font-bold text-vyapara-navy">
                {grossProfit.reduce((s, r) => s + r.revenue, 0).toLocaleString('id-ID')}
              </div>
            </div>
            <div className="bg-white rounded-xl p-6 shadow-sm border border-vyapara-border">
              <h3 className="text-sm font-medium text-vyapara-secondary mb-3">Total HPP</h3>
              <div className="text-2xl font-bold text-vyapara-blue">
                {grossProfit.reduce((s, r) => s + r.cogs, 0).toLocaleString('id-ID')}
              </div>
            </div>
            <div className="bg-white rounded-xl p-6 shadow-sm border border-vyapara-border">
              <h3 className="text-sm font-medium text-vyapara-secondary mb-3">Total Laba Kotor</h3>
              <div className="text-2xl font-bold text-vyapara-navy">
                {grossProfit.reduce((s, r) => s + r.grossProfit, 0).toLocaleString('id-ID')}
              </div>
            </div>
          </>
        )}
        {tab === 'valuation' && (
          <>
            <div className="bg-white rounded-xl p-6 shadow-sm border border-vyapara-border">
              <h3 className="text-sm font-medium text-vyapara-secondary mb-3">Total Nilai HPP</h3>
              <div className="text-2xl font-bold text-vyapara-navy">
                {valuation.reduce((s, r) => s + r.costValue, 0).toLocaleString('id-ID')}
              </div>
            </div>
            <div className="bg-white rounded-xl p-6 shadow-sm border border-vyapara-border">
              <h3 className="text-sm font-medium text-vyapara-secondary mb-3">Total Nilai Jual</h3>
              <div className="text-2xl font-bold text-vyapara-blue">
                {valuation.reduce((s, r) => s + r.retailValue, 0).toLocaleString('id-ID')}
              </div>
            </div>
          </>
        )}
        {tab === 'purchase' && (
          <div className="bg-white rounded-xl p-6 shadow-sm border border-vyapara-border">
            <h3 className="text-sm font-medium text-vyapara-secondary mb-3">Total Pembelian</h3>
            <div className="text-2xl font-bold text-vyapara-navy">
              {purchases.reduce((s, r) => s + r.totalAmount, 0).toLocaleString('id-ID')}
            </div>
            <p className="text-vyapara-secondary text-sm mt-1">{purchases.length} PO</p>
          </div>
        )}
        {tab === 'expense' && (
          <div className="bg-white rounded-xl p-6 shadow-sm border border-vyapara-border">
            <h3 className="text-sm font-medium text-vyapara-secondary mb-3">Total Pengeluaran</h3>
            <div className="text-2xl font-bold text-vyapara-navy">
              {expenses.reduce((s, r) => s + r.amount, 0).toLocaleString('id-ID')}
            </div>
            <p className="text-vyapara-secondary text-sm mt-1">{expenses.length} item</p>
          </div>
        )}
        {tab === 'cashier' && (
          <>
            <div className="bg-white rounded-xl p-6 shadow-sm border border-vyapara-border">
              <h3 className="text-sm font-medium text-vyapara-secondary mb-3">Total Transaksi</h3>
              <div className="text-2xl font-bold text-vyapara-navy">
                {cashiers.reduce((s, r) => s + r.count, 0)}
              </div>
            </div>
            <div className="bg-white rounded-xl p-6 shadow-sm border border-vyapara-border">
              <h3 className="text-sm font-medium text-vyapara-secondary mb-3">Total Pendapatan</h3>
              <div className="text-2xl font-bold text-vyapara-blue">
                {cashiers.reduce((s, r) => s + r.total, 0).toLocaleString('id-ID')}
              </div>
            </div>
          </>
        )}
        {tab === 'transactions' && (
          <>
            <div className="bg-white rounded-xl p-6 shadow-sm border border-vyapara-border">
              <h3 className="text-sm font-medium text-vyapara-secondary mb-3">Total Transaksi</h3>
              <div className="text-2xl font-bold text-vyapara-navy">
                {transactions.length}
              </div>
            </div>
            <div className="bg-white rounded-xl p-6 shadow-sm border border-vyapara-border">
              <h3 className="text-sm font-medium text-vyapara-secondary mb-3">Total Nilai</h3>
              <div className="text-2xl font-bold text-vyapara-blue">
                {transactions.reduce((s, r) => s + r.totalAmount, 0).toLocaleString('id-ID')}
              </div>
            </div>
          </>
        )}
        {tab === 'shift' && (
          <>
            <div className="bg-white rounded-xl p-6 shadow-sm border border-vyapara-border">
              <h3 className="text-sm font-medium text-vyapara-secondary mb-3">Total Shift</h3>
              <div className="text-2xl font-bold text-vyapara-navy">
                {shiftRecap.length}
              </div>
            </div>
            <div className="bg-white rounded-xl p-6 shadow-sm border border-vyapara-border">
              <h3 className="text-sm font-medium text-vyapara-secondary mb-3">Penjualan Tunai</h3>
              <div className="text-2xl font-bold text-vyapara-blue">
                {shiftRecap.reduce((s, r) => s + r.cashSales, 0).toLocaleString('id-ID')}
              </div>
            </div>
          </>
        )}
        {tab === 'piutang' && (
          <>
            <div className="bg-white rounded-xl p-6 shadow-sm border border-vyapara-border">
              <h3 className="text-sm font-medium text-vyapara-secondary mb-3">Total Piutang</h3>
              <div className="text-2xl font-bold text-vyapara-navy">
                {receivables.reduce((s, r) => s + r.balance, 0).toLocaleString('id-ID')}
              </div>
            </div>
            <div className="bg-white rounded-xl p-6 shadow-sm border border-vyapara-border">
              <h3 className="text-sm font-medium text-vyapara-secondary mb-3">Jumlah Pelanggan</h3>
              <div className="text-2xl font-bold text-vyapara-blue">
                {receivables.length}
              </div>
            </div>
          </>
        )}
        {tab === 'printing' && printingReport && (
          <>
            <div className="bg-white rounded-xl border border-vyapara-border p-5 shadow-sm">
              <h3 className="mb-2 text-sm font-medium text-vyapara-secondary">Total Penjualan Cetakan</h3>
              <p className="text-2xl font-bold text-vyapara-navy">{money(printingReport.totalSales)}</p>
            </div>
            <div className="bg-white rounded-xl border border-vyapara-border p-5 shadow-sm">
              <h3 className="mb-2 text-sm font-medium text-vyapara-secondary">Total Biaya Produksi</h3>
              <p className="text-2xl font-bold text-vyapara-navy">{money(printingReport.productionCost)}</p>
            </div>
            <div className="bg-white rounded-xl border border-vyapara-border p-5 shadow-sm">
              <h3 className="mb-2 text-sm font-medium text-vyapara-secondary">Total Keuntungan</h3>
              <p className="text-2xl font-bold text-emerald-700">{money(printingReport.profit)}</p>
            </div>
            <div className="bg-white rounded-xl border border-vyapara-border p-5 shadow-sm">
              <h3 className="mb-2 text-sm font-medium text-vyapara-secondary">Pesanan Belum Selesai</h3>
              <p className="text-2xl font-bold text-vyapara-navy">{printingReport.unfinishedOrders}</p>
            </div>
            <div className="bg-white rounded-xl border border-vyapara-border p-5 shadow-sm">
              <h3 className="mb-2 text-sm font-medium text-vyapara-secondary">Piutang Pelanggan Cetakan</h3>
              <p className="text-2xl font-bold text-amber-800">{money(printingReport.customerReceivables)}</p>
            </div>
            <div className="col-span-full grid gap-3 md:grid-cols-3">
              {[
                ['Penjualan Banner', printingReport.bannerSales],
                ['Penjualan Stiker', printingReport.stickerSales],
                ['Penjualan Faktur', printingReport.invoiceSales],
              ].map(([label, amount]) => (
                <div key={label} className="rounded-xl border border-vyapara-border bg-white p-4">
                  <p className="text-xs text-vyapara-secondary">{label}</p>
                  <p className="mt-1 text-lg font-bold text-vyapara-navy">{money(Number(amount))}</p>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-vyapara-border overflow-hidden">
        <div className="p-4 border-b border-vyapara-border flex flex-wrap gap-2 md:flex-nowrap md:justify-between">
          <div className="flex-1 flex flex-wrap gap-2">
            {['sales', 'bestselling', 'slowmoving', 'grossprofit', 'valuation', 'purchase', 'expense', 'cashier', 'transactions', 'shift', 'piutang', 'printing'].map((key) => (
              <button
                key={key}
                onClick={() => setTab(key as typeof tab)}
                className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                  tab === key
                    ? 'bg-vyapara-blue text-white'
                    : 'text-vyapara-text hover:bg-vyapara-surface'
                }`}
              >
                {TAB_LABELS[key]}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <button onClick={exportPdf} className="px-4 py-2 rounded-md text-sm font-semibold bg-vyapara-navy text-white hover:bg-vyapara-blue transition-colors">
              Export PDF
            </button>
            <button onClick={exportCsv} className="px-4 py-2 rounded-md text-sm font-semibold border border-vyapara-border text-vyapara-navy hover:bg-vyapara-surface">
              Export CSV
            </button>
          </div>
        </div>
        <div className="p-6">
          {loading ? (
            <div className="p-12 text-center">
              <div className="inline-flex items-center gap-2 rounded-full border-2 border-vyapara-border border-t-vyapara-blue p-2 animate-spin">
                <span className="text-vyapara-secondary text-sm">Memuat laporan...</span>
              </div>
              <p className="mt-2 text-xs text-vyapara-secondary">Harap tunggu, data sedang diambil</p>
            </div>
          ) : tab === 'printing' ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {printingReport && [
                ['Total Penjualan Cetakan', money(printingReport.totalSales)],
                ['Total Biaya Produksi', money(printingReport.productionCost)],
                ['Total Keuntungan', money(printingReport.profit)],
                ['Penjualan Banner', money(printingReport.bannerSales)],
                ['Penjualan Stiker', money(printingReport.stickerSales)],
                ['Penjualan Faktur', money(printingReport.invoiceSales)],
                ['Pesanan Belum Selesai', String(printingReport.unfinishedOrders)],
                ['Piutang Pelanggan', money(printingReport.customerReceivables)],
              ].map(([label, value]) => (
                <div key={label} className="rounded-xl border border-vyapara-border bg-vyapara-surface p-4">
                  <p className="text-xs font-medium text-vyapara-secondary">{label}</p>
                  <p className="mt-1 text-lg font-bold text-vyapara-navy">{value}</p>
                </div>
              ))}
            </div>
          ) : tab === 'sales' ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-vyapara-surface border-b border-vyapara-border">
                  <tr>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary">Tanggal</th>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary text-right">Jumlah Transaksi</th>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary text-right">Nilai POS</th>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary text-right">Invoice</th>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary text-right">Komisi</th>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary text-right">Bersih</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-vyapara-border">
                  {sales.map((row) => (
                    <tr key={row.date}>
                      <td className="px-6 py-4 text-sm">{row.date}</td>
                      <td className="px-6 py-4 text-sm text-right">{row.count}</td>
                      <td className="px-6 py-4 text-sm text-right font-medium">{row.total.toLocaleString('id-ID')}</td>
                      <td className="px-6 py-4 text-sm text-right">{(row.invoiceAmount ?? row.total).toLocaleString('id-ID')}</td>
                      <td className="px-6 py-4 text-sm text-right text-red-700">{(row.resellerCommission ?? 0).toLocaleString('id-ID')}</td>
                      <td className="px-6 py-4 text-sm text-right font-medium text-emerald-700">{(row.netAmount ?? row.total).toLocaleString('id-ID')}</td>
                    </tr>
                  ))}
                  {sales.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-6 py-8 text-center text-vyapara-secondary">
                        Tidak ada data penjualan
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          ) : tab === 'bestselling' ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-vyapara-surface border-b border-vyapara-border">
                  <tr>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary">Produk</th>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary text-right">Terjual</th>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary text-right">Pendapatan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-vyapara-border">
                  {bestSelling.map((row) => (
                    <tr key={row.productId}>
                      <td className="px-6 py-4 text-sm">{row.productName}</td>
                      <td className="px-6 py-4 text-sm text-right">{row.quantity}</td>
                      <td className="px-6 py-4 text-sm text-right font-medium">{row.revenue.toLocaleString('id-ID')}</td>
                    </tr>
                  ))}
                  {bestSelling.length === 0 && (
                    <tr>
                      <td colSpan={3} className="px-6 py-8 text-center text-vyapara-secondary">
                        Tidak ada data produk terlaris
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          ) : tab === 'slowmoving' ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-vyapara-surface border-b border-vyapara-border">
                  <tr>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary">Produk</th>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary text-right">Stok</th>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary">Terjual Terakhir</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-vyapara-border">
                  {slowMoving.map((row) => (
                    <tr key={row.productId}>
                      <td className="px-6 py-4 text-sm">{row.productName}</td>
                      <td className="px-6 py-4 text-sm text-right">{row.stock}</td>
                      <td className="px-6 py-4 text-sm">{row.lastSold ? new Date(row.lastSold).toLocaleDateString('id-ID') : 'Belum pernah'}</td>
                    </tr>
                  ))}
                  {slowMoving.length === 0 && (
                    <tr>
                      <td colSpan={3} className="px-6 py-8 text-center text-vyapara-secondary">
                        Tidak ada produk lambat gerak
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          ) : tab === 'grossprofit' ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-vyapara-surface border-b border-vyapara-border">
                  <tr>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary">Periode</th>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary text-right">POS</th>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary text-right">Invoice</th>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary text-right">Komisi</th>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary text-right">Bersih</th>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary text-right">HPP</th>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary text-right">Laba Kotor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-vyapara-border">
                  {grossProfit.map((row) => (
                    <tr key={row.period}>
                      <td className="px-6 py-4 text-sm">{row.period}</td>
                      <td className="px-6 py-4 text-sm text-right">{(row.posAmount ?? row.revenue).toLocaleString('id-ID')}</td>
                      <td className="px-6 py-4 text-sm text-right">{(row.invoiceAmount ?? row.revenue).toLocaleString('id-ID')}</td>
                      <td className="px-6 py-4 text-sm text-right text-red-700">{(row.resellerCommission ?? 0).toLocaleString('id-ID')}</td>
                      <td className="px-6 py-4 text-sm text-right font-medium text-emerald-700">{(row.netAmount ?? row.revenue).toLocaleString('id-ID')}</td>
                      <td className="px-6 py-4 text-sm text-right">{row.cogs.toLocaleString('id-ID')}</td>
                      <td className="px-6 py-4 text-sm text-right font-medium">{row.grossProfit.toLocaleString('id-ID')}</td>
                    </tr>
                  ))}
                  {grossProfit.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-6 py-8 text-center text-vyapara-secondary">
                        Tidak ada data laba kotor
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          ) : tab === 'valuation' ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-vyapara-surface border-b border-vyapara-border">
                  <tr>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary">Produk</th>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary text-right">Qty</th>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary text-right">Harga Pokok</th>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary text-right">Nilai Pokok</th>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary text-right">Harga Jual</th>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary text-right">Nilai Jual</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-vyapara-border">
                  {valuation.map((row) => (
                    <tr key={row.productId}>
                      <td className="px-6 py-4 text-sm">{row.productName}</td>
                      <td className="px-6 py-4 text-sm text-right">{row.quantity}</td>
                      <td className="px-6 py-4 text-sm text-right">{row.unitCost.toLocaleString('id-ID')}</td>
                      <td className="px-6 py-4 text-sm text-right">{row.costValue.toLocaleString('id-ID')}</td>
                      <td className="px-6 py-4 text-sm text-right">{row.unitRetail.toLocaleString('id-ID')}</td>
                      <td className="px-6 py-4 text-sm text-right">{row.retailValue.toLocaleString('id-ID')}</td>
                    </tr>
                  ))}
                  {valuation.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-6 py-8 text-center text-vyapara-secondary">
                        Tidak ada data inventaris
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          ) : tab === 'purchase' ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-vyapara-surface border-b border-vyapara-border">
                  <tr>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary">Tanggal</th>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary">Nomor PO</th>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary">Pemasok</th>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-vyapara-border">
                  {purchases.map((row) => (
                    <tr key={row.poNumber}>
                      <td className="px-6 py-4 text-sm">{row.date}</td>
                      <td className="px-6 py-4 text-sm font-mono">{row.poNumber}</td>
                      <td className="px-6 py-4 text-sm">{row.supplierName}</td>
                      <td className="px-6 py-4 text-sm text-right font-medium">{row.totalAmount.toLocaleString('id-ID')}</td>
                    </tr>
                  ))}
                  {purchases.length === 0 && (
                    <tr>
                      <td colSpan={4} className="px-6 py-8 text-center text-vyapara-secondary">
                        Tidak ada data pembelian
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          ) : tab === 'expense' ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-vyapara-surface border-b border-vyapara-border">
                  <tr>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary">Tanggal</th>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary">Kategori</th>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary text-right">Jumlah</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-vyapara-border">
                  {expenses.map((row) => (
                    <tr key={`${row.date}-${row.category}`}>
                      <td className="px-6 py-4 text-sm">{row.date}</td>
                      <td className="px-6 py-4 text-sm">{row.category}</td>
                      <td className="px-6 py-4 text-sm text-right font-medium">{row.amount.toLocaleString('id-ID')}</td>
                    </tr>
                  ))}
                  {expenses.length === 0 && (
                    <tr>
                      <td colSpan={3} className="px-6 py-8 text-center text-vyapara-secondary">
                        Tidak ada data pengeluaran
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          ) : tab === 'cashier' ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-vyapara-surface border-b border-vyapara-border">
                  <tr>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary">Kasir</th>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary text-right">Transaksi</th>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-vyapara-border">
                  {cashiers.map((row) => (
                    <tr key={row.userId}>
                      <td className="px-6 py-4 text-sm">{row.userName}</td>
                      <td className="px-6 py-4 text-sm text-right">{row.count}</td>
                      <td className="px-6 py-4 text-sm text-right font-medium">{row.total.toLocaleString('id-ID')}</td>
                    </tr>
                  ))}
                  {cashiers.length === 0 && (
                    <tr>
                      <td colSpan={3} className="px-6 py-8 text-center text-vyapara-secondary">
                        Tidak ada data kinerja kasir
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          ) : tab === 'transactions' ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-vyapara-surface border-b border-vyapara-border">
                  <tr>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary">Nomor Transaksi</th>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary">Kasir</th>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary text-right">POS</th>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary text-right">Invoice</th>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary text-right">Komisi</th>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary text-right">Bersih</th>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary">Metode</th>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary">Tanggal</th>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-vyapara-border">
                  {transactions.map((row) => (
                    <tr key={row.id}>
                      <td className="px-6 py-4 text-sm font-mono">{row.transactionNumber}</td>
                      <td className="px-6 py-4 text-sm">{row.userName}</td>
                      <td className="px-6 py-4 text-sm text-right font-medium">{(row.posAmount ?? row.totalAmount).toLocaleString('id-ID')}</td>
                      <td className="px-6 py-4 text-sm text-right">{(row.invoiceAmount ?? row.totalAmount).toLocaleString('id-ID')}</td>
                      <td className="px-6 py-4 text-sm text-right text-red-700">{(row.resellerCommission ?? 0).toLocaleString('id-ID')}</td>
                      <td className="px-6 py-4 text-sm text-right font-medium text-emerald-700">{(row.netAmount ?? row.totalAmount).toLocaleString('id-ID')}</td>
                      <td className="px-6 py-4 text-sm">{paymentMethodLabel(row.paymentMethod)}</td>
                      <td className="px-6 py-4 text-sm">{new Date(row.createdAt).toLocaleString('id-ID')}</td>
                      <td className="px-6 py-4 text-sm text-right">
                        <div className="flex flex-wrap justify-end gap-1.5">
                          <button
                            onClick={() => void openTransactionDetail(row)}
                            disabled={detailLoading}
                            className="text-xs font-semibold bg-vyapara-navy border border-vyapara-navy text-white hover:bg-vyapara-blue px-2.5 py-1.5 rounded-md disabled:opacity-50"
                            title="Lihat detail transaksi"
                          >
                            Detail
                          </button>
                          {canPrintTransactions ? (
                            ([
                              ['receipt', 'Struk'],
                              ['invoice', 'Invoice'],
                              ['deliveryOrder', 'DO'],
                            ] as const).map(([document, label]) => (
                              <button
                                key={document}
                                onClick={() => void printTransactionDocument(row, document)}
                                disabled={printingTransactionId !== null || detailLoading}
                                className="text-xs font-semibold bg-white border border-vyapara-border text-vyapara-navy hover:bg-vyapara-light-blue px-2.5 py-1.5 rounded-md disabled:opacity-50"
                                title={`Pratinjau ${label} sebelum dicetak`}
                              >
                                {printingTransactionId === row.id ? 'Memuat…' : label}
                              </button>
                            ))
                          ) : (
                            <span className="text-xs text-vyapara-secondary">Perlu izin cetak</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {transactions.length === 0 && (
                    <tr>
                      <td colSpan={9} className="px-6 py-8 text-center text-vyapara-secondary">
                        Tidak ada data transaksi
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          ) : tab === 'shift' ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-vyapara-surface border-b border-vyapara-border">
                  <tr>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary">Kasir</th>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary">Dibuka</th>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary">Ditutup</th>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary">Status</th>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary text-right">Saldo Awal</th>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary text-right">Jual Tunai</th>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary text-right">Tx</th>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary text-right">Perkiraan Kas</th>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary text-right">Saldo Akhir</th>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary text-right">Selisih</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-vyapara-border">
                  {shiftRecap.map((row) => (
                    <tr key={row.id} className="hover:bg-vyapara-surface/50">
                      <td className="px-6 py-4 text-sm font-medium">{row.userName}</td>
                      <td className="px-6 py-4 text-sm text-vyapara-secondary">{new Date(row.openedAt).toLocaleString('id-ID')}</td>
                      <td className="px-6 py-4 text-sm text-vyapara-secondary">{row.closedAt ? new Date(row.closedAt).toLocaleString('id-ID') : '—'}</td>
                      <td className="px-6 py-4 text-sm"><span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-bold ${row.status === 'open' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'}`}>{row.status}</span></td>
                      <td className="px-6 py-4 text-sm text-right">{row.openingBalance.toLocaleString('id-ID')}</td>
                      <td className="px-6 py-4 text-sm text-right">{row.cashSales.toLocaleString('id-ID')}</td>
                      <td className="px-6 py-4 text-sm text-right">{row.transactionCount}</td>
                      <td className="px-6 py-4 text-sm text-right font-semibold">{row.expectedCash.toLocaleString('id-ID')}</td>
                      <td className="px-6 py-4 text-sm text-right">{row.closingBalance === null ? '—' : row.closingBalance.toLocaleString('id-ID')}</td>
                      <td className={`px-6 py-4 text-sm text-right font-bold ${row.variance === null ? '' : row.variance < 0 ? 'text-red-600' : 'text-emerald-700'}`}>{row.variance === null ? '—' : (row.variance >= 0 ? '+' : '') + row.variance.toLocaleString('id-ID')}</td>
                    </tr>
                  ))}
                  {shiftRecap.length === 0 && (
                    <tr>
                      <td colSpan={10} className="px-6 py-8 text-center text-vyapara-secondary">Belum ada data shift dompet kas</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-vyapara-surface border-b border-vyapara-border">
                  <tr>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary">Kode</th>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary">Nama</th>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary text-right">Total Piutang</th>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary text-right">Hari Belum Bayar</th>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary">Aging</th>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary">Aktivitas Terakhir</th>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-vyapara-border">
                  {receivables.map((row) => (
                    <tr key={row.id} className="hover:bg-vyapara-surface/50">
                      <td className="px-6 py-4 text-sm font-mono">{row.code}</td>
                      <td className="px-6 py-4 text-sm font-medium">{row.name}</td>
                      <td className="px-6 py-4 text-sm text-right font-bold text-vyapara-red">{row.balance.toLocaleString('id-ID')}</td>
                      <td className="px-6 py-4 text-sm text-right">{row.daysOutstanding} hari</td>
                      <td className="px-6 py-4 text-sm"><span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-bold ${row.bucket === '0-30' ? 'bg-emerald-100 text-emerald-800' : row.bucket === '31-60' ? 'bg-amber-100 text-amber-800' : row.bucket === '61-90' ? 'bg-orange-100 text-orange-800' : 'bg-red-100 text-red-800'}`}>{row.bucket}</span></td>
                      <td className="px-6 py-4 text-sm text-vyapara-secondary">{row.lastActivity ? new Date(row.lastActivity).toLocaleDateString('id-ID') : '—'}</td>
                      <td className="px-6 py-4 text-sm text-right">
                        <button
                          onClick={() => void openReceivableDetail(row)}
                          disabled={detailLoading}
                          className="rounded-md bg-vyapara-navy px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-vyapara-blue disabled:opacity-50"
                          title="Lihat detail piutang pelanggan"
                        >
                          Detail
                        </button>
                      </td>
                    </tr>
                  ))}
                  {receivables.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-6 py-8 text-center text-vyapara-secondary">Tidak ada piutang pelanggan</td>
                    </tr>
                  )}
                </tbody>
                {receivables.length > 0 && (
                  <tfoot className="bg-vyapara-surface border-t-2 border-vyapara-border">
                    <tr>
                      <td colSpan={2} className="px-4 py-3 text-xs font-extrabold text-vyapara-navy">TOTAL ({receivables.length} pelanggan)</td>
                      <td className="px-4 py-3 text-right text-xs font-extrabold text-vyapara-red">{receivables.reduce((sum, r) => sum + r.balance, 0).toLocaleString('id-ID')}</td>
                      <td colSpan={4}></td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          )}
        </div>
        {printDraft && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="transaction-print-heading"
              className="w-full max-w-xl rounded-2xl bg-white p-5 shadow-2xl sm:p-6"
            >
              <div className="mb-5">
                <h2 id="transaction-print-heading" className="text-lg font-bold text-vyapara-navy">
                  Siapkan {printDraft.title}
                </h2>
                <p className="mt-1 text-sm text-vyapara-secondary">
                  Ubah penerima atau tanggal sebelum melihat pratinjau cetak.
                </p>
              </div>
              {error && (
                <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  {error}
                </div>
              )}
              <div className="space-y-4">
                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-vyapara-secondary">Kepada Yth.</span>
                  <input
                    type="text"
                    value={printDraft.recipient}
                    maxLength={200}
                    onChange={(event) => {
                      setPrintDraft({ ...printDraft, recipient: event.target.value });
                      setDraftPreviewHtml(null);
                    }}
                    placeholder="Nama penerima"
                    className="w-full rounded-lg border border-vyapara-border px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-vyapara-blue"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-vyapara-secondary">Tanggal dokumen</span>
                  <input
                    type="text"
                    required
                    value={printDraft.date}
                    maxLength={120}
                    onChange={(event) => {
                      setPrintDraft({ ...printDraft, date: event.target.value });
                      setDraftPreviewHtml(null);
                    }}
                    placeholder="Contoh: 22/11/2026, 09.30"
                    className="w-full rounded-lg border border-vyapara-border px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-vyapara-blue"
                  />
                </label>
              </div>
              <div className="mt-6 flex flex-col-reverse justify-end gap-2 sm:flex-row">
                <button
                  type="button"
                  onClick={() => {
                    setPrintDraft(null);
                    setDraftPreviewHtml(null);
                    setError(null);
                  }}
                  className="rounded-lg border border-vyapara-border px-4 py-2.5 text-sm font-medium text-vyapara-secondary hover:bg-vyapara-surface"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={draftPreviewLoading || !printDraft.date.trim()}
                  onClick={() => void generateDraftPreview()}
                  className="rounded-lg bg-vyapara-navy px-4 py-2.5 text-sm font-semibold text-white hover:bg-vyapara-blue disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {draftPreviewLoading ? 'Menyiapkan pratinjau…' : 'Lihat Pratinjau'}
                </button>
              </div>
            </section>
          </div>
        )}
        {printDraft && draftPreviewHtml && (
          <PrintPreviewDialog
            title={printDraft.title}
            html={draftPreviewHtml}
            error={error}
            busy={draftPrinting}
            onClose={() => setDraftPreviewHtml(null)}
            onPrint={printDraftDocument}
          />
        )}
        {(detailLoading || transactionDetail || receivableDetail) && (
          <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="report-detail-heading"
              className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl sm:p-6"
            >
              <div className="mb-4 flex items-start justify-between gap-4">
                <div>
                  <h2 id="report-detail-heading" className="text-lg font-bold text-vyapara-navy">
                    {transactionDetail ? 'Detail Transaksi' : 'Detail Piutang Pelanggan'}
                  </h2>
                  <p className="mt-1 font-mono text-xs text-vyapara-secondary">
                    {transactionDetail?.transactionNumber ?? receivableDetail?.code ?? 'Memuat detail…'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeDetail}
                  className="rounded-lg border border-vyapara-border px-3 py-1.5 text-sm font-medium text-vyapara-secondary hover:bg-vyapara-surface"
                >
                  Tutup
                </button>
              </div>
              {error && (
                <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  {error}
                </div>
              )}
              {detailLoading && <p className="py-6 text-center text-sm text-vyapara-secondary">Memuat detail…</p>}
              {transactionDetail && (
                <>
                  <dl className="mb-5 grid grid-cols-2 gap-x-4 gap-y-2 rounded-xl bg-vyapara-surface p-4 text-sm">
                    <dt className="text-vyapara-secondary">Waktu</dt>
                    <dd className="text-right font-medium">{formatDate(transactionDetail.createdAt)}</dd>
                    <dt className="text-vyapara-secondary">Kasir</dt>
                    <dd className="text-right font-medium">{transactionDetail.cashier}</dd>
                    <dt className="text-vyapara-secondary">Pelanggan</dt>
                    <dd className="text-right font-medium">{transactionDetail.customerName ?? 'Umum'}</dd>
                    <dt className="text-vyapara-secondary">Metode</dt>
                    <dd className="text-right font-medium">{paymentMethodLabel(transactionDetail.paymentMethod)}</dd>
                    <dt className="text-vyapara-secondary">Subtotal</dt>
                    <dd className="text-right font-medium">{money(transactionDetail.subtotal)}</dd>
                    <dt className="text-vyapara-secondary">Diskon</dt>
                    <dd className="text-right font-medium">{money(transactionDetail.discount)}</dd>
                    <dt className="text-vyapara-secondary">Pajak</dt>
                    <dd className="text-right font-medium">{money(transactionDetail.tax)}</dd>
                    <dt className="text-vyapara-navy">Total</dt>
                    <dd className="text-right font-bold text-vyapara-navy">{money(transactionDetail.total)}</dd>
                    <dt className="text-vyapara-secondary">Nilai POS</dt>
                    <dd className="text-right font-medium">{money(transactionDetail.posAmount ?? transactionDetail.total)}</dd>
                    <dt className="text-vyapara-secondary">Nilai Invoice</dt>
                    <dd className="text-right font-medium">{money(transactionDetail.invoiceAmount ?? transactionDetail.total)}</dd>
                    <dt className="text-red-700">Komisi Reseller</dt>
                    <dd className="text-right font-medium text-red-700">{money(transactionDetail.resellerCommission ?? 0)}</dd>
                    <dt className="text-emerald-700">Nilai Bersih</dt>
                    <dd className="text-right font-bold text-emerald-700">{money(transactionDetail.netAmount ?? transactionDetail.total)}</dd>
                  </dl>
                  <h3 className="mb-2 text-sm font-bold text-vyapara-navy">Item Transaksi</h3>
                  <div className="mb-5 overflow-x-auto rounded-lg border border-vyapara-border">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-vyapara-surface text-vyapara-secondary">
                        <tr>
                          <th className="px-3 py-2">Produk</th>
                          <th className="px-3 py-2 text-right">Qty</th>
                          <th className="px-3 py-2 text-right">Harga</th>
                          <th className="px-3 py-2 text-right">Subtotal</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-vyapara-border">
                        {transactionDetail.items.map((item) => (
                          <tr key={`${transactionDetail.id}-${item.productName}`}>
                            <td className="px-3 py-2">{item.productName}</td>
                            <td className="px-3 py-2 text-right">{item.quantity}</td>
                            <td className="px-3 py-2 text-right">{money(item.unitPrice)}</td>
                            <td className="px-3 py-2 text-right font-medium">{money(item.subtotal)}</td>
                          </tr>
                        ))}
                        {transactionDetail.items.length === 0 && (
                          <tr>
                            <td colSpan={4} className="px-3 py-4 text-center text-vyapara-secondary">Tidak ada item</td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                  <h3 className="mb-2 text-sm font-bold text-vyapara-navy">Pembayaran</h3>
                  <div className="space-y-1 text-xs">
                    {transactionDetail.payments.map((payment, index) => (
                      <div key={`${payment.method}-${index}`} className="flex justify-between rounded-lg bg-vyapara-surface px-3 py-2">
                        <span>{paymentMethodLabel(payment.method)}</span>
                        <span className="font-medium">{money(payment.amount)}</span>
                      </div>
                    ))}
                    <div className="flex justify-between px-3 py-2 font-semibold">
                      <span>Kembalian</span>
                      <span>{money(transactionDetail.change)}</span>
                    </div>
                  </div>
                  {transactionDetail.notes && (
                    <p className="mt-4 rounded-lg border border-vyapara-border px-3 py-2 text-xs text-vyapara-secondary">
                      Catatan: {transactionDetail.notes}
                    </p>
                  )}
                </>
              )}
              {receivableDetail && (
                <>
                  <dl className="mb-5 grid grid-cols-2 gap-x-4 gap-y-2 rounded-xl bg-vyapara-surface p-4 text-sm">
                    <dt className="text-vyapara-secondary">Pelanggan</dt>
                    <dd className="text-right font-medium">{receivableDetail.name}</dd>
                    <dt className="text-vyapara-secondary">Telepon</dt>
                    <dd className="text-right font-medium">{receivableDetail.phone || '—'}</dd>
                    <dt className="text-vyapara-secondary">Alamat</dt>
                    <dd className="text-right font-medium">{receivableDetail.address || '—'}</dd>
                    <dt className="text-vyapara-secondary">Aging</dt>
                    <dd className="text-right font-medium">{receivableDetail.bucket} • {receivableDetail.daysOutstanding} hari</dd>
                    <dt className="text-vyapara-secondary">Penjualan Terlama</dt>
                    <dd className="text-right font-medium">{formatDate(receivableDetail.oldestSaleDate)}</dd>
                    <dt className="text-vyapara-navy">Saldo Piutang</dt>
                    <dd className="text-right font-bold text-vyapara-red">{money(receivableDetail.balance)}</dd>
                  </dl>
                  <h3 className="mb-2 text-sm font-bold text-vyapara-navy">Riwayat Mutasi</h3>
                  <div className="overflow-x-auto rounded-lg border border-vyapara-border">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-vyapara-surface text-vyapara-secondary">
                        <tr>
                          <th className="px-3 py-2">Tanggal</th>
                          <th className="px-3 py-2">Keterangan</th>
                          <th className="px-3 py-2 text-right">Jumlah</th>
                          <th className="px-3 py-2 text-right">Saldo</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-vyapara-border">
                        {receivableDetail.transactions.map((item) => (
                          <tr key={item.id}>
                            <td className="px-3 py-2">{formatDate(item.date)}</td>
                            <td className="px-3 py-2">{item.description || item.transactionType}</td>
                            <td className={`px-3 py-2 text-right font-medium ${item.amount >= 0 ? 'text-vyapara-red' : 'text-emerald-700'}`}>{money(item.amount)}</td>
                            <td className="px-3 py-2 text-right">{money(item.balanceAfter)}</td>
                          </tr>
                        ))}
                        {receivableDetail.transactions.length === 0 && (
                          <tr>
                            <td colSpan={4} className="px-3 py-4 text-center text-vyapara-secondary">Belum ada mutasi</td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
};

export default Reports;
