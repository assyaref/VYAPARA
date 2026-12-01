/* In-app replacement for window.prompt(), which Electron does not implement (it returns nothing). */
import React, { useEffect, useRef, useState } from 'react';

export type ReasonRequest = { title: string; message: string; confirmLabel?: string; onConfirm: (reason: string) => Promise<void> | void };

const ReasonDialog: React.FC<{ request: ReasonRequest; onClose: () => void }> = ({ request, onClose }) => {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const valid = reason.trim().length >= 3;

  useEffect(() => {
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    try {
      await request.onConfirm(reason.trim());
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[130] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
      <form onSubmit={submit} role="dialog" aria-modal="true" aria-label={request.title} className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
        <h2 className="text-lg font-bold text-vyapara-navy">{request.title}</h2>
        <p className="mt-1 text-sm text-vyapara-secondary">{request.message}</p>
        <label className="mt-4 block text-[10px] font-semibold uppercase tracking-wider text-vyapara-secondary">
          Alasan *
          <textarea
            ref={inputRef}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={300}
            rows={3}
            aria-label="Alasan pembatalan"
            className="mt-1 block w-full rounded-lg border border-vyapara-border px-3 py-2 text-sm text-vyapara-text outline-none focus:ring-2 focus:ring-vyapara-blue"
          />
        </label>
        {!valid && reason.length > 0 && <p className="mt-1 text-xs text-red-700">Minimal 3 karakter.</p>}
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={onClose} disabled={busy} className="rounded-lg border border-vyapara-border px-4 py-2 text-sm font-medium text-vyapara-secondary">Batal</button>
          <button type="submit" disabled={!valid || busy} className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50">
            {busy ? 'Memproses…' : request.confirmLabel ?? 'Batalkan'}
          </button>
        </div>
      </form>
    </div>
  );
};

export default ReasonDialog;
