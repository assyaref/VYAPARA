/* Asset Maintenance — record maintenance and see history / upcoming schedule. */
import React, { useCallback, useEffect, useState } from 'react';
import useAuth from '../authStore';
import { Panel, dateText, money, todayIso, vyaparaApi } from '../commissionUi';
import { ErrorBanner, Field, MAINTENANCE_LABEL, PageHeader, SuccessBanner, call, inputCls, type Asset } from './assetShared';

type Maintenance = { id: string; assetId: string; assetCode: string; assetName: string; maintenanceDate: string; maintenanceType: string; description: string; vendor: string | null; cost: number; nextDueDate: string | null; createdByName: string | null };

const emptyForm = () => ({ assetId: '', maintenanceDate: todayIso(), maintenanceType: 'PREVENTIVE', description: '', vendor: '', cost: '', nextDueDate: '' });

const MaintenancePage: React.FC = () => {
  const { user } = useAuth();
  const canWrite = (user?.permissions ?? []).includes('asset:write');
  const [assets, setAssets] = useState<Asset[]>([]);
  const [rows, setRows] = useState<Maintenance[]>([]);
  const [upcoming, setUpcoming] = useState<Maintenance[]>([]);
  const [range, setRange] = useState({ startDate: '', endDate: '' });
  const [form, setForm] = useState(emptyForm());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const api = vyaparaApi();
      const [list, history, next] = await Promise.all([
        call<Asset[]>(api.assetList({ token: '' })),
        call<Maintenance[]>(api.assetMaintenance({ token: '', startDate: range.startDate || undefined, endDate: range.endDate || undefined })),
        call<Maintenance[]>(api.assetMaintenance({ token: '', upcoming: true })),
      ]);
      setAssets(list.filter((a) => a.status === 'ACTIVE' || a.status === 'MAINTENANCE'));
      setRows(history);
      setUpcoming(next.filter((m) => m.nextDueDate && m.nextDueDate >= todayIso()).slice(0, 15));
    } catch (err: any) { setError(err.message); }
  }, [range]);

  useEffect(() => { void load(); }, [load]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.assetId) return setError('Pilih aset');
    setBusy(true);
    setError(null);
    try {
      await call(vyaparaApi().assetAddMaintenance({
        token: '', assetId: form.assetId, maintenanceDate: form.maintenanceDate, maintenanceType: form.maintenanceType,
        description: form.description.trim(), vendor: form.vendor || undefined, cost: form.cost === '' ? 0 : Number(form.cost.replace(/\D/g, '')),
        nextDueDate: form.nextDueDate || undefined,
      }));
      setNotice('Pemeliharaan dicatat di riwayat aset.');
      setForm(emptyForm());
      await load();
    } catch (err: any) { setError(err.message); } finally { setBusy(false); }
  };

  const total = rows.reduce((s, r) => s + r.cost, 0);

  return (
    <div className="font-inter text-vyapara-text">
      <PageHeader title="Pemeliharaan Aset" subtitle="Riwayat servis, perbaikan dan inspeksi per aset" />
      <ErrorBanner message={error} onClose={() => setError(null)} />
      <SuccessBanner message={notice} />
      <div className="mb-5 grid grid-cols-1 gap-5 xl:grid-cols-3">
        {canWrite && (
          <Panel title="Catat Pemeliharaan" subtitle="Biaya bersifat informasi — pengeluaran kas dicatat di modul Keuangan agar tidak tercatat ganda">
            <form onSubmit={submit} className="space-y-3">
              <Field label="Aset *">
                <select className={inputCls} value={form.assetId} onChange={(e) => setForm({ ...form, assetId: e.target.value })} required>
                  <option value="">Pilih aset…</option>
                  {assets.map((a) => <option key={a.id} value={a.id}>{a.assetCode} — {a.name}</option>)}
                </select>
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Tanggal *"><input type="date" className={inputCls} max={todayIso()} value={form.maintenanceDate} onChange={(e) => setForm({ ...form, maintenanceDate: e.target.value })} required /></Field>
                <Field label="Jenis">
                  <select className={inputCls} value={form.maintenanceType} onChange={(e) => setForm({ ...form, maintenanceType: e.target.value })}>
                    {Object.entries(MAINTENANCE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </Field>
              </div>
              <Field label="Deskripsi *"><input className={inputCls} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="mis. Servis AC berkala" required /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Vendor / Teknisi"><input className={inputCls} value={form.vendor} onChange={(e) => setForm({ ...form, vendor: e.target.value })} /></Field>
                <Field label="Biaya (Rp)"><input inputMode="numeric" className={`${inputCls} text-right`} value={form.cost} onChange={(e) => setForm({ ...form, cost: e.target.value.replace(/\D/g, '') })} /></Field>
              </div>
              <Field label="Jadwal Berikutnya"><input type="date" className={inputCls} min={form.maintenanceDate} value={form.nextDueDate} onChange={(e) => setForm({ ...form, nextDueDate: e.target.value })} /></Field>
              <button type="submit" disabled={busy} className="w-full rounded-lg bg-vyapara-navy py-2.5 text-sm font-semibold text-white hover:bg-vyapara-blue disabled:opacity-50">{busy ? 'Menyimpan…' : 'Simpan Pemeliharaan'}</button>
            </form>
          </Panel>
        )}
        <Panel title="Jadwal Berikutnya" subtitle="Pemeliharaan yang akan datang" className={canWrite ? 'xl:col-span-2' : 'xl:col-span-3'}>
          {upcoming.length === 0 ? <p className="py-8 text-center text-sm text-vyapara-secondary">Belum ada jadwal pemeliharaan.</p> : (
            <ul className="divide-y divide-vyapara-border text-sm">
              {upcoming.map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-3 py-2">
                  <span><span className="font-mono text-[11px] text-vyapara-secondary">{m.assetCode}</span> {m.assetName} — {m.description}</span>
                  <span className="whitespace-nowrap rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-800">{dateText(m.nextDueDate)}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <Panel title="Riwayat Pemeliharaan" subtitle={`${rows.length} catatan • total biaya ${money(total)}`}>
        <div className="mb-3 flex flex-wrap items-end gap-2">
          <label className="text-[10px] font-semibold uppercase tracking-wider text-vyapara-secondary">Dari<input type="date" className={`mt-1 block ${inputCls}`} value={range.startDate} onChange={(e) => setRange({ ...range, startDate: e.target.value })} /></label>
          <label className="text-[10px] font-semibold uppercase tracking-wider text-vyapara-secondary">Sampai<input type="date" className={`mt-1 block ${inputCls}`} value={range.endDate} onChange={(e) => setRange({ ...range, endDate: e.target.value })} /></label>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-vyapara-surface text-[10px] uppercase tracking-wider text-vyapara-secondary">
              <tr><th className="px-3 py-2 text-left">Tanggal</th><th className="px-3 py-2 text-left">Aset</th><th className="px-3 py-2 text-left">Jenis</th><th className="px-3 py-2 text-left">Deskripsi</th><th className="px-3 py-2 text-left">Vendor</th><th className="px-3 py-2 text-right">Biaya</th><th className="px-3 py-2 text-left">Berikutnya</th><th className="px-3 py-2 text-left">Oleh</th></tr>
            </thead>
            <tbody className="divide-y divide-vyapara-border">
              {rows.map((m) => (
                <tr key={m.id} className="cursor-pointer hover:bg-vyapara-light-blue/30" onClick={() => void vyaparaApi().assetOpenWindow({ token: '', assetId: m.assetId })}>
                  <td className="whitespace-nowrap px-3 py-2">{dateText(m.maintenanceDate)}</td>
                  <td className="px-3 py-2"><span className="font-mono text-[11px] text-vyapara-secondary">{m.assetCode}</span> {m.assetName}</td>
                  <td className="px-3 py-2 text-xs">{MAINTENANCE_LABEL[m.maintenanceType] ?? m.maintenanceType}</td>
                  <td className="px-3 py-2">{m.description}</td>
                  <td className="px-3 py-2 text-xs">{m.vendor ?? '-'}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{money(m.cost)}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-xs">{dateText(m.nextDueDate)}</td>
                  <td className="px-3 py-2 text-xs">{m.createdByName ?? '-'}</td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={8} className="px-3 py-10 text-center text-sm text-vyapara-secondary">Belum ada riwayat pemeliharaan.</td></tr>}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
};

export default MaintenancePage;
