import React from 'react';

type PrintPreviewDialogProps = {
  title: string;
  html: string;
  error?: string | null;
  busy?: boolean;
  onClose: () => void;
  onPrint: () => void;
};

const PrintPreviewDialog: React.FC<PrintPreviewDialogProps> = ({ title, html, error, busy = false, onClose, onPrint }) => {
  const previewHtml = html.replace(
    /<\/head>/i,
    '<style>@media screen{body{margin:20px auto!important;box-shadow:0 2px 18px rgba(15,23,42,.16)}}</style></head>',
  );

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 p-3 backdrop-blur-sm sm:p-6">
    <section
      role="dialog"
      aria-modal="true"
      aria-label={`Pratinjau ${title}`}
      className="flex max-h-[96vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
    >
      <header className="flex items-center justify-between gap-3 border-b border-vyapara-border px-4 py-3 sm:px-6">
        <div className="min-w-0">
          <h2 className="truncate text-base font-bold text-vyapara-navy">Pratinjau {title}</h2>
          <p className="text-xs text-vyapara-secondary">Pratinjau dokumen PARKER GRAFIKA sebelum mencetak.</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg px-3 py-2 text-sm font-medium text-vyapara-secondary hover:bg-vyapara-surface"
          aria-label="Tutup pratinjau"
        >
          Tutup
        </button>
      </header>
      <div className="min-h-0 flex-1 bg-slate-100 p-2 sm:p-4">
        <p role="note" className="mb-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-900">
          Pratinjau ditampilkan di aplikasi. Dialog Windows berikutnya hanya untuk memilih printer; pesannya tentang print preview tidak berarti pratinjau dokumen gagal.
        </p>
        {error && (
          <div role="alert" className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </div>
        )}
        <iframe
          title={`Pratinjau dokumen ${title}`}
          srcDoc={previewHtml}
          sandbox=""
          className="h-[58vh] min-h-[320px] w-full rounded-lg border border-slate-200 bg-white sm:h-[68vh]"
        />
      </div>
      <footer className="flex flex-col-reverse justify-end gap-2 border-t border-vyapara-border px-4 py-3 sm:flex-row sm:px-6">
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg border border-vyapara-border px-4 py-2 text-sm font-medium text-vyapara-secondary hover:bg-vyapara-surface"
        >
          Batal
        </button>
        <button
          type="button"
          onClick={onPrint}
          disabled={busy}
          className="rounded-lg bg-vyapara-navy px-5 py-2 text-sm font-semibold text-white hover:bg-vyapara-blue disabled:cursor-not-allowed disabled:opacity-60"
        >
          {busy ? 'Membuka opsi cetak…' : 'Cetak / Pilih Printer'}
        </button>
      </footer>
    </section>
    </div>
  );
};

export default PrintPreviewDialog;
