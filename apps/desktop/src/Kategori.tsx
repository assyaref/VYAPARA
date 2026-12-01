/* src/Kategori.tsx */
import React, { useEffect, useState, useCallback } from 'react';

const vyapara = (window as any).vyapara;

type Category = { id: string; name: string; description: string | null; productCount: number };

const inputCls = 'w-full px-3 py-2 text-sm border border-vyapara-border rounded-lg outline-none focus:ring-2 focus:ring-vyapara-blue';
const labelCls = 'block text-xs font-semibold text-vyapara-secondary mb-1';

const KategoriPage: React.FC = () => {
  const [categories, setCategories] = useState<Category[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // inline edit state
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editCatName, setEditCatName] = useState('');
  const [editCatDesc, setEditCatDesc] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await vyapara?.getCategories?.();
      if (!response?.ok) throw new Error(response?.error?.message ?? 'Gagal memuat kategori');
      setCategories(Array.isArray(response.data) ? response.data : []);
    } catch (err: any) {
      setError(err.message || 'Gagal memuat kategori');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const createCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editCatName.trim()) { setError('Nama kategori wajib diisi'); return; }
    setError(null);
    try {
      const res = await vyapara?.createCategory?.({ token: '', name: editCatName.trim(), description: editCatDesc.trim() || null });
      if (!res?.ok) throw new Error(res?.error?.message ?? 'Gagal membuat kategori');
      await load();
      setEditingCatId(null);
      setEditCatName('');
      setEditCatDesc('');
    } catch (err: any) { setError(err.message || 'Gagal membuat kategori'); }
  };

  const renameCategory = async (id: string) => {
    if (!editCatName.trim()) { setError('Nama tidak boleh kosong'); return; }
    setError(null);
    try {
      const res = await vyapara?.updateCategory?.({ token: '', id, name: editCatName.trim(), description: editCatDesc.trim() || null });
      if (!res?.ok) throw new Error(res?.error?.message ?? 'Gagal mengubah');
      await load();
      setEditingCatId(null);
      setEditCatName('');
      setEditCatDesc('');
    } catch (err: any) { setError(err.message || 'Gagal mengubah'); }
  };

  const deleteCategory = async (c: Category) => {
    if (!window.confirm(`Hapus kategori "${c.name}"? Tindakan ini tidak bisa dibatalkan.`)) return;
    setError(null);
    try {
      const res = await vyapara?.deleteCategory?.({ token: '', id: c.id });
      if (!res?.ok) throw new Error(res?.error?.message ?? 'Gagal menghapus');
      await load();
    } catch (err: any) { setError(err.message || 'Gagal menghapus'); }
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-extrabold text-vyapara-navy">Kategori</h1>
        <p className="text-xs text-vyapara-secondary">Kelola kategori produk</p>
      </div>

      {error && <div className="text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg px-4 py-2">{error}</div>}

      <div className="bg-white rounded-2xl border border-vyapara-border shadow-sm p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-vyapara-navy">Tambah Kategori</h2>
          <button onClick={() => setEditingCatId(null)} className="text-xs font-semibold text-vyapara-secondary hover:underline">Batal</button>
        </div>

        {editingCatId ? (
          <form onSubmit={(e) => { e.preventDefault(); renameCategory(editingCatId); }} className="mt-3">
            <div>
              <label className={labelCls} htmlFor="cat-name">Nama *</label>
              <input id="cat-name" required value={editCatName} onChange={(e) => setEditCatName(e.target.value)} className={inputCls} autoFocus />
            </div>
            <div>
              <label className={labelCls} htmlFor="cat-desc">Deskripsi</label>
              <input id="cat-desc" value={editCatDesc} onChange={(e) => setEditCatDesc(e.target.value)} className={inputCls} />
            </div>
            <button type="submit" className="w-full py-2.5 rounded-lg bg-vyapara-navy text-white text-sm font-semibold hover:bg-vyapara-blue">Simpan Perubahan</button>
            <p className="text-[10px] text-vyapara-secondary leading-snug">Ubah nama? (klik Edit pada baris kategori di bawah)</p>
          </form>
        ) : (
          <form onSubmit={createCategory} className="mt-3">
            <div>
              <label className={labelCls} htmlFor="cat-name">Nama *</label>
              <input id="cat-name" required value={editCatName} onChange={(e) => setEditCatName(e.target.value)} className={inputCls} placeholder="mis. ATK / Kertas / Percetakan" autoFocus />
            </div>
            <div>
              <label className={labelCls} htmlFor="cat-desc">Deskripsi</label>
              <input id="cat-desc" value={editCatDesc} onChange={(e) => setEditCatDesc(e.target.value)} className={inputCls} placeholder="opsional" />
            </div>
            <button type="submit" disabled={loading} className="w-full py-2.5 rounded-lg bg-vyapara-navy text-white text-sm font-semibold hover:bg-vyapara-blue disabled:opacity-60">{loading ? 'Memuat…' : 'Tambah'}</button>
            <p className="text-[10px] text-vyapara-secondary leading-snug">Hapus kategori hanya jika tidak ada produk yang memakainya.</p>
          </form>
        )}

        <div>{loading ? <div className="text-center text-vyapara-secondary text-sm">Memuat…</div> : categories.length === 0 ? <div className="text-center text-vyapara-secondary text-sm">Belum ada kategori.</div> : null}</div>

        <div>
          <h2 className="font-bold text-vyapara-navy">Daftar Kategori</h2>
          <span className="text-[10px] uppercase tracking-wider text-vyapara-secondary">{categories.length} item</span>
        </div>

        {loading ? (
          <div className="p-8 text-center text-vyapara-secondary text-sm">Memuat…</div>
        ) : categories.length === 0 ? (
          <div className="p-8 text-center text-vyapara-secondary text-sm">Belum ada kategori.</div>
        ) : (
          <table className="w-full text-sm">
            <thead><tr className="text-left text-[10px] uppercase tracking-wider text-vyapara-secondary bg-vyapara-surface"><th className="px-4 py-2">Nama</th><th className="px-4 py-2">Deskripsi</th><th className="px-4 py-2 text-right">Produk</th><th className="px-4 py-2 text-right">Aksi</th></tr></thead>
            <tbody className="divide-y divide-vyapara-border">
              {categories.map((c) => (
                <tr key={c.id} className="hover:bg-vyapara-surface/60">
                  {editingCatId === c.id ? (
                    <>
                      <td className="px-4 py-2"><input value={editCatName} onChange={(e) => setEditCatName(e.target.value)} className={inputCls} autoFocus /></td>
                      <td className="px-4 py-2"><input value={editCatDesc} onChange={(e) => setEditCatDesc(e.target.value)} className={inputCls} /></td>
                      <td className="px-4 py-2 text-right text-vyapara-secondary">{c.productCount}</td>
                      <td className="px-4 py-2 text-right">
                        <button onClick={() => renameCategory(c.id)} className="text-xs font-semibold text-emerald-700 mr-2">Simpan</button>
                        <button onClick={() => setEditingCatId(null)} className="text-xs font-semibold text-vyapara-secondary">Batal</button>
                      </td>
                    </>
                  ) : (
                    <>
                      <td className="px-4 py-2 font-semibold text-vyapara-navy">{c.name}</td>
                      <td className="px-4 py-2 text-vyapara-secondary">{c.description ?? '—'}</td>
                      <td className="px-4 py-2 text-right text-vyapara-secondary">{c.productCount}</td>
                      <td className="px-4 py-2 text-right">
                        <button onClick={() => { setEditingCatId(c.id); setEditCatName(c.name); setEditCatDesc(c.description ?? ''); }} className="text-xs font-semibold text-vyapara-blue hover:underline mr-3">Edit</button>
                        <button onClick={() => deleteCategory(c)} disabled={c.productCount > 0} title={c.productCount > 0 ? 'Kategori masih dipakai produk' : 'Hapus'} className="text-xs font-semibold text-vyapara-red hover:underline disabled:opacity-40 disabled:no-underline">Hapus</button>
                      </td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};

export default KategoriPage;