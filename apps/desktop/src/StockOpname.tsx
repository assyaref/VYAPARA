/* src/StockOpname.tsx — Stok opname with HPP valuation snapshot, scan input, history and reports. */
import React, { useEffect, useState, useCallback, useRef } from 'react';
import useAuth from './authStore';
import ReasonDialog, { type ReasonRequest } from './ReasonDialog';
import { KpiCard, kpiIcons, money } from './commissionUi';
import { ErrorBanner, ExportButtons, SuccessBanner, exportReport, type Report } from './fixedAssets/assetShared';

const vyapara = (window as any).vyapara;

type Product = { id: string; name: string; stock: number; price: number; cost: number; unitName?: string | null; barcode?: string | null; sku?: string | null; categoryId?: string | null };
type Opname = {
  id: string; opnameNumber: string; opnameDate: string; location?: string | null;
  status: string; totalItemsCounted: number; totalItemsDifference: number;
  userName?: string | null; approvedByName?: string | null; notes?: string | null; createdAt: string;
  completedAt?: string | null; cancelReason?: string | null; totalValue?: number | null;
};
type OpnameItem = {
  id: string; opnameId: string; productId: string; productName: string; productCode?: string | null; categoryName?: string | null; unitName?: string | null;
  systemStock: number; physicalStock: number; difference: number; notes?: string | null; unitCost?: number | null; totalValue?: number | null; differenceValue?: number | null;
};
type OpnameValuation = {
  opname: Opname;
  items: OpnameItem[];
  summary: { totalSku: number; totalSystemQuantity: number; totalPhysicalQuantity: number; totalInventoryValue: number | null; totalDifferenceValue: number | null; overCount: number; shortCount: number; matchCount: number; hasCostSnapshot: boolean };
};
type Valuation = { totalItems: number; totalCostValue: number; totalRetailValue: number };

const idr = (n: number) => Math.round(n).toLocaleString('id-ID');
const fmtDate = (s: string | number | Date) => new Date(s).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
const STATUS_LABEL: Record<string, string> = { draft: 'Draft', in_progress: 'Sedang Dihitung', completed: 'Final', cancelled: 'Dibatalkan' };
const STATUS_CLS: Record<string, string> = {
  completed: 'bg-emerald-100 text-emerald-700', in_progress: 'bg-amber-100 text-amber-800', draft: 'bg-slate-100 text-slate-600', cancelled: 'bg-red-50 text-red-700',
};
const isOpen = (o: Opname | null | undefined) => Boolean(o && (o.status === 'draft' || o.status === 'in_progress'));

