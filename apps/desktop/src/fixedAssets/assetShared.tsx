/* Shared building blocks for Inventory Valuation & Fixed Asset Management (VYAPARA design system). */
import React, { useEffect } from 'react';
import { money, vyaparaApi } from '../commissionUi';

export const STATUS_LABEL: Record<string, string> = { ACTIVE: 'Aktif', MAINTENANCE: 'Perbaikan', DISPOSED: 'Dilepas', RETIRED: 'Dihentikan' };
export const STATUS_CLS: Record<string, string> = {
  ACTIVE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  MAINTENANCE: 'bg-amber-50 text-amber-800 border-amber-200',
  DISPOSED: 'bg-slate-100 text-slate-600 border-slate-300',
  RETIRED: 'bg-slate-100 text-slate-600 border-slate-300',
};
export const CONDITION_LABEL: Record<string, string> = { GOOD: 'Baik', FAIR: 'Cukup', DAMAGED: 'Rusak Ringan', BROKEN: 'Rusak Berat' };
export const METHOD_LABEL: Record<string, string> = { STRAIGHT_LINE: 'Garis Lurus', DECLINING_BALANCE: 'Saldo Menurun' };
export const FUNDING_LABEL: Record<string, string> = { CASH: 'Kas', BANK: 'Bank', PAYABLE: 'Utang Usaha', OPENING_EQUITY: 'Saldo Awal' };
export const DISPOSAL_LABEL: Record<string, string> = { SALE: 'Penjualan', WRITE_OFF: 'Penghapusan', RETIREMENT: 'Penghentian' };
export const MAINTENANCE_LABEL: Record<string, string> = { PREVENTIVE: 'Preventif', CORRECTIVE: 'Perbaikan', INSPECTION: 'Inspeksi', UPGRADE: 'Upgrade' };
export const MOVEMENT_LABEL: Record<string, string> = {
  REGISTER: 'Registrasi', EDIT: 'Perubahan Data', TRANSFER: 'Mutasi', STATUS: 'Status', OPENING_CORRECTION: 'Koreksi Saldo Awal',
  MAINTENANCE: 'Pemeliharaan', DISPOSAL: 'Pelepasan', RETIREMENT: 'Penghentian', DOCUMENT: 'Dokumen',
};

export type Asset = {
  id: string; assetCode: string; name: string; categoryId: string; categoryName: string; categoryCode: string; origin: 'OLD' | 'NEW';
  brand: string | null; model: string | null; serialNumber: string | null; condition: string; location: string | null; responsiblePerson: string | null;
  acquisitionDate: string; acquisitionCost: number; residualValue: number; usefulLifeMonths: number; depreciationMethod: 'STRAIGHT_LINE' | 'DECLINING_BALANCE';
  depreciationRatePercent: number; depreciationStartDate: string; openingPeriod: string; openingAccumulatedDepreciation: number; postedDepreciation: number;
  accumulatedDepreciation: number; bookValue: number; depreciableAmount: number; annualDepreciation: number; monthlyDepreciation: number; remainingLifeMonths: number;
  fullyDepreciated: boolean; lastDepreciationPeriod: string | null; nextDepreciationPeriod: string | null; fundingSource: string; supplierName: string | null;
  supplierInvoiceId: string | null; purchaseInvoiceNumber: string | null; paymentReference: string | null; status: string; disposalDate: string | null; notes: string | null;
};
export type AssetCategory = { id: string; code: string; name: string; defaultMethod: string; defaultRatePercent: number; defaultUsefulLifeMonths: number; assetCount: number };

export const AssetStatusBadge: React.FC<{ status: string }> = ({ status }) => (
  <span className={`inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${STATUS_CLS[status] ?? 'bg-slate-50 text-slate-600 border-slate-200'}`}>
    {STATUS_LABEL[status] ?? status}
  </span>
);

export const lifeText = (months: number) => {
  if (months < 12) return `${months} bln`;
  return months % 12 === 0 ? `${months / 12} th` : `${Math.floor(months / 12)} th ${months % 12} bln`;
};
export const periodText = (period: string | null | undefined) => {
  if (!period) return '-';
  const [y, m] = period.split('-');
  if (!y || !m) return period;
  return new Date(Date.UTC(Number(y), Number(m) - 1, 1)).toLocaleDateString('id-ID', { month: 'short', year: 'numeric', timeZone: 'UTC' });
};
export const currentPeriod = () => new Date().toISOString().slice(0, 7);
export const shiftPeriod = (period: string, months: number) => {
  const [y, m] = period.split('-').map(Number) as [number, number];
  const index = y * 12 + (m - 1) + months;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
};

