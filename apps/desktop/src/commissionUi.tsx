/* Shared building blocks for the Reseller Settlement & Commission module (VYAPARA design system). */
import React, { useState } from 'react';

export const vyaparaApi = () => (window as any).vyapara;

export const money = (value: number | null | undefined) =>
  value === null || value === undefined ? 'N/A' : `Rp ${Math.round(value).toLocaleString('id-ID')}`;
export const shortMoney = (value: number) =>
  value >= 1_000_000_000 ? `${(value / 1_000_000_000).toFixed(1)}M`
    : value >= 1_000_000 ? `${(value / 1_000_000).toFixed(1)}jt`
      : value >= 1_000 ? `${Math.round(value / 1_000)}rb` : String(Math.round(value));
export const dateText = (value: number | string | null | undefined) => {
  if (value === null || value === undefined || value === '') return '-';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '-' : date.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
};
export const dateTimeText = (value: number | string | null | undefined) => {
  if (value === null || value === undefined || value === '') return '-';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '-' : date.toLocaleString('id-ID');
};
export const periodLabel = (period: string) => {
  const [y, m, d] = period.split('-');
  const date = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d ?? 1)));
  return d
    ? date.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', timeZone: 'UTC' })
    : date.toLocaleDateString('id-ID', { month: 'short', year: '2-digit', timeZone: 'UTC' });
};
export const todayIso = () => new Date().toISOString().slice(0, 10);
export const paymentMethodLabel = (method: string) =>
  ({ cash: 'Tunai', transfer: 'Transfer Bank', qris: 'QRIS', ewallet: 'E-Wallet', other: 'Lainnya', credit: 'Kredit', debit: 'Debit', split: 'Split' } as Record<string, string>)[method] ?? method;

// ---------------------------------------------------------------------------
// status badges (always text + colour, never colour alone)
// ---------------------------------------------------------------------------

