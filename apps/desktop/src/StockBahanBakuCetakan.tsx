import React, { useState, useEffect } from 'react';

type Unit = { id: string; name: string };
type Product = { id: string; name: string; stock: number; cost: number | null; unitId: string | null; unitName?: string | null; itemType: string };

const inputCls = 'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500';

export default function StockBahanBakuCetakan() {
  const [products, setProducts] = useState<Product[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ name: '', cost: '', stock: '', unitId: '', minimumStock: '' });

  const load = async () => {
    const res = await (window as any).vyapara.getProducts({ token: '', includeInactive: false });
    if (res?.ok) {
      setProducts(res.data.filter((p: Product) => p.itemType === 'production' || p.itemType === 'both'));
    }
    const u = await (window as any).vyapara.getUnits?.();
    if (u?.ok) setUnits(u.data);
  };

  useEffect(() => { load(); }, []);

  const openNew = () => {
    setEditing(null);
    setForm({ name: '', cost: '', stock: '', unitId: '', minimumStock: '' });
    setError(null);
    setFormOpen(true);
  };

  const openEdit = (p: Product) => {
    setEditing(p);
    setForm({ name: p.name, cost: p.cost != null ? String(p.cost) : '', stock: String(p.stock), unitId: p.unitId ?? '', minimumStock: '' });
    setError(null);
    setFormOpen(true);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const base = {
      name: form.name.trim(),
      cost: form.cost ? Math.max(0, Math.round(Number(form.cost))) : undefined,
      stock: Math.max(0, Math.round(Number(form.stock) || 0)),
      unitId: form.unitId || undefined,
      itemType: 'production' as const,
      price: 0,
    };
    try {
      let productId: string;
      if (editing) {
        const res = await (window as any).vyapara.updateProduct({ token: '', id: editing.id, ...base });
        if (!res?.ok) throw new Error(res?.error?.message ?? 'Gagal menyimpan');
        productId = editing.id;
      } else {
        const res = await (window as any).vyapara.createProduct({ token: '', ...base });
        if (!res?.ok) throw new Error(res?.error?.message ?? 'Gagal menyimpan');
        productId = res.data.id;
      }
      if (form.minimumStock !== '') {
        await (window as any).vyapara.upsertInventorySettings({ token: '', productId, minimumStock: Math.max(0, Number(form.minimumStock) || 0) });
      }
      setFormOpen(false);
      await load();
    } catch (err: any) {
      setError(err.message || 'Gagal menyimpan');
    } finally {
      setSaving(false);
    }
  };

  const deactivate = async (p: Product) => {
    if (!window.confirm(`Nonaktifkan "${p.name}"?`)) return;
    await (window as any).vyapara.deactivateProduct({ token: '', id: p.id });
    await load();
  };

  const filtered = products.filter((p) => p.name.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-slate-800">Stok Bahan Baku Cetakan</h1>
        <button onClick={openNew} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700">
          + Tambah Bahan
        </button>
      </div>
      <div className="relative">
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari bahan..." className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm" />
      </div>
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs font-semibold text-slate-600">
            <tr>
              <th className="px-4 py-3">Nama Bahan</th>
              <th className="px-4 py-3">Harga Beli</th>
              <th className="px-4 py-3">Stok (QTY)</th>
              <th className="px-4 py-3">Satuan</th>
              <th className="px-4 py-3 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((p) => (
              <tr key={p.id} className="border-t border-slate-100">
                <td className="px-4 py-3 font-medium">{p.name}</td>
                <td className="px-4 py-3">{p.cost != null ? `Rp ${p.cost.toLocaleString('id-ID')}` : '-'}</td>
                <td className="px-4 py-3">{p.stock}</td>
                <td className="px-4 py-3">{p.unitName ?? '-'}</td>
                <td className="px-4 py-3 text-right">
                  <button onClick={() => openEdit(p)} className="mr-2 text-blue-600 hover:text-blue-800">Edit</button>
                  <button onClick={() => deactivate(p)} className="text-red-600 hover:text-red-800">Hapus</button>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-400">Belum ada bahan baku cetakan</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form onSubmit={submit} className="w-full max-w-md rounded-xl bg-white p-6 space-y-4">
            <h2 className="text-lg font-bold">{editing ? 'Edit Bahan' : 'Tambah Bahan'}</h2>
            {error && <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</div>}
            <div>
              <label className={inputCls && 'block text-xs font-medium text-slate-600 mb-1'}>Nama Bahan *</label>
              <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputCls} />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Harga Beli (Rp)</label>
              <input type="number" min="0" value={form.cost} onChange={(e) => setForm({ ...form, cost: e.target.value })} className={inputCls} />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">QTY (Stok)</label>
              <input type="number" min="0" value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value })} className={inputCls} />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Satuan</label>
              <select value={form.unitId} onChange={(e) => setForm({ ...form, unitId: e.target.value })} className={inputCls}>
                <option value="">— Pilih satuan —</option>
                {units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Stok Minimum</label>
              <input type="number" min="0" value={form.minimumStock} onChange={(e) => setForm({ ...form, minimumStock: e.target.value })} className={inputCls} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setFormOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Batal</button>
              <button type="submit" disabled={saving} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50">
                {saving ? 'Menyimpan...' : 'Simpan'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