const StockOpname: React.FC = () => {
  const { user, isAuthenticated } = useAuth();
  const canWrite = (user?.permissions ?? []).includes('inventory:opname');
  const canAlert = (user?.permissions ?? []).includes('inventory:write');

  const [tab, setTab] = useState<'opname' | 'riwayat' | 'setelan'>('opname');
  const [valuation, setValuation] = useState<Valuation>({ totalItems: 0, totalCostValue: 0, totalRetailValue: 0 });
  const [opnames, setOpnames] = useState<Opname[]>([]);
  const [history, setHistory] = useState<Opname[]>([]);
  const [historyFilter, setHistoryFilter] = useState({ startDate: '', endDate: '', status: '' });
  const [activeId, setActiveId] = useState<string | null>(null);
  const [detail, setDetail] = useState<OpnameValuation | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<{ id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [reasonRequest, setReasonRequest] = useState<ReasonRequest | null>(null);
  const [reviseMode, setReviseMode] = useState(false);
  const [headerDraft, setHeaderDraft] = useState({ location: '', notes: '' });
  const [inputNonce, setInputNonce] = useState(0);

  const [newLocation, setNewLocation] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [scan, setScan] = useState('');
  const [pickProduct, setPickProduct] = useState('');
  const [physicalStock, setPhysicalStock] = useState('');
  const [itemNotes, setItemNotes] = useState('');
  const [bulkCategory, setBulkCategory] = useState('');
  const [itemCategoryFilter, setItemCategoryFilter] = useState('');
  const [itemSearch, setItemSearch] = useState('');
  const qtyRef = useRef<HTMLInputElement>(null);
  const scanRef = useRef<HTMLInputElement>(null);

  const [settingsProductId, setSettingsProductId] = useState('');
  const [minStock, setMinStock] = useState('');
  const [maxStock, setMaxStock] = useState('');
  const [reorderPoint, setReorderPoint] = useState('');
  const [alertEnabled, setAlertEnabled] = useState(true);

  const load = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    try {
      const [valRes, opRes, prodRes, catRes] = await Promise.all([
        vyapara.getInventoryValuation({ token: '' }),
        vyapara.opnameHistory({ token: '', limit: 30 }),
        vyapara.getProducts({ token: '', includeInactive: false }),
        vyapara.getCategories(),
      ]);
      if (valRes?.ok) setValuation(valRes.data);
      if (opRes?.ok) setOpnames(Array.isArray(opRes.data) ? opRes.data : []);
      if (prodRes?.ok) setProducts(Array.isArray(prodRes.data) ? prodRes.data : []);
      if (catRes?.ok) setCategories(Array.isArray(catRes.data) ? catRes.data : []);
    } catch (err: any) {
      setError(err.message || 'Gagal memuat data');
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => { void load(); }, [load]);

  const loadHistory = useCallback(async () => {
    if (!isAuthenticated) return;
    const res = await vyapara.opnameHistory({ token: '', limit: 500, startDate: historyFilter.startDate || undefined, endDate: historyFilter.endDate || undefined, status: historyFilter.status || undefined });
    if (res?.ok) setHistory(res.data ?? []);
    else setError(res?.error?.message ?? 'Gagal memuat riwayat');
  }, [isAuthenticated, historyFilter]);

  useEffect(() => { if (tab === 'riwayat') void loadHistory(); }, [tab, loadHistory]);

  const loadDetail = useCallback(async (opnameId: string) => {
    const res = await vyapara.opnameValuation({ token: '', opnameId, categoryId: itemCategoryFilter || undefined });
    if (res?.ok) setDetail(res.data);
    else setError(res?.error?.message ?? 'Gagal memuat item opname');
  }, [itemCategoryFilter]);

  useEffect(() => {
    if (activeId) void loadDetail(activeId);
    else setDetail(null);
  }, [activeId, loadDetail]);

  const run = async (fn: () => Promise<any>, fallback: string): Promise<any | null> => {
    setBusy(true);
    setError(null);
    try {
      const res = await fn();
      if (!res?.ok) throw new Error(res?.error?.message ?? fallback);
      return res.data ?? true;
    } catch (err: any) {
      setError(err.message || fallback);
      return null;
    } finally {
      setBusy(false);
    }
  };

  const createOpname = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canWrite) return;
    const created = await run(() => vyapara.createStockOpname({ token: '', location: newLocation.trim() || undefined, notes: newNotes.trim() || undefined }), 'Gagal membuat opname');
    if (created) {
      setNewLocation('');
      setNewNotes('');
      await load();
      setActiveId(created.id);
      setTimeout(() => scanRef.current?.focus(), 50);
    }
  };

  /** Barcode scanner / keyboard: exact barcode or SKU selects the product and jumps to the qty field. */
  const onScan = (e: React.FormEvent) => {
    e.preventDefault();
    const code = scan.trim().toLowerCase();
    if (!code) return;
    const found = products.find((p) => (p.barcode ?? '').toLowerCase() === code || (p.sku ?? '').toLowerCase() === code);
    if (!found) { setError(`Produk dengan barcode/SKU "${scan.trim()}" tidak ditemukan`); return; }
    setError(null);
    setPickProduct(found.id);
    const existing = detail?.items.find((i) => i.productId === found.id);
    setPhysicalStock(existing ? String(existing.physicalStock + 1) : '1');
    setScan('');
    setTimeout(() => qtyRef.current?.select(), 30);
  };

  const saveItem = async (productId: string, qty: number, notes?: string) => {
    if (!activeId) return false;
    if (!Number.isFinite(qty) || qty < 0) { setError('Stok fisik tidak valid'); return false; }
    const ok = await run(() => vyapara.saveOpnameItem({ token: '', opnameId: activeId, productId, physicalStock: qty, notes }), 'Gagal menyimpan item');
    if (ok) await loadDetail(activeId);
    return Boolean(ok);
  };

  const addItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pickProduct) { setError('Pilih produk'); return; }
    if (await saveItem(pickProduct, Number(physicalStock), itemNotes.trim() || undefined)) {
      setPickProduct('');
      setPhysicalStock('');
      setItemNotes('');
      scanRef.current?.focus();
    }
  };

  const bulkAdd = async () => {
    if (!activeId) return;
    const label = bulkCategory ? categories.find((c) => c.id === bulkCategory)?.name : 'semua kategori';
    if (!window.confirm(`Tambahkan semua produk aktif (${label}) yang belum ada di sesi ini? Stok fisik awal diisi sama dengan stok sistem — ubah sesuai hasil hitung.`)) return;
    const result = await run(() => vyapara.bulkAddOpnameItems({ token: '', opnameId: activeId, categoryId: bulkCategory || undefined }), 'Gagal menambah produk');
    if (result) { setNotice(`${result.added} produk ditambahkan ke sesi opname.`); await loadDetail(activeId); }
  };

  const removeItem = async (item: OpnameItem) => {
    if (!activeId || !window.confirm(`Hapus ${item.productName} dari sesi opname?`)) return;
    if (await run(() => vyapara.removeOpnameItem({ token: '', itemId: item.id }), 'Gagal menghapus item')) await loadDetail(activeId);
  };

  const completeOpname = async () => {
    if (!detail || !canWrite) return;
    const s = detail.summary;
    if (!window.confirm(`Finalisasi ${detail.opname.opnameNumber}?\n\n${s.totalSku} SKU • lebih ${s.overCount} • kurang ${s.shortCount} • sesuai ${s.matchCount}\nNilai persediaan (fisik × HPP): ${money(s.totalInventoryValue ?? 0)}\nNilai selisih: ${money(s.totalDifferenceValue ?? 0)}\n\nSelisih akan disesuaikan ke stok, HPP dikunci sebagai snapshot, dan opname tidak dapat diedit lagi.`)) return;
    const done = await run(() => vyapara.completeStockOpname({ token: '', opnameId: detail.opname.id }), 'Gagal menyelesaikan opname');
    if (done) { setNotice(`${detail.opname.opnameNumber} difinalisasi. Stok disesuaikan dan tercatat di riwayat pergerakan stok.`); await load(); await loadDetail(detail.opname.id); }
  };

  const cancelOpname = () => {
    if (!detail) return;
    setReasonRequest({
      title: `Batalkan ${detail.opname.opnameNumber}`,
      message: 'Sesi opname dibatalkan tanpa mengubah stok. Alasan tercatat di audit trail.',
      confirmLabel: 'Batalkan Opname',
      onConfirm: async (reason) => {
        const res = await vyapara.cancelOpname({ token: '', opnameId: detail.opname.id, reason });
        if (!res?.ok) throw new Error(res?.error?.message ?? 'Gagal membatalkan opname');
        setActiveId(null);
        setNotice('Sesi opname dibatalkan.');
        await load();
      },
    });
  };

  const openSession = (o: Opname, revise = false) => {
    setActiveId(o.id);
    setTab('opname');
    setReviseMode(revise);
    if (revise) setHeaderDraft({ location: o.location ?? '', notes: o.notes ?? '' });
  };

  const closeSession = () => { setActiveId(null); setReviseMode(false); };

  const startRevise = () => {
    if (!detail) return;
    setHeaderDraft({ location: detail.opname.location ?? '', notes: detail.opname.notes ?? '' });
    setReviseMode(true);
  };

  const saveHeader = async () => {
    if (!detail) return;
    const ok = await run(() => vyapara.updateOpname({ token: '', opnameId: detail.opname.id, location: headerDraft.location.trim() || null, notes: headerDraft.notes.trim() || null }), 'Gagal menyimpan info opname');
    if (ok) { setNotice('Info sesi opname diperbarui.'); await load(); await loadDetail(detail.opname.id); }
  };

  /** Completed opname: correcting a count applies only the delta to stock, with a mandatory reason. */
  const reviseItem = (it: OpnameItem, qty: number) => {
    if (!detail) return;
    if (!Number.isFinite(qty) || qty < 0) { setError('Stok fisik tidak valid'); setInputNonce((n) => n + 1); return; }
    const delta = qty - it.physicalStock;
    setReasonRequest({
      title: `Revisi ${it.productName}`,
      message: `Stok fisik ${it.physicalStock} → ${qty}. Stok produk akan ${delta > 0 ? 'bertambah' : 'berkurang'} ${Math.abs(delta)} dan tercatat sebagai pergerakan stok "Revisi opname ${detail.opname.opnameNumber}". Alasan tercatat di audit trail.`,
      confirmLabel: 'Simpan Revisi',
      onConfirm: async (reason) => {
        const res = await vyapara.reviseOpnameItem({ token: '', itemId: it.id, physicalStock: qty, reason });
        if (!res?.ok) { setError(res?.error?.message ?? 'Gagal merevisi item'); return; }
        setNotice(`${it.productName} direvisi. Stok disesuaikan ${delta > 0 ? '+' : ''}${delta}.`);
        await load();
        await loadDetail(detail.opname.id);
      },
    });
  };

  const doExport = async (format: 'pdf' | 'xlsx' | 'csv', opnameId?: string) => {
    try {
      const res = await vyapara.assetReport({
        token: '', type: 'stock-opname', opnameId,
        startDate: opnameId ? undefined : historyFilter.startDate || undefined,
        endDate: opnameId ? undefined : historyFilter.endDate || undefined,
        categoryId: opnameId ? itemCategoryFilter || undefined : undefined,
      });
      if (!res?.ok) throw new Error(res?.error?.message ?? 'Gagal membuat laporan');
      const message = await exportReport(res.data as Report, format);
      if (message) setError(message);
    } catch (err: any) { setError(err.message); }
  };

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canAlert) return;
    if (!settingsProductId) { setError('Pilih produk'); return; }
    const ok = await run(() => vyapara.upsertInventorySettings({
      token: '',
      productId: settingsProductId,
      minimumStock: minStock === '' ? undefined : Number(minStock),
      maximumStock: maxStock === '' ? undefined : Number(maxStock),
      reorderPoint: reorderPoint === '' ? undefined : Number(reorderPoint),
      isLowStockAlertEnabled: alertEnabled,
    }), 'Gagal menyimpan setelan');
    if (ok) { setMinStock(''); setMaxStock(''); setReorderPoint(''); setNotice('Setelan alarm stok disimpan.'); }
  };

  const inputCls = 'w-full px-3 py-2 text-sm border border-vyapara-border rounded-lg outline-none focus:ring-2 focus:ring-vyapara-blue';
  const labelCls = 'block text-[11px] font-semibold text-vyapara-secondary mb-1 uppercase tracking-wide';
  const tabCls = (activeTab: boolean) => `px-5 py-2.5 text-sm font-semibold rounded-full transition-colors ${activeTab ? 'bg-vyapara-navy text-white' : 'bg-vyapara-surface text-vyapara-secondary hover:bg-vyapara-light-blue'}`;
  const editable = isOpen(detail?.opname) && canWrite;
  const revising = reviseMode && canWrite && detail?.opname.status === 'completed';
  const visibleItems = (detail?.items ?? []).filter((i) => !itemSearch || `${i.productName} ${i.productCode ?? ''}`.toLowerCase().includes(itemSearch.toLowerCase()));
  const s = detail?.summary;

  const statusBadge = (status: string) => <span className={`inline-flex rounded-full px-2 py-1 text-[10px] font-bold ${STATUS_CLS[status] ?? 'bg-slate-100 text-slate-600'}`}>{STATUS_LABEL[status] ?? status}</span>;

  const sessionTable = (list: Opname[], withValue: boolean) => (
    <table className="w-full text-left text-sm">
      <thead className="bg-vyapara-surface border-b border-vyapara-border text-[10px] uppercase tracking-wider text-vyapara-secondary">
        <tr><th className="px-4 py-3">No.</th><th className="px-4 py-3">Tanggal</th><th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Item</th><th className="px-4 py-3 text-right">|Selisih|</th>{withValue && <th className="px-4 py-3 text-right">Nilai (HPP)</th>}<th className="px-4 py-3 text-right">Aksi</th></tr>
      </thead>
      <tbody className="divide-y divide-vyapara-border">
        {list.map((o) => (
          <tr key={o.id} className={activeId === o.id ? 'bg-vyapara-light-blue/40' : 'hover:bg-vyapara-surface/60'}>
            <td className="px-4 py-3 font-mono font-semibold text-vyapara-navy">{o.opnameNumber}</td>
            <td className="px-4 py-3 text-vyapara-secondary">{fmtDate(o.opnameDate)}{o.location ? ` • ${o.location}` : ''}</td>
            <td className="px-4 py-3">{statusBadge(o.status)}</td>
            <td className="px-4 py-3 text-right">{o.totalItemsCounted}</td>
            <td className="px-4 py-3 text-right">{o.totalItemsDifference}</td>
            {withValue && <td className="px-4 py-3 text-right tabular-nums">{o.totalValue === null || o.totalValue === undefined ? <span className="text-xs text-vyapara-secondary" title="Opname lama sebelum snapshot HPP tersedia">N/A</span> : money(o.totalValue)}</td>}
            <td className="px-4 py-3 text-right">
              <div className="flex justify-end gap-2">
                <button onClick={() => openSession(o)} className="text-xs font-semibold bg-vyapara-navy hover:bg-vyapara-blue text-white px-3 py-1.5 rounded-md">{isOpen(o) && canWrite ? 'Buka' : 'Lihat'}</button>
                {o.status === 'completed' && canWrite && (
                  <button onClick={() => openSession(o, true)} className="text-xs font-semibold border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 px-3 py-1.5 rounded-md">Edit</button>
                )}
              </div>
            </td>
          </tr>
        ))}
        {list.length === 0 && <tr><td colSpan={withValue ? 7 : 6} className="px-4 py-8 text-center text-sm text-vyapara-secondary">Belum ada sesi opname.</td></tr>}
      </tbody>
    </table>
  );

  return (
    <div className="min-h-screen bg-vyapara-surface text-vyapara-text font-inter">
      <header className="mb-6">
        <h1 className="text-3xl font-bold text-vyapara-navy mb-1">Opname Stok &amp; Valuasi</h1>
        <p className="text-vyapara-secondary">Cocokkan stok fisik vs sistem, hitung nilai modal persediaan (stok fisik × HPP), lalu tetapkan alarm stok menipis</p>
      </header>

      <ErrorBanner message={error} onClose={() => setError(null)} />
      <SuccessBanner message={notice} />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <div className="bg-white rounded-xl border border-vyapara-border shadow-sm p-5">
          <p className="text-[11px] uppercase tracking-wider text-vyapara-secondary font-semibold">Produk Aktif</p>
          <p className="text-2xl font-extrabold text-vyapara-navy mt-1">{valuation.totalItems}</p>
        </div>
        <div className="bg-white rounded-xl border border-vyapara-border shadow-sm p-5">
          <p className="text-[11px] uppercase tracking-wider text-vyapara-secondary font-semibold">Modal Persediaan Sistem (HPP)</p>
          <p className="text-2xl font-extrabold text-emerald-600 mt-1">Rp {idr(valuation.totalCostValue)}</p>
        </div>
        <div className="bg-white rounded-xl border border-vyapara-border shadow-sm p-5">
          <p className="text-[11px] uppercase tracking-wider text-vyapara-secondary font-semibold">Nilai Harga Jual (informasi, bukan modal)</p>
          <p className="text-2xl font-extrabold text-vyapara-blue mt-1">Rp {idr(valuation.totalRetailValue)}</p>
        </div>
      </div>

      <div className="flex gap-2 mb-6">
        <button className={tabCls(tab === 'opname')} onClick={() => setTab('opname')}>Opname Stok</button>
        <button className={tabCls(tab === 'riwayat')} onClick={() => setTab('riwayat')}>Riwayat Opname</button>
        <button className={tabCls(tab === 'setelan')} onClick={() => setTab('setelan')}>Setelan Alarm Stok</button>
      </div>

      {tab === 'opname' && (
        <div className="space-y-6">
          {!detail && (
            <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
              {canWrite && (
                <form onSubmit={createOpname} className="bg-white rounded-xl border border-vyapara-border shadow-sm p-5 space-y-3 h-fit">
                  <h2 className="font-bold text-vyapara-navy">Opname Baru</h2>
                  <div>
                    <label className={labelCls} htmlFor="opn-loc">Lokasi (opsional)</label>
                    <input id="opn-loc" value={newLocation} onChange={(e) => setNewLocation(e.target.value)} className={inputCls} placeholder="mis. Gudang utama / Area ATK" />
                  </div>
                  <div>
                    <label className={labelCls} htmlFor="opn-notes">Catatan</label>
                    <input id="opn-notes" value={newNotes} onChange={(e) => setNewNotes(e.target.value)} className={inputCls} placeholder="mis. Opname akhir bulan" />
                  </div>
                  <button type="submit" disabled={busy} className="w-full py-3 rounded-xl bg-vyapara-navy text-white font-semibold hover:bg-vyapara-blue disabled:opacity-60">{busy ? 'Membuat…' : 'Buat Sesi Opname'}</button>
                </form>
              )}
              <section className={`bg-white rounded-xl border border-vyapara-border shadow-sm overflow-hidden ${canWrite ? 'xl:col-span-2' : 'xl:col-span-3'}`}>
                <div className="p-4 border-b border-vyapara-border flex items-center justify-between">
                  <h2 className="font-bold text-vyapara-navy">Sesi Opname Terbaru</h2>
                  <span className="text-xs text-vyapara-secondary">{opnames.length} sesi</span>
                </div>
                {loading ? <div className="p-8 text-center text-sm text-vyapara-secondary">Memuat…</div> : sessionTable(opnames, true)}
              </section>
            </div>
          )}

          {detail && s && (
            <section className="bg-white rounded-xl border border-vyapara-border shadow-sm">
              <div className="p-4 border-b border-vyapara-border flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-bold text-vyapara-navy flex items-center gap-2">{detail.opname.opnameNumber} {statusBadge(detail.opname.status)}</h2>
                  <p className="text-xs text-vyapara-secondary">
                    {fmtDate(detail.opname.opnameDate)}{detail.opname.location ? ` • ${detail.opname.location}` : ''}{detail.opname.notes ? ` • ${detail.opname.notes}` : ''}
                    {detail.opname.completedAt ? ` • difinalisasi ${new Date(detail.opname.completedAt).toLocaleString('id-ID')} oleh ${detail.opname.approvedByName ?? '-'}` : ''}
                    {detail.opname.cancelReason ? ` • dibatalkan: ${detail.opname.cancelReason}` : ''}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <ExportButtons onExport={(f) => void doExport(f, detail.opname.id)} disabled={detail.items.length === 0} />
                  {detail.opname.status === 'completed' && canWrite && !revising && (
                    <button onClick={startRevise} className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100">Edit Opname</button>
                  )}
                  {revising && (
                    <button onClick={() => setReviseMode(false)} className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700">Selesai Edit</button>
                  )}
                  <button onClick={closeSession} className="rounded-lg border border-vyapara-border px-3 py-1.5 text-xs font-semibold text-vyapara-navy hover:bg-vyapara-light-blue">← Daftar Sesi</button>
                </div>
              </div>

              <div className="p-4 space-y-4">
                <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                  <KpiCard label="Total SKU" value={String(s.totalSku)} tone="navy" icon={kpiIcons.invoice} />
                  <KpiCard label="Kuantitas Fisik" value={s.totalPhysicalQuantity.toLocaleString('id-ID')} sub={`Sistem ${s.totalSystemQuantity.toLocaleString('id-ID')}`} tone="blue" icon={kpiIcons.sales} />
                  <KpiCard label="Modal Persediaan" value={s.totalInventoryValue === null ? 'N/A' : money(s.totalInventoryValue)} sub={detail.opname.status === 'completed' ? 'Snapshot HPP saat final' : 'Fisik × HPP terkini'} tone="green" icon={kpiIcons.store} />
                  <KpiCard label="Nilai Selisih" value={s.totalDifferenceValue === null ? 'N/A' : money(s.totalDifferenceValue)} sub="Selisih × HPP" tone={(s.totalDifferenceValue ?? 0) < 0 ? 'red' : 'purple'} icon={kpiIcons.commission} />
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <KpiCard label="Stok Lebih" value={String(s.overCount)} sub="Fisik > sistem" tone="green" icon={kpiIcons.paid} />
                  <KpiCard label="Stok Kurang" value={String(s.shortCount)} sub="Fisik < sistem" tone="red" icon={kpiIcons.outstanding} />
                  <KpiCard label="Stok Sesuai" value={String(s.matchCount)} sub="Tanpa selisih" tone="blue" icon={kpiIcons.paid} />
                </div>

                {revising && (
                  <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-3">
                    <p className="text-xs text-amber-800">
                      <strong>Mode edit opname final.</strong> Ubah stok fisik langsung di tabel lalu tekan Enter. Hanya selisih koreksinya yang diterapkan ke stok produk
                      (tercatat sebagai pergerakan stok “Revisi opname”), wajib disertai alasan. Stok sistem dan HPP snapshot saat finalisasi tidak berubah.
                    </p>
                    <div className="grid grid-cols-12 items-end gap-2">
                      <div className="col-span-12 md:col-span-4">
                        <label className={labelCls} htmlFor="opn-edit-loc">Lokasi</label>
                        <input id="opn-edit-loc" value={headerDraft.location} onChange={(e) => setHeaderDraft({ ...headerDraft, location: e.target.value })} className={`${inputCls} bg-white`} maxLength={120} />
                      </div>
                      <div className="col-span-12 md:col-span-6">
                        <label className={labelCls} htmlFor="opn-edit-notes">Catatan</label>
                        <input id="opn-edit-notes" value={headerDraft.notes} onChange={(e) => setHeaderDraft({ ...headerDraft, notes: e.target.value })} className={`${inputCls} bg-white`} maxLength={500} />
                      </div>
                      <button type="button" onClick={() => void saveHeader()} disabled={busy} className="col-span-12 md:col-span-2 py-2.5 rounded-lg bg-vyapara-navy hover:bg-vyapara-blue text-white text-sm font-semibold disabled:opacity-60">Simpan Info</button>
                    </div>
                  </div>
                )}

                {editable && (
                  <div className="grid grid-cols-1 gap-3 rounded-xl bg-vyapara-surface p-3 xl:grid-cols-12">
                    <form onSubmit={onScan} className="xl:col-span-3">
                      <label className={labelCls} htmlFor="opn-scan">Scan Barcode / SKU</label>
                      <input id="opn-scan" ref={scanRef} value={scan} onChange={(e) => setScan(e.target.value)} className={inputCls} placeholder="Scan lalu Enter" autoComplete="off" />
                    </form>
                    <form onSubmit={addItem} className="grid grid-cols-12 gap-2 items-end xl:col-span-9">
                      <div className="col-span-12 md:col-span-5">
                        <label className={labelCls} htmlFor="opn-item-prod">Produk</label>
                        <select id="opn-item-prod" value={pickProduct} onChange={(e) => setPickProduct(e.target.value)} className={inputCls} required>
                          <option value="">Pilih produk…</option>
                          {products.map((p) => <option key={p.id} value={p.id}>{p.name} (sistem: {p.stock} {p.unitName ?? 'pcs'})</option>)}
                        </select>
                      </div>
                      <div className="col-span-4 md:col-span-2">
                        <label className={labelCls} htmlFor="opn-item-qty">Fisik</label>
                        <input id="opn-item-qty" ref={qtyRef} type="number" min={0} step="any" value={physicalStock} onChange={(e) => setPhysicalStock(e.target.value)} className={inputCls} required />
                      </div>
                      <div className="col-span-8 md:col-span-3">
                        <label className={labelCls} htmlFor="opn-item-notes">Ket.</label>
                        <input id="opn-item-notes" value={itemNotes} onChange={(e) => setItemNotes(e.target.value)} className={inputCls} placeholder="opsional" />
                      </div>
                      <button type="submit" disabled={busy} className="col-span-12 md:col-span-2 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold disabled:opacity-60">Simpan</button>
                    </form>
                    <div className="flex flex-wrap items-end gap-2 xl:col-span-12">
                      <select value={bulkCategory} onChange={(e) => setBulkCategory(e.target.value)} className="rounded-lg border border-vyapara-border px-3 py-2 text-sm" aria-label="Kategori untuk tambah massal">
                        <option value="">Semua kategori</option>
                        {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </select>
                      <button type="button" onClick={bulkAdd} disabled={busy} className="rounded-lg border border-vyapara-border bg-white px-3 py-2 text-xs font-semibold text-vyapara-navy hover:bg-vyapara-light-blue disabled:opacity-50">+ Tambah Semua Produk</button>
                      <span className="text-[11px] text-vyapara-secondary">Fisik awal = stok sistem; ubah langsung di tabel. HPP dikunci saat finalisasi.</span>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap gap-2">
                  <input type="search" value={itemSearch} onChange={(e) => setItemSearch(e.target.value)} placeholder="Cari produk / kode…" className="rounded-lg border border-vyapara-border px-3 py-2 text-sm" aria-label="Cari item opname" />
                  <select value={itemCategoryFilter} onChange={(e) => setItemCategoryFilter(e.target.value)} className="rounded-lg border border-vyapara-border px-3 py-2 text-sm" aria-label="Filter kategori item">
                    <option value="">Semua kategori</option>
                    {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>

                <div className="max-h-[520px] overflow-auto rounded-xl border border-vyapara-border">
                  <table className="w-full text-sm">
                    <thead className="sticky top-0 bg-vyapara-surface text-[10px] uppercase tracking-wider text-vyapara-secondary">
                      <tr>
                        <th className="px-3 py-2 text-left">Kode</th><th className="px-3 py-2 text-left">Produk</th><th className="px-3 py-2 text-left">Kategori</th><th className="px-3 py-2 text-left">Satuan</th>
                        <th className="px-3 py-2 text-right">Sistem</th><th className="px-3 py-2 text-right">Fisik</th><th className="px-3 py-2 text-right">Selisih</th>
                        <th className="px-3 py-2 text-right">HPP</th><th className="px-3 py-2 text-right">Nilai Persediaan</th><th className="px-3 py-2 text-right">Nilai Selisih</th>{editable && <th className="px-3 py-2" />}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-vyapara-border">
                      {visibleItems.map((it) => (
                        <tr key={it.id} className="hover:bg-vyapara-surface/60">
                          <td className="px-3 py-2 font-mono text-xs">{it.productCode ?? '-'}</td>
                          <td className="px-3 py-2">{it.productName}{it.notes ? <span className="block text-[11px] text-vyapara-secondary">{it.notes}</span> : null}</td>
                          <td className="px-3 py-2 text-xs">{it.categoryName ?? '-'}</td>
                          <td className="px-3 py-2 text-xs">{it.unitName ?? 'pcs'}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{it.systemStock}</td>
                          <td className="px-3 py-2 text-right">
                            {editable ? (
                              <input
                                key={`${it.id}-${it.physicalStock}`}
                                type="number" min={0} step="any" defaultValue={it.physicalStock}
                                aria-label={`Stok fisik ${it.productName}`}
                                className="w-20 rounded-md border border-vyapara-border px-2 py-1 text-right text-sm"
                                onBlur={(e) => { const v = Number(e.target.value); if (e.target.value !== '' && v !== it.physicalStock) void saveItem(it.productId, v, it.notes ?? undefined); }}
                                onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
                              />
                            ) : revising ? (
                              <input
                                key={`${it.id}-${it.physicalStock}-${inputNonce}`}
                                type="number" min={0} step="any" defaultValue={it.physicalStock}
                                aria-label={`Revisi stok fisik ${it.productName}`}
                                className="w-20 rounded-md border border-amber-300 bg-amber-50 px-2 py-1 text-right text-sm"
                                onBlur={(e) => { const v = Number(e.target.value); if (e.target.value !== '' && v !== it.physicalStock) reviseItem(it, v); }}
                                onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
                              />
                            ) : <span className="tabular-nums">{it.physicalStock}</span>}
                          </td>
                          <td className={`px-3 py-2 text-right font-semibold tabular-nums ${it.difference < 0 ? 'text-red-600' : it.difference > 0 ? 'text-emerald-600' : ''}`}>{it.difference > 0 ? `+${it.difference}` : it.difference}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{it.unitCost === null || it.unitCost === undefined ? 'N/A' : money(it.unitCost)}</td>
                          <td className="px-3 py-2 text-right font-semibold tabular-nums text-vyapara-navy">{it.totalValue === null || it.totalValue === undefined ? 'N/A' : money(it.totalValue)}</td>
                          <td className={`px-3 py-2 text-right tabular-nums ${(it.differenceValue ?? 0) < 0 ? 'text-red-600' : ''}`}>{it.differenceValue === null || it.differenceValue === undefined ? 'N/A' : money(it.differenceValue)}</td>
                          {editable && <td className="px-3 py-2 text-right"><button type="button" onClick={() => void removeItem(it)} className="rounded-md border border-red-200 px-2 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-50" aria-label={`Hapus ${it.productName}`}>Hapus</button></td>}
                        </tr>
                      ))}
                      {visibleItems.length === 0 && <tr><td colSpan={editable ? 11 : 10} className="px-3 py-8 text-center text-vyapara-secondary text-xs">Belum ada item. Scan barcode, pilih produk, atau tambah semua produk.</td></tr>}
                    </tbody>
                  </table>
                </div>
                {!s.hasCostSnapshot && <p className="text-xs text-amber-700">Opname ini difinalisasi sebelum snapshot HPP tersedia, sehingga nilai modal historisnya tidak diketahui (tidak ditebak dari HPP saat ini).</p>}

                {editable && detail.items.length > 0 && (
                  <div className="flex flex-wrap gap-3">
                    <button onClick={completeOpname} disabled={busy} className="flex-1 py-3 rounded-xl bg-vyapara-red text-white font-semibold hover:brightness-110 disabled:opacity-60">{busy ? 'Memproses…' : 'Finalisasi Opname & Terapkan Selisih'}</button>
                    <button onClick={cancelOpname} disabled={busy} className="rounded-xl border border-vyapara-border px-5 py-3 text-sm font-semibold text-vyapara-navy hover:bg-vyapara-light-blue disabled:opacity-60">Batalkan Sesi</button>
                  </div>
                )}
              </div>
            </section>
          )}
        </div>
      )}

      {tab === 'riwayat' && (
        <section className="bg-white rounded-xl border border-vyapara-border shadow-sm overflow-hidden">
          <div className="p-4 border-b border-vyapara-border flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-wrap items-end gap-2">
              <label className={labelCls}>Dari<input type="date" className={`${inputCls} mt-1`} value={historyFilter.startDate} onChange={(e) => setHistoryFilter({ ...historyFilter, startDate: e.target.value })} /></label>
              <label className={labelCls}>Sampai<input type="date" className={`${inputCls} mt-1`} value={historyFilter.endDate} onChange={(e) => setHistoryFilter({ ...historyFilter, endDate: e.target.value })} /></label>
              <label className={labelCls}>Status
                <select className={`${inputCls} mt-1`} value={historyFilter.status} onChange={(e) => setHistoryFilter({ ...historyFilter, status: e.target.value })}>
                  <option value="">Semua</option><option value="completed">Final</option><option value="in_progress">Sedang Dihitung</option><option value="draft">Draft</option><option value="cancelled">Dibatalkan</option>
                </select>
              </label>
            </div>
            <ExportButtons onExport={(f) => void doExport(f)} disabled={history.length === 0} />
          </div>
          {sessionTable(history, true)}
        </section>
      )}

      {tab === 'setelan' && (
        <form onSubmit={saveSettings} className="bg-white rounded-xl border border-vyapara-border shadow-sm p-5 max-w-2xl space-y-4">
          <h2 className="font-bold text-vyapara-navy">Alarm Stok Menipis</h2>
          <p className="text-sm text-vyapara-secondary">Ketika stok terjual mencapai titik ini, produk akan ditandai pada daftar stok rendah di Dashboard.</p>
          <div>
            <label className={labelCls} htmlFor="set-prod">Produk *</label>
            <select id="set-prod" value={settingsProductId} onChange={(e) => setSettingsProductId(e.target.value)} className={inputCls} required>
              <option value="">Pilih produk…</option>
              {products.map((p) => <option key={p.id} value={p.id}>{p.name} (stok {p.stock})</option>)}
            </select>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className={labelCls} htmlFor="set-min">Stok Minimum</label>
              <input id="set-min" type="number" min={0} value={minStock} onChange={(e) => setMinStock(e.target.value)} className={inputCls} placeholder="10" />
            </div>
            <div>
              <label className={labelCls} htmlFor="set-max">Stok Maksimum</label>
              <input id="set-max" type="number" min={0} value={maxStock} onChange={(e) => setMaxStock(e.target.value)} className={inputCls} placeholder="100" />
            </div>
            <div>
              <label className={labelCls} htmlFor="set-rop">Titik Reorder</label>
              <input id="set-rop" type="number" min={0} value={reorderPoint} onChange={(e) => setReorderPoint(e.target.value)} className={inputCls} placeholder="5" />
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm font-medium">
            <input type="checkbox" checked={alertEnabled} onChange={(e) => setAlertEnabled(e.target.checked)} className="w-4 h-4 accent-vyapara-blue" />
            Aktifkan alarm stok menipis untuk produk ini
          </label>
          <button type="submit" disabled={busy} className="px-6 py-2.5 rounded-lg bg-vyapara-navy text-white text-sm font-semibold hover:bg-vyapara-blue disabled:opacity-60">{busy ? 'Menyimpan…' : 'Simpan Setelan'}</button>
        </form>
      )}

      {reasonRequest && <ReasonDialog request={reasonRequest} onClose={() => { setReasonRequest(null); setInputNonce((n) => n + 1); }} />}
    </div>
  );
};

export default StockOpname;