export const inputCls = 'w-full rounded-lg border border-vyapara-border bg-white px-3 py-2 text-sm text-vyapara-text outline-none focus:ring-2 focus:ring-vyapara-blue disabled:bg-vyapara-surface disabled:text-vyapara-secondary';
export const labelCls = 'mb-1 block text-[10px] font-semibold uppercase tracking-wider text-vyapara-secondary';

export const Field: React.FC<{ label: string; hint?: string; children: React.ReactNode; className?: string }> = ({ label, hint, children, className }) => (
  <label className={`block ${className ?? ''}`}>
    <span className={labelCls}>{label}</span>
    {children}
    {hint && <span className="mt-0.5 block text-[10px] text-vyapara-secondary">{hint}</span>}
  </label>
);

export const ErrorBanner: React.FC<{ message: string | null; onClose?: () => void }> = ({ message, onClose }) =>
  message ? (
    <div role="alert" className="mb-4 flex items-start justify-between gap-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
      <span>{message}</span>
      {onClose && <button type="button" onClick={onClose} className="text-xs font-semibold" aria-label="Tutup pesan">✕</button>}
    </div>
  ) : null;

export const SuccessBanner: React.FC<{ message: string | null }> = ({ message }) =>
  message ? <div role="status" className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{message}</div> : null;

export const Modal: React.FC<{ title: string; subtitle?: string; onClose: () => void; children: React.ReactNode; wide?: boolean; footer?: React.ReactNode }> = ({ title, subtitle, onClose, children, wide, footer }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
      <section role="dialog" aria-modal="true" aria-label={title} className={`flex max-h-[94vh] w-full ${wide ? 'max-w-5xl' : 'max-w-2xl'} flex-col overflow-hidden rounded-2xl bg-white shadow-2xl`}>
        <header className="flex items-start justify-between gap-3 border-b border-vyapara-border px-5 py-3">
          <div className="min-w-0">
            <h2 className="truncate text-base font-bold text-vyapara-navy">{title}</h2>
            {subtitle && <p className="text-xs text-vyapara-secondary">{subtitle}</p>}
          </div>
          <button type="button" onClick={onClose} className="rounded-lg px-2 py-1 text-sm text-vyapara-secondary hover:bg-vyapara-surface" aria-label="Tutup">✕</button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <footer className="flex flex-wrap justify-end gap-2 border-t border-vyapara-border px-5 py-3">{footer}</footer>}
      </section>
    </div>
  );
};

// ---------------------------------------------------------------------------
// reports: one tabular shape → table + PDF / Excel / CSV export
// ---------------------------------------------------------------------------

export type ReportColumn = { key: string; label: string; type: 'text' | 'money' | 'number' | 'date' | 'percent' };
export type Report = { type: string; title: string; subtitle: string; columns: ReportColumn[]; rows: Record<string, string | number | null>[]; totals: Record<string, number> };

export function formatCell(column: ReportColumn, value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return column.type === 'money' ? 'N/A' : '-';
  if (column.type === 'money') return money(Number(value));
  if (column.type === 'number') return Number(value).toLocaleString('id-ID');
  if (column.type === 'percent') return `${Number(value).toLocaleString('id-ID')}%`;
  return String(value);
}

const isNumeric = (c: ReportColumn) => c.type === 'money' || c.type === 'number' || c.type === 'percent';

