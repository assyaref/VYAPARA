import React, { useState, useEffect, useCallback } from 'react';
import useAuth from './authStore';

const vyapara = (window as any).vyapara;

type PoItem = {
  id: string;
  purchaseOrderId: string;
  productId: string;
  productName: string;
  quantityOrdered: number;
  quantityReceived: number;
  unitPrice: number;
  subtotal: number;
  notes: string | null;
};

type PurchaseOrder = {
  id: string;
  poNumber: string;
  supplierId: string;
  supplierName: string;
  userId: string;
  userName: string;
  status: string;
  subtotal: number;
  taxAmount: number;
  totalAmount: number;
  notes: string | null;
  createdAt: number;
  updatedAt: number;
  items: PoItem[];
};

const purchaseStatusLabel = (status: string) => ({
  draft: 'Menunggu',
  partially_received: 'Diterima Sebagian',
  received: 'Selesai Diterima',
  cancelled: 'Dibatalkan',
}[status] ?? status);

const Procurement: React.FC = () => {
  const { isAuthenticated, user } = useAuth();
  const userPermissions = user?.permissions ?? [];
  const canWrite = userPermissions.includes('procurement:write');

  const [view, setView] = useState<'list' | 'create' | 'detail' | 'edit'>('list');
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedPo, setSelectedPo] = useState<PurchaseOrder | null>(null);
  const [receiveQty, setReceiveQty] = useState<Record<string, string>>({});
  const [receiveNotes, setReceiveNotes] = useState('');
  const [formData, setFormData] = useState<any>({
    supplierId: '',
    items: [{ productId: '', quantity: '', unitPrice: '' }],
    notes: '',
  });
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);

  const loadSuppliers = useCallback(async () => {
    const result = await vyapara.getSuppliers({ token: '', limit: 1000 });
    if (result.ok) {
      setSuppliers(result.data);
    }
  }, []);

  const loadProducts = useCallback(async () => {
    const result = await vyapara.getProducts({ token: '', includeInactive: false });
    if (result.ok) {
      setProducts(result.data);
    }
  }, []);

  const loadPurchaseOrders = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    setError(null);
    try {
      const result = await vyapara.getPurchaseOrders({
        token: '',
        status: statusFilter === 'all' ? undefined : statusFilter,
        search: search || undefined,
        limit: 500,
      });
      if (result.ok) {
        setPurchaseOrders(result.data);
      } else {
        setError(result.error.message);
      }
    } catch (err: any) {
      setError(err.message || 'Gagal memuat purchase order');
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, search, statusFilter]);

  useEffect(() => {
    loadSuppliers();
    loadProducts();
  }, [loadSuppliers, loadProducts]);

  useEffect(() => {
    loadPurchaseOrders();
  }, [loadPurchaseOrders]);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const items = formData.items
        .filter((it: any) => it.productId && it.quantity && it.unitPrice)
        .map((it: any) => ({
          productId: it.productId,
          quantity: parseInt(it.quantity, 10),
          unitPrice: parseInt(it.unitPrice, 10),
        }));
      if (items.length === 0) {
        setError('Minimal satu item wajib diisi');
        return;
      }
      const request = {
        token: '',
        supplierId: formData.supplierId,
        items,
        notes: formData.notes || undefined,
      };
      const result = view === 'edit' && selectedPo
        ? await vyapara.updatePurchaseOrder({ ...request, id: selectedPo.id })
        : await vyapara.createPurchaseOrder(request);
      if (result.ok) {
        setView('list');
        setSelectedPo(null);
        setFormData({ supplierId: '', items: [{ productId: '', quantity: '', unitPrice: '' }], notes: '' });
        await loadPurchaseOrders();
      } else {
        setError(result.error.message);
      }
    } catch (err: any) {
      setError(err.message || 'Gagal menyimpan purchase order');
    }
  };

  const loadPurchaseOrder = async (po: PurchaseOrder): Promise<PurchaseOrder> => {
    const result = await vyapara.getPurchaseOrder({ token: '', id: po.id });
    if (!result?.ok || !result.data) {
      throw new Error(result?.error?.message || 'Gagal memuat detail PO');
    }
    return result.data;
  };

  const handleView = async (po: PurchaseOrder) => {
    setError(null);
    try {
      const full = await loadPurchaseOrder(po);
      setReceiveQty(Object.fromEntries(
        full.items.map((item) => [item.id, String(Math.max(0, item.quantityOrdered - item.quantityReceived))]),
      ));
      setReceiveNotes('');
      setSelectedPo(full);
      setView('detail');
    } catch (err: any) {
      setError(err.message || 'Gagal memuat detail PO');
    }
  };

  const handleEdit = async (po: PurchaseOrder) => {
    setError(null);
    try {
      const full = await loadPurchaseOrder(po);
      if (full.status !== 'draft' || full.items.some((item) => item.quantityReceived > 0)) {
        setError('Hanya purchase order draft yang belum diterima yang dapat diubah');
        return;
      }
      setSelectedPo(full);
      setFormData({
        supplierId: full.supplierId,
        items: full.items.map((item) => ({
          productId: item.productId,
          quantity: String(item.quantityOrdered),
          unitPrice: String(item.unitPrice),
        })),
        notes: full.notes || '',
      });
      setView('edit');
    } catch (err: any) {
      setError(err.message || 'Gagal memuat purchase order untuk diedit');
    }
  };

  const handleReceive = async (po: PurchaseOrder) => {
    setError(null);
    try {
      const full = await loadPurchaseOrder(po);
      const seed: Record<string, string> = {};
      for (const it of full.items ?? []) seed[it.id] = String(Math.max(0, it.quantityOrdered - it.quantityReceived));
      setReceiveQty(seed);
      setReceiveNotes('');
      setSelectedPo(full);
      setView('detail');
    } catch (err: any) {
      setError(err.message || 'Gagal memuat detail PO');
    }
  };

  const handleReceiveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPo) return;
    setError(null);
    try {
      const items = selectedPo.items
        .map((it) => ({ purchaseOrderItemId: it.id, productId: it.productId, quantity: parseInt(receiveQty[it.id] ?? '0', 10) || 0 }))
        .filter((it) => it.quantity > 0);
      if (items.length === 0) {
        setError('Minimal satu item wajib diisi');
        return;
      }
      const result = await vyapara.receiveGoods({
        token: '',
        purchaseOrderId: selectedPo.id,
        items,
        notes: receiveNotes.trim() || undefined,
      });
      if (result.ok) {
        setFormData({ supplierId: '', items: [{ productId: '', quantity: '', unitPrice: '' }], notes: '' });
        setReceiveQty({});
        setReceiveNotes('');
        setSelectedPo(null);
        setView('list');
        await loadPurchaseOrders();
      } else {
        setError(result.error.message);
      }
    } catch (err: any) {
      setError(err.message || 'Gagal menerima barang');
    }
  };

  const handleCancel = async (id: string) => {
    if (!confirm('Yakin ingin membatalkan purchase order ini?')) return;
    setError(null);
    try {
      const result = await vyapara.cancelPurchaseOrder({ token: '', id });
      if (result.ok) {
        if (selectedPo?.id === id) {
          setSelectedPo(null);
          setView('list');
        }
        await loadPurchaseOrders();
      } else {
        setError(result.error.message);
      }
    } catch (err: any) {
      setError(err.message || 'Gagal membatalkan purchase order');
    }
  };

  const pendingCount = purchaseOrders.filter((po) => ['draft', 'partially_received'].includes(po.status)).length;
  const receivedCount = purchaseOrders.filter((po) => po.status === 'received').length;
  const purchaseTotal = purchaseOrders.reduce((sum, po) => sum + po.totalAmount, 0);

  return (
    <div className="min-h-screen bg-vyapara-surface text-vyapara-text font-inter">
      <header className="mb-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-vyapara-navy mb-2">Manajemen Pembelian</h1>
          <p className="text-vyapara-secondary">Purchase order, penerimaan barang, dan retur pembelian</p>
        </div>
        {canWrite && (
          <button
            onClick={() => {
              setFormData({ supplierId: '', items: [{ productId: '', quantity: '', unitPrice: '' }], notes: '' });
              setSelectedPo(null);
              setView('create');
            }}
            className="bg-vyapara-navy hover:bg-vyapara-blue text-white px-6 py-2 rounded-lg font-medium transition-colors"
          >
            Tambah Purchase Order
          </button>
        )}
      </header>

      {error && (
        <div className="mb-4 p-4 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm">
          {error}
        </div>
      )}

      {view === 'list' && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
          {[
            { label: 'Perlu Tindak Lanjut', value: pendingCount.toLocaleString('id-ID'), detail: 'PO menunggu / penerimaan parsial', tone: 'text-amber-700 bg-amber-50' },
            { label: 'Selesai Diterima', value: receivedCount.toLocaleString('id-ID'), detail: 'PO sudah diterima penuh', tone: 'text-emerald-700 bg-emerald-50' },
            { label: 'Nilai PO Ditampilkan', value: `Rp ${purchaseTotal.toLocaleString('id-ID')}`, detail: `${purchaseOrders.length} purchase order`, tone: 'text-vyapara-navy bg-vyapara-light-blue/40' },
          ].map((card) => (
            <div key={card.label} className="rounded-xl border border-vyapara-border bg-white p-4 shadow-sm">
              <p className="text-xs font-semibold uppercase tracking-wide text-vyapara-secondary">{card.label}</p>
              <p className={`mt-2 text-xl font-bold ${card.tone.split(' ')[0]}`}>{card.value}</p>
              <p className="mt-1 text-xs text-vyapara-secondary">{card.detail}</p>
            </div>
          ))}
        </div>
      )}

      {(view === 'create' || view === 'edit') && canWrite && (
        <div className="bg-white rounded-xl shadow-sm border border-vyapara-border p-6 mb-8">
          <h2 className="text-xl font-bold text-vyapara-navy mb-1">
            {view === 'edit' ? `Edit Purchase Order · ${selectedPo?.poNumber}` : 'Buat Purchase Order'}
          </h2>
          {view === 'edit' && <p className="mb-4 text-sm text-vyapara-secondary">Perubahan hanya dapat disimpan selama PO masih berstatus draft dan belum ada barang diterima.</p>}
          <form onSubmit={handleCreateSubmit} className="space-y-4">
            <div className="space-y-5">
              <div className="max-w-2xl">
                <label className="block text-sm font-medium text-vyapara-secondary mb-1">Pemasok *</label>
                <select
                  value={formData.supplierId}
                  onChange={(e) => setFormData({ ...formData, supplierId: e.target.value })}
                  required
                  className="w-full px-4 py-2 border border-vyapara-border rounded-lg focus:ring-2 focus:ring-vyapara-blue outline-none"
                >
                  <option value="">Pilih pemasok</option>
                  {view === 'edit' && selectedPo && !suppliers.some((supplier) => supplier.id === selectedPo.supplierId) && (
                    <option value={selectedPo.supplierId}>{selectedPo.supplierName} (nonaktif)</option>
                  )}
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>{s.code} - {s.name}</option>
                  ))}
                </select>
              </div>
              <section aria-labelledby="purchase-items-heading" className="rounded-xl border border-vyapara-border">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-vyapara-border px-4 py-3">
                  <div>
                    <h3 id="purchase-items-heading" className="text-sm font-bold text-vyapara-navy">Item Purchase Order</h3>
                    <p className="mt-0.5 text-xs text-vyapara-secondary">Pilih produk, jumlah, dan harga satuan.</p>
                  </div>
                  <span className="rounded-full bg-vyapara-light-blue/50 px-2.5 py-1 text-xs font-semibold text-vyapara-navy">
                    {formData.items.length} item
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[700px] table-fixed text-left">
                    <colgroup>
                      <col className="w-[52%]" />
                      <col className="w-[14%]" />
                      <col className="w-[24%]" />
                      <col className="w-[10%]" />
                    </colgroup>
                    <thead className="bg-vyapara-surface text-[11px] uppercase tracking-wide text-vyapara-secondary">
                      <tr>
                        <th className="px-4 py-2.5 font-semibold">Produk</th>
                        <th className="px-3 py-2.5 font-semibold">Qty</th>
                        <th className="px-3 py-2.5 font-semibold">Harga Satuan (Rp)</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-vyapara-border">
                      {formData.items.map((item: any, idx: number) => (
                        <tr key={idx} className="align-top">
                          <td className="px-3 py-2">
                            <select
                              value={item.productId}
                              onChange={(e) => {
                                const items = [...formData.items];
                                items[idx] = { ...items[idx], productId: e.target.value };
                                setFormData({ ...formData, items });
                              }}
                              className="w-full min-w-0 rounded-lg border border-vyapara-border bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-vyapara-blue"
                              aria-label={`Produk item ${idx + 1}`}
                            >
                              <option value="">Pilih produk</option>
                              {view === 'edit' && selectedPo?.items
                                .filter((poItem) => poItem.productId === item.productId && !products.some((product) => product.id === poItem.productId))
                                .map((poItem) => (
                                  <option key={poItem.productId} value={poItem.productId}>{poItem.productName} (nonaktif)</option>
                                ))}
                              {products.map((p) => (
                                <option key={p.id} value={p.id}>{p.sku || p.barcode || p.id} - {p.name}</option>
                              ))}
                            </select>
                          </td>
                          <td className="px-2 py-2">
                            <input
                              type="number"
                              min="1"
                              step="1"
                              value={item.quantity}
                              onChange={(e) => {
                                const items = [...formData.items];
                                items[idx] = { ...items[idx], quantity: e.target.value };
                                setFormData({ ...formData, items });
                              }}
                              className="w-full min-w-0 rounded-lg border border-vyapara-border px-3 py-2 text-right text-sm outline-none focus:ring-2 focus:ring-vyapara-blue"
                              placeholder="Qty"
                              aria-label={`Jumlah item ${idx + 1}`}
                            />
                          </td>
                          <td className="px-2 py-2">
                            <input
                              type="number"
                              min="0"
                              step="1"
                              value={item.unitPrice}
                              onChange={(e) => {
                                const items = [...formData.items];
                                items[idx] = { ...items[idx], unitPrice: e.target.value };
                                setFormData({ ...formData, items });
                              }}
                              className="w-full min-w-0 rounded-lg border border-vyapara-border px-3 py-2 text-right text-sm outline-none focus:ring-2 focus:ring-vyapara-blue"
                              placeholder="Harga"
                              aria-label={`Harga satuan item ${idx + 1}`}
                            />
                          </td>
                          <td className="px-3 py-2 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                const items = [...formData.items];
                                items.splice(idx, 1);
                                if (items.length === 0) items.push({ productId: '', quantity: '', unitPrice: '' });
                                setFormData({ ...formData, items });
                              }}
                              className="rounded-lg px-2.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
                              aria-label={`Hapus item ${idx + 1}`}
                            >
                              Hapus
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="border-t border-vyapara-border p-3">
                  <button
                    type="button"
                    onClick={() => {
                      setFormData({ ...formData, items: [...formData.items, { productId: '', quantity: '', unitPrice: '' }] });
                    }}
                    className="w-full rounded-lg border border-dashed border-vyapara-blue/50 px-4 py-2.5 text-sm font-semibold text-vyapara-blue hover:bg-vyapara-blue/5"
                  >
                    + Tambah Item
                  </button>
                </div>
              </section>
              <div className="max-w-2xl">
                <label className="block text-sm font-medium text-vyapara-secondary mb-1">Catatan</label>
                <textarea
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  rows={2}
                  className="w-full px-4 py-2 border border-vyapara-border rounded-lg focus:ring-2 focus:ring-vyapara-blue outline-none"
                />
              </div>
            </div>
            <div className="flex justify-end gap-3 pt-4">
              <button
                type="button"
                onClick={() => setView(view === 'edit' ? 'detail' : 'list')}
                className="px-6 py-2 border border-vyapara-border rounded-lg text-vyapara-secondary hover:bg-vyapara-surface font-medium"
              >
                {view === 'edit' ? 'Kembali ke Detail' : 'Batal'}
              </button>
              <button type="submit" className="px-6 py-2 bg-vyapara-navy hover:bg-vyapara-blue text-white rounded-lg font-medium transition-colors">
                {view === 'edit' ? 'Simpan Perubahan' : 'Simpan Purchase Order'}
              </button>
            </div>
          </form>
        </div>
      )}

      {view === 'list' && (
        <div className="bg-white rounded-xl shadow-sm border border-vyapara-border overflow-hidden">
          <div className="p-6 border-b border-vyapara-border flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex-1">
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Cari nomor PO atau pemasok..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="px-4 py-2 border border-vyapara-border rounded-lg focus:ring-2 focus:ring-vyapara-blue outline-none w-full sm:w-auto max-w-xs"
                />
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="px-4 py-2 border border-vyapara-border rounded-lg focus:ring-2 focus:ring-vyapara-blue outline-none bg-vyapara-surface"
                >
                  <option value="all">Semua Status</option>
                  <option value="draft">Draft</option>
                  <option value="partially_received">Parsial Terima</option>
                  <option value="received">Terima</option>
                  <option value="cancelled">Dibatalkan</option>
                </select>
              </div>
              <div className="text-sm text-vyapara-secondary mt-2">
                {purchaseOrders.length} purchase order ditemukan
              </div>
            </div>
          </div>
          {loading ? (
            <div className="p-8 text-center text-vyapara-secondary">Memuat data pembelian...</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-vyapara-surface border-b border-vyapara-border">
                  <tr>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary">Nomor PO</th>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary">Pemasok</th>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary">Total</th>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary">Status</th>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary">Tanggal</th>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-vyapara-border">
                  {purchaseOrders.map((po) => (
                    <tr key={po.id} className="hover:bg-vyapara-surface/50 transition-colors">
                      <td className="px-6 py-4 whitespace-nowrap font-mono text-sm">{po.poNumber}</td>
                      <td className="px-6 py-4 text-sm">{po.supplierName}</td>
                      <td className="px-6 py-4 text-sm font-medium">
                        {po.totalAmount.toLocaleString('id-ID')}
                      </td>
                      <td className="px-6 py-4 text-sm">
                        <span
                          className={`inline-flex px-2 py-1 rounded-full text-xs font-medium ${
                            po.status === 'received'
                              ? 'bg-green-100 text-green-700'
                              : po.status === 'partially_received'
                                ? 'bg-blue-100 text-blue-700'
                                : po.status === 'cancelled'
                                  ? 'bg-red-100 text-red-700'
                                  : 'bg-gray-100 text-gray-700'
                          }`}
                        >
                          {purchaseStatusLabel(po.status)}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-sm">
                        {new Date(po.createdAt).toLocaleDateString('id-ID')}
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => void handleView(po)}
                            className="p-2 text-vyapara-blue hover:bg-vyapara-blue/10 rounded-lg"
                            title="Lihat detail PO"
                            aria-label={`Lihat detail ${po.poNumber}`}
                          >
                            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                              <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
                              <circle cx="12" cy="12" r="3" />
                            </svg>
                          </button>
                          {canWrite && po.status === 'draft' && (
                            <button
                              onClick={() => void handleEdit(po)}
                              className="p-2 text-vyapara-navy hover:bg-vyapara-navy/10 rounded-lg"
                              title="Edit PO"
                              aria-label={`Edit ${po.poNumber}`}
                            >
                              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                                <path d="M12 20h9" />
                                <path d="M16.5 3.5a2.121 2.121 0 013 3L8 18l-4 1 1-4 11.5-11.5z" />
                              </svg>
                            </button>
                          )}
                          {canWrite && po.status === 'draft' && (
                            <button
                              onClick={() => handleCancel(po.id)}
                              className="p-2 text-red-600 hover:bg-red-50 rounded-lg"
                              title="Batalkan"
                            >
                              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                                <path d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                              </svg>
                            </button>
                          )}
                          {canWrite && (po.status === 'draft' || po.status === 'partially_received') && (
                            <button
                              onClick={() => handleReceive(po)}
                              className="p-2 text-vyapara-navy hover:bg-vyapara-navy/10 rounded-lg"
                              title="Terima Barang"
                            >
                              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                                <path d="M5 13l4 4L19 7" />
                              </svg>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {purchaseOrders.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-6 py-8 text-center text-vyapara-secondary">
                        Belum ada data purchase order
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {view === 'detail' && selectedPo && (
        <div className="max-w-4xl mx-auto mb-8">
          <div className="bg-white rounded-xl shadow-sm border border-vyapara-border p-6 mb-6">
            <div className="mb-4 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <h2 className="text-xl font-bold text-vyapara-navy mb-1">
                  {selectedPo.poNumber}
                </h2>
                <p className="text-vyapara-secondary text-sm">
                  {selectedPo.supplierName} • {purchaseStatusLabel(selectedPo.status)}
                </p>
                <p className="mt-1 text-xs text-vyapara-secondary">
                  Dibuat {new Date(selectedPo.createdAt).toLocaleString('id-ID')} oleh {selectedPo.userName}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => { setSelectedPo(null); setView('list'); }}
                  className="rounded-lg border border-vyapara-border px-4 py-2 text-sm font-medium text-vyapara-secondary hover:bg-vyapara-surface"
                >
                  Kembali ke Daftar
                </button>
                {canWrite && selectedPo.status === 'draft' && (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleEdit(selectedPo)}
                      className="rounded-lg bg-vyapara-navy px-4 py-2 text-sm font-medium text-white hover:bg-vyapara-blue"
                    >
                      Edit PO
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCancel(selectedPo.id)}
                      className="rounded-lg bg-red-100 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-200"
                    >
                      Batalkan PO
                    </button>
                  </>
                )}
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-vyapara-surface border-b border-vyapara-border">
                  <tr>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary">Produk</th>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary text-right">Qty Pesan</th>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary text-right">Qty Terima</th>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary text-right">Harga Satuan</th>
                    <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary text-right">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-vyapara-border">
                  {selectedPo.items.map((item) => (
                    <tr key={item.id} className="hover:bg-vyapara-surface/50 transition-colors">
                      <td className="px-6 py-4 text-sm">{item.productName}</td>
                      <td className="px-6 py-4 text-sm text-right">{item.quantityOrdered}</td>
                      <td className="px-6 py-4 text-sm text-right font-medium">
                        {item.quantityReceived}
                      </td>
                      <td className="px-6 py-4 text-sm text-right">
                        {item.unitPrice.toLocaleString('id-ID')}
                      </td>
                      <td className="px-6 py-4 text-sm text-right font-medium">
                        {Math.round(item.quantityOrdered * item.unitPrice).toLocaleString('id-ID')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-4 flex flex-col gap-3 border-t border-vyapara-border pt-4 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-vyapara-secondary">Catatan</p>
                <p className="mt-1 whitespace-pre-wrap text-sm text-vyapara-text">{selectedPo.notes || 'Tidak ada catatan.'}</p>
              </div>
              <div className="min-w-48 text-right">
                <p className="text-xs text-vyapara-secondary">Total Purchase Order</p>
                <p className="mt-1 text-xl font-extrabold text-vyapara-navy">Rp {selectedPo.totalAmount.toLocaleString('id-ID')}</p>
              </div>
            </div>
          </div>

          {canWrite && ['draft', 'partially_received'].includes(selectedPo.status) && (
            <div className="bg-white rounded-xl shadow-sm border border-vyapara-border p-6">
              <h3 className="text-lg font-bold text-vyapara-navy mb-4">Terima Barang</h3>
              <form onSubmit={handleReceiveSubmit} className="space-y-4">
                <div className="grid grid-cols-3 gap-2">
                  {selectedPo.items.map((item) => (
                    <div key={item.id}>
                      <label className="block text-xs font-medium text-vyapara-secondary mb-1">
                        {item.productName}
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={item.quantityOrdered - item.quantityReceived}
                        value={receiveQty[item.id] ?? String(Math.max(0, item.quantityOrdered - item.quantityReceived))}
                        onChange={(e) => setReceiveQty({ ...receiveQty, [item.id]: e.target.value })}
                        className="w-full px-4 py-2 border border-vyapara-border rounded-lg focus:ring-2 focus:ring-vyapara-blue outline-none"
                        placeholder="0"
                      />
                    </div>
                  ))}
                </div>
                <div>
                  <label className="block text-sm font-medium text-vyapara-secondary mb-1">Catatan Penerimaan</label>
                  <textarea
                    value={receiveNotes}
                    onChange={(e) => setReceiveNotes(e.target.value)}
                    rows={2}
                    className="w-full px-4 py-2 border border-vyapara-border rounded-lg focus:ring-2 focus:ring-vyapara-blue outline-none"
                  />
                </div>
                <div className="flex justify-end gap-3 pt-4">
                  <button
                    type="button"
                    onClick={() => setView('list')}
                    className="px-6 py-2 border border-vyapara-border rounded-lg text-vyapara-secondary hover:bg-vyapara-surface font-medium"
                  >
                    Batal
                  </button>
                  <button type="submit" className="px-6 py-2 bg-vyapara-navy hover:bg-vyapara-blue text-white rounded-lg font-medium transition-colors">
                    Konfirmasi Penerimaan
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default Procurement;
