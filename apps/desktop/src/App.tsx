/* src/App.tsx */
import React, { useEffect, useState, useCallback } from 'react';
import useAuth from './authStore';
import Login from './Login';
import Supplier from './Supplier';
import Procurement from './Procurement';
import Finance from './Finance';
import Customer from './Customer';
import Reports from './Reports';
import Settings from './Settings';
import POS from './POS';
import OfflineSync from './OfflineSync';
import Products from './Products';
import PrintingOrders from './PrintingOrders';
import SalesReturns from './SalesReturns';
import StockAdjustments from './StockAdjustments';
import Catalog from './Catalog';
import SupplierInvoices from './SupplierInvoices';
import PurchaseReturns from './PurchaseReturns';
import StockOpname from './StockOpname';
import SuperAdminPortal from './SuperAdminPortal';
import LicenseScreen from './LicenseScreen';
import Kategori from './Kategori';
import ErrorBoundary from './ErrorBoundary';
import ChangePasswordDialog from './ChangePasswordDialog';
import CustomerTransactionWindow from './CustomerTransactionWindow';
import ResellerDetailWindow from './ResellerDetailWindow';
import InventoryValuation from './InventoryValuation';
import ProductionUsage from './ProductionUsage';
import StockInNonPO from './StockInNonPO';
import StockOutGeneral from './StockOutGeneral';
import InventoryDashboard from './InventoryDashboard';
import UsageReport from './UsageReport';
import StockBahanBakuCetakan from './StockBahanBakuCetakan';
import AssetDashboard from './fixedAssets/AssetDashboard';
import AssetRegister from './fixedAssets/AssetRegister';
import DepreciationPage from './fixedAssets/DepreciationPage';
import MaintenancePage from './fixedAssets/MaintenancePage';
import DisposalPage from './fixedAssets/DisposalPage';
import AssetReports from './fixedAssets/AssetReports';
import AssetDetailWindow from './fixedAssets/AssetDetailWindow';
import { getBranding, loadBranding, subscribeBranding, logoSrc, type Branding } from './branding';
import './index.css';

type View =
  | 'dashboard'
  | 'supplier'
  | 'procurement'
  | 'finance'
  | 'customer'
  | 'reports'
  | 'settings'
  | 'pos'
  | 'supplierInvoices'
  | 'purchaseReturns'
  | 'stockOpname'
  | 'offline'
  | 'products'
  | 'printingOrders'
  | 'returns'
  | 'adjustments'
  | 'catalog'
  | 'kategori'
  | 'assetDashboard'
  | 'inventoryValuation'
  | 'productionUsage'
  | 'stockInNonPO'
  | 'stockOutGeneral'
  | 'inventoryDashboard'
  | 'usageReport'
  | 'stockBahanBakuCetakan'
  | 'assetsOld'
  | 'assetsNew'
  | 'depreciation'
  | 'assetMaintenance'
  | 'assetDisposal'
  | 'assetReports';