const BADGE: Record<string, { label: string; cls: string }> = {
  PENDING: { label: 'Pending', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  PARTIALLY_PAID: { label: 'Dibayar Sebagian', cls: 'bg-sky-50 text-sky-800 border-sky-200' },
  PAID: { label: 'Lunas', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  CANCELLED: { label: 'Dibatalkan', cls: 'bg-slate-100 text-slate-600 border-slate-300' },
  NONE: { label: '-', cls: 'bg-slate-50 text-slate-500 border-slate-200' },
  ACTIVE: { label: 'Aktif', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  MATCHED: { label: '✓ Matched', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  PARTIALLY_MATCHED: { label: '◐ Partially Matched', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  UNMATCHED: { label: '✕ Unmatched', cls: 'bg-red-50 text-red-700 border-red-200' },
  PARTIAL: { label: 'Sebagian', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  UNPAID: { label: 'Belum Bayar', cls: 'bg-red-50 text-red-700 border-red-200' },
};

export const StatusBadge: React.FC<{ status: string; label?: string }> = ({ status, label }) => {
  const badge = BADGE[status] ?? { label: status, cls: 'bg-slate-50 text-slate-600 border-slate-200' };
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${badge.cls}`}>
      {label ?? badge.label}
    </span>
  );
};

// ---------------------------------------------------------------------------
// KPI card — same look as the main Dashboard KPI cards
// ---------------------------------------------------------------------------

const TONES = {
  blue: 'from-[#1976D2] to-[#42A5F5]',
  navy: 'from-[#0D47A1] to-[#1976D2]',
  green: 'from-[#2E7D32] to-[#66BB6A]',
  orange: 'from-[#F57C00] to-[#FFB74D]',
  red: 'from-[#C62828] to-[#EF5350]',
  purple: 'from-[#5E35B1] to-[#9575CD]',
} as const;

export const KpiCard: React.FC<{ label: string; value: string; sub?: string; tone: keyof typeof TONES; icon: React.ReactNode }> = ({ label, value, sub, tone, icon }) => (
  <div className="flex min-w-0 items-center gap-3 rounded-2xl border border-vyapara-border bg-white p-4 shadow-sm">
    <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${TONES[tone]} text-white`}>{icon}</div>
    <div className="min-w-0">
      <p className="truncate text-[10px] uppercase tracking-wider text-vyapara-secondary">{label}</p>
      <p className="truncate text-lg font-extrabold leading-tight text-vyapara-navy xl:text-xl" title={value}>{value}</p>
      {sub && <p className="truncate text-[10px] font-medium text-vyapara-secondary">{sub}</p>}
    </div>
  </div>
);

const svg = { className: 'h-5 w-5', viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
export const kpiIcons = {
  sales: <svg {...svg}><path d="M4 19V5M4 19h16M8 15l4-4 3 3 5-6" /></svg>,
  invoice: <svg {...svg}><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" /><path d="M14 2v6h6M8 13h8M8 17h5" /></svg>,
  commission: <svg {...svg}><circle cx="12" cy="12" r="9" /><path d="M15 9.5c-.5-1-1.6-1.5-3-1.5-1.7 0-3 .8-3 2s1.3 1.7 3 2 3 .8 3 2-1.3 2-3 2c-1.4 0-2.5-.5-3-1.5M12 6v2M12 16v2" /></svg>,
  outstanding: <svg {...svg}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>,
  paid: <svg {...svg}><path d="M20 6L9 17l-5-5" /></svg>,
  store: <svg {...svg}><path d="M3 9l1.5-5h15L21 9M4 9v11h16V9M3 9h18M9 20v-6h6v6" /></svg>,
};

// ---------------------------------------------------------------------------
// filter bar — one row above the content
// ---------------------------------------------------------------------------

export type Filters = { startDate: string; endDate: string; resellerId: string; search: string };
export type ResellerOption = { id: string; code: string; name: string };

export const FilterBar: React.FC<{
  filters: Filters;
  onChange: (next: Filters) => void;
  resellers: ResellerOption[];
  children?: React.ReactNode;
}> = ({ filters, onChange, resellers, children }) => {
  const set = (patch: Partial<Filters>) => onChange({ ...filters, ...patch });
  const preset = (days: number | 'month' | 'all') => {
    if (days === 'all') return set({ startDate: '', endDate: '' });
    const end = new Date();
    const start = new Date();
    if (days === 'month') start.setUTCDate(1);
    else start.setUTCDate(start.getUTCDate() - (days - 1));
    set({ startDate: start.toISOString().slice(0, 10), endDate: end.toISOString().slice(0, 10) });
  };
  const input = 'rounded-lg border border-vyapara-border bg-white px-3 py-2 text-sm text-vyapara-text outline-none focus:ring-2 focus:ring-vyapara-blue';
  return (
    <div className="flex flex-wrap items-end gap-2 rounded-2xl border border-vyapara-border bg-white p-3 shadow-sm">
      <label className="text-[10px] font-semibold uppercase tracking-wider text-vyapara-secondary">
        Dari
        <input type="date" value={filters.startDate} onChange={(e) => set({ startDate: e.target.value })} className={`mt-1 block ${input}`} />
      </label>
      <label className="text-[10px] font-semibold uppercase tracking-wider text-vyapara-secondary">
        Sampai
        <input type="date" value={filters.endDate} onChange={(e) => set({ endDate: e.target.value })} className={`mt-1 block ${input}`} />
      </label>
      <div className="flex gap-1 pb-0.5">
        {([[7, '7H'], [30, '30H'], ['month', 'Bulan Ini'], ['all', 'Semua']] as const).map(([value, label]) => (
          <button key={label} type="button" onClick={() => preset(value)} className="rounded-lg border border-vyapara-border px-2.5 py-2 text-xs font-semibold text-vyapara-navy hover:bg-vyapara-light-blue">
            {label}
          </button>
        ))}
      </div>
      <label className="min-w-[180px] flex-1 text-[10px] font-semibold uppercase tracking-wider text-vyapara-secondary">
        Reseller
        <select value={filters.resellerId} onChange={(e) => set({ resellerId: e.target.value })} className={`mt-1 block w-full ${input}`}>
          <option value="">Semua reseller</option>
          {resellers.map((r) => <option key={r.id} value={r.id}>{r.code} — {r.name}</option>)}
        </select>
      </label>
      <label className="min-w-[200px] flex-1 text-[10px] font-semibold uppercase tracking-wider text-vyapara-secondary">
        Cari
        <input type="search" value={filters.search} onChange={(e) => set({ search: e.target.value })} placeholder="Nama / kode reseller, no. invoice…" className={`mt-1 block w-full ${input}`} />
      </label>
      {children}
    </div>
  );
};

// ---------------------------------------------------------------------------
// charts — hand-rolled SVG, thin marks, recessive grid, hover tooltip on every mark
// ---------------------------------------------------------------------------

export const SERIES = { primary: '#1976D2', secondary: '#FF8F00' } as const;
const GRID = '#E2E8F0';
const AXIS_TEXT = '#64748B';

type Tip = { x: number; y: number; lines: string[] } | null;

const Tooltip: React.FC<{ tip: Tip }> = ({ tip }) =>
  tip ? (
    <div className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg border border-vyapara-border bg-white px-2.5 py-1.5 text-[11px] shadow-lg" style={{ left: tip.x, top: tip.y - 6 }}>
      {tip.lines.map((line, i) => <div key={i} className={i === 0 ? 'font-semibold text-vyapara-navy' : 'text-vyapara-text'}>{line}</div>)}
    </div>
  ) : null;

export const ChartEmpty: React.FC<{ text?: string }> = ({ text }) => (
  <p className="py-12 text-center text-sm text-vyapara-secondary">{text ?? 'Belum ada data pada periode ini.'}</p>
);

/** Horizontal bars, one series. Names on the left, value labels at the bar end. */
export const HBarChart: React.FC<{ data: { label: string; value: number; extra?: string }[]; valueLabel: string }> = ({ data, valueLabel }) => {
  const [tip, setTip] = useState<Tip>(null);
  if (data.length === 0) return <ChartEmpty />;
  const max = Math.max(...data.map((d) => d.value), 1);
  const rowH = 30;
  const W = 560;
  const labelW = 140;
  const valueW = 70;
  const plotW = W - labelW - valueW;
  const H = data.length * rowH + 6;
  return (
    <div className="relative" onMouseLeave={() => setTip(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Grafik ${valueLabel} per reseller`}>
        {data.map((d, i) => {
          const y = i * rowH + 6;
          const w = Math.max(2, (d.value / max) * plotW);
          return (
            <g key={d.label + i}>
              <text x={labelW - 8} y={y + 13} fontSize="11" fill="#1E293B" textAnchor="end">{d.label.length > 20 ? `${d.label.slice(0, 19)}…` : d.label}</text>
              <path d={`M${labelW},${y + 3} h${w - 4} a4,4 0 0 1 4,4 v8 a4,4 0 0 1 -4,4 h-${w - 4} z`} fill={SERIES.primary} />
              <text x={labelW + w + 6} y={y + 14} fontSize="10.5" fill={AXIS_TEXT}>{shortMoney(d.value)}</text>
              <rect
                x={0} y={y} width={W} height={rowH} fill="transparent"
                onMouseMove={(e) => {
                  const box = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect();
                  setTip({ x: ((labelW + w) / W) * box.width, y: (y / H) * box.height, lines: [d.label, `${valueLabel}: ${money(d.value)}`, ...(d.extra ? [d.extra] : [])] });
                }}
              />
            </g>
          );
        })}
      </svg>
      <Tooltip tip={tip} />
    </div>
  );
};

/** Vertical columns; one or two series (grouped side by side, 2px gap). */
export const ColumnChart: React.FC<{
  periods: string[];
  series: { name: string; color: string; values: number[] }[];
  ariaLabel: string;
  /** Axis/tooltip label for a period key; defaults to month/day formatting. */
  formatLabel?: (period: string) => string;
}> = ({ periods, series, ariaLabel, formatLabel = periodLabel }) => {
  const [tip, setTip] = useState<Tip>(null);
  if (periods.length === 0) return <ChartEmpty />;
  const W = 600;
  const H = 210;
  const pad = { l: 44, r: 8, t: 12, b: 26 };
  const plotW = W - pad.l - pad.r;
  const plotH = H - pad.t - pad.b;
  const max = Math.max(...series.flatMap((s) => s.values), 1);
  const slot = plotW / periods.length;
  const groupW = Math.min(slot * 0.7, 56);
  const barW = (groupW - (series.length - 1) * 2) / series.length;
  const ticks = [0, 1, 2, 3, 4].map((i) => (max / 4) * i);
  const labelEvery = Math.ceil(periods.length / 10);
  return (
    <div className="relative" onMouseLeave={() => setTip(null)}>
      {series.length > 1 && (
        <div className="mb-1 flex flex-wrap gap-4 text-[11px] text-vyapara-text">
          {series.map((s) => (
            <span key={s.name} className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} />{s.name}</span>
          ))}
        </div>
      )}
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={ariaLabel}>
        {ticks.map((t, i) => {
          const y = pad.t + plotH - (t / max) * plotH;
          return (
            <g key={i}>
              <line x1={pad.l} x2={W - pad.r} y1={y} y2={y} stroke={GRID} strokeDasharray={i === 0 ? undefined : '3 4'} />
              <text x={pad.l - 6} y={y + 3} fontSize="10" fill={AXIS_TEXT} textAnchor="end">{shortMoney(t)}</text>
            </g>
          );
        })}
        {periods.map((period, pi) => {
          const x0 = pad.l + pi * slot + (slot - groupW) / 2;
          return (
            <g key={period}>
              {series.map((s, si) => {
                const v = s.values[pi] ?? 0;
                const h = (v / max) * plotH;
                const x = x0 + si * (barW + 2);
                const r =Math.min(4, barW / 2, h);
                return h > 0 ? (
                  <path key={s.name} d={`M${x},${pad.t + plotH} v-${h - r} a${r},${r} 0 0 1 ${r},-${r} h${barW - 2 * r} a${r},${r} 0 0 1 ${r},${r} v${h - r} z`} fill={s.color} />
                ) : null;
              })}
              {pi % labelEvery === 0 && (
                <text x={pad.l + pi * slot + slot / 2} y={H - 8} fontSize="10" fill={AXIS_TEXT} textAnchor="middle">{formatLabel(period)}</text>
              )}
              <rect
                x={pad.l + pi * slot} y={pad.t} width={slot} height={plotH} fill="transparent"
                onMouseMove={(e) => {
                  const box = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect();
                  const top = Math.max(...series.map((s) => s.values[pi] ?? 0));
                  setTip({
                    x: ((pad.l + pi * slot + slot / 2) / W) * box.width,
                    y: ((pad.t + plotH - (top / max) * plotH) / H) * box.height,
                    lines: [formatLabel(period), ...series.map((s) => `${s.name}: ${money(s.values[pi] ?? 0)}`)],
                  });
                }}
              />
            </g>
          );
        })}
      </svg>
      <Tooltip tip={tip} />
    </div>
  );
};

// ---------------------------------------------------------------------------
// export
// ---------------------------------------------------------------------------

const csvCell = (value: unknown) => {
  const str = String(value ?? '');
  return /[",\r\n;]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
};

/** CSV with UTF-8 BOM so Microsoft Excel opens names and "Rp" columns correctly. Uses the existing file:saveCsv channel. */
export async function exportCsv(filename: string, rows: Record<string, unknown>[]): Promise<string | null> {
  if (rows.length === 0) return 'Tidak ada data untuk diekspor.';
  const headers = Object.keys(rows[0]!);
  const lines = [headers.map(csvCell).join(','), ...rows.map((row) => headers.map((h) => csvCell(row[h])).join(','))];
  const res = await vyaparaApi().saveCsv({ token: '', filename, content: `${String.fromCharCode(0xfeff)}${lines.join('\r\n')}` });
  if (!res?.ok) return res?.error?.message ?? 'Gagal menyimpan file';
  return null;
}

export const Panel: React.FC<{ title: string; subtitle?: string; actions?: React.ReactNode; children: React.ReactNode; className?: string }> = ({ title, subtitle, actions, children, className }) => (
  <section className={`min-w-0 rounded-2xl border border-vyapara-border bg-white p-5 shadow-sm ${className ?? ''}`}>
    <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
      <div className="min-w-0">
        <h2 className="font-bold text-vyapara-navy">{title}</h2>
        {subtitle && <p className="text-xs text-vyapara-secondary">{subtitle}</p>}
      </div>
      {actions}
    </div>
    {children}
  </section>
);

export const th = 'px-3 py-2 text-left text-[10px] font-semibold uppercase tracking-wider text-vyapara-secondary whitespace-nowrap';
export const thR = `${th} text-right`;
export const td = 'px-3 py-2 text-sm whitespace-nowrap';
export const tdR = `${td} text-right tabular-nums`;
export const btn = 'rounded-lg border border-vyapara-border px-3 py-1.5 text-xs font-semibold text-vyapara-navy hover:bg-vyapara-light-blue disabled:cursor-not-allowed disabled:opacity-40';
export const btnPrimary = 'rounded-lg bg-vyapara-navy px-4 py-2 text-sm font-semibold text-white hover:bg-vyapara-blue disabled:cursor-not-allowed disabled:opacity-50';
