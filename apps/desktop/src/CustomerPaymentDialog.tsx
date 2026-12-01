/* Pembayaran Piutang Pelanggan — receive a (partial) receivable payment, allocate it to invoices, print the receipt. */
import React, { useEffect, useMemo, useState } from 'react';
import PrintPreviewDialog from './PrintPreviewDialog';

const vyapara = () => (window as any).vyapara;

type Summary = {
  customer: { id: string; code: string; name: string; balance: number; status: string };
  invoices: { invoiceId: string; invoiceNumber: string; transactionNumber: string; invoiceDate: number; invoiceAmount: number; creditAmount: number; paidAmount: number; outstanding: number }[];
  invoiceOutstandingTotal: number;
  unallocatedBalance: number;
};

export type PaidPayment = { id: string; paymentNumber: string; amount: number; balanceAfter: number | null };

const METHODS: [string, string][] = [
  ['cash', 'Tunai'], ['transfer', 'Transfer Bank'], ['qris', 'QRIS'], ['debit', 'Kartu Debit'], ['ewallet', 'E-Wallet'], ['other', 'Lainnya'],
];

const money = (value: number) => `Rp ${Math.round(value || 0).toLocaleString('id-ID')}`;
const digits = (value: string) => Number(value.replace(/\D/g, '')) || 0;
const fmtInput = (value: number) => (value > 0 ? value.toLocaleString('id-ID') : '');
const todayIso = () => new Date().toISOString().slice(0, 10);
const newKey = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);

/** Oldest-first preview; the main process recomputes and validates the real allocation. */
function fifo(invoices: Summary['invoices'], amount: number) {
  let left = amount;
  const plan = new Map<string, number>();
  for (const invoice of invoices) {
    if (left <= 0) break;
    const take = Math.min(invoice.outstanding, left);
    plan.set(invoice.invoiceId, take);
    left -= take;
  }
  return { plan, unallocated: left };
}

