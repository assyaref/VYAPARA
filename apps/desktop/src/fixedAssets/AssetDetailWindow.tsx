/* Separate BrowserWindow: fixed asset detail, depreciation, history, maintenance, documents, journals and asset card. */
import React, { useCallback, useEffect, useState } from 'react';
import { KpiCard, dateText, dateTimeText, kpiIcons, money, todayIso, vyaparaApi } from '../commissionUi';
import PrintPreviewDialog from '../PrintPreviewDialog';
import ReasonDialog, { type ReasonRequest } from '../ReasonDialog';
import {
  AssetStatusBadge, CONDITION_LABEL, ErrorBanner, FUNDING_LABEL, Field, MAINTENANCE_LABEL, METHOD_LABEL, MOVEMENT_LABEL, Modal, SuccessBanner, call, inputCls,
  lifeText, periodText, type Asset,
} from './assetShared';

type Detail = {
  asset: Asset;
  schedule: { period: string; charge: number; accumulated: number; bookValue: number; posted: boolean; opening: boolean }[];
  movements: { id: string; movementType: string; movementDate: string; fromLocation: string | null; toLocation: string | null; fromPerson: string | null; toPerson: string | null; reason: string | null; createdAt: number; createdByName: string | null }[];
  maintenance: { id: string; maintenanceDate: string; maintenanceType: string; description: string; vendor: string | null; cost: number; nextDueDate: string | null }[];
  documents: { id: string; docType: string; fileName: string; sizeBytes: number; createdAt: number; createdByName: string | null }[];
  disposal: { disposalNumber: string; disposalDate: string; disposalType: string; proceeds: number; bookValue: number; gainLoss: number; reason: string } | null;
  journals: { id: string; entryNumber: string; entryDate: number; description: string; status: string; lines: { accountCode: string; accountName: string; debit: number; credit: number }[] }[];
};

type Tab = 'detail' | 'schedule' | 'history' | 'maintenance' | 'documents' | 'journals';
const DOC_LABEL: Record<string, string> = { INVOICE: 'Faktur', PHOTO: 'Foto', WARRANTY: 'Garansi', CONTRACT: 'Kontrak', OTHER: 'Lainnya' };