const iconCls = 'w-5 h-5 shrink-0';
const icons = {
  dashboard: (
    <svg className={iconCls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
    </svg>
  ),
  pos: (
    <svg className={iconCls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 6h15l-1.5 9h-12z" />
      <path d="M6 6L5.2 3H3" />
      <circle cx="10" cy="19" r="1.5" />
      <circle cx="17" cy="19" r="1.5" />
    </svg>
  ),
  procurement: (
    <svg className={iconCls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 7l9-4 9 4-9 4-9-4z" />
      <path d="M3 7v10l9 4 9-4V7" />
      <path d="M12 11v10" />
    </svg>
  ),
  finance: (
    <svg className={iconCls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2" y="7" width="20" height="10" rx="2" />
      <circle cx="12" cy="12" r="2.5" />
      <path d="M6 12h.01M18 12h.01" />
    </svg>
  ),
  customer: (
    <svg className={iconCls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="9" cy="8" r="3.5" />
      <path d="M3 20c0-3.87 2.69-6.5 6-6.5s6 2.63 6 6.5" />
      <path d="M16 4.6a3.5 3.5 0 010 6.8" />
      <path d="M19 20c0-2.8-1.6-5-4-6" />
    </svg>
  ),
  reports: (
    <svg className={iconCls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 20V4" />
      <path d="M4 20h16" />
      <path d="M9 16v-5M14 16V8M19 16v-8" />
    </svg>
  ),
  supplier: (
    <svg className={iconCls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 8h11v9H2z" />
      <path d="M13 11h4l3 3v3h-7z" />
      <circle cx="6.5" cy="17.5" r="1.5" />
      <circle cx="17" cy="17.5" r="1.5" />
    </svg>
  ),
  file: (
    <svg className={iconCls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path d="M14 2v6h6M16 13H8M16 17H8M10 9H8" />
    </svg>
  ),
  settings: (
    <svg className={iconCls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 11-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 11-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 112.83-2.83l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 112.83 2.83l-.06-.06a1.65 1.65 0 00-.33 1.82V9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z" />
    </svg>
  ),
  sync: (
    <svg className={iconCls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 12a9 9 0 10-3.2 6.9" />
      <path d="M21 16v-5h-5" />
    </svg>
  ),
  box: (
    <svg className={iconCls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 7l9-4 9 4-9 4-9-4z" />
      <path d="M3 7v10l9 4 9-4V7" />
      <path d="M12 11v10" />
    </svg>
  ),
  tag: (
    <svg className={iconCls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20.6 13.4L11 3.8a2 2 0 0 0-1.4-.6H4a2 2 0 0 0-2 2v5.6a2 2 0 0 0 .6 1.4l9.6 9.6a2 2 0 0 0 2.8 0l6.6-6.6a2 2 0 0 0 0-2.8z" />
      <path d="M7 7h.01" />
    </svg>
  ),
  products: (
    <svg className={iconCls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
    </svg>
  ),
  returns: (
    <svg className={iconCls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 14l-4-4 4-4" />
      <path d="M5 10h9a4 4 0 0 1 0 8h-3" />
    </svg>
  ),
  gauge: (
    <svg className={iconCls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 14l4-4" />
      <path d="M3.3 19a9 9 0 1117.4 0z" />
    </svg>
  ),
  coins: (
    <svg className={iconCls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <ellipse cx="9" cy="7" rx="6" ry="3" />
      <path d="M3 7v5c0 1.7 2.7 3 6 3s6-1.3 6-3V7" />
      <path d="M9 15v2c0 1.7 2.7 3 6 3s6-1.3 6-3v-5c0-1.7-2.7-3-6-3" />
    </svg>
  ),
  archive: (
    <svg className={iconCls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="4" width="18" height="4" rx="1" />
      <path d="M5 8v11a1 1 0 001 1h12a1 1 0 001-1V8M10 12h4" />
    </svg>
  ),
  desk: (
    <svg className={iconCls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="4" width="18" height="12" rx="1.5" />
      <path d="M8 20h8M12 16v4" />
    </svg>
  ),
  trend: (
    <svg className={iconCls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 6l6 6 4-4 8 8" />
      <path d="M21 11v5h-5" />
    </svg>
  ),
  wrench: (
    <svg className={iconCls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14.7 6.3a4 4 0 00-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 005.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z" />
    </svg>
  ),
  exit: (
    <svg className={iconCls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14" />
    </svg>
  ),
};

const navItems: { id: View; label: string; permission?: string; icon: React.ReactNode; group?: string }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: icons.dashboard },
  { id: 'pos', label: 'Kasir (POS)', icon: icons.pos, permission: 'transaction:write' },
  { id: 'printingOrders', label: 'Pesanan Cetakan', icon: icons.file, permission: 'transaction:read' },
  { id: 'procurement', label: 'Pembelian', icon: icons.procurement, permission: 'procurement:read' },
  { id: 'finance', label: 'Keuangan', icon: icons.finance, permission: 'finance:read' },
  { id: 'customer', label: 'Pelanggan', icon: icons.customer, permission: 'customer:read' },
  { id: 'reports', label: 'Laporan & Analisis', icon: icons.reports, permission: 'reports:read' },
  { id: 'supplier', label: 'Pemasok', icon: icons.supplier, permission: 'supplier:read' },
  { id: 'supplierInvoices', label: 'Faktur Pemasok', icon: icons.file, permission: 'supplier:read' },
  { id: 'purchaseReturns', label: 'Retur Pembelian', icon: icons.returns, permission: 'procurement:read' },
  // Inventory & Asset Management
  { id: 'assetDashboard', label: 'Asset Dashboard', icon: icons.gauge, permission: 'asset:read', group: 'Inventaris & Aset' },
  { id: 'stockOpname', label: 'Stok Opname', icon: icons.box, permission: 'inventory:read', group: 'Inventaris & Aset' },
  { id: 'inventoryValuation', label: 'Inventory Valuation', icon: icons.coins, permission: 'inventory:read', group: 'Inventaris & Aset' },
  { id: 'inventoryDashboard', label: 'Dashboard Persediaan', icon: icons.gauge, permission: 'inventory:read', group: 'Inventaris & Aset' },
  { id: 'stockBahanBakuCetakan', label: 'Stok Bahan Baku Cetakan', icon: icons.box, permission: 'inventory:write', group: 'Inventaris & Aset' },
  { id: 'productionUsage', label: 'Pemakaian Produksi', icon: icons.box, permission: 'inventory:write', group: 'Inventaris & Aset' },
  { id: 'stockInNonPO', label: 'Barang Masuk Non-PO', icon: icons.procurement, permission: 'inventory:write', group: 'Inventaris & Aset' },
  { id: 'stockOutGeneral', label: 'Barang Keluar Umum', icon: icons.returns, permission: 'inventory:write', group: 'Inventaris & Aset' },
  { id: 'usageReport', label: 'Laporan Pemakaian', icon: icons.file, permission: 'inventory:read', group: 'Inventaris & Aset' },
  { id: 'assetsOld', label: 'Inventaris Lama', icon: icons.archive, permission: 'asset:read', group: 'Inventaris & Aset' },
  { id: 'assetsNew', label: 'Inventaris Baru', icon: icons.desk, permission: 'asset:read', group: 'Inventaris & Aset' },
  { id: 'depreciation', label: 'Penyusutan', icon: icons.trend, permission: 'asset:read', group: 'Inventaris & Aset' },
  { id: 'assetMaintenance', label: 'Pemeliharaan Aset', icon: icons.wrench, permission: 'asset:read', group: 'Inventaris & Aset' },
  { id: 'assetDisposal', label: 'Pelepasan Aset', icon: icons.exit, permission: 'asset:read', group: 'Inventaris & Aset' },
  { id: 'assetReports', label: 'Laporan Aset', icon: icons.file, permission: 'asset:read', group: 'Inventaris & Aset' },
  { id: 'offline', label: 'Offline Sync', icon: icons.sync },
  { id: 'products', label: 'Produk', icon: icons.products },
  { id: 'returns', label: 'Retur Penjualan', icon: icons.returns },
  { id: 'adjustments', label: 'Penyesuaian Stok', icon: icons.box },
  { id: 'catalog', label: 'Katalog', icon: icons.tag, permission: 'settings:read' },
  { id: 'settings', label: 'Pengaturan', icon: icons.settings, permission: 'settings:read' },
];

const idr = new Intl.NumberFormat('id-ID');
const fmtIDR = (n: number) => `Rp ${idr.format(Math.round(n || 0))}`;
const fmtShort = (n: number) =>
  n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}jt` : n >= 1_000 ? `${Math.round(n / 1_000)}rb` : String(Math.round(n));
const dayKey = (d: Date) => d.toISOString().slice(0, 10);

type TxnRow = { createdAt?: string; totalAmount?: number; transactionNumber?: string; paymentMethod?: string; status?: string };
type RecentOrder = {
  transactionId: string;
  transactionNumber: string;
  invoiceNumber: string | null;
  createdAt: string;
  paymentMethod: string;
  status: string;
  posAmount: number;
  invoiceAmount: number;
  resellerCommission: number | null;
  netAmount?: number;
  resellerName: string | null;
};
type ProductRow = { id: string; name: string; stock: number; price: number };
type AlertRow = { productId: string; productName: string; currentStock: number; minimumStock: number; unitName: string | null };

function KpiCard(props: { label: string; value: string; sub: string; tone: 'blue' | 'green' | 'orange' | 'red' | 'purple'; icon: React.ReactNode; trend?: 'up' | 'down' | 'flat'; trendLabel?: string }) {
  const tones = {
    blue: 'from-[#1976D2] to-[#42A5F5]',
    green: 'from-[#2E7D32] to-[#66BB6A]',
    orange: 'from-[#F57C00] to-[#FFB74D]',
    red: 'from-[#C62828] to-[#EF5350]',
    purple: 'from-[#5E35B1] to-[#9575CD]',
  } as const;
  const trendColor = props.trend === 'up' ? 'text-emerald-600' : props.trend === 'down' ? 'text-red-500' : 'text-vyapara-secondary';
  return (
    <div className="bg-white rounded-2xl border border-vyapara-border p-4 shadow-sm flex items-center gap-3 min-w-0">
      <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${tones[props.tone]} flex items-center justify-center text-white shrink-0`}>
        {props.icon}
      </div>
      <div className="min-w-0">
        <p className="text-[10px] uppercase tracking-wider text-vyapara-secondary truncate">{props.label}</p>
        <p className="text-lg xl:text-xl font-extrabold text-vyapara-navy leading-tight truncate">{props.value}</p>
        <p className={`text-[10px] font-semibold ${trendColor} leading-tight`}>
          {props.trend === 'up' ? '▲' : props.trend === 'down' ? '▼' : '•'} {props.trendLabel ?? props.sub}
        </p>
      </div>
    </div>
  );
}

function Dashboard({ userName, userRole: _userRole, isOnline }: { userName: string; userRole: string; isOnline: boolean }) {
  const [loading, setLoading] = useState(true);
  const [txns, setTxns] = useState<TxnRow[]>([]);
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [alerts, setAlerts] = useState<AlertRow[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [receivables, setReceivables] = useState<any[]>([]);
  const [recentOrders, setRecentOrders] = useState<RecentOrder[] | null>(null);
  const [salesDays, setSalesDays] = useState<{ date: string; netAmount: number; transactions: number }[] | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [t, p, a, c, r, o, s] = await Promise.all([
        (window as any).vyapara?.getTransactions?.({ token: '', limit: 200 }),
        (window as any).vyapara?.getProducts?.({ token: '', includeInactive: false }),
        (window as any).vyapara?.getLowStockAlerts?.(),
        (window as any).vyapara?.getCategories?.(),
        (window as any).vyapara?.reportReceivables?.({ token: '' }),
        (window as any).vyapara?.getRecentOrders?.({ token: '', limit: 5 })?.catch?.(() => null),
        (window as any).vyapara?.getSalesSummary?.({ token: '', days: 7 })?.catch?.(() => null),
      ]);
      setRecentOrders(o?.ok && Array.isArray(o.data) ? o.data : null);
      setSalesDays(s?.ok && Array.isArray(s.data) && s.data.length === 7 ? s.data : null);
      setTxns(Array.isArray(t?.data) ? t.data : []);
      setProducts(Array.isArray(p?.data) ? p.data : []);
      setAlerts(Array.isArray(a?.data) ? a.data : []);
      setCategories(Array.isArray(c?.data) ? c.data : []);
      setReceivables(Array.isArray(r?.data) ? r.data : []);
    } catch {
      // keep previous state; cards render empty-state values
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const hour = new Date().getHours();
  const greeting = hour < 11 ? 'Pagi' : hour < 15 ? 'Siang' : hour < 19 ? 'Sore' : 'Malam';
  const todayLong = new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const days = [...Array(7)].map((_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    return d;
  });
  // Omzet = Σ Nilai Bersih per local day, summed in the database (dashboard:salesSummary).
  // The client-side fallback over the transaction list is only used if that call is unavailable.
  const daySums = salesDays
    ? salesDays.map((d) => d.netAmount)
    : days.map((d) =>
      txns.filter((t) => String(t.createdAt ?? '').slice(0, 10) === dayKey(d))
        .reduce((s, t) => s + (Number((t as any).netAmount) > 0 ? Number((t as any).netAmount) : Number(t.totalAmount) || 0), 0),
    );
  const dayCounts = salesDays ? salesDays.map((d) => d.transactions) : days.map((d) => txns.filter((t) => String(t.createdAt ?? '').slice(0, 10) === dayKey(d)).length);
  const omzetToday = daySums[6] ?? 0;
  const todaySum = daySums[6] ?? 0;
  const yesterdaySum = daySums[5] ?? 0;
  const omzetTrend = yesterdaySum > 0 ? (todaySum >= yesterdaySum ? 'up' : 'down') : 'flat';
  const omzetTrendLabel = yesterdaySum > 0
    ? `${todaySum >= yesterdaySum ? '+' : ''}${(((todaySum - yesterdaySum) / yesterdaySum) * 100).toFixed(1)}% vs kemarin`
    : '— hari pertama';
  const todayTxCount = dayCounts[6] ?? 0;
  const yesterdayTxCount = dayCounts[5] ?? 0;
  const txTrend = yesterdayTxCount > 0 ? (todayTxCount >= yesterdayTxCount ? 'up' : 'down') : 'flat';
  const txTrendLabel = yesterdayTxCount > 0
    ? `${todayTxCount >= yesterdayTxCount ? '+' : ''}${(((todayTxCount - yesterdayTxCount) / yesterdayTxCount) * 100).toFixed(1)}% vs kemarin`
    : '— hari pertama';

  // Recent orders read the stored Dual Value figures from the main process; if that call is
  // unavailable we fall back to the plain transaction list (no invoice/commission columns).
  const recent: RecentOrder[] = recentOrders ?? txns.slice(0, 5).map((t) => ({
    transactionId: t.transactionNumber ?? '',
    transactionNumber: t.transactionNumber ?? '-',
    invoiceNumber: null,
    createdAt: t.createdAt ?? '',
    paymentMethod: t.paymentMethod ?? '-',
    status: t.status ?? 'completed',
    posAmount: Number(t.totalAmount) || 0,
    invoiceAmount: Number((t as any).invoiceAmount ?? t.totalAmount) || 0,
    resellerCommission: Number((t as any).resellerCommission) > 0 ? Number((t as any).resellerCommission) : null,
    netAmount: Number((t as any).netAmount ?? t.totalAmount) || 0,
    resellerName: null,
  }));
  const lowStock = alerts.slice(0, 5);

  const totalPiutang = receivables.reduce((s, r) => s + (Number(r.balance) || 0), 0);
  const piutangCount = receivables.length;

  // --- composition of revenue by product category (real data) ---
  const productById = new Map((products as any[]).map((p: any) => [p.id, p]));
  const catName = new Map((categories as any[]).map((c: any) => [c.id, c.name]));
  const catTotals = new Map<string, number>();
  for (const t of txns) {
    for (const it of (t as any).items ?? []) {
      const p = productById.get(it.productId as string) as any | undefined;
      const label = (p?.categoryName as string) || (p?.categoryId && catName.get(p.categoryId)) || 'Tanpa Kategori';
      catTotals.set(label, (catTotals.get(label) ?? 0) + (Number(it.subtotal) || 0));
    }
  }
  const grandTotal = [...catTotals.values()].reduce((s, v) => s + v, 0);
  const composition = [...catTotals.entries()]
    .map(([label, value]) => ({ label, value, pct: grandTotal > 0 ? (value / grandTotal) * 100 : 0 }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 4);
  const compositionPal = ['#1976D2', '#FF8F00', '#42A5F5', '#66BB6A'];
  let compAccum = 0;
  const compSlices = composition.map((c, i) => {
    const start = compAccum;
    compAccum += c.pct;
    return { ...c, start, end: compAccum, color: compositionPal[i % compositionPal.length]! };
  });

  const svgProps = { className: 'w-6 h-6', viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[10px] uppercase tracking-[0.2em] text-vyapara-secondary">Beranda / Dashboard</p>
          <h1 className="text-2xl font-extrabold text-vyapara-navy leading-tight">Selamat {greeting}, {userName.split(' ')[0] || 'Pengguna'}</h1>
          <p className="text-xs text-vyapara-secondary capitalize">{todayLong}</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-2 text-xs font-medium bg-white border border-vyapara-border rounded-full px-3 py-1.5 text-vyapara-secondary">
            <span className={`w-2 h-2 rounded-full ${isOnline ? 'bg-emerald-500' : 'bg-slate-400'}`} />
            {isOnline ? 'Online' : 'Offline'}
          </span>
          <span className="inline-flex items-center gap-1 text-xs font-medium bg-white border border-vyapara-border rounded-full px-3 py-1.5 text-vyapara-navy">
            Toko Utama
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 9l6 6 6-6" /></svg>
          </span>
          <button
            onClick={() => void load()}
            className="inline-flex items-center gap-1 text-xs font-semibold bg-[#1976D2] text-white rounded-full px-3 py-1.5 hover:bg-[#1565B5] transition"
          >
            <svg className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M21 12a9 9 0 11-3-6.7" /><path d="M21 3v6h-6" />
            </svg>
            {loading ? 'Memuat' : 'Refresh'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 xl:grid-cols-5 gap-4">
        <KpiCard label="Omzet Hari Ini" value={fmtIDR(omzetToday)} sub={`Nilai bersih • ${todayTxCount} transaksi`} tone="blue"
          icon={<svg {...svgProps}><rect x="3" y="6" width="18" height="12" rx="2" /><path d="M3 10h18" /></svg>} trend={omzetTrend as 'up' | 'down' | 'flat'} trendLabel={omzetTrendLabel} />
        <KpiCard label="Transaksi Hari Ini" value={String(todayTxCount)} sub="transaksi selesai" tone="green"
          icon={<svg {...svgProps}><path d="M9 5h6M9 5a2 2 0 00-2 2v12a2 2 0 002 2h6a2 2 0 002-2V7a2 2 0 00-2-2M9 12h6M9 16h6" /></svg>} trend={txTrend as 'up' | 'down' | 'flat'} trendLabel={txTrendLabel} />
        <KpiCard label="Produk Aktif" value={String(products.length)} sub="item di katalog" tone="orange"
          icon={<svg {...svgProps}><path d="M3 7l9-4 9 4-9 4-9-4z" /><path d="M3 7v10l9 4 9-4V7" /></svg>} trend="flat" trendLabel="item di katalog" />
        <KpiCard label="Stok Menipis" value={String(alerts.length)} sub={alerts.length > 0 ? 'perlu restock' : 'semua stok aman'} tone="red"
          icon={<svg {...svgProps}><path d="M12 9v4M12 17h.01M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z" /></svg>} trend="flat" trendLabel={alerts.length > 0 ? 'perlu restock' : 'semua stok aman'} />
        <KpiCard label="Total Piutang" value={fmtIDR(totalPiutang)} sub={`${piutangCount} pelanggan berhutang`} tone="purple"
          icon={<svg {...svgProps}><path d="M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10z"/><path d="M12 6v6l4 2"/></svg>} trend={totalPiutang > 0 ? 'up' : 'flat'} trendLabel={totalPiutang > 0 ? 'perlu tagih' : 'piutang lunas'} />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="xl:col-span-2 bg-white rounded-2xl border border-vyapara-border p-5 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <h2 className="font-bold text-vyapara-navy">Grafik Penjualan 7 Hari Terakhir</h2>
            <span className="text-[10px] uppercase tracking-wider text-vyapara-secondary">Omzet harian (nilai bersih)</span>
          </div>
          {(() => {
            const W = 640; const H = 180; const PAD = { l: 34, r: 10, t: 22, b: 26 };
            const max = Math.max(...daySums, 1);
            const pts = daySums.map((v, i) => {
              const x = PAD.l + (i * (W - PAD.l - PAD.r)) / Math.max(daySums.length - 1, 1);
              const y = PAD.t + (1 - v / max) * (H - PAD.t - PAD.b);
              return [x, y] as const;
            });
            const line = pts.map(([x, y], i) => (i === 0 ? `M${x},${y}` : `L${x},${y}`)).join(' ');
            const area = pts.length === 0
              ? ''
              : `${line} L${pts[pts.length - 1]![0]},${H - PAD.b} L${pts[0]![0]},${H - PAD.b} Z`;
            const yTicks = [0, 1, 2, 3].map((i) => Math.round((max / 3) * (3 - i)));
            const peak = Math.max(...daySums, 0);
            return (
              <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-44" role="img" aria-label="Grafik penjualan 7 hari terakhir">
                {yTicks.map((v, i) => {
                  const y = PAD.t + (i * (H - PAD.t - PAD.b)) / 3;
                  return (
                    <g key={i}>
                      <line x1={PAD.l} x2={W - PAD.r} y1={y} y2={y} stroke="#E2E8F0" strokeDasharray="3 4" />
                      <text x={PAD.l - 6} y={y + 3} fontSize="10" fill="#64748B" textAnchor="end">{fmtShort(v)}</text>
                    </g>
                  );
                })}
                <path d={area} fill="url(#gradArea)" opacity="0.25" />
                <path d={line} fill="none" stroke="#1976D2" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                <defs>
                  <linearGradient id="gradArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#42A5F5" />
                    <stop offset="100%" stopColor="#42A5F5" stopOpacity="0" />
                  </linearGradient>
                </defs>
                {pts.map(([x, y], i) => (
                  <circle key={i} cx={x} cy={y} r="3.5" fill="#0D47A1" stroke="#fff" strokeWidth="1.5" />
                ))}
                <text x={PAD.l} y={14} fontSize="11" fontWeight="700" fill="#FF8F00">
                  {peak > 0 ? `Puncak ${fmtIDR(peak)}` : 'Belum ada data'}
                </text>
                {days.map((d, i) => (
                  <text key={i} x={pts[i]?.[0]} y={H - 6} fontSize="10" fill="#64748B" textAnchor="middle">
                    {d.toLocaleDateString('id-ID', { weekday: 'short' })}
                  </text>
                ))}
              </svg>
            );
          })()}
        </div>

        <div className="space-y-4">
          <section className="bg-white rounded-2xl border border-vyapara-border p-5 shadow-sm">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="font-bold text-vyapara-navy">Stok Menipis</h2>
              <span className="text-[10px] uppercase tracking-wider text-vyapara-secondary whitespace-nowrap">{alerts.length} item</span>
            </div>
            {lowStock.length === 0 ? (
              <p className="text-sm text-vyapara-secondary py-8 text-center">{loading ? 'Memuat…' : 'Semua stok aman.'}</p>
            ) : (
              <ul className="divide-y divide-vyapara-border">
                {lowStock.map((a) => (
                  <li key={a.productId} className="py-2 flex items-center justify-between gap-2">
                    <span className="text-sm text-vyapara-text truncate">{a.productName}</span>
                    <span className="text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200 rounded px-2 py-0.5 whitespace-nowrap">
                      {a.currentStock} {a.unitName ?? 'pcs'}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="bg-white rounded-2xl border border-vyapara-border p-5 shadow-sm">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="font-bold text-vyapara-navy">Komposisi Pendapatan</h2>
              <span className="text-[10px] uppercase tracking-wider text-vyapara-secondary whitespace-nowrap">per kategori</span>
            </div>
            {grandTotal === 0 ? (
              <p className="text-sm text-vyapara-secondary py-8 text-center">{loading ? 'Memuat…' : 'Belum ada transaksi.'}</p>
            ) : (
              <div className="flex flex-col items-center gap-3 sm:flex-row sm:gap-4">
                <svg viewBox="0 0 42 42" className="h-32 w-32 shrink-0 sm:h-36 sm:w-36" role="img" aria-label="Komposisi pendapatan per kategori">
                  <circle cx="21" cy="21" r="15.9155" fill="none" stroke="#F1F5F9" strokeWidth="6" />
                  {compSlices.map((s) => {
                    const r = 15.9155;
                    const startAngle = (s.start / 100) * 360 - 90;
                    const endAngle = (s.end / 100) * 360 - 90;
                    const large = endAngle - startAngle > 180 ? 1 : 0;
                    const toXY = (deg: number) => {
                      const rad = (deg * Math.PI) / 180;
                      return { x: 21 + r * Math.cos(rad), y: 21 + r * Math.sin(rad) };
                    };
                    const p1 = toXY(startAngle); const p2 = toXY(endAngle);
                    const d = `M21,21 L${p1.x.toFixed(3)},${p1.y.toFixed(3)} A${r},${r} 0 ${large} 1 ${p2.x.toFixed(3)},${p2.y.toFixed(3)} Z`;
                    return <path key={s.label} d={d} fill={s.color} stroke="#fff" strokeWidth="1" />;
                  })}
                  <circle cx="21" cy="21" r="9" fill="#fff" />
                  <text x="21" y="20" textAnchor="middle" fontSize="4.5" fontWeight="700" fill="#0D47A1">Total</text>
                  <text x="21" y="26" textAnchor="middle" fontSize="6" fontWeight="800" fill="#0D47A1">{fmtShort(grandTotal)}</text>
                </svg>
                <ul className="w-full min-w-0 flex-1 space-y-1.5 text-[12px]">
                  {compSlices.map((s) => (
                    <li key={s.label} className="flex items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ background: s.color }} />
                        <span className="truncate text-vyapara-text font-medium">{s.label}</span>
                      </span>
                      <span className="font-semibold text-vyapara-navy">{s.pct.toFixed(0)}%</span>
                    </li>
                  ))}
                  {composition.length < catTotals.size && (
                    <li className="flex items-center justify-between gap-2 text-vyapara-secondary">
                      <span className="flex min-w-0 items-center gap-2"><span className="w-2.5 h-2.5 rounded-sm shrink-0 bg-vyapara-border" /><span className="truncate">Lainnya</span></span>
                      <span className="font-semibold">{(100 - composition.reduce((s, c) => s + c.pct, 0)).toFixed(0)}%</span>
                    </li>
                  )}
                </ul>
              </div>
            )}
          </section>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-vyapara-border shadow-sm overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-vyapara-border">
          <h2 className="font-semibold text-vyapara-navy">Pesanan Terbaru</h2>
          <span className="text-[10px] uppercase tracking-wider text-vyapara-secondary">{txns.length} transaksi</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[1000px]">
            <thead>
              <tr className="text-left text-[10px] uppercase tracking-wider text-vyapara-secondary bg-vyapara-surface">
                <th className="px-4 py-2 whitespace-nowrap">Nomor Invoice</th>
                <th className="px-4 py-2 whitespace-nowrap">Waktu Transaksi</th>
                <th className="px-4 py-2 whitespace-nowrap">Metode Pembayaran</th>
                <th className="px-4 py-2 text-right whitespace-nowrap">Total POS</th>
                <th className="px-4 py-2 text-right whitespace-nowrap">Total Invoice</th>
                <th className="px-4 py-2 text-right whitespace-nowrap">Komisi Reseller</th>
                <th className="px-4 py-2 text-right whitespace-nowrap">Total Nilai Bersih</th>
                <th className="px-4 py-2 text-right whitespace-nowrap">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-vyapara-border">
              {recent.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-5 py-8 text-center text-vyapara-secondary">
                    {loading ? 'Memuat…' : 'Belum ada transaksi tercatat.'}
                  </td>
                </tr>
              ) : (
                recent.map((t, i) => (
                  <tr key={t.transactionId || i} className="hover:bg-vyapara-surface/60">
                    <td className="px-4 py-2 whitespace-nowrap">
                      <div className="font-medium text-vyapara-navy">{t.invoiceNumber ?? t.transactionNumber ?? '-'}</div>
                      {t.invoiceNumber && <div className="text-[10px] text-vyapara-secondary">No. Order {t.transactionNumber}</div>}
                    </td>
                    <td className="px-4 py-2 text-vyapara-secondary whitespace-nowrap">{t.createdAt ? new Date(t.createdAt).toLocaleString('id-ID') : '-'}</td>
                    <td className="px-4 py-2 capitalize whitespace-nowrap">{t.paymentMethod ?? '-'}</td>
                    <td className="px-4 py-2 text-right font-semibold tabular-nums whitespace-nowrap">{fmtIDR(t.posAmount)}</td>
                    <td className="px-4 py-2 text-right tabular-nums whitespace-nowrap">{fmtIDR(t.invoiceAmount)}</td>
                    <td className="px-4 py-2 text-right tabular-nums whitespace-nowrap" title={t.resellerName ? `Reseller: ${t.resellerName}` : undefined}>
                      {t.resellerCommission === null ? (
                        <span className="text-vyapara-secondary">-</span>
                      ) : (
                        <>
                          <div className="font-semibold text-vyapara-navy">{fmtIDR(t.resellerCommission)}</div>
                          {t.resellerName && <div className="text-[10px] text-vyapara-secondary truncate max-w-[140px] ml-auto">{t.resellerName}</div>}
                        </>
                      )}
                    </td>
                    <td className="px-4 py-2 text-right font-semibold tabular-nums whitespace-nowrap text-emerald-700">
                      {fmtIDR(t.netAmount ?? t.invoiceAmount - (t.resellerCommission ?? 0))}
                    </td>
                    <td className="px-4 py-2 text-right">
                      <span className="text-[10px] font-semibold uppercase bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-full px-2 py-0.5">
                        {t.status === 'completed' ? 'Selesai' : t.status ?? 'Selesai'}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function App() {
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const popupHash = window.location.hash.startsWith('#customer-transactions')
    ? window.location.hash
    : '';
  const popupCustomerId = popupHash
    ? new URLSearchParams(popupHash.split('?')[1] ?? '').get('customerId') || ''
    : '';
  const [currentView, setCurrentView] = useState<View>('dashboard');
  const { user, isAuthenticated, isLoading: authIsLoading, checkSession, logout } = useAuth();
  const [branding, setBranding] = useState<Branding>(getBranding());
  const [portalOpen, setPortalOpen] = useState(false);
  const [passwordDialogOpen, setPasswordDialogOpen] = useState(false);
  const mustChangePassword = !!user?.mustChangePassword;
  const [licenseChecked, setLicenseChecked] = useState(false);
  const [licenseStatus, setLicenseStatus] = useState<'unknown' | 'licensed' | 'unlicensed' | 'revoked'>('unknown');
  const [licenseReason, setLicenseReason] = useState<string | null>(null);

  useEffect(() => {
    void loadBranding();
    return subscribeBranding(setBranding);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'F7') { e.preventDefault(); setPortalOpen((v) => !v); }
      else if (e.key === 'Escape') setPortalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    void checkSession();
  }, [checkSession]);

  // An account flagged must_change_password is blocked by every service call,
  // so open the dialog straight away instead of letting each screen fail.
  useEffect(() => {
    if (!isAuthenticated) setPasswordDialogOpen(false);
    else if (mustChangePassword) setPasswordDialogOpen(true);
  }, [isAuthenticated, mustChangePassword]);

  useEffect(() => {
    (async () => {
      try {
        const res = await (window as any).vyapara?.enforceLicense?.();
        const enforced = res?.data?.enforced === true;
        const status = res?.data?.status;
        if (!enforced) {
          setLicenseStatus('licensed');
        } else if (status?.state === 'licensed') {
          setLicenseStatus('licensed');
        } else if (status?.state === 'revoked') {
          setLicenseStatus('revoked');
          setLicenseReason(status.reason ?? 'Lisensi dicabut');
        } else {
          setLicenseStatus('unlicensed');
        }
      } catch {
        setLicenseStatus('unlicensed');
      } finally {
        setLicenseChecked(true);
      }
    })();
  }, []);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const userPermissions = user?.permissions ?? [];
  const visibleNav = navItems.filter((item) => !item.permission || userPermissions.includes(item.permission));
  const initials = (user?.name ?? 'U')
    .split(' ')
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');

  if (window.location.hash.startsWith('#asset-detail')) {
    const assetId = new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('assetId') || '';
    if (!assetId) {
      return <div className="min-h-screen bg-vyapara-surface p-8 text-center font-inter text-sm text-red-700">Asset ID tidak valid</div>;
    }
    return (
      <ErrorBoundary label="Detail Aset">
        <AssetDetailWindow assetId={assetId} />
      </ErrorBoundary>
    );
  }

  if (window.location.hash.startsWith('#reseller-detail')) {
    const params = new URLSearchParams(window.location.hash.split('?')[1] ?? '');
    const resellerId = params.get('resellerId') || '';
    const tab = params.get('tab');
    if (!resellerId) {
      return <div className="min-h-screen bg-vyapara-surface p-8 text-center font-inter text-sm text-red-700">Reseller ID tidak valid</div>;
    }
    return (
      <ErrorBoundary label="Detail Reseller">
        <ResellerDetailWindow resellerId={resellerId} initialTab={tab === 'transactions' || tab === 'history' ? tab : 'detail'} />
      </ErrorBoundary>
    );
  }

  if (popupHash) {
    if (!popupCustomerId) {
      return <div className="min-h-screen bg-vyapara-surface p-8 text-center font-inter text-sm text-red-700">Customer ID tidak valid</div>;
    }
    return <CustomerTransactionWindow customerId={popupCustomerId} />;
  }

  if (!licenseChecked) {
    return (
      <div className="min-h-screen bg-vyapara-surface flex items-center justify-center font-inter">
        <p className="text-sm text-vyapara-secondary">Memuat lisensi…</p>
      </div>
    );
  }

  if (licenseStatus === 'unlicensed') {
    return <LicenseScreen onLicensed={() => setLicenseStatus('licensed')} />;
  }

  if (licenseStatus === 'revoked') {
    return <LicenseScreen revokedReason={licenseReason} />;
  }

  if (authIsLoading) {
    return (
      <div className="min-h-screen bg-vyapara-surface flex items-center justify-center font-inter">
        <div className="flex flex-col items-center gap-3">
          <img src={logoSrc(branding)} alt={branding.appName} className="h-14 w-auto opacity-90" />
          <p className="text-sm text-vyapara-secondary">Memuat sesi…</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <>
        <Login />
        {portalOpen && (
          <ErrorBoundary label="Portal Superadmin">
            <SuperAdminPortal onClose={() => setPortalOpen(false)} />
          </ErrorBoundary>
        )}
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-vyapara-text font-inter" style={{ ['--brand-primary' as any]: branding.primaryColor, ['--brand-sidebar' as any]: branding.sidebarColor, ['--brand-accent' as any]: branding.accentColor }}>
      <aside className="fixed left-0 top-0 bottom-0 w-64 flex flex-col text-white z-10" style={{ background: `linear-gradient(to bottom, ${branding.primaryColor} 0%, ${branding.sidebarColor} 100%)` }}>
        <div className="px-4 pt-5 pb-5">
          <div className="bg-white rounded-xl px-3 py-2.5 shadow-md">
            <img src={logoSrc(branding)} alt={branding.appName} className="h-9 w-auto mx-auto object-contain" />
          </div>
          <p className="text-center text-[9px] uppercase tracking-[0.25em] text-white/55 mt-2">{branding.tagline}</p>
        </div>

        <nav className="flex-1 px-3 space-y-1 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {visibleNav.map((item, index) => (
            <React.Fragment key={item.id}>
            {item.group !== visibleNav[index - 1]?.group && (
              <p className="px-4 pt-4 pb-1 text-[9px] font-semibold uppercase tracking-[0.22em] text-white/45" aria-hidden={!item.group}>
                {item.group ?? ''}
              </p>
            )}
            <button
              onClick={() => setCurrentView(item.id)}
              aria-current={currentView === item.id ? 'page' : undefined}
              title={item.label}
              className={`relative mx-1.5 w-[calc(100%-12px)] flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                currentView === item.id
                  ? 'bg-[var(--brand-accent)] text-white shadow-md ring-1 ring-white/10'
                  : 'text-white/75 hover:bg-white/10 hover:text-white'
              }`}
            >
              {currentView === item.id && (
                <span className="absolute -left-3 top-2 bottom-2 w-1.5 rounded-r-full bg-[var(--brand-accent)] shadow-[0_0_10px_rgba(255,143,0,.55)]" aria-hidden="true" />
              )}
              {item.icon}
              <span className="truncate">{item.label}</span>
            </button>
            </React.Fragment>
          ))}
        </nav>

        <div className="p-4 border-t border-white/10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-[#FF8F00] text-white text-sm font-bold flex items-center justify-center shrink-0">
              {initials}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-white truncate">{user?.name}</p>
              <p className="text-[10px] uppercase tracking-wider text-white/55">
                {user?.role === 'admin' ? 'Pemilik Toko' : user?.role}
              </p>
            </div>
          </div>
          <button
            onClick={() => setPasswordDialogOpen(true)}
            className="mt-3 w-full flex items-center gap-2 text-xs font-medium text-white/75 hover:text-white hover:bg-white/10 rounded-lg px-3 py-2 transition-colors"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="5" y="11" width="14" height="10" rx="2" />
              <path d="M8 11V7a4 4 0 018 0v4" />
            </svg>
            Ganti Password
          </button>
          <button
            onClick={() => {
              logout();
              setCurrentView('dashboard');
            }}
            className="mt-1 w-full flex items-center gap-2 text-xs font-medium text-red-200 hover:text-white hover:bg-red-500/20 rounded-lg px-3 py-2 transition-colors"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4" />
              <path d="M16 17l5-5-5-5M21 12H9" />
            </svg>
            Keluar
          </button>
        </div>
      </aside>

      <main className="ml-64 min-h-screen p-6 min-w-0">
        <ErrorBoundary resetKey={currentView} label={currentView}>
        {currentView === 'dashboard' && (
          <Dashboard userName={user?.name ?? 'Pengguna'} userRole={user?.role ?? 'viewer'} isOnline={isOnline} />
        )}
        {currentView === 'pos' && <POS />}
        {currentView === 'procurement' && <Procurement />}
        {currentView === 'finance' && <Finance />}
        {currentView === 'customer' && <Customer />}
        {currentView === 'reports' && <Reports />}
        {currentView === 'offline' && <OfflineSync />}
        {currentView === 'products' && <Products />}
        {currentView === 'printingOrders' && <PrintingOrders />}
        {currentView === 'returns' && <SalesReturns />}
        {currentView === 'adjustments' && <StockAdjustments />}
        {currentView === 'catalog' && <Catalog />}
        {currentView === 'kategori' && <Kategori />}
        {currentView === 'settings' && <Settings />}
        {currentView === 'supplier' && <Supplier />}
        {currentView === 'supplierInvoices' && <SupplierInvoices />}
        {currentView === 'purchaseReturns' && <PurchaseReturns />}
        {currentView === 'stockOpname' && <StockOpname />}
        {currentView === 'assetDashboard' && <AssetDashboard onNavigate={(view) => setCurrentView(view)} />}
        {currentView === 'inventoryValuation' && <InventoryValuation />}
        {currentView === 'inventoryDashboard' && <InventoryDashboard />}
        {currentView === 'productionUsage' && <ProductionUsage />}
        {currentView === 'stockInNonPO' && <StockInNonPO />}
        {currentView === 'stockOutGeneral' && <StockOutGeneral />}
        {currentView === 'usageReport' && <UsageReport />}
        {currentView === 'stockBahanBakuCetakan' && <StockBahanBakuCetakan />}
        {currentView === 'assetsOld' && <AssetRegister key="old" origin="OLD" />}
        {currentView === 'assetsNew' && <AssetRegister key="new" origin="NEW" />}
        {currentView === 'depreciation' && <DepreciationPage />}
        {currentView === 'assetMaintenance' && <MaintenancePage />}
        {currentView === 'assetDisposal' && <DisposalPage />}
        {currentView === 'assetReports' && <AssetReports />}
        </ErrorBoundary>
      </main>
      {passwordDialogOpen && (
        <ChangePasswordDialog forced={mustChangePassword} onClose={() => setPasswordDialogOpen(false)} />
      )}
      {portalOpen && (
          <ErrorBoundary label="Portal Superadmin">
            <SuperAdminPortal onClose={() => setPortalOpen(false)} />
          </ErrorBoundary>
        )}
    </div>
  );
}

export default App;
