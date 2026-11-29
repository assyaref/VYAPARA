const idr = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });
const plain = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 });

export const rupiah = (n: number): string => idr.format(Math.round(n));
export const number = (n: number): string => plain.format(n);

/** Compact axis label: 1,2 jt / 850 rb */
export function compactRupiah(n: number): string {
  const abs = Math.abs(n);
  if (abs >= 1_000_000_000) return `${plain.format(Math.round(n / 100_000_000) / 10)} M`;
  if (abs >= 1_000_000) return `${plain.format(Math.round(n / 100_000) / 10)} jt`;
  if (abs >= 1_000) return `${plain.format(Math.round(n / 1_000))} rb`;
  return plain.format(n);
}

export function percentChange(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null;
  return ((current - previous) / Math.abs(previous)) * 100;
}

const DAY = 86_400_000;

/** Local calendar date (YYYY-MM-DD) in the browser's time zone. */
export function localIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function shiftDate(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  return localIsoDate(new Date(new Date(y, m - 1, d).getTime() + days * DAY + 12 * 3_600_000));
}

export function formatDay(iso: string, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }): string {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d).toLocaleDateString('id-ID', opts);
}

export function relativeTime(iso: string | null, now = Date.now()): string {
  if (!iso) return 'belum pernah';
  const diff = Math.max(0, now - Date.parse(iso));
  const min = Math.floor(diff / 60_000);
  if (min < 1) return 'baru saja';
  if (min < 60) return `${min} menit lalu`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} jam lalu`;
  const days = Math.floor(h / 24);
  return `${days} hari lalu`;
}

export function dateTime(iso: string): string {
  return new Date(iso).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export const PAYMENT_LABELS: Record<string, string> = {
  cash: 'Tunai',
  qris: 'QRIS',
  transfer: 'Transfer',
  ewallet: 'E-Wallet',
  credit: 'Kredit / Piutang',
};