const CustomerPaymentDialog: React.FC<{ customerId: string; onClose: () => void; onPaid?: (payment: PaidPayment) => void }> = ({ customerId, onClose, onPaid }) => {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [mode, setMode] = useState<'auto' | 'manual'>('auto');
  const [amountText, setAmountText] = useState('');
  const [manual, setManual] = useState<Record<string, string>>({});
  const [method, setMethod] = useState('cash');
  const [date, setDate] = useState(todayIso());
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [idempotencyKey] = useState(newKey);
  const [receipt, setReceipt] = useState<{ id: string; number: string; html: string } | null>(null);
  const [printBusy, setPrintBusy] = useState(false);
  const [printError, setPrintError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await vyapara().customerReceivables({ token: '', customerId });
        if (cancelled) return;
        if (res?.ok) setSummary(res.data);
        else setLoadError(res?.error?.message ?? 'Gagal memuat piutang pelanggan');
      } catch (err: any) {
        if (!cancelled) setLoadError(err?.message ?? 'Gagal memuat piutang pelanggan');
      }
    })();
    return () => { cancelled = true; };
  }, [customerId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy && !receipt) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onClose, receipt]);

  const balance = Math.max(0, summary?.customer.balance ?? 0);
  const manualAllocations = useMemo(
    () => Object.entries(manual).map(([invoiceId, text]) => ({ invoiceId, amount: digits(text) })).filter((a) => a.amount > 0),
    [manual],
  );
  const amount = mode === 'manual' ? manualAllocations.reduce((s, a) => s + a.amount, 0) : digits(amountText);
  const preview = useMemo(() => (summary && mode === 'auto' ? fifo(summary.invoices, amount) : null), [summary, mode, amount]);

  const problems: string[] = [];
  if (amount <= 0) problems.push('Isi nominal pembayaran.');
  if (amount > balance) problems.push(`Nominal melebihi sisa piutang (${money(balance)}).`);
  if (mode === 'manual' && summary) {
    for (const a of manualAllocations) {
      const inv = summary.invoices.find((i) => i.invoiceId === a.invoiceId);
      if (inv && a.amount > inv.outstanding) problems.push(`Alokasi ${inv.invoiceNumber} melebihi sisa ${money(inv.outstanding)}.`);
    }
  }
  if (method !== 'cash' && !reference.trim()) problems.push('Nomor referensi wajib untuk pembayaran non-tunai.');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || problems.length > 0 || !summary) return;
    if (!window.confirm(`Terima pembayaran ${money(amount)} dari ${summary.customer.name}?`)) return;
    setBusy(true);
    setError(null);
    try {
      const res = await vyapara().receiveCustomerPayment({
        token: '',
        customerId,
        amount,
        paymentMethod: method,
        paymentDate: date,
        reference: reference.trim() || undefined,
        notes: notes.trim() || undefined,
        allocations: mode === 'manual' ? manualAllocations : undefined,
        idempotencyKey,
      });
      if (!res?.ok) {
        setError(res?.error?.message ?? 'Gagal menyimpan pembayaran');
        return;
      }
      onPaid?.({ id: res.data.id, paymentNumber: res.data.paymentNumber, amount: res.data.amount, balanceAfter: res.data.balanceAfter });
      const html = await vyapara().customerPaymentReceiptHtml({ token: '', paymentId: res.data.id });
      if (html?.ok) setReceipt({ id: res.data.id, number: res.data.paymentNumber, html: html.data });
      else onClose();
    } catch (err: any) {
      setError(err?.message ?? 'Gagal menyimpan pembayaran');
    } finally {
      setBusy(false);
    }
  };

  const print = async () => {
    if (!receipt) return;
    setPrintBusy(true);
    setPrintError(null);
    try {
      const res = await vyapara().printCustomerPayment({ token: '', paymentId: receipt.id });
      if (res?.ok) onClose();
      else setPrintError(res?.error?.message ?? 'Gagal mencetak');
    } finally {
      setPrintBusy(false);
    }
  };

  if (receipt) {
    return <PrintPreviewDialog title={`Kuitansi ${receipt.number}`} html={receipt.html} busy={printBusy} error={printError} onClose={onClose} onPrint={print} />;
  }

  const input = 'mt-1 block w-full rounded-lg border border-vyapara-border bg-white px-3 py-2 text-sm text-vyapara-text outline-none focus:ring-2 focus:ring-vyapara-blue';
  const label = 'text-[10px] font-semibold uppercase tracking-wider text-vyapara-secondary';

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/50 p-3 backdrop-blur-sm sm:p-6">
      <section role="dialog" aria-modal="true" aria-label="Pembayaran piutang pelanggan" className="flex max-h-[94vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <header className="flex items-start justify-between gap-3 border-b border-vyapara-border px-5 py-4">
          <div className="min-w-0">
            <p className="text-[10px] uppercase tracking-[0.18em] text-vyapara-secondary">Pelanggan / Piutang</p>
            <h2 className="truncate text-lg font-extrabold text-vyapara-navy">Terima Pembayaran Piutang</h2>
            {summary && <p className="text-xs text-vyapara-secondary">{summary.customer.name} · <span className="font-mono">{summary.customer.code}</span></p>}
          </div>
          <button type="button" onClick={onClose} disabled={busy} className="rounded-lg px-3 py-2 text-sm font-medium text-vyapara-secondary hover:bg-vyapara-surface" aria-label="Tutup">Tutup</button>
        </header>

        {loadError ? (
          <div className="m-5 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{loadError}</div>
        ) : !summary ? (
          <p className="p-8 text-center text-sm text-vyapara-secondary">Memuat piutang…</p>
        ) : (
          <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-xl bg-vyapara-surface p-3"><p className={label}>Sisa Piutang</p><p className="text-lg font-extrabold text-vyapara-navy">{money(balance)}</p></div>
                <div className="rounded-xl bg-vyapara-surface p-3"><p className={label}>Dari Invoice</p><p className="text-lg font-bold text-vyapara-text">{money(summary.invoiceOutstandingTotal)}</p><p className="text-[10px] text-vyapara-secondary">{summary.invoices.length} invoice</p></div>
                <div className="rounded-xl bg-vyapara-surface p-3"><p className={label}>Saldo Tanpa Invoice</p><p className="text-lg font-bold text-vyapara-text">{money(summary.unallocatedBalance)}</p><p className="text-[10px] text-vyapara-secondary">saldo awal / impor</p></div>
              </div>

              {balance <= 0 ? (
                <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">Pelanggan ini tidak memiliki piutang.</p>
              ) : (
                <>
                  <div className="flex flex-wrap items-end gap-3">
                    <div className="flex rounded-lg border border-vyapara-border p-0.5" role="radiogroup" aria-label="Cara alokasi">
                      {(['auto', 'manual'] as const).map((m) => (
                        <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => setMode(m)} className={`rounded-md px-3 py-1.5 text-xs font-semibold ${mode === m ? 'bg-vyapara-navy text-white' : 'text-vyapara-text'}`}>
                          {m === 'auto' ? 'Otomatis (invoice terlama dulu)' : 'Pilih invoice'}
                        </button>
                      ))}
                    </div>
                    {mode === 'auto' && (
                      <label className={`min-w-[220px] flex-1 ${label}`}>Nominal Pembayaran *
                        <div className="mt-1 flex gap-2">
                          <input inputMode="numeric" autoFocus value={amountText} onChange={(e) => setAmountText(fmtInput(digits(e.target.value)))} placeholder="0" className={`${input} mt-0 text-right text-base font-bold`} aria-label="Nominal pembayaran" />
                          <button type="button" onClick={() => setAmountText(fmtInput(balance))} className="whitespace-nowrap rounded-lg border border-vyapara-border px-3 text-xs font-semibold text-vyapara-navy hover:bg-vyapara-light-blue">Lunasi Semua</button>
                        </div>
                      </label>
                    )}
                  </div>

                  <div className="overflow-hidden rounded-xl border border-vyapara-border">
                    <table className="w-full text-sm">
                      <thead className="bg-vyapara-surface text-[10px] uppercase tracking-wider text-vyapara-secondary">
                        <tr>
                          {mode === 'manual' && <th className="px-3 py-2"><span className="sr-only">Pilih</span></th>}
                          <th className="px-3 py-2 text-left">Invoice</th><th className="px-3 py-2 text-left">Tanggal</th>
                          <th className="px-3 py-2 text-right">Piutang</th><th className="px-3 py-2 text-right">Sudah Dibayar</th><th className="px-3 py-2 text-right">Sisa</th><th className="px-3 py-2 text-right">Dibayar Sekarang</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-vyapara-border">
                        {summary.invoices.length === 0 && (
                          <tr><td colSpan={7} className="px-3 py-4 text-center text-xs text-vyapara-secondary">Tidak ada invoice kredit terbuka — pembayaran mengurangi saldo tanpa invoice.</td></tr>
                        )}
                        {summary.invoices.map((inv) => {
                          const selected = manual[inv.invoiceId] !== undefined;
                          const now = mode === 'auto' ? preview?.plan.get(inv.invoiceId) ?? 0 : digits(manual[inv.invoiceId] ?? '');
                          return (
                            <tr key={inv.invoiceId} className={now > 0 ? 'bg-vyapara-light-blue/40' : ''}>
                              {mode === 'manual' && (
                                <td className="px-3 py-2">
                                  <input type="checkbox" checked={selected} aria-label={`Pilih ${inv.invoiceNumber}`} onChange={() => setManual((p) => {
                                    const next = { ...p };
                                    if (next[inv.invoiceId] !== undefined) delete next[inv.invoiceId];
                                    else next[inv.invoiceId] = fmtInput(inv.outstanding);
                                    return next;
                                  })} />
                                </td>
                              )}
                              <td className="px-3 py-2"><div className="font-semibold text-vyapara-navy">{inv.invoiceNumber}</div><div className="text-[10px] text-vyapara-secondary">{inv.transactionNumber}</div></td>
                              <td className="px-3 py-2 whitespace-nowrap">{new Date(inv.invoiceDate).toLocaleDateString('id-ID')}</td>
                              <td className="px-3 py-2 text-right tabular-nums">{money(inv.creditAmount)}</td>
                              <td className="px-3 py-2 text-right tabular-nums">{money(inv.paidAmount)}</td>
                              <td className="px-3 py-2 text-right font-semibold tabular-nums">{money(inv.outstanding)}</td>
                              <td className="px-3 py-2 text-right">
                                {mode === 'manual' && selected ? (
                                  <input inputMode="numeric" value={manual[inv.invoiceId]} onChange={(e) => setManual((p) => ({ ...p, [inv.invoiceId]: fmtInput(digits(e.target.value)) }))}
                                    aria-label={`Nominal untuk ${inv.invoiceNumber}`}
                                    className={`w-28 rounded border px-2 py-1 text-right text-sm ${digits(manual[inv.invoiceId] ?? '') > inv.outstanding ? 'border-red-400 bg-red-50' : 'border-vyapara-border'}`} />
                                ) : (
                                  <span className={`tabular-nums ${now > 0 ? 'font-bold text-vyapara-navy' : 'text-vyapara-secondary'}`}>{now > 0 ? money(now) : '-'}</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  {mode === 'auto' && preview && preview.unallocated > 0 && amount <= balance && (
                    <p className="text-xs text-vyapara-secondary">{money(preview.unallocated)} mengurangi saldo piutang tanpa invoice.</p>
                  )}

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <label className={label}>Metode *
                      <select value={method} onChange={(e) => setMethod(e.target.value)} className={input}>
                        {METHODS.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
                      </select>
                    </label>
                    <label className={label}>Tanggal Bayar *
                      <input type="date" value={date} max={todayIso()} onChange={(e) => setDate(e.target.value)} required className={input} />
                    </label>
                    <label className={label}>No. Referensi {method !== 'cash' ? '*' : ''}
                      <input value={reference} onChange={(e) => setReference(e.target.value)} maxLength={100} placeholder={method === 'cash' ? 'Opsional' : 'No. transfer / approval'} className={input} />
                    </label>
                  </div>
                  <label className={`block ${label}`}>Catatan
                    <input value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} className={input} />
                  </label>
                  {method === 'cash' && <p className="text-[11px] text-vyapara-secondary">Pembayaran tunai dicatat ke Dompet Kas yang sedang terbuka.</p>}
                </>
              )}
              {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</div>}
            </div>

            <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-vyapara-border bg-vyapara-surface px-5 py-3">
              <div className="text-sm">
                <span className="text-vyapara-secondary">Total dibayar </span><b className="text-vyapara-navy">{money(amount)}</b>
                {amount > 0 && amount <= balance && <span className="text-vyapara-secondary"> · sisa piutang setelah ini <b>{money(balance - amount)}</b></span>}
                {problems.length > 0 && amount > 0 && <div className="text-xs text-red-700">{problems[0]}</div>}
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={onClose} disabled={busy} className="rounded-lg border border-vyapara-border bg-white px-4 py-2 text-sm font-medium text-vyapara-secondary">Batal</button>
                <button type="submit" disabled={busy || problems.length > 0 || balance <= 0} className="rounded-lg bg-vyapara-navy px-5 py-2 text-sm font-semibold text-white hover:bg-vyapara-blue disabled:cursor-not-allowed disabled:opacity-50">
                  {busy ? 'Menyimpan…' : 'Simpan Pembayaran'}
                </button>
              </div>
            </footer>
          </form>
        )}
      </section>
    </div>
  );
};

export default CustomerPaymentDialog;