export const ReportTable: React.FC<{ report: Report; maxRows?: number; emptyText?: string }> = ({ report, maxRows = 1000, emptyText }) => {
  const shown = report.rows.slice(0, maxRows);
  const hasTotals = Object.keys(report.totals).length > 0 && report.rows.length > 0;
  return (
    <div className="overflow-x-auto rounded-xl border border-vyapara-border">
      <table className="w-full text-sm">
        <thead className="sticky top-0 bg-vyapara-surface">
          <tr>
            {report.columns.map((c) => (
              <th key={c.key} scope="col" className={`whitespace-nowrap px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-vyapara-secondary ${isNumeric(c) ? 'text-right' : 'text-left'}`}>{c.label}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-vyapara-border">
          {shown.map((row, i) => (
            <tr key={i} className="hover:bg-vyapara-surface/60">
              {report.columns.map((c) => (
                <td key={c.key} className={`whitespace-nowrap px-3 py-2 ${isNumeric(c) ? 'text-right tabular-nums' : ''} ${c.type === 'money' && Number(row[c.key]) < 0 ? 'text-red-600' : ''}`}>{formatCell(c, row[c.key])}</td>
              ))}
            </tr>
          ))}
          {report.rows.length === 0 && (
            <tr><td colSpan={report.columns.length} className="px-3 py-10 text-center text-sm text-vyapara-secondary">{emptyText ?? 'Tidak ada data untuk filter ini.'}</td></tr>
          )}
        </tbody>
        {hasTotals && (
          <tfoot className="border-t-2 border-vyapara-navy bg-vyapara-light-blue/40 font-bold">
            <tr>
              {report.columns.map((c, i) => (
                <td key={c.key} className={`whitespace-nowrap px-3 py-2 ${isNumeric(c) ? 'text-right tabular-nums' : ''}`}>
                  {i === 0 ? 'TOTAL' : report.totals[c.key] !== undefined ? formatCell(c, report.totals[c.key]) : ''}
                </td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
      {report.rows.length > maxRows && <p className="border-t border-vyapara-border px-3 py-2 text-xs text-vyapara-secondary">Menampilkan {maxRows} dari {report.rows.length} baris. Ekspor untuk data lengkap.</p>}
    </div>
  );
};

const fileSafe = (text: string) => text.replace(/[^\w-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');

/** Exports a report. Returns an error message, or null when saved / cancelled. */
export async function exportReport(report: Report, format: 'pdf' | 'xlsx' | 'csv'): Promise<string | null> {
  if (report.rows.length === 0) return 'Tidak ada data untuk diekspor.';
  const base = `${fileSafe(report.title)}-${new Date().toISOString().slice(0, 10)}`;
  const api = vyaparaApi();
  let res: any;
  if (format === 'pdf') {
    res = await api.savePdf({
      token: '',
      filename: `${base}.pdf`,
      title: report.title,
      subtitle: report.subtitle,
      headers: report.columns.map((c) => c.label),
      rows: report.rows.map((r) => report.columns.map((c) => formatCell(c, r[c.key]))),
      totals: report.columns.filter((c) => report.totals[c.key] !== undefined && c.type === 'money').map((c) => ({ label: `Total ${c.label}`, value: formatCell(c, report.totals[c.key]) })),
    });
  } else if (format === 'xlsx') {
    res = await api.saveXlsx({
      token: '',
      filename: `${base}.xlsx`,
      sheetName: report.title.slice(0, 31),
      title: report.title,
      subtitle: report.subtitle,
      headers: report.columns.map((c) => c.label),
      columnTypes: report.columns.map((c) => c.type),
      rows: report.rows.map((r) => report.columns.map((c) => (r[c.key] === undefined ? null : r[c.key]))),
      totals: Object.keys(report.totals).length ? report.columns.map((c, i) => (i === 0 ? 'TOTAL' : report.totals[c.key] ?? null)) : undefined,
    });
  } else {
    const cell = (v: unknown) => { const s = String(v ?? ''); return /[",\r\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const lines = [
      report.columns.map((c) => cell(c.label)).join(','),
      ...report.rows.map((r) => report.columns.map((c) => cell(r[c.key])).join(',')),
    ];
    res = await api.saveCsv({ token: '', filename: `${base}.csv`, content: `${String.fromCharCode(0xfeff)}${lines.join('\r\n')}` });
  }
  if (!res?.ok) return res?.error?.message ?? 'Gagal menyimpan file';
  return null;
}

export const ExportButtons: React.FC<{ onExport: (format: 'pdf' | 'xlsx' | 'csv') => void; disabled?: boolean }> = ({ onExport, disabled }) => (
  <div className="flex gap-1.5">
    {([['pdf', 'PDF'], ['xlsx', 'Excel'], ['csv', 'CSV']] as const).map(([format, label]) => (
      <button key={format} type="button" disabled={disabled} onClick={() => onExport(format)} className="rounded-lg border border-vyapara-border px-3 py-1.5 text-xs font-semibold text-vyapara-navy hover:bg-vyapara-light-blue disabled:cursor-not-allowed disabled:opacity-40">
        ⤓ {label}
      </button>
    ))}
  </div>
);

/** Page header consistent with the rest of VYAPARA. */
export const PageHeader: React.FC<{ title: string; subtitle: string; actions?: React.ReactNode }> = ({ title, subtitle, actions }) => (
  <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
    <div>
      <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-vyapara-secondary">Inventaris &amp; Aset</p>
      <h1 className="text-2xl font-bold text-vyapara-navy">{title}</h1>
      <p className="text-sm text-vyapara-secondary">{subtitle}</p>
    </div>
    {actions}
  </header>
);

export async function call<T = any>(promise: Promise<any>): Promise<T> {
  const res = await promise;
  if (!res?.ok) throw new Error(res?.error?.message ?? 'Permintaan gagal');
  return res.data as T;
}
