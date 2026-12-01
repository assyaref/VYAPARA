import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { api, type Freshness, type OwnerAccount, type OwnerSummary } from './api';
import {
  compactRupiah,
  dateTime,
  formatDay,
  localIsoDate,
  number,
  PAYMENT_LABELS,
  percentChange,
  relativeTime,
  rupiah,
  shiftDate,
} from './format';

type Props = {
  session: { owner: OwnerAccount; organizationName: string | null };
  onLogout: () => void;
  onAuthError: (err: unknown) => boolean;
};

type Preset = 'today' | 'yesterday' | '7d' | '30d' | 'month' | 'custom';
const PRESETS: { id: Preset; label: string }[] = [
  { id: 'today', label: 'Hari ini' },
  { id: 'yesterday', label: 'Kemarin' },
  { id: '7d', label: '7 hari' },
  { id: '30d', label: '30 hari' },
  { id: 'month', label: 'Bulan ini' },
  { id: 'custom', label: 'Pilih tanggal' },
];

function presetRange(preset: Exclude<Preset, 'custom'>): { from: string; to: string } {
  const today = localIsoDate(new Date());
  switch (preset) {
    case 'today':
      return { from: today, to: today };
    case 'yesterday': {
      const y = shiftDate(today, -1);
      return { from: y, to: y };
    }
    case '7d':
      return { from: shiftDate(today, -6), to: today };
    case '30d':
      return { from: shiftDate(today, -29), to: today };
    case 'month':
      return { from: `${today.slice(0, 8)}01`, to: today };
  }
}

const REFRESH_MS = 60_000;

