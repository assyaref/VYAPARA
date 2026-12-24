/* Registration / edit form for Inventaris Lama (OLD) and Inventaris Baru (NEW). */
import React, { useEffect, useMemo, useState } from 'react';
import { dateText, money, todayIso, vyaparaApi } from '../commissionUi';
import { CONDITION_LABEL, ErrorBanner, Field, Modal, call, inputCls, lifeText, type Asset, type AssetCategory } from './assetShared';

type InvoiceLine = {
  invoiceId: string; invoiceNumber: string; invoiceDate: number; supplierName: string | null; itemId: string;
  description: string; quantity: number; unitPrice: number; subtotal: number; linkedAssets: number; remaining: number;
};

type FormState = {
  name: string; categoryId: string; brand: string; model: string; serialNumber: string; condition: string; location: string; responsiblePerson: string;
  acquisitionDate: string; acquisitionCost: string; residualValue: string; depreciationMethod: 'STRAIGHT_LINE' | 'DECLINING_BALANCE';
  depreciationRatePercent: string; usefulLifeYears: string; depreciationStartDate: string; openingDate: string; fundingSource: 'CASH' | 'BANK' | 'PAYABLE';
  supplierName: string; purchaseInvoiceNumber: string; paymentReference: string; supplierInvoiceId: string; supplierInvoiceItemId: string; notes: string;
  attachAfterSave: boolean; attachDocType: string; reason: string;
};

const digits = (v: string) => v.replace(/[^\d]/g, '');
const toInt = (v: string) => (v === '' ? 0 : Number(digits(v)));
const fmtDigits = (v: string) => (v === '' ? '' : Number(digits(v) || 0).toLocaleString('id-ID'));

/** Client-side preview of straight-line opening accumulated depreciation (the server recomputes authoritatively). */
function previewOpening(cost: number, residual: number, ratePercent: number, startDate: string, openingDate: string): number | null {
  if (!startDate || !openingDate || openingDate <= startDate || cost <= 0 || ratePercent <= 0) return null;
  const [sy, sm] = startDate.split('-').map(Number) as [number, number];
  const [oy, om] = openingDate.split('-').map(Number) as [number, number];
  const months = (oy * 12 + om) - (sy * 12 + sm);
  const depreciable = Math.max(0, cost - residual);
  return Math.min(depreciable, Math.round((depreciable * ratePercent * 100 * months) / 120_000));
}