const AssetDetailWindow: React.FC<{ assetId: string }> = ({ assetId }) => {
  const [data, setData] = useState<Detail | null>(null);
  const [tab, setTab] = useState<Tab>('detail');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [permissions, setPermissions] = useState<string[]>([]);
  const [transferOpen, setTransferOpen] = useState(false);
  const [transfer, setTransfer] = useState({ toLocation: '', toPerson: '', date: todayIso(), reason: '' });
  const [openingOpen, setOpeningOpen] = useState(false);
  const [opening, setOpening] = useState({ value: '', reason: '' });
  const [maint, setMaint] = useState({ maintenanceDate: todayIso(), maintenanceType: 'PREVENTIVE', description: '', vendor: '', cost: '', nextDueDate: '' });
  const [docType, setDocType] = useState('OTHER');
  const [reasonRequest, setReasonRequest] = useState<ReasonRequest | null>(null);
  const [card, setCard] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const canWrite = permissions.includes('asset:write');

  const load = useCallback(async () => {
    try {
      setData(await call<Detail>(vyaparaApi().assetDetail({ token: '', assetId })));
      setError(null);
    } catch (err: any) { setError(err.message); }
  }, [assetId]);

  useEffect(() => {
    (async () => {
      const session = await vyaparaApi().authSession?.();
      setPermissions(session?.data?.user?.permissions ?? []);
      await load();
    })();
  }, [load]);
  useEffect(() => vyaparaApi().onAssetWindowRefresh?.(() => void load()), [load]);
  useEffect(() => { if (data) document.title = `${data.asset.assetCode} — ${data.asset.name} | PARKER GRAFIKA`; }, [data]);

  const act = async (fn: () => Promise<unknown>, message: string) => {
    setBusy(true);
    setError(null);
    try { await fn(); setNotice(message); await load(); return true; } catch (err: any) { setError(err.message); return false; } finally { setBusy(false); }
  };

  if (!data) {
    return <div className="min-h-screen bg-vyapara-surface p-8 font-inter"><ErrorBanner message={error} />{!error && <p className="text-center text-sm text-vyapara-secondary">Memuat detail aset…</p>}</div>;
  }
  const a = data.asset;
  const active = a.status === 'ACTIVE' || a.status === 'MAINTENANCE';
  const tabBtn = (id: Tab, text: string, count?: number) => (
    <button type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold ${tab === id ? 'bg-vyapara-navy text-white' : 'bg-white text-vyapara-secondary hover:bg-vyapara-light-blue'}`}>
      {text}{count !== undefined && <span className="ml-1.5 text-[11px] opacity-75">{count}</span>}
    </button>
  );
  const row = (label: string, value: React.ReactNode) => (
    <div className="flex justify-between gap-4 border-b border-vyapara-border py-2 text-sm"><dt className="text-vyapara-secondary">{label}</dt><dd className="text-right font-medium">{value}</dd></div>
  );

  return (
    <div className="min-h-screen bg-vyapara-surface p-5 font-inter text-vyapara-text">
      <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-xs text-vyapara-secondary">{a.assetCode} • {a.origin === 'OLD' ? 'Inventaris Lama' : 'Inventaris Baru'} • {a.categoryName}</p>
          <h1 className="text-2xl font-bold text-vyapara-navy">{a.name}</h1>
          <div className="mt-1 flex items-center gap-2"><AssetStatusBadge status={a.status} /><span className="text-xs text-vyapara-secondary">{a.location ?? 'Lokasi belum diisi'} • PJ {a.responsiblePerson ?? '-'}</span></div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={async () => { try { setCard(await call<string>(vyaparaApi().assetCardHtml({ token: '', assetId }))); } catch (err: any) { setError(err.message); } }} className="rounded-lg border border-vyapara-border bg-white px-3 py-2 text-xs font-semibold text-vyapara-navy hover:bg-vyapara-light-blue">Cetak Kartu Aset</button>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                const res = await call<{ saved: boolean; path?: string }>(vyaparaApi().assetSaveCardPdf({ token: '', assetId }));
                if (res.saved) setNotice(`Kartu aset disimpan: ${res.path}`);
              } catch (err: any) { setError(err.message); } finally { setBusy(false); }
            }}
            className="rounded-lg border border-vyapara-border bg-white px-3 py-2 text-xs font-semibold text-vyapara-navy hover:bg-vyapara-light-blue disabled:opacity-50"
          >
            Simpan PDF
          </button>
          {canWrite && active && (
            <>
              <button type="button" onClick={() => { setTransfer({ toLocation: a.location ?? '', toPerson: a.responsiblePerson ?? '', date: todayIso(), reason: '' }); setTransferOpen(true); }} className="rounded-lg border border-vyapara-border bg-white px-3 py-2 text-xs font-semibold text-vyapara-navy hover:bg-vyapara-light-blue">Mutasi Lokasi / PJ</button>
              <button
                type="button"
                onClick={() => setReasonRequest({
                  title: a.status === 'MAINTENANCE' ? 'Aktifkan Kembali Aset' : 'Tandai Dalam Perbaikan',
                  message: 'Penyusutan tetap berjalan selama aset dalam perbaikan. Isi alasan perubahan status.',
                  confirmLabel: 'Simpan Status',
                  onConfirm: async (reason) => { await act(() => call(vyaparaApi().assetSetStatus({ token: '', assetId, status: a.status === 'MAINTENANCE' ? 'ACTIVE' : 'MAINTENANCE', reason })), 'Status aset diperbarui.'); },
                })}
                className="rounded-lg border border-vyapara-border bg-white px-3 py-2 text-xs font-semibold text-vyapara-navy hover:bg-vyapara-light-blue"
              >
                {a.status === 'MAINTENANCE' ? 'Aktifkan Kembali' : 'Tandai Perbaikan'}
              </button>
              {a.origin === 'OLD' && (
                <button type="button" onClick={() => { setOpening({ value: String(a.openingAccumulatedDepreciation), reason: '' }); setOpeningOpen(true); }} className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100">Koreksi Saldo Awal</button>
              )}
            </>
          )}
        </div>
      </header>
      <ErrorBanner message={error} onClose={() => setError(null)} />
      <SuccessBanner message={notice} />

      <section className="mb-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <KpiCard label="Harga Perolehan" value={money(a.acquisitionCost)} sub={`Residu ${money(a.residualValue)}`} tone="blue" icon={kpiIcons.invoice} />
        <KpiCard label="Akumulasi Penyusutan" value={money(a.accumulatedDepreciation)} sub={a.origin === 'OLD' ? `Saldo awal ${money(a.openingAccumulatedDepreciation)}` : `Diposting s.d. ${periodText(a.lastDepreciationPeriod)}`} tone="orange" icon={kpiIcons.outstanding} />
        <KpiCard label="Nilai Buku" value={money(a.bookValue)} sub={a.fullyDepreciated ? 'Habis disusutkan' : `Sisa manfaat ${lifeText(a.remainingLifeMonths)}`} tone="green" icon={kpiIcons.paid} />
        <KpiCard label="Penyusutan / Bulan" value={money(a.monthlyDepreciation)} sub={`${METHOD_LABEL[a.depreciationMethod]} ${a.depreciationRatePercent}% / th`} tone="navy" icon={kpiIcons.commission} />
      </section>

      <nav role="tablist" className="mb-4 flex flex-wrap gap-2">
        {tabBtn('detail', 'Detail')}
        {tabBtn('schedule', 'Penyusutan', data.schedule.length)}
        {tabBtn('history', 'Riwayat & Mutasi', data.movements.length)}
        {tabBtn('maintenance', 'Pemeliharaan', data.maintenance.length)}
        {tabBtn('documents', 'Dokumen', data.documents.length)}
        {tabBtn('journals', 'Jurnal', data.journals.length)}
      </nav>

      <section className="rounded-2xl border border-vyapara-border bg-white p-5 shadow-sm">
        {tab === 'detail' && (
          <div className="grid grid-cols-1 gap-x-10 md:grid-cols-2">
            <dl>
              {row('Merek / Model', [a.brand, a.model].filter(Boolean).join(' / ') || '-')}
              {row('No. Seri', a.serialNumber ?? '-')}
              {row('Kondisi', CONDITION_LABEL[a.condition] ?? a.condition)}
              {row('Lokasi', a.location ?? '-')}
              {row('Penanggung Jawab', a.responsiblePerson ?? '-')}
              {row('Tanggal Perolehan', dateText(a.acquisitionDate))}
              {row('Mulai Penyusutan', dateText(a.depreciationStartDate))}
              {a.origin === 'OLD' ? row('Mulai Pembukuan PARKER GRAFIKA', periodText(a.openingPeriod)) : row('Sumber Dana', FUNDING_LABEL[a.fundingSource] ?? a.fundingSource)}
            </dl>
            <dl>
              {row('Metode', METHOD_LABEL[a.depreciationMethod])}
              {row('Tarif / Masa Manfaat', `${a.depreciationRatePercent}% / ${lifeText(a.usefulLifeMonths)}`)}
              {row('Nilai Dapat Disusutkan', money(a.depreciableAmount))}
              {row('Penyusutan / Tahun', money(a.annualDepreciation))}
              {row('Periode Berikutnya', a.nextDepreciationPeriod ? periodText(a.nextDepreciationPeriod) : '-')}
              {a.origin === 'NEW' && row('Pemasok', a.supplierName ?? '-')}
              {a.origin === 'NEW' && row('No. Faktur / Ref. Bayar', `${a.purchaseInvoiceNumber ?? '-'} / ${a.paymentReference ?? '-'}`)}
              {row('Catatan', a.notes ?? '-')}
            </dl>
            {data.disposal && (
              <div className="mt-4 rounded-xl border border-slate-300 bg-slate-50 p-4 text-sm md:col-span-2">
                <p className="font-bold text-vyapara-navy">Pelepasan {data.disposal.disposalNumber} — {dateText(data.disposal.disposalDate)}</p>
                <p>Nilai buku {money(data.disposal.bookValue)} • hasil {money(data.disposal.proceeds)} • {data.disposal.gainLoss >= 0 ? 'laba' : 'rugi'} {money(Math.abs(data.disposal.gainLoss))} • {data.disposal.reason}</p>
              </div>
            )}
          </div>
        )}

        {tab === 'schedule' && (
          <div className="max-h-[460px] overflow-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-vyapara-surface text-[10px] uppercase tracking-wider text-vyapara-secondary">
                <tr><th className="px-3 py-2 text-left">Periode</th><th className="px-3 py-2 text-right">Penyusutan</th><th className="px-3 py-2 text-right">Akumulasi</th><th className="px-3 py-2 text-right">Nilai Buku</th><th className="px-3 py-2 text-left">Status</th></tr>
              </thead>
              <tbody className="divide-y divide-vyapara-border">
                {data.schedule.map((s) => (
                  <tr key={s.period} className={s.posted ? '' : 'italic text-vyapara-secondary'}>
                    <td className="px-3 py-1.5">{s.opening ? s.period : periodText(s.period)}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums">{money(s.charge)}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums">{money(s.accumulated)}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums">{money(s.bookValue)}</td>
                    <td className="px-3 py-1.5 text-xs">{s.opening ? 'Saldo awal' : s.posted ? 'Diposting' : 'Proyeksi'}</td>
                  </tr>
                ))}
                {data.schedule.length === 0 && <tr><td colSpan={5} className="px-3 py-8 text-center text-vyapara-secondary">Tidak ada penyusutan (sudah habis atau nilai residu sama dengan harga perolehan).</td></tr>}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'history' && (
          <table className="w-full text-sm">
            <thead className="bg-vyapara-surface text-[10px] uppercase tracking-wider text-vyapara-secondary">
              <tr><th className="px-3 py-2 text-left">Tanggal</th><th className="px-3 py-2 text-left">Jenis</th><th className="px-3 py-2 text-left">Dari</th><th className="px-3 py-2 text-left">Ke</th><th className="px-3 py-2 text-left">Keterangan</th><th className="px-3 py-2 text-left">Oleh</th></tr>
            </thead>
            <tbody className="divide-y divide-vyapara-border">
              {data.movements.map((m) => (
                <tr key={m.id}>
                  <td className="whitespace-nowrap px-3 py-2">{dateText(m.movementDate)}<p className="text-[10px] text-vyapara-secondary">{dateTimeText(m.createdAt)}</p></td>
                  <td className="px-3 py-2 text-xs font-semibold">{MOVEMENT_LABEL[m.movementType] ?? m.movementType}</td>
                  <td className="px-3 py-2 text-xs">{[m.fromLocation, m.fromPerson].filter(Boolean).join(' / ') || '-'}</td>
                  <td className="px-3 py-2 text-xs">{[m.toLocation, m.toPerson].filter(Boolean).join(' / ') || '-'}</td>
                  <td className="px-3 py-2 text-xs">{m.reason ?? '-'}</td>
                  <td className="px-3 py-2 text-xs">{m.createdByName ?? '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {tab === 'maintenance' && (
          <div className="space-y-4">
            {canWrite && active && (
              <form
                className="grid grid-cols-2 gap-2 rounded-xl bg-vyapara-surface p-3 md:grid-cols-6"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const ok = await act(() => call(vyaparaApi().assetAddMaintenance({ token: '', assetId, maintenanceDate: maint.maintenanceDate, maintenanceType: maint.maintenanceType, description: maint.description.trim(), vendor: maint.vendor || undefined, cost: Number(maint.cost || 0), nextDueDate: maint.nextDueDate || undefined })), 'Pemeliharaan dicatat.');
                  if (ok) setMaint({ ...maint, description: '', vendor: '', cost: '', nextDueDate: '' });
                }}
              >
                <Field label="Tanggal"><input type="date" className={inputCls} max={todayIso()} value={maint.maintenanceDate} onChange={(e) => setMaint({ ...maint, maintenanceDate: e.target.value })} required /></Field>
                <Field label="Jenis"><select className={inputCls} value={maint.maintenanceType} onChange={(e) => setMaint({ ...maint, maintenanceType: e.target.value })}>{Object.entries(MAINTENANCE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
                <Field label="Deskripsi" className="col-span-2"><input className={inputCls} value={maint.description} onChange={(e) => setMaint({ ...maint, description: e.target.value })} required minLength={3} /></Field>
                <Field label="Biaya (Rp)"><input inputMode="numeric" className={`${inputCls} text-right`} value={maint.cost} onChange={(e) => setMaint({ ...maint, cost: e.target.value.replace(/\D/g, '') })} /></Field>
                <Field label="Berikutnya"><input type="date" className={inputCls} value={maint.nextDueDate} onChange={(e) => setMaint({ ...maint, nextDueDate: e.target.value })} /></Field>
                <Field label="Vendor" className="col-span-2 md:col-span-4"><input className={inputCls} value={maint.vendor} onChange={(e) => setMaint({ ...maint, vendor: e.target.value })} /></Field>
                <div className="col-span-2 flex items-end"><button type="submit" disabled={busy} className="w-full rounded-lg bg-vyapara-navy py-2 text-sm font-semibold text-white hover:bg-vyapara-blue disabled:opacity-50">Simpan Pemeliharaan</button></div>
              </form>
            )}
            <table className="w-full text-sm">
              <thead className="bg-vyapara-surface text-[10px] uppercase tracking-wider text-vyapara-secondary">
                <tr><th className="px-3 py-2 text-left">Tanggal</th><th className="px-3 py-2 text-left">Jenis</th><th className="px-3 py-2 text-left">Deskripsi</th><th className="px-3 py-2 text-left">Vendor</th><th className="px-3 py-2 text-right">Biaya</th><th className="px-3 py-2 text-left">Berikutnya</th></tr>
              </thead>
              <tbody className="divide-y divide-vyapara-border">
                {data.maintenance.map((m) => (
                  <tr key={m.id}><td className="px-3 py-2">{dateText(m.maintenanceDate)}</td><td className="px-3 py-2 text-xs">{MAINTENANCE_LABEL[m.maintenanceType] ?? m.maintenanceType}</td><td className="px-3 py-2">{m.description}</td><td className="px-3 py-2 text-xs">{m.vendor ?? '-'}</td><td className="px-3 py-2 text-right tabular-nums">{money(m.cost)}</td><td className="px-3 py-2 text-xs">{dateText(m.nextDueDate)}</td></tr>
                ))}
                {data.maintenance.length === 0 && <tr><td colSpan={6} className="px-3 py-8 text-center text-vyapara-secondary">Belum ada riwayat pemeliharaan.</td></tr>}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'documents' && (
          <div className="space-y-3">
            {canWrite && (
              <div className="flex flex-wrap items-end gap-2">
                <Field label="Jenis Dokumen"><select className={inputCls} value={docType} onChange={(e) => setDocType(e.target.value)}>{Object.entries(DOC_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
                <button type="button" disabled={busy} onClick={() => void act(() => call(vyaparaApi().assetAttachDocument({ token: '', assetId, docType })), 'Dokumen dilampirkan.')} className="rounded-lg bg-vyapara-navy px-4 py-2 text-sm font-semibold text-white hover:bg-vyapara-blue disabled:opacity-50">+ Lampirkan File</button>
                <p className="text-xs text-vyapara-secondary">PDF, gambar, Word, Excel • maks. 20 MB • disalin ke folder data aplikasi</p>
              </div>
            )}
            <table className="w-full text-sm">
              <thead className="bg-vyapara-surface text-[10px] uppercase tracking-wider text-vyapara-secondary">
                <tr><th className="px-3 py-2 text-left">Nama File</th><th className="px-3 py-2 text-left">Jenis</th><th className="px-3 py-2 text-right">Ukuran</th><th className="px-3 py-2 text-left">Diunggah</th><th className="px-3 py-2" /></tr>
              </thead>
              <tbody className="divide-y divide-vyapara-border">
                {data.documents.map((d) => (
                  <tr key={d.id}>
                    <td className="px-3 py-2">{d.fileName}</td>
                    <td className="px-3 py-2 text-xs">{DOC_LABEL[d.docType] ?? d.docType}</td>
                    <td className="px-3 py-2 text-right text-xs">{(d.sizeBytes / 1024).toLocaleString('id-ID', { maximumFractionDigits: 0 })} KB</td>
                    <td className="px-3 py-2 text-xs">{dateTimeText(d.createdAt)} • {d.createdByName ?? '-'}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-right">
                      <button type="button" onClick={async () => { try { await call(vyaparaApi().assetOpenDocument({ token: '', documentId: d.id })); } catch (err: any) { setError(err.message); } }} className="mr-1 rounded-md border border-vyapara-border px-2.5 py-1 text-xs font-semibold text-vyapara-navy hover:bg-vyapara-light-blue">Buka</button>
                      {canWrite && <button type="button" onClick={() => { if (window.confirm(`Hapus dokumen ${d.fileName} dari daftar? (tercatat di audit trail)`)) void act(() => call(vyaparaApi().assetRemoveDocument({ token: '', documentId: d.id })), 'Dokumen dihapus dari daftar.'); }} className="rounded-md border border-red-200 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-50">Hapus</button>}
                    </td>
                  </tr>
                ))}
                {data.documents.length === 0 && <tr><td colSpan={5} className="px-3 py-8 text-center text-vyapara-secondary">Belum ada dokumen pendukung.</td></tr>}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'journals' && (
          <div className="max-h-[460px] space-y-3 overflow-auto">
            {data.journals.map((j) => (
              <div key={j.id} className="rounded-xl border border-vyapara-border p-3">
                <div className="mb-1 flex flex-wrap justify-between gap-2 text-xs">
                  <span><span className="font-mono font-semibold text-vyapara-navy">{j.entryNumber}</span> • {dateText(j.entryDate)} • {j.description}</span>
                  <span className={j.status === 'REVERSED' ? 'font-semibold text-slate-500' : 'font-semibold text-emerald-700'}>{j.status === 'REVERSED' ? 'Dibalik' : 'Diposting'}</span>
                </div>
                <table className="w-full text-xs">
                  <tbody>
                    {j.lines.map((l, i) => (
                      <tr key={i}><td className={`py-0.5 ${l.credit > 0 ? 'pl-6' : ''}`}>{l.accountCode} {l.accountName}</td><td className="py-0.5 text-right tabular-nums">{l.debit ? money(l.debit) : ''}</td><td className="py-0.5 text-right tabular-nums">{l.credit ? money(l.credit) : ''}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </div>
        )}
      </section>

      {transferOpen && (
        <Modal title="Mutasi Lokasi / Penanggung Jawab" subtitle={`${a.assetCode} — ${a.name}`} onClose={() => setTransferOpen(false)}
          footer={<button type="button" disabled={busy || transfer.reason.trim().length < 3} onClick={async () => { if (await act(() => call(vyaparaApi().assetTransfer({ token: '', assetId, ...transfer })), 'Mutasi aset dicatat.')) setTransferOpen(false); }} className="rounded-lg bg-vyapara-navy px-5 py-2 text-sm font-semibold text-white disabled:opacity-50">Simpan Mutasi</button>}>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <Field label="Lokasi Baru"><input className={inputCls} value={transfer.toLocation} onChange={(e) => setTransfer({ ...transfer, toLocation: e.target.value })} /></Field>
            <Field label="Penanggung Jawab Baru"><input className={inputCls} value={transfer.toPerson} onChange={(e) => setTransfer({ ...transfer, toPerson: e.target.value })} /></Field>
            <Field label="Tanggal Mutasi"><input type="date" className={inputCls} max={todayIso()} value={transfer.date} onChange={(e) => setTransfer({ ...transfer, date: e.target.value })} /></Field>
            <Field label="Alasan *"><input className={inputCls} value={transfer.reason} onChange={(e) => setTransfer({ ...transfer, reason: e.target.value })} /></Field>
          </div>
        </Modal>
      )}

      {openingOpen && (
        <Modal title="Koreksi Saldo Awal Akumulasi Penyusutan" subtitle="Jurnal saldo awal lama dibalik dan dibuat ulang • tercatat di audit trail" onClose={() => setOpeningOpen(false)}
          footer={<button type="button" disabled={busy || opening.reason.trim().length < 5} onClick={async () => { if (await act(() => call(vyaparaApi().assetCorrectOpening({ token: '', assetId, openingAccumulatedDepreciation: Number(opening.value || 0), reason: opening.reason.trim() })), 'Saldo awal dikoreksi.')) setOpeningOpen(false); }} className="rounded-lg bg-amber-600 px-5 py-2 text-sm font-semibold text-white disabled:opacity-50">Simpan Koreksi</button>}>
          <p className="mb-3 text-sm">Saldo awal saat ini: <b>{money(a.openingAccumulatedDepreciation)}</b> • maksimum {money(a.depreciableAmount - a.postedDepreciation)}</p>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <Field label="Akumulasi Saldo Awal Baru (Rp)"><input inputMode="numeric" className={`${inputCls} text-right`} value={opening.value} onChange={(e) => setOpening({ ...opening, value: e.target.value.replace(/\D/g, '') })} /></Field>
            <Field label="Alasan Koreksi * (min. 5 karakter)"><input className={inputCls} value={opening.reason} onChange={(e) => setOpening({ ...opening, reason: e.target.value })} /></Field>
          </div>
        </Modal>
      )}

      {reasonRequest && <ReasonDialog request={reasonRequest} onClose={() => setReasonRequest(null)} />}

      {card && (
        <PrintPreviewDialog
          title={`Kartu Aset ${a.assetCode}`}
          html={card}
          busy={busy}
          error={null}
          onClose={() => setCard(null)}
          onPrint={async () => {
            setBusy(true);
            try {
              await call(vyaparaApi().assetPrintCard({ token: '', assetId }));
              setCard(null);
            } catch (err: any) { setError(err.message); } finally { setBusy(false); }
          }}
        />
      )}
    </div>
  );
};

export default AssetDetailWindow;