export function Dashboard({ session, onLogout, onAuthError }: Props) {
  const [preset, setPreset] = useState<Preset>('today');
  const [range, setRange] = useState(() => presetRange('today'));
  const [data, setData] = useState<OwnerSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [now, setNow] = useState(Date.now());

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const tz = -new Date().getTimezoneOffset();
      setData(await api.summary(range.from, range.to, tz));
      setError(null);
    } catch (err) {
      if (!onAuthError(err)) setError(err instanceof Error ? err.message : 'Gagal memuat data');
    } finally {
      setLoading(false);
      setNow(Date.now());
    }
  }, [range.from, range.to, onAuthError]);

  useEffect(() => {
    void load();
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load();
    }, REFRESH_MS);
    const onVisible = () => document.visibilityState === 'visible' && void load();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [load]);

  const choosePreset = (p: Preset) => {
    setPreset(p);
    if (p !== 'custom') setRange(presetRange(p));
  };

  const storeName = data?.organizationName ?? session.organizationName ?? 'Toko Anda';
  const t = data?.totals;

  return (
    <div className="min-h-screen pb-10">
      <header className="sticky top-0 z-20 border-b border-vy-border bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
          <img src="/logo.png" alt="" className="h-9 w-9 shrink-0 rounded-lg" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-extrabold text-vy-navy sm:text-base">{storeName}</p>
            <p className="truncate text-xs text-vy-muted">Owner: {session.owner.displayName ?? session.owner.username}</p>
          </div>
          <button
            onClick={() => void load()}
            disabled={loading}
            className="rounded-lg border border-vy-border px-3 py-1.5 text-xs font-semibold text-vy-navy hover:bg-vy-light disabled:opacity-60"
          >
            {loading ? 'Memuat…' : 'Muat ulang'}
          </button>
          <button onClick={onLogout} className="rounded-lg px-3 py-1.5 text-xs font-semibold text-vy-muted hover:bg-vy-surface">
            Keluar
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4">
        <section className="mt-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between" aria-label="Filter tanggal">
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:px-0" role="group" aria-label="Rentang waktu">
            {PRESETS.map((p) => (
              <button
                key={p.id}
                onClick={() => choosePreset(p.id)}
                aria-pressed={preset === p.id}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  preset === p.id ? 'bg-vy-navy text-white' : 'bg-white text-vy-text ring-1 ring-vy-border hover:bg-vy-light'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
          {preset === 'custom' ? (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <label className="sr-only" htmlFor="from">Dari</label>
              <input
                id="from"
                type="date"
                value={range.from}
                max={range.to}
                onChange={(e) => e.target.value && setRange((r) => ({ ...r, from: e.target.value }))}
                className="rounded-lg border border-vy-border bg-white px-2 py-1.5"
              />
              <span className="text-vy-muted">s/d</span>
              <label className="sr-only" htmlFor="to">Sampai</label>
              <input
                id="to"
                type="date"
                value={range.to}
                min={range.from}
                max={localIsoDate(new Date())}
                onChange={(e) => e.target.value && setRange((r) => ({ ...r, to: e.target.value }))}
                className="rounded-lg border border-vy-border bg-white px-2 py-1.5"
              />
            </div>
          ) : (
            <p className="text-xs text-vy-muted">
              {range.from === range.to
                ? formatDay(range.from, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
                : `${formatDay(range.from, { day: 'numeric', month: 'short', year: 'numeric' })} – ${formatDay(range.to, { day: 'numeric', month: 'short', year: 'numeric' })}`}
            </p>
          )}
        </section>

        {data && <SyncBanner sync={data.sync} now={now} />}

        {error && (
          <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-vy-bad">
            {error}
          </p>
        )}

        {!data && !error && <p className="mt-10 text-center text-sm text-vy-muted">Memuat laporan…</p>}

        {data && t && (
          <>
            <section className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Ringkasan">
              <Kpi label="Penjualan bersih" value={rupiah(t.netSales)} change={percentChange(t.netSales, data.previous.netSales)} sub="Nilai bersih − retur" accent />
              <Kpi label="Laba kotor" value={rupiah(t.grossProfit)} change={percentChange(t.grossProfit, data.previous.grossProfit)} />
              <Kpi label="Transaksi" value={number(t.transactions)} change={percentChange(t.transactions, data.previous.transactions)} />
              <Kpi label="Rata-rata / transaksi" value={rupiah(t.averageTicket)} sub={`${number(t.itemsSold)} item terjual`} />
            </section>

            <section className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Rincian">
              <MiniStat label="Retur" value={rupiah(t.returns)} sub={`${number(t.returnCount)} retur`} />
              <MiniStat label="Diskon diberikan" value={rupiah(t.discounts)} />
              <MiniStat label="Penjualan kredit" value={rupiah(t.creditSales)} sub="Piutang baru" />
              <MiniStat label="Piutang dibayar" value={rupiah(t.receivablePayments)} sub="Diterima dari pelanggan" />
            </section>

            <div className="mt-4 grid gap-4 lg:grid-cols-3">
              <Card title="Tren penjualan bersih" className="lg:col-span-2">
                {data.daily.length > 1 ? (
                  <SalesChart daily={data.daily} />
                ) : (
                  <p className="py-10 text-center text-sm text-vy-muted">Pilih rentang lebih dari 1 hari untuk melihat tren harian.</p>
                )}
              </Card>
              <Card title="Metode pembayaran">
                <PaymentBars payments={data.payments} />
              </Card>
            </div>

            <div className="mt-4 grid gap-4 lg:grid-cols-3">
              <Card title="Produk terlaris" className="lg:col-span-2">
                <TopProducts rows={data.topProducts} />
              </Card>
              <Card title="Stok menipis">
                <LowStock rows={data.lowStock} />
              </Card>
            </div>

            <Card title="Perangkat kasir" className="mt-4">
              <Devices devices={data.sync.devices} now={now} />
            </Card>

            <p className="mt-6 text-center text-[11px] leading-relaxed text-vy-muted">
              Laporan dihitung dari data yang sudah tersinkron ke server. Transaksi yang masih tertahan di kasir (offline) belum termasuk.
              <br />
              Diperbarui {dateTime(data.generatedAt)} · otomatis setiap menit.
            </p>
          </>
        )}
      </main>
    </div>
  );
}

// ---------------------------------------------------------------------------

const FRESHNESS: Record<Freshness, { label: string; icon: string; cls: string }> = {
  fresh: { label: 'Tersinkron', icon: '●', cls: 'text-vy-good' },
  stale: { label: 'Tertunda', icon: '▲', cls: 'text-vy-warn' },
  offline: { label: 'Tidak sinkron > 24 jam', icon: '■', cls: 'text-vy-bad' },
  never: { label: 'Belum pernah sinkron', icon: '○', cls: 'text-vy-muted' },
};

function SyncBanner({ sync, now }: { sync: OwnerSummary['sync']; now: number }) {
  const lagging = sync.devices.filter((d) => d.status === 'active' && (d.freshness === 'offline' || d.freshness === 'stale'));
  const worst: Freshness = lagging.some((d) => d.freshness === 'offline') ? 'offline' : lagging.length ? 'stale' : sync.lastReceivedAt ? 'fresh' : 'never';
  const f = FRESHNESS[worst];
  const tone =
    worst === 'fresh' ? 'border-green-200 bg-green-50' : worst === 'never' ? 'border-vy-border bg-white' : worst === 'stale' ? 'border-amber-200 bg-amber-50' : 'border-red-200 bg-red-50';
  return (
    <div className={`mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border px-4 py-2.5 text-xs ${tone}`} role="status">
      <span className={`font-bold ${f.cls}`}>
        <span aria-hidden>{f.icon}</span> {worst === 'fresh' ? 'Data terkini' : f.label}
      </span>
      <span className="text-vy-text">Data terakhir masuk: {relativeTime(sync.lastReceivedAt, now)}</span>
      {lagging.length > 0 && <span className="text-vy-text">{lagging.length} perangkat belum sinkron baru-baru ini</span>}
      {sync.conflicts > 0 && <span className="text-vy-warn">{sync.conflicts} data konflik menunggu ditinjau di kasir</span>}
    </div>
  );
}

function Card({ title, children, className = '' }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl border border-vy-border bg-white p-4 ${className}`}>
      <h2 className="mb-3 text-sm font-bold text-vy-text">{title}</h2>
      {children}
    </section>
  );
}

function Kpi({ label, value, change, sub, accent }: { label: string; value: string; change?: number | null; sub?: string; accent?: boolean }) {
  return (
    <div className={`rounded-2xl p-4 ${accent ? 'bg-gradient-to-br from-vy-navy to-vy-blue text-white' : 'border border-vy-border bg-white'}`}>
      <p className={`text-xs font-semibold ${accent ? 'text-white/80' : 'text-vy-muted'}`}>{label}</p>
      <p className="tabular mt-1 truncate text-lg font-extrabold sm:text-2xl" title={value}>{value}</p>
      {change !== undefined && <Change value={change} onDark={accent} />}
      {sub && <p className={`mt-1 text-xs ${accent ? 'text-white/80' : 'text-vy-muted'}`}>{sub}</p>}
    </div>
  );
}

function Change({ value, onDark }: { value: number | null; onDark?: boolean }) {
  const base = onDark ? 'text-white/85' : 'text-vy-muted';
  if (value === null) return <p className={`mt-1 text-xs ${base}`}>Periode lalu: belum ada data</p>;
  const up = value >= 0;
  const color = onDark ? 'text-white' : up ? 'text-vy-good' : 'text-vy-bad';
  return (
    <p className={`mt-1 text-xs ${base}`}>
      <span className={`font-bold ${color}`}>
        <span aria-hidden>{up ? '▲' : '▼'}</span> {Math.abs(value).toLocaleString('id-ID', { maximumFractionDigits: 1 })}%
      </span>{' '}
      vs periode lalu
    </p>
  );
}

function MiniStat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-xl border border-vy-border bg-white px-3 py-2.5">
      <p className="text-[11px] font-semibold text-vy-muted">{label}</p>
      <p className="tabular truncate text-sm font-bold sm:text-base" title={value}>{value}</p>
      {sub && <p className="text-[11px] text-vy-muted">{sub}</p>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sales trend chart (single series: daily net sales, columns)

function useWidth<T extends HTMLElement>(): [RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(el.clientWidth);
    const ro = new ResizeObserver(([entry]) => entry && setWidth(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width];
}

function niceMax(v: number): number {
  if (v <= 0) return 1;
  const exp = 10 ** Math.floor(Math.log10(v));
  const f = v / exp;
  const step = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return step * exp;
}

function SalesChart({ daily }: { daily: OwnerSummary['daily'] }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const [showTable, setShowTable] = useState(false);
  const height = 220;
  const pad = { top: 12, right: 8, bottom: 26, left: 52 };
  const innerW = Math.max(0, width - pad.left - pad.right);
  const innerH = height - pad.top - pad.bottom;

  const maxV = niceMax(Math.max(0, ...daily.map((d) => d.netSales)));
  const minV = Math.min(0, ...daily.map((d) => d.netSales));
  const span = maxV - minV || 1;
  const y = (v: number) => pad.top + ((maxV - v) / span) * innerH;
  const band = daily.length ? innerW / daily.length : 0;
  const barW = Math.max(2, Math.min(24, band - 2));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => minV + f * span);
  const labelEvery = Math.max(1, Math.ceil(daily.length / Math.max(1, Math.floor(innerW / 56))));
  const best = daily.reduce((bi, d, i, arr) => (d.netSales > (arr[bi]?.netSales ?? -Infinity) ? i : bi), 0);

  const barPath = (x: number, v: number) => {
    const y0 = y(0);
    const y1 = y(v);
    const h = Math.abs(y0 - y1);
    if (h < 0.5) return '';
    const r = Math.min(4, h, barW / 2);
    if (v >= 0) {
      return `M${x},${y0} V${y1 + r} Q${x},${y1} ${x + r},${y1} H${x + barW - r} Q${x + barW},${y1} ${x + barW},${y1 + r} V${y0} Z`;
    }
    return `M${x},${y0} V${y1 - r} Q${x},${y1} ${x + r},${y1} H${x + barW - r} Q${x + barW},${y1} ${x + barW},${y1 - r} V${y0} Z`;
  };

  const hovered = hover !== null ? daily[hover] : undefined;

  return (
    <div>
      <div ref={ref} className="relative w-full" onMouseLeave={() => setHover(null)}>
        {width > 0 && (
          <svg width={width} height={height} role="img" aria-label="Grafik penjualan bersih per hari">
            {ticks.map((v) => (
              <g key={v}>
                <line x1={pad.left} x2={width - pad.right} y1={y(v)} y2={y(v)} stroke="var(--color-vy-grid)" strokeWidth={1} />
                <text x={pad.left - 6} y={y(v)} dy="0.32em" textAnchor="end" fontSize={10} fill="var(--color-vy-muted)" className="tabular">
                  {compactRupiah(v)}
                </text>
              </g>
            ))}
            <line x1={pad.left} x2={width - pad.right} y1={y(0)} y2={y(0)} stroke="var(--color-vy-border)" strokeWidth={1} />
            {daily.map((d, i) => {
              const x = pad.left + i * band + (band - barW) / 2;
              return (
                <g key={d.date}>
                  <path d={barPath(x, d.netSales)} fill="var(--color-vy-blue)" opacity={hover === null || hover === i ? 1 : 0.45} />
                  {i % labelEvery === 0 && (
                    <text x={x + barW / 2} y={height - 8} textAnchor="middle" fontSize={10} fill="var(--color-vy-muted)">
                      {formatDay(d.date)}
                    </text>
                  )}
                  <rect
                    x={pad.left + i * band}
                    y={pad.top}
                    width={band}
                    height={innerH}
                    fill="transparent"
                    onMouseEnter={() => setHover(i)}
                    onTouchStart={() => setHover(i)}
                  />
                </g>
              );
            })}
            {daily[best] && daily[best].netSales > 0 && hover === null && (
              <text
                x={pad.left + best * band + band / 2}
                y={y(daily[best].netSales) - 4}
                textAnchor="middle"
                fontSize={10}
                fontWeight={700}
                fill="var(--color-vy-text)"
                className="tabular"
              >
                {compactRupiah(daily[best].netSales)}
              </text>
            )}
          </svg>
        )}
        {hovered && hover !== null && (
          <div
            className="pointer-events-none absolute top-1 z-10 rounded-lg border border-vy-border bg-white px-3 py-2 text-xs shadow-lg"
            style={{
              left: Math.min(Math.max(0, pad.left + hover * band + band / 2 - 80), Math.max(0, width - 160)),
              width: 160,
            }}
          >
            <p className="font-bold">{formatDay(hovered.date, { weekday: 'short', day: 'numeric', month: 'short' })}</p>
            <p className="tabular">Penjualan: {rupiah(hovered.netSales)}</p>
            <p className="tabular text-vy-muted">Laba: {rupiah(hovered.grossProfit)}</p>
            <p className="tabular text-vy-muted">{number(hovered.transactions)} transaksi</p>
          </div>
        )}
      </div>
      <button onClick={() => setShowTable((s) => !s)} className="mt-2 text-xs font-semibold text-vy-blue hover:underline" aria-expanded={showTable}>
        {showTable ? 'Sembunyikan tabel' : 'Lihat sebagai tabel'}
      </button>
      {showTable && (
        <div className="mt-2 max-h-64 overflow-auto">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-white text-left text-vy-muted">
              <tr>
                <th className="py-1.5 font-semibold">Tanggal</th>
                <th className="py-1.5 text-right font-semibold">Penjualan</th>
                <th className="py-1.5 text-right font-semibold">Laba</th>
                <th className="py-1.5 text-right font-semibold">Trx</th>
              </tr>
            </thead>
            <tbody className="tabular">
              {daily.map((d) => (
                <tr key={d.date} className="border-t border-vy-border">
                  <td className="py-1.5">{formatDay(d.date, { weekday: 'short', day: 'numeric', month: 'short' })}</td>
                  <td className="py-1.5 text-right">{rupiah(d.netSales)}</td>
                  <td className="py-1.5 text-right">{rupiah(d.grossProfit)}</td>
                  <td className="py-1.5 text-right">{number(d.transactions)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function PaymentBars({ payments }: { payments: OwnerSummary['payments'] }) {
  const total = payments.reduce((s, p) => s + Math.max(0, p.amount), 0);
  if (!payments.length || total === 0) return <Empty>Belum ada pembayaran pada periode ini.</Empty>;
  return (
    <ul className="space-y-3">
      {payments.map((p) => {
        const share = total ? (Math.max(0, p.amount) / total) * 100 : 0;
        return (
          <li key={p.method} title={`${number(p.count)} transaksi`}>
            <div className="mb-1 flex items-baseline justify-between gap-2 text-xs">
              <span className="font-semibold">{PAYMENT_LABELS[p.method] ?? p.method}</span>
              <span className="tabular text-vy-muted">
                {rupiah(p.amount)} · {share.toLocaleString('id-ID', { maximumFractionDigits: 0 })}%
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-vy-grid">
              <div className="h-2 rounded-full bg-vy-blue" style={{ width: `${share}%` }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function TopProducts({ rows }: { rows: OwnerSummary['topProducts'] }) {
  if (!rows.length) return <Empty>Belum ada penjualan pada periode ini.</Empty>;
  return (
    <div className="-mx-4 overflow-x-auto px-4">
      <table className="w-full min-w-[420px] text-sm">
        <thead className="text-left text-xs text-vy-muted">
          <tr>
            <th className="pb-2 font-semibold">#</th>
            <th className="pb-2 font-semibold">Produk</th>
            <th className="pb-2 text-right font-semibold">Qty</th>
            <th className="pb-2 text-right font-semibold">Penjualan</th>
            <th className="pb-2 text-right font-semibold">Laba</th>
          </tr>
        </thead>
        <tbody className="tabular">
          {rows.map((r, i) => (
            <tr key={r.productId} className="border-t border-vy-border">
              <td className="py-2 pr-2 text-xs text-vy-muted">{i + 1}</td>
              <td className="max-w-[220px] truncate py-2 pr-2 font-medium" title={r.name}>{r.name}</td>
              <td className="py-2 text-right">{number(r.quantity)}</td>
              <td className="py-2 text-right">{rupiah(r.revenue)}</td>
              <td className="py-2 text-right text-vy-muted">{rupiah(r.profit)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function LowStock({ rows }: { rows: OwnerSummary['lowStock'] }) {
  if (!rows.length) return <Empty>Tidak ada produk di bawah stok minimum.</Empty>;
  return (
    <ul className="divide-y divide-vy-border">
      {rows.map((r) => (
        <li key={r.productId} className="flex items-center justify-between gap-3 py-2 text-sm">
          <span className="min-w-0 truncate font-medium" title={r.name}>{r.name}</span>
          <span className={`tabular shrink-0 text-xs font-bold ${r.stock <= 0 ? 'text-vy-bad' : 'text-vy-warn'}`}>
            <span aria-hidden>{r.stock <= 0 ? '■' : '▲'}</span> {number(r.stock)} / min {number(r.minimumStock)}
          </span>
        </li>
      ))}
    </ul>
  );
}

function Devices({ devices, now }: { devices: OwnerSummary['sync']['devices']; now: number }) {
  if (!devices.length) return <Empty>Belum ada perangkat kasir yang terdaftar ke server.</Empty>;
  return (
    <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {devices.map((d) => {
        const f = d.status === 'active' ? FRESHNESS[d.freshness] : { label: 'Dicabut', icon: '✕', cls: 'text-vy-muted' };
        return (
          <li key={d.deviceId} className="rounded-xl border border-vy-border px-3 py-2.5">
            <p className="truncate text-sm font-semibold">{d.deviceName ?? `Perangkat ${d.deviceId.slice(0, 8)}`}</p>
            <p className={`text-xs font-semibold ${f.cls}`}>
              <span aria-hidden>{f.icon}</span> {f.label}
            </p>
            <p className="text-xs text-vy-muted">Sinkron terakhir: {relativeTime(d.lastReceivedAt, now)}</p>
          </li>
        );
      })}
    </ul>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="py-6 text-center text-sm text-vy-muted">{children}</p>;
}