const AssetForm: React.FC<{
  origin: 'OLD' | 'NEW';
  categories: AssetCategory[];
  locations: string[];
  defaultOpeningDate: string;
  asset?: Asset | null;
  onClose: () => void;
  onSaved: (asset: Asset) => void;
}> = ({ origin, categories, locations, defaultOpeningDate, asset, onClose, onSaved }) => {
  const editing = Boolean(asset);
  const financialLocked = Boolean(asset?.lastDepreciationPeriod);
  const [form, setForm] = useState<FormState>(() => ({
    name: asset?.name ?? '',
    categoryId: asset?.categoryId ?? categories[0]?.id ?? '',
    brand: asset?.brand ?? '',
    model: asset?.model ?? '',
    serialNumber: asset?.serialNumber ?? '',
    condition: asset?.condition ?? 'GOOD',
    location: asset?.location ?? '',
    responsiblePerson: asset?.responsiblePerson ?? '',
    acquisitionDate: asset?.acquisitionDate ?? (origin === 'NEW' ? todayIso() : ''),
    acquisitionCost: asset ? String(asset.acquisitionCost) : '',
    residualValue: asset ? String(asset.residualValue) : '0',
    depreciationMethod: asset?.depreciationMethod ?? 'STRAIGHT_LINE',
    depreciationRatePercent: String(asset?.depreciationRatePercent ?? categories[0]?.defaultRatePercent ?? 20),
    usefulLifeYears: String((asset?.usefulLifeMonths ?? categories[0]?.defaultUsefulLifeMonths ?? 60) / 12),
    depreciationStartDate: asset?.depreciationStartDate ?? '',
    openingDate: defaultOpeningDate,
    fundingSource: (asset?.fundingSource as FormState['fundingSource']) ?? 'CASH',
    supplierName: asset?.supplierName ?? '',
    purchaseInvoiceNumber: asset?.purchaseInvoiceNumber ?? '',
    paymentReference: asset?.paymentReference ?? '',
    supplierInvoiceId: '',
    supplierInvoiceItemId: '',
    notes: asset?.notes ?? '',
    attachAfterSave: false,
    attachDocType: origin === 'NEW' ? 'INVOICE' : 'PHOTO',
    reason: '',
  }));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [lines, setLines] = useState<InvoiceLine[]>([]);
  const [lineSearch, setLineSearch] = useState('');

  const set = (patch: Partial<FormState>) => setForm((f) => ({ ...f, ...patch }));

  const applyCategoryDefaults = (categoryId: string) => {
    const c = categories.find((x) => x.id === categoryId);
    if (!c || editing) return set({ categoryId });
    set({ categoryId, depreciationMethod: c.defaultMethod as FormState['depreciationMethod'], depreciationRatePercent: String(c.defaultRatePercent), usefulLifeYears: String(c.defaultUsefulLifeMonths / 12) });
  };

  // Straight line: rate ↔ useful life are linked (20 % ↔ 5 tahun)
  const setRate = (value: string) => {
    const rate = Number(value);
    set(form.depreciationMethod === 'STRAIGHT_LINE' && rate > 0 ? { depreciationRatePercent: value, usefulLifeYears: String(Math.round((100 / rate) * 100) / 100) } : { depreciationRatePercent: value });
  };
  const setLife = (value: string) => {
    const years = Number(value);
    set(form.depreciationMethod === 'STRAIGHT_LINE' && years > 0 ? { usefulLifeYears: value, depreciationRatePercent: String(Math.round((100 / years) * 100) / 100) } : { usefulLifeYears: value });
  };

  const cost = toInt(form.acquisitionCost);
  const residual = toInt(form.residualValue);
  const rate = Number(form.depreciationRatePercent) || 0;
  const annual = Math.round(((cost - residual) * rate) / 100);
  const opening = origin === 'OLD' && form.depreciationMethod === 'STRAIGHT_LINE' && form.acquisitionDate && form.openingDate
    ? previewOpening(cost, residual, rate, (form.depreciationStartDate || form.acquisitionDate).slice(0, 7) + '-01', form.openingDate.slice(0, 7) + '-01')
    : null;

  const financialChanged = editing && asset && (
    form.acquisitionDate !== asset.acquisitionDate || cost !== asset.acquisitionCost || residual !== asset.residualValue
    || form.depreciationMethod !== asset.depreciationMethod || rate !== asset.depreciationRatePercent
    || (form.depreciationStartDate || form.acquisitionDate) !== asset.depreciationStartDate
    || (origin === 'NEW' && form.fundingSource !== asset.fundingSource)
  );

  useEffect(() => {
    if (!pickerOpen) return;
    const handle = setTimeout(() => {
      call<InvoiceLine[]>(vyaparaApi().assetPurchaseInvoiceLines({ token: '', search: lineSearch || undefined }))
        .then(setLines)
        .catch((e: Error) => setError(e.message));
    }, 200);
    return () => clearTimeout(handle);
  }, [pickerOpen, lineSearch]);

  const pickLine = (line: InvoiceLine) => {
    set({
      name: form.name || line.description,
      acquisitionCost: String(Math.round(line.unitPrice)),
      acquisitionDate: new Date(line.invoiceDate).toISOString().slice(0, 10),
      supplierName: line.supplierName ?? '',
      purchaseInvoiceNumber: line.invoiceNumber,
      supplierInvoiceId: line.invoiceId,
      supplierInvoiceItemId: line.itemId,
      fundingSource: 'PAYABLE',
    });
    setPickerOpen(false);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (form.name.trim().length < 2) return setError('Nama aset wajib diisi');
    if (!form.categoryId) return setError('Pilih kategori aset');
    if (!form.acquisitionDate) return setError('Tanggal perolehan wajib diisi');
    if (cost <= 0) return setError('Harga perolehan wajib lebih dari 0');
    if (residual >= cost) return setError('Nilai residu harus lebih kecil dari harga perolehan');
    if (!(rate > 0 && rate <= 100)) return setError('Tarif penyusutan harus 0–100%');
    if (financialChanged && form.reason.trim().length < 3) return setError('Isi alasan perubahan nilai aset (audit trail)');
    const policy = {
      acquisitionDate: form.acquisitionDate,
      acquisitionCost: cost,
      residualValue: residual,
      depreciationMethod: form.depreciationMethod,
      depreciationRatePercent: rate,
      usefulLifeMonths: Math.round((Number(form.usefulLifeYears) || 5) * 12),
      depreciationStartDate: form.depreciationStartDate || undefined,
    };
    setBusy(true);
    try {
      let saved: Asset;
      if (editing && asset) {
        saved = await call<Asset>(vyaparaApi().assetUpdate({
          token: '',
          assetId: asset.id,
          name: form.name.trim(),
          categoryId: form.categoryId,
          brand: form.brand || null,
          model: form.model || null,
          serialNumber: form.serialNumber || null,
          condition: form.condition,
          notes: form.notes || null,
          supplierName: origin === 'NEW' ? form.supplierName || null : undefined,
          purchaseInvoiceNumber: origin === 'NEW' ? form.purchaseInvoiceNumber || null : undefined,
          paymentReference: origin === 'NEW' ? form.paymentReference || null : undefined,
          ...(financialChanged ? { ...policy, fundingSource: origin === 'NEW' ? form.fundingSource : undefined, reason: form.reason.trim() } : {}),
        }));
      } else {
        saved = await call<Asset>(vyaparaApi().assetRegister({
          token: '',
          origin,
          name: form.name.trim(),
          categoryId: form.categoryId,
          brand: form.brand || undefined,
          model: form.model || undefined,
          serialNumber: form.serialNumber || undefined,
          condition: form.condition,
          location: form.location || undefined,
          responsiblePerson: form.responsiblePerson || undefined,
          notes: form.notes || undefined,
          ...policy,
          ...(origin === 'OLD'
            ? { openingDate: form.openingDate }
            : {
                fundingSource: form.fundingSource,
                supplierName: form.supplierName || undefined,
                purchaseInvoiceNumber: form.purchaseInvoiceNumber || undefined,
                paymentReference: form.paymentReference || undefined,
                supplierInvoiceId: form.supplierInvoiceId || undefined,
                supplierInvoiceItemId: form.supplierInvoiceItemId || undefined,
              }),
        }));
        if (form.attachAfterSave) {
          await call(vyaparaApi().assetAttachDocument({ token: '', assetId: saved.id, docType: form.attachDocType }));
        }
      }
      onSaved(saved);
    } catch (err: any) {
      setError(err.message || 'Gagal menyimpan aset');
    } finally {
      setBusy(false);
    }
  };

  const filteredCategories = useMemo(() => categories, [categories]);

  return (
    <Modal
      title={`${editing ? 'Ubah' : 'Daftarkan'} ${origin === 'OLD' ? 'Inventaris Lama' : 'Inventaris Baru'}`}
      subtitle={editing ? `${asset?.assetCode} • kode aset tidak berubah` : 'Kode aset dibuat otomatis saat disimpan'}
      onClose={onClose}
      wide
      footer={
        <>
          <button type="button" onClick={onClose} className="rounded-lg border border-vyapara-border px-4 py-2 text-sm font-semibold text-vyapara-navy hover:bg-vyapara-surface">Batal</button>
          <button type="submit" form="asset-form" disabled={busy} className="rounded-lg bg-vyapara-navy px-5 py-2 text-sm font-semibold text-white hover:bg-vyapara-blue disabled:opacity-50">{busy ? 'Menyimpan…' : editing ? 'Simpan Perubahan' : 'Simpan & Jurnal'}</button>
        </>
      }
    >
      <ErrorBanner message={error} onClose={() => setError(null)} />
      <form id="asset-form" onSubmit={submit} className="space-y-5">
        {origin === 'NEW' && !editing && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-vyapara-blue/50 bg-vyapara-light-blue/30 p-3">
            <p className="text-xs text-vyapara-text">
              {form.supplierInvoiceItemId
                ? <>Terhubung ke faktur <b>{form.purchaseInvoiceNumber}</b> — {form.supplierName || 'pemasok'}.</>
                : 'Aset dibeli lewat PARKER GRAFIKA? Ambil data dari faktur pembelian agar tidak input ganda.'}
            </p>
            <div className="flex gap-2">
              {form.supplierInvoiceItemId && <button type="button" onClick={() => set({ supplierInvoiceId: '', supplierInvoiceItemId: '' })} className="rounded-lg border border-vyapara-border px-3 py-1.5 text-xs font-semibold text-vyapara-navy">Lepas tautan</button>}
              <button type="button" onClick={() => setPickerOpen(true)} className="rounded-lg bg-vyapara-blue px-3 py-1.5 text-xs font-semibold text-white">Ambil dari Faktur Pembelian</button>
            </div>
          </div>
        )}

        <fieldset className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <legend className="mb-2 text-sm font-bold text-vyapara-navy">Identitas Aset</legend>
          <Field label="Nama Aset *" className="md:col-span-2"><input className={inputCls} value={form.name} onChange={(e) => set({ name: e.target.value })} placeholder="mis. Laptop Kasir" required /></Field>
          <Field label="Kategori *">
            <select className={inputCls} value={form.categoryId} onChange={(e) => applyCategoryDefaults(e.target.value)} required>
              {filteredCategories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <Field label="Merek"><input className={inputCls} value={form.brand} onChange={(e) => set({ brand: e.target.value })} /></Field>
          <Field label="Model"><input className={inputCls} value={form.model} onChange={(e) => set({ model: e.target.value })} /></Field>
          <Field label="No. Seri"><input className={inputCls} value={form.serialNumber} onChange={(e) => set({ serialNumber: e.target.value })} /></Field>
          <Field label="Kondisi">
            <select className={inputCls} value={form.condition} onChange={(e) => set({ condition: e.target.value })}>
              {Object.entries(CONDITION_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </Field>
          <Field label="Lokasi" hint={editing ? 'Ubah lewat Mutasi di Detail Aset' : undefined}>
            <input className={inputCls} value={form.location} onChange={(e) => set({ location: e.target.value })} list="asset-locations" disabled={editing} placeholder="mis. Toko Utama" />
            <datalist id="asset-locations">{locations.map((l) => <option key={l} value={l} />)}</datalist>
          </Field>
          <Field label="Penanggung Jawab" hint={editing ? 'Ubah lewat Mutasi di Detail Aset' : undefined}>
            <input className={inputCls} value={form.responsiblePerson} onChange={(e) => set({ responsiblePerson: e.target.value })} disabled={editing} />
          </Field>
        </fieldset>

        <fieldset className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <legend className="mb-2 text-sm font-bold text-vyapara-navy">
            {origin === 'OLD' ? 'Perolehan Historis & Saldo Awal' : 'Pembelian'}
            {financialLocked && <span className="ml-2 text-[11px] font-medium text-amber-700">Terkunci — penyusutan sudah diposting</span>}
          </legend>
          <Field label={origin === 'OLD' ? 'Tanggal Perolehan (historis) *' : 'Tanggal Pembelian *'}>
            <input type="date" className={inputCls} value={form.acquisitionDate} max={todayIso()} onChange={(e) => set({ acquisitionDate: e.target.value })} disabled={financialLocked} required />
          </Field>
          <Field label={origin === 'OLD' ? 'Harga Perolehan Awal (Rp) *' : 'Harga Pembelian (Rp) *'}>
            <input inputMode="numeric" className={`${inputCls} text-right`} value={fmtDigits(form.acquisitionCost)} onChange={(e) => set({ acquisitionCost: digits(e.target.value) })} disabled={financialLocked} required />
          </Field>
          <Field label="Nilai Residu (Rp)">
            <input inputMode="numeric" className={`${inputCls} text-right`} value={fmtDigits(form.residualValue)} onChange={(e) => set({ residualValue: digits(e.target.value) })} disabled={financialLocked} />
          </Field>
          {origin === 'OLD' && (
            <Field label="Tanggal Mulai Pembukuan di PARKER GRAFIKA *" hint="Penyusutan sebelum tanggal ini menjadi saldo awal">
              <input type="date" className={inputCls} value={form.openingDate} onChange={(e) => set({ openingDate: e.target.value })} disabled={editing} required />
            </Field>
          )}
          {origin === 'NEW' && (
            <>
              <Field label="Sumber Dana (jurnal kredit)">
                <select className={inputCls} value={form.fundingSource} onChange={(e) => set({ fundingSource: e.target.value as FormState['fundingSource'] })} disabled={financialLocked}>
                  <option value="CASH">Kas</option><option value="BANK">Bank</option><option value="PAYABLE">Utang Usaha (belum dibayar)</option>
                </select>
              </Field>
              <Field label="Pemasok"><input className={inputCls} value={form.supplierName} onChange={(e) => set({ supplierName: e.target.value })} /></Field>
              <Field label="No. Faktur Pembelian"><input className={inputCls} value={form.purchaseInvoiceNumber} onChange={(e) => set({ purchaseInvoiceNumber: e.target.value })} disabled={Boolean(form.supplierInvoiceItemId)} /></Field>
              <Field label="Referensi Pembayaran"><input className={inputCls} value={form.paymentReference} onChange={(e) => set({ paymentReference: e.target.value })} placeholder="No. transfer / kuitansi" /></Field>
            </>
          )}
        </fieldset>

        <fieldset className="grid grid-cols-1 gap-3 md:grid-cols-4">
          <legend className="mb-2 text-sm font-bold text-vyapara-navy">Kebijakan Penyusutan</legend>
          <Field label="Metode">
            <select className={inputCls} value={form.depreciationMethod} onChange={(e) => set({ depreciationMethod: e.target.value as FormState['depreciationMethod'] })} disabled={financialLocked}>
              <option value="STRAIGHT_LINE">Garis Lurus (default)</option>
              <option value="DECLINING_BALANCE">Saldo Menurun</option>
            </select>
          </Field>
          <Field label="Tarif per Tahun (%)"><input type="number" step="0.01" min="0.01" max="100" className={`${inputCls} text-right`} value={form.depreciationRatePercent} onChange={(e) => setRate(e.target.value)} disabled={financialLocked} /></Field>
          <Field label="Masa Manfaat (tahun)" hint={form.depreciationMethod === 'STRAIGHT_LINE' ? 'Garis lurus: 100% ÷ tarif' : undefined}>
            <input type="number" step="0.5" min="0.5" max="100" className={`${inputCls} text-right`} value={form.usefulLifeYears} onChange={(e) => setLife(e.target.value)} disabled={financialLocked} />
          </Field>
          <Field label="Mulai Penyusutan" hint="Kosong = tanggal perolehan">
            <input type="date" className={inputCls} value={form.depreciationStartDate} min={form.acquisitionDate} onChange={(e) => set({ depreciationStartDate: e.target.value })} disabled={financialLocked} />
          </Field>
        </fieldset>

        <div className="grid grid-cols-2 gap-3 rounded-xl bg-vyapara-surface p-3 text-sm md:grid-cols-4">
          <div><p className="text-[10px] uppercase tracking-wider text-vyapara-secondary">Dapat Disusutkan</p><p className="font-bold text-vyapara-navy">{money(Math.max(0, cost - residual))}</p></div>
          <div><p className="text-[10px] uppercase tracking-wider text-vyapara-secondary">Penyusutan / Tahun</p><p className="font-bold text-vyapara-navy">{money(form.depreciationMethod === 'STRAIGHT_LINE' ? annual : Math.round((cost * rate) / 100))}</p></div>
          <div><p className="text-[10px] uppercase tracking-wider text-vyapara-secondary">Penyusutan / Bulan</p><p className="font-bold text-vyapara-navy">{money(Math.round((form.depreciationMethod === 'STRAIGHT_LINE' ? annual : (cost * rate) / 100) / 12))}</p></div>
          {origin === 'OLD' ? (
            <div><p className="text-[10px] uppercase tracking-wider text-vyapara-secondary">Akum. Saldo Awal • Nilai Buku</p><p className="font-bold text-vyapara-navy">{opening === null ? 'dihitung sistem' : `${money(opening)} • ${money(cost - opening)}`}</p></div>
          ) : (
            <div><p className="text-[10px] uppercase tracking-wider text-vyapara-secondary">Masa Manfaat</p><p className="font-bold text-vyapara-navy">{lifeText(Math.round((Number(form.usefulLifeYears) || 0) * 12))}</p></div>
          )}
        </div>

        <Field label="Catatan"><textarea className={inputCls} rows={2} value={form.notes} onChange={(e) => set({ notes: e.target.value })} /></Field>

        {financialChanged && (
          <Field label="Alasan Perubahan Nilai *" hint="Jurnal pengakuan lama dibalik dan dibuat ulang; perubahan tercatat di audit trail">
            <input className={inputCls} value={form.reason} onChange={(e) => set({ reason: e.target.value })} required />
          </Field>
        )}

        {!editing && (
          <label className="flex flex-wrap items-center gap-2 text-sm">
            <input type="checkbox" className="h-4 w-4 accent-vyapara-blue" checked={form.attachAfterSave} onChange={(e) => set({ attachAfterSave: e.target.checked })} />
            Lampirkan dokumen pendukung setelah disimpan
            <select className="rounded-lg border border-vyapara-border px-2 py-1 text-xs" value={form.attachDocType} onChange={(e) => set({ attachDocType: e.target.value })} disabled={!form.attachAfterSave} aria-label="Jenis dokumen">
              <option value="INVOICE">Faktur</option><option value="PHOTO">Foto</option><option value="WARRANTY">Garansi</option><option value="CONTRACT">Kontrak</option><option value="OTHER">Lainnya</option>
            </select>
          </label>
        )}
      </form>

      {pickerOpen && (
        <Modal title="Ambil dari Faktur Pembelian" subtitle="Hanya baris yang belum seluruhnya didaftarkan sebagai aset. Barang dagangan tidak otomatis dianggap aset tetap." onClose={() => setPickerOpen(false)} wide>
          <input type="search" className={`${inputCls} mb-3`} placeholder="Cari no. faktur, nama barang, pemasok…" value={lineSearch} onChange={(e) => setLineSearch(e.target.value)} autoFocus />
          <div className="overflow-x-auto rounded-xl border border-vyapara-border">
            <table className="w-full text-sm">
              <thead className="bg-vyapara-surface text-[10px] uppercase tracking-wider text-vyapara-secondary">
                <tr><th className="px-3 py-2 text-left">Faktur</th><th className="px-3 py-2 text-left">Tanggal</th><th className="px-3 py-2 text-left">Pemasok</th><th className="px-3 py-2 text-left">Barang</th><th className="px-3 py-2 text-right">Qty</th><th className="px-3 py-2 text-right">Harga Satuan</th><th className="px-3 py-2" /></tr>
              </thead>
              <tbody className="divide-y divide-vyapara-border">
                {lines.map((l) => (
                  <tr key={l.itemId} className="hover:bg-vyapara-surface/60">
                    <td className="px-3 py-2 font-mono text-xs">{l.invoiceNumber}</td>
                    <td className="px-3 py-2">{dateText(l.invoiceDate)}</td>
                    <td className="px-3 py-2">{l.supplierName ?? '-'}</td>
                    <td className="px-3 py-2">{l.description}</td>
                    <td className="px-3 py-2 text-right">{l.quantity}{l.linkedAssets > 0 ? <span className="text-[10px] text-vyapara-secondary"> ({l.linkedAssets} terdaftar)</span> : ''}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{money(l.unitPrice)}</td>
                    <td className="px-3 py-2 text-right"><button type="button" onClick={() => pickLine(l)} className="rounded-md bg-vyapara-navy px-3 py-1 text-xs font-semibold text-white hover:bg-vyapara-blue">Pilih</button></td>
                  </tr>
                ))}
                {lines.length === 0 && <tr><td colSpan={7} className="px-3 py-8 text-center text-sm text-vyapara-secondary">Tidak ada baris faktur yang tersedia.</td></tr>}
              </tbody>
            </table>
          </div>
        </Modal>
      )}
    </Modal>
  );
};

export default AssetForm;
