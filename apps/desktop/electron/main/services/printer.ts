/**
 * Thermal/receipt printing service.
 *
 * Approach: render an HTML document sized to the physical paper (58mm / 80mm)
 * into a hidden BrowserWindow and print via the Windows print subsystem. The
 * thermal driver translates to ESC/POS natively. Raw ESC/POS bytes are NOT
 * written directly (requires native bindings built with Visual Studio Build
 * Tools, not available here) — the driver path is the standard Electron
 * approach for thermal printers and is fully compatible with ESC/POS
 * printers (they advertise as normal printers to Windows).
 *
 * Config (stored in settings table, editable from UI / superadmin):
 *   printer_name        — Windows printer name (empty = default/show dialog)
 *   printer_paper_width — '58mm' | '80mm'
 *   printer_silent      — '1' = skip print dialog (default 0)
 */
import { app, BrowserWindow } from 'electron';
import * as path from 'node:path';
import type { AppDatabase } from '../db/open';
import { AppError } from '../errors';
import { brandLogoDataUrl, getBranding } from './superadmin';
import type { SettlementRecord } from './reseller-commission';
import type { CustomerPaymentRecord } from './customer-payments';
import type { AssetDetail } from './fixed-assets';

export type PrinterConfig = {
  printerName: string;
  paperWidth: '58mm' | '80mm';
  silent: boolean;
};

const DEFAULT_CONFIG: PrinterConfig = { printerName: '', paperWidth: '80mm', silent: false };

function defaultBrandLogoPath(): string {
  return path.join(app.getAppPath(), 'assets', 'brand', 'parker-grafika-logo.png');
}

export function getPrinterConfig(appDb: AppDatabase): PrinterConfig {
  const rows = appDb.sqlite
    .prepare(`SELECT key, value FROM settings WHERE key LIKE 'printer_%'`)
    .all() as { key: string; value: string }[];
  const map = new Map(rows.map((r) => [r.key, r.value]));
  const width = map.get('printer_paper_width');
  return {
    printerName: map.get('printer_name') ?? DEFAULT_CONFIG.printerName,
    paperWidth: width === '58mm' || width === '80mm' ? width : DEFAULT_CONFIG.paperWidth,
    silent: (map.get('printer_silent') ?? '0') === '1',
  };
}

export function setPrinterConfig(appDb: AppDatabase, patch: Partial<PrinterConfig>): PrinterConfig {
  const current = getPrinterConfig(appDb);
  const now = new Date().toISOString();
  const upsert = appDb.sqlite.prepare(
    `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
  );
  if (patch.printerName !== undefined) {
    const v = String(patch.printerName).trim().slice(0, 120);
    upsert.run('printer_name', v, now);
    current.printerName = v;
  }
  if (patch.paperWidth !== undefined) {
    if (patch.paperWidth !== '58mm' && patch.paperWidth !== '80mm') {
      throw new AppError('VALIDATION', 'Lebar kertas harus 58mm atau 80mm');
    }
    upsert.run('printer_paper_width', patch.paperWidth, now);
    current.paperWidth = patch.paperWidth;
  }
  if (patch.silent !== undefined) {
    upsert.run('printer_silent', patch.silent ? '1' : '0', now);
    current.silent = patch.silent;
  }
  return current;
}

async function renderPrintWindow(html: string, widthMm: number, heightPx: number, alwaysOnTop = false): Promise<BrowserWindow> {
  const win = new BrowserWindow({
    width: Math.round((widthMm * 96) / 25.4),
    height: heightPx,
    show: false,
    webPreferences: { javascript: false, sandbox: false },
    autoHideMenuBar: true,
    alwaysOnTop,
  });
  try {
    await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
    return win;
  } catch (error) {
    if (!win.isDestroyed()) win.close();
    throw error;
  }
}

function escapeHtml(s: unknown): string {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
}

function paymentMethodLabel(method: string): string {
  const labels: Record<string, string> = {
    cash: 'Tunai',
    transfer: 'Transfer',
    qris: 'QRIS',
    debit: 'Debit',
    credit: 'Kredit',
    split: 'Pembayaran kombinasi',
  };
  return labels[method.toLowerCase()] ?? method;
}

export type ReceiptPayload = {
  storeName: string;
  tagline?: string;
  footer?: string;
  logoDataUrl?: string | null;
  primaryColor?: string;
  accentColor?: string;
  fontFamily?: string;
  transactionNumber: string;
  date: string;
  cashier?: string;
  customerName?: string | null;
  items: { name: string; qty: number; unitPrice: number; subtotal: number }[];
  subtotal: number;
  discount: number;
  total: number;
  invoiceAmount?: number;
  resellerCommission?: number;
  netAmount?: number;
  payments: { method: string; amount: number }[];
  change: number;
};

export function buildReceiptHtml(payload: ReceiptPayload, cfg: PrinterConfig): string {
  const idr = (n: number) => 'Rp ' + Math.round(Math.abs(n)).toLocaleString('id-ID');
  const itemsRows = payload.items
    .map(
      (i) => `<div class="ln"><div class="nm">${escapeHtml(i.name)}</div><div class="q">${i.qty} × ${idr(i.unitPrice)}</div><div class="st">${idr(i.subtotal)}</div></div>`,
    )
    .join('');
  const payRows = payload.payments
    .map((p) => `<div class="row"><span>${escapeHtml(paymentMethodLabel(p.method))}</span><span>${idr(p.amount)}</span></div>`)
    .join('');
  const width = cfg.paperWidth;
  const storeHtml = escapeHtml(payload.storeName || 'PARKER GRAFIKA');
  const taglineHtml = payload.tagline ? `<div class="tag">${escapeHtml(payload.tagline)}</div>` : '';
  const logoHtml = payload.logoDataUrl ? `<img class="logo" src="${escapeHtml(payload.logoDataUrl)}" alt="">` : '';
  const primaryColor = safeBrandColor(payload.primaryColor, '#0D47A1');
  const accentColor = safeBrandColor(payload.accentColor, '#FF8F00');

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Receipt</title>
<style>
  @page { size: ${width} auto; margin: 0; }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: 'Consolas','Courier New',monospace; font-size: 11px; color: #000; width: ${width}; padding: 8px 6px; }
  .ctr { text-align: center; }
  .logo { display: block; max-width: 46px; max-height: 34px; object-fit: contain; margin: 0 auto 3px; }
  .store { font-size: 14px; font-weight: 800; letter-spacing: .03em; color: ${primaryColor}; }
  .tag { font-size: 8px; letter-spacing: .15em; text-transform: uppercase; margin-top: 1px; color: ${accentColor}; }
  .divider { border-top: 1px dashed #000; margin: 5px 0; }
  .row { display: flex; justify-content: space-between; font-size: 10px; }
  .ln { margin: 2px 0; }
  .nm { font-size: 10px; }
  .q { font-size: 9px; color: #333; }
  .st { font-size: 10px; text-align: right; }
  .bold { font-weight: 800; }
  .total { font-size: 13px; font-weight: 900; }
  .foot { font-size: 9px; text-align: center; margin-top: 6px; }
</style></head>
<body>
<div class="ctr">${logoHtml}<div class="store">${storeHtml}</div>${taglineHtml}</div>
<div class="divider"></div>
<div class="row"><span>No: ${escapeHtml(payload.transactionNumber)}</span></div>
<div class="row"><span>${escapeHtml(payload.date)}</span><span>Kasir: ${escapeHtml(payload.cashier ?? '-')}</span></div>
${payload.customerName ? `<div class="row"><span>Kepada Yth: ${escapeHtml(payload.customerName)}</span></div>` : ''}
<div class="divider"></div>
${itemsRows}
<div class="divider"></div>
<div class="row"><span>Subtotal</span><span>${idr(payload.subtotal)}</span></div>
<div class="row"><span>Diskon</span><span>-${idr(payload.discount)}</span></div>
<div class="row total"><span>TOTAL</span><span>${idr(payload.total)}</span></div>
${payRows}
${payload.change > 0 ? `<div class="row"><span>Kembalian</span><span>${idr(payload.change)}</span></div>` : ''}
<div class="divider"></div>
<div class="foot">${escapeHtml(payload.footer ?? 'Terima kasih atas kunjungan Anda')}</div>
</body></html>`;
}

async function printHtml(html: string, cfg: PrinterConfig, widthMm: number, heightPx: number): Promise<void> {
  const win = await renderPrintWindow(html, widthMm, heightPx);
  try {
    await new Promise<void>((resolve, reject) => {
      win.webContents.print(
        { silent: cfg.silent, deviceName: cfg.printerName || undefined, printBackground: true },
        (success, failureReason) => {
          if (success) {
            resolve();
          } else {
            reject(new Error(failureReason || 'Pratinjau atau proses cetak dibatalkan'));
          }
        },
      );
    });
  } finally {
    if (!win.isDestroyed()) win.close();
  }
}

/**
 * Generate PDF from HTML content using Electron's printToPDF
 * Returns Buffer containing the PDF data
 */
export async function generatePdfFromHtml(html: string, options?: { pageSize?: 'A4' | 'A3' | 'Letter'; margins?: { top: number; bottom: number; left: number; right: number } }): Promise<Buffer> {
  const win = new BrowserWindow({
    width: 800,
    height: 1000,
    show: false,
    webPreferences: { javascript: false, sandbox: false },
    autoHideMenuBar: true,
  });
  try {
    await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
    // Wait a bit for rendering
    await new Promise(resolve => setTimeout(resolve, 500));
    
    const pdfBuffer = await win.webContents.printToPDF({
      pageSize: options?.pageSize || 'A4',
      margins: {
        top: options?.margins?.top || 0.5,
        bottom: options?.margins?.bottom || 0.5,
        left: options?.margins?.left || 0.5,
        right: options?.margins?.right || 0.5,
      },
      printBackground: true,
      landscape: false,
    });
    return pdfBuffer;
  } finally {
    if (!win.isDestroyed()) win.close();
  }
}

export async function printReceipt(appDb: AppDatabase, payload: ReceiptPayload): Promise<void> {
  const cfg = getPrinterConfig(appDb);
  const mm = cfg.paperWidth === '58mm' ? 58 : 80;
  await printHtml(buildReceiptHtml(withPrintBranding(appDb, payload), cfg), cfg, mm, 760);
}

export async function printInvoice(appDb: AppDatabase, payload: ReceiptPayload & { dueDate?: string | null }): Promise<void> {
  // Full A4 invoice layout — printer dialog by default (cfg respected for deviceName/silent)
  const cfg = getPrinterConfig(appDb);
  const html = buildInvoiceHtml(withPrintBranding(appDb, payload));
  await printHtml(html, cfg, 210, 1100); // A4 width
}

export function buildInvoiceHtml(payload: ReceiptPayload & { dueDate?: string | null }): string {
  const idr = (n: number) => 'Rp ' + Math.round(Math.abs(n)).toLocaleString('id-ID');
  const itemsRows = payload.items
    .map(
      (i, idx) => `<tr><td>${idx + 1}</td><td>${escapeHtml(i.name)}</td><td style="text-align:center">${i.qty}</td><td style="text-align:right">${idr(i.unitPrice)}</td><td style="text-align:right">${idr(i.subtotal)}</td></tr>`,
    )
    .join('');
  const payRows = payload.payments
    .map((p) => `<tr><td colspan="4">Pembayaran: ${escapeHtml(paymentMethodLabel(p.method))}</td><td style="text-align:right">${idr(p.amount)}</td></tr>`)
    .join('');
  const primaryColor = safeBrandColor(payload.primaryColor, '#0D47A1');
  const accentColor = safeBrandColor(payload.accentColor, '#FF8F00');
  const logoHtml = payload.logoDataUrl ? `<img class="brand-logo" src="${escapeHtml(payload.logoDataUrl)}" alt="">` : '';
  const fontFamily = safeBrandFont(payload.fontFamily);
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Invoice</title>
<style>
  @page { size: A4; margin: 18mm 14mm; }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: ${fontFamily}; font-size: 11px; color: #172033; }
  .brand { display: flex; justify-content: space-between; border-bottom: 3px solid ${primaryColor}; padding-bottom: 12px; margin-bottom: 18px; }
  .brand-logo { max-width: 68px; max-height: 52px; object-fit: contain; margin-right: 12px; }
  .brand-name { font-size: 26px; font-weight: 900; color: ${primaryColor}; letter-spacing: .02em; }
  .brand-tag { font-size: 10px; letter-spacing: .25em; text-transform: uppercase; color: ${accentColor}; font-weight: 800; }
  .doc { font-size: 13px; text-align: right; }
  .doc-title { font-size: 22px; font-weight: 900; color: ${primaryColor}; }
  .meta { display: flex; gap: 24px; font-size: 10px; margin-bottom: 14px; }
  .meta p { margin: 2px 0; }
  table { width: 100%; border-collapse: collapse; font-size: 10px; }
  th { background: ${primaryColor}; color: #fff; padding: 6px 8px; text-align: left; font-size: 8px; text-transform: uppercase; letter-spacing: .1em; }
  td { border-bottom: 1px solid #E2E8F0; padding: 6px 8px; }
  tr:nth-child(even) td { background: #F5F7FA; }
  .totals { margin-top: 14px; margin-left: auto; width: 45%; font-size: 11px; }
  .totals-row { display: flex; justify-content: space-between; padding: 2px 0; }
  .grand { border-top: 2px solid ${primaryColor}; padding-top: 6px; font-size: 14px; font-weight: 900; color: ${primaryColor}; }
  .foot { margin-top: 26px; font-size: 9px; color: #64748B; border-top: 1px solid #E2E8F0; padding-top: 10px; }
  .sign { display: flex; gap: 80px; margin-top: 46px; }
  .sign-box { width: 170px; border-top: 1px solid #172033; padding-top: 4px; text-align: center; font-size: 9px; text-transform: uppercase; }
</style></head>
<body>
<div class="brand">
  <div style="display:flex;align-items:center">${logoHtml}<div><div class="brand-name">${escapeHtml(payload.storeName || 'PARKER GRAFIKA')}</div><div class="brand-tag">${escapeHtml(payload.tagline ?? 'SISTEM MANAJEMEN USAHA TERPADU')}</div></div></div>
  <div class="doc"><div class="doc-title">INVOICE</div></div>
</div>
<div class="meta">
  <div><strong>No. Invoice:</strong><p>${escapeHtml(payload.transactionNumber)}</p></div>
  <div><strong>Tanggal:</strong><p>${escapeHtml(payload.date)}</p></div>
  ${payload.dueDate ? `<div><strong>Jatuh Tempo:</strong><p>${escapeHtml(payload.dueDate)}</p></div>` : ''}
  <div><strong>Kasir:</strong><p>${escapeHtml(payload.cashier ?? '-')}</p></div>
  ${payload.customerName ? `<div><strong>Kepada Yth:</strong><p>${escapeHtml(payload.customerName)}</p></div>` : ''}
</div>
<table>
<thead><tr><th>#</th><th>Produk/Layanan</th><th style="text-align:center">Qty</th><th style="text-align:right">Harga</th><th style="text-align:right">Subtotal</th></tr></thead>
<tbody>${itemsRows}</tbody>
</table>
<div class="totals">
  <div class="totals-row"><span>Subtotal POS</span><span>${idr(payload.subtotal)}</span></div>
  <div class="totals-row"><span>Diskon</span><span>-${idr(payload.discount)}</span></div>
  <div class="totals-row grand"><span>TOTAL POS</span><span>${idr(payload.total)}</span></div>
  <div class="totals-row"><span>Nilai Invoice</span><span>${idr(payload.invoiceAmount ?? payload.total)}</span></div>
  <div class="totals-row"><span>Komisi Reseller</span><span>-${idr(payload.resellerCommission ?? 0)}</span></div>
  <div class="totals-row"><span>Nilai Bersih</span><span>${idr(payload.netAmount ?? payload.total)}</span></div>
  ${payRows}
</div>
<div class="sign"><div class="sign-box">Penerima</div><div class="sign-box">Hormat Kami</div></div>
<div class="foot">${escapeHtml(payload.footer ?? 'Terima kasih atas kepercayaan Anda.')}</div>
</body></html>`;
}

export async function listPrinters(): Promise<string[]> {
  return new Promise((resolve) => {
    const win = new BrowserWindow({ show: false, webPreferences: { sandbox: false } });
    win.webContents.getPrintersAsync()
      .then((list) => {
        const names = (list as any[]).map((p) => p.displayName || p.name).filter(Boolean);
        win.close();
        resolve(names);
      })
      .catch(() => {
        win.close();
        resolve([]);
      });
  });
}

export type DeliveryOrderPayload = {
  storeName: string;
  tagline?: string;
  footer?: string;
  logoDataUrl?: string | null;
  primaryColor?: string;
  accentColor?: string;
  fontFamily?: string;
  transactionNumber: string;
  date: string;
  cashier?: string;
  customerName?: string | null;
  customerPhone?: string | null;
  customerAddress?: string | null;
  customerCity?: string | null;
  items: { productName: string; quantity: number; unitPrice: number; subtotal: number }[];
  subtotal: number;
  paymentMethod?: string;
  payments?: { method: string; amount: number }[];
  notes?: string | null;
};

export function buildDeliveryOrderDotMatrixHtml(payload: DeliveryOrderPayload): string {
  const idr = (n: number) => Math.round(Math.abs(n)).toLocaleString('id-ID');
  const itemsRows = payload.items
    .map((i, idx) => `<tr><td>${idx + 1}.</td><td>${escapeHtml(i.productName)}</td><td style="text-align:center">${i.quantity}</td><td style="text-align:right">${idr(i.unitPrice)}</td><td style="text-align:right">${idr(i.subtotal)}</td></tr>`)
    .join('');
  const paymentMethods = payload.payments?.length
    ? [...new Set(payload.payments.map((payment) => paymentMethodLabel(payment.method)))].join(', ')
    : payload.paymentMethod
      ? paymentMethodLabel(payload.paymentMethod)
      : '-';
  const primaryColor = safeBrandColor(payload.primaryColor, '#0D47A1');
  const accentColor = safeBrandColor(payload.accentColor, '#FF8F00');
  const logoHtml = payload.logoDataUrl ? `<img class="logo" src="${escapeHtml(payload.logoDataUrl)}" alt="">` : '';

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>DO</title>
<style>
  @page { size: A4; margin: 14mm 12mm; }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: 'Courier New', Courier, monospace; font-size: 11px; color: #000; }
  .ctr { text-align: center; }
  .logo { max-width: 50px; max-height: 38px; object-fit: contain; margin: 0 auto 3px; }
  .store { font-size: 15px; font-weight: 700; letter-spacing: .04em; border-bottom: 2px solid ${primaryColor}; padding-bottom: 4px; margin-bottom: 2px; }
  .do-title { font-size: 11px; letter-spacing: .2em; }
  .brand-tag { font-size: 8px; letter-spacing: .12em; color: ${accentColor}; margin-top: 2px; }
  .divider { border-top: 1px dashed #000; margin: 6px 0; }
  .meta { font-size: 10px; }
  .meta p { margin: 1px 0; }
  .cust { border: 1px solid #000; padding: 6px 8px; margin: 6px 0; font-size: 10px; }
  .cust-title { font-size: 9px; letter-spacing: .15em; }
  .cust-name { font-weight: 700; font-size: 12px; }
  table { width: 100%; border-collapse: collapse; font-size: 10px; }
  th, td { border-bottom: 1px solid #000; padding: 3px 6px; }
  th { border-top: 2px solid #000; border-bottom: 2px solid #000; text-align: left; font-size: 9px; letter-spacing: .1em; }
  .totals { margin-left: auto; width: 45%; margin-top: 6px; font-size: 11px; }
  .row { display: flex; justify-content: space-between; }
  .grand { border-top: 2px solid #000; padding-top: 4px; font-weight: 700; font-size: 12px; }
  .notes { border: 1px solid #000; padding: 5px 8px; margin: 6px 0; font-size: 10px; }
  .sig { display: flex; gap: 60px; margin-top: 40px; }
  .sig-box { width: 170px; border-top: 1px solid #000; padding-top: 3px; text-align: center; font-size: 9px; letter-spacing: .1em; }
  .foot { font-size: 8px; margin-top: 14px; border-top: 1px dashed #000; padding-top: 6px; }
</style></head>
<body>
<div class="ctr">${logoHtml}<div class="store">${escapeHtml(payload.storeName || 'PARKER GRAFIKA')}</div><div class="brand-tag">${escapeHtml(payload.tagline ?? '')}</div><div class="do-title">DELIVERY ORDER — SURAT JALAN</div></div>
<div class="divider"></div>
<div class="meta">
  <p>No.      : <strong>${escapeHtml(payload.transactionNumber)}</strong></p>
  <p>Tanggal  : ${escapeHtml(payload.date)}</p>
  <p>Kasir    : ${escapeHtml(payload.cashier ?? '-')}</p>
  <p>Metode Pembayaran : ${escapeHtml(paymentMethods)}</p>
</div>
<div class="cust">
  <div class="cust-title">KEPADA YTH.</div>
  <div class="cust-name">${escapeHtml(payload.customerName || 'Pelanggan Umum / Walk-in')}</div>
  ${payload.customerPhone ? `<div>${escapeHtml(payload.customerPhone)}</div>` : ''}
  ${payload.customerAddress ? `<div>${escapeHtml(payload.customerAddress)}${payload.customerCity ? `, ${escapeHtml(payload.customerCity)}` : ''}</div>` : ''}
</div>
<table>
<thead><tr><th>#</th><th>Produk / Layanan</th><th style="text-align:center">Qty</th><th style="text-align:right">HARGA</th><th style="text-align:right">SUBTOTAL</th></tr></thead>
<tbody>${itemsRows}</tbody>
</table>
<div class="totals">
  <div class="row"><span>Subtotal</span><span>${idr(payload.subtotal)}</span></div>
  <div class="row grand"><span>TOTAL</span><span>${idr(payload.subtotal)}</span></div>
</div>
${payload.notes ? `<div class="notes"><strong>Catatan:</strong> ${escapeHtml(payload.notes)}</div>` : ''}
<p style="font-size:9px;margin-top:8px">Barang yang tercantum di atas telah diserahkan dalam kondisi baik.</p>
<div class="sig">
  <div class="sig-box">Penerima</div>
  <div class="sig-box">Kasir / Pengirim</div>
</div>
<div class="foot">${escapeHtml(payload.footer ?? '')}</div>
</body></html>`;
}

export async function printDeliveryOrder(appDb: AppDatabase, payload: DeliveryOrderPayload): Promise<void> {
  const cfg = getPrinterConfig(appDb);
  const html = buildDeliveryOrderDotMatrixHtml(withPrintBranding(appDb, payload));
  await printHtml(html, cfg, 210, 1100);
}

export type PrintPreviewRequest =
  | { document: 'receipt'; payload: ReceiptPayload }
  | { document: 'invoice'; payload: ReceiptPayload & { dueDate?: string | null } }
  | { document: 'deliveryOrder'; payload: DeliveryOrderPayload };

export function buildPrintPreviewHtml(appDb: AppDatabase, request: PrintPreviewRequest): string {
  const config = getPrinterConfig(appDb);
  switch (request.document) {
    case 'receipt':
      return buildReceiptHtml(withPrintBranding(appDb, request.payload), config);
    case 'invoice':
      return buildInvoiceHtml(withPrintBranding(appDb, request.payload));
    case 'deliveryOrder':
      return buildDeliveryOrderDotMatrixHtml(withPrintBranding(appDb, request.payload));
  }
}

function safeBrandColor(value: string | undefined, fallback: string): string {
  return value && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
}

function safeBrandFont(value: string | undefined): string {
  const allowed = [
    "'Inter', ui-sans-serif, system-ui, sans-serif",
    "'Segoe UI', system-ui, sans-serif",
    "'Poppins', ui-sans-serif, system-ui, sans-serif",
    "'Roboto', ui-sans-serif, system-ui, sans-serif",
    "Georgia, 'Times New Roman', serif",
    "'Courier New', Courier, monospace",
    "ui-monospace, 'Cascadia Mono', Consolas, monospace",
  ];
  return value && allowed.includes(value) ? value : "'Inter', 'Segoe UI', sans-serif";
}

function withPrintBranding<T extends { storeName: string; tagline?: string; footer?: string }>(
  appDb: AppDatabase,
  payload: T,
): T & Pick<ReceiptPayload, 'logoDataUrl' | 'primaryColor' | 'accentColor' | 'fontFamily'> {
  const branding = getBranding(appDb);
  return {
    ...payload,
    storeName: branding.appName,
    tagline: branding.tagline,
    footer: branding.receiptFooter,
    logoDataUrl: brandLogoDataUrl(appDb, defaultBrandLogoPath()),
    primaryColor: safeBrandColor(branding.primaryColor, '#0D47A1'),
    accentColor: safeBrandColor(branding.accentColor, '#FF8F00'),
    fontFamily: safeBrandFont(branding.fontFamily),
  };
}

/**
 * Build HTML for report PDF export
 */
export interface ReportPdfOptions {
  title: string;
  subtitle?: string;
  headers: string[];
  rows: (string | number)[][];
  totals?: { label: string; value: string | number }[];
  generatedAt: string;
  generatedBy: string;
}

export function buildReportHtml(appDb: AppDatabase, options: ReportPdfOptions): string {
  const branding = getBranding(appDb);
  const logoDataUrl = brandLogoDataUrl(appDb, defaultBrandLogoPath());
  const logoHtml = logoDataUrl ? `<img src="${logoDataUrl}" style="max-width:60px;max-height:45px;">` : '';
  const primaryColor = safeBrandColor(branding.primaryColor, '#0D47A1');
  const accentColor = safeBrandColor(branding.accentColor, '#FF8F00');

  const headerRow = options.headers.map(h => `<th>${escapeHtml(h)}</th>`).join('');
  const bodyRows = options.rows.map(row => 
    `<tr>${row.map((cell) => `<td style="text-align:${typeof cell === 'number' || /^-?\(?Rp\s/.test(String(cell)) ? 'right' : 'left'}">${escapeHtml(String(cell))}</td>`).join('')}</tr>`
  ).join('');
  
  const totalsHtml = options.totals?.length ? `
    <tfoot>
      ${options.totals.map(t => `<tr style="font-weight:bold;background:#f8fafc;"><td colspan="${options.headers.length - 1}" style="text-align:right;padding:8px;">${escapeHtml(t.label)}</td><td style="padding:8px;">${escapeHtml(String(t.value))}</td></tr>`).join('')}
    </tfoot>
  ` : '';

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escapeHtml(options.title)}</title>
<style>
  @page { size: A4; margin: 18mm 14mm; }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: 'Inter', 'Segoe UI', sans-serif; font-size: 10px; color: #172033; }
  .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid ${primaryColor}; padding-bottom: 12px; margin-bottom: 18px; }
  .brand { display: flex; align-items: center; gap: 12px; }
  .brand-name { font-size: 22px; font-weight: 900; color: ${primaryColor}; }
  .brand-tag { font-size: 9px; letter-spacing: .15em; text-transform: uppercase; color: ${accentColor}; font-weight: 700; }
  .doc-title { font-size: 18px; font-weight: 900; color: ${primaryColor}; text-align: right; }
  .doc-subtitle { font-size: 10px; color: #64748B; text-align: right; margin-top: 4px; }
  .meta { display: flex; gap: 24px; font-size: 9px; margin-bottom: 14px; color: #475569; }
  .meta div { display: flex; flex-direction: column; gap: 2px; }
  .meta strong { font-size: 8px; text-transform: uppercase; letter-spacing: .08em; color: ${primaryColor}; }
  table { width: 100%; border-collapse: collapse; font-size: 9px; }
  th { background: ${primaryColor}; color: #fff; padding: 6px 8px; text-align: left; font-size: 7px; text-transform: uppercase; letter-spacing: .08em; }
  td { border-bottom: 1px solid #E2E8F0; padding: 5px 8px; }
  tbody tr:nth-child(even) td { background: #F8FAFC; }
  tfoot td { border-top: 2px solid ${primaryColor}; border-bottom: none; }
  .footer { margin-top: 24px; font-size: 8px; color: #94A3B8; text-align: center; border-top: 1px solid #E2E8F0; padding-top: 10px; }
</style></head>
<body>
<div class="header">
  <div class="brand">${logoHtml}<div><div class="brand-name">${escapeHtml(branding.appName)}</div><div class="brand-tag">${escapeHtml(branding.tagline || 'SISTEM MANAJEMEN USAHA TERPADU')}</div></div></div>
  <div>
    <div class="doc-title">${escapeHtml(options.title)}</div>
    ${options.subtitle ? `<div class="doc-subtitle">${escapeHtml(options.subtitle)}</div>` : ''}
  </div>
</div>
<div class="meta">
  <div><strong>Tanggal Cetak</strong><span>${escapeHtml(new Date(options.generatedAt).toLocaleString('id-ID'))}</span></div>
  <div><strong>Dicetak Oleh</strong><span>${escapeHtml(options.generatedBy)}</span></div>
</div>
<table>
<thead><tr>${headerRow}</tr></thead>
<tbody>${bodyRows}</tbody>
${totalsHtml}
</table>
<div class="footer">${escapeHtml(branding.receiptFooter || 'Terima kasih atas kepercayaan Anda.')}</div>
</body></html>`;
}

/**
 * Export report to PDF file
 */
export async function exportReportToPdf(
  appDb: AppDatabase,
  options: ReportPdfOptions,
  outputPath: string
): Promise<void> {
  const html = buildReportHtml(appDb, options);
  const pdfBuffer = await generatePdfFromHtml(html, { pageSize: 'A4', margins: { top: 0.5, bottom: 0.5, left: 0.5, right: 0.5 } });
  const fs = await import('node:fs');
  fs.writeFileSync(outputPath, pdfBuffer);
}

/** A4 "Bukti Pembayaran Komisi Reseller" built from the stored settlement record (never from client input). */
export function buildCommissionSettlementHtml(appDb: AppDatabase, settlement: SettlementRecord): string {
  const branding = getBranding(appDb);
  const primary = safeBrandColor(branding.primaryColor, '#0D47A1');
  const font = safeBrandFont(branding.fontFamily);
  const logo = brandLogoDataUrl(appDb, defaultBrandLogoPath());
  const idr = (n: number) => 'Rp ' + Math.round(n).toLocaleString('id-ID');
  const date = (ms: number) => new Date(ms).toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' });
  const cancelled = settlement.status === 'CANCELLED';
  const rows = settlement.items
    .map(
      (item, index) => `<tr>
        <td>${index + 1}</td>
        <td>${escapeHtml(item.invoiceNumber)}<div class="muted">${escapeHtml(item.transactionNumber)}</div></td>
        <td>${escapeHtml(date(item.transactionDate))}</td>
        <td class="num">${idr(item.commissionAmount)}</td>
        <td class="num"><b>${idr(item.amount)}</b></td>
      </tr>`,
    )
    .join('');
  return `<!doctype html><html><head><meta charset="utf-8"><title>Bukti Pembayaran Komisi ${escapeHtml(settlement.settlementNumber)}</title>
<style>
  @page { size: A4; margin: 14mm; }
  body { font-family: ${font}; color: #1E293B; font-size: 12px; margin: 0; }
  .head { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid ${primary}; padding-bottom: 10px; }
  .brand { display: flex; gap: 10px; align-items: center; }
  .brand img { max-height: 46px; max-width: 70px; }
  h1 { font-size: 18px; margin: 0; color: ${primary}; }
  h2 { font-size: 13px; margin: 0 0 2px; }
  .muted { color: #64748B; font-size: 10.5px; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 24px; margin: 14px 0; }
  .grid div span { display: inline-block; width: 120px; color: #64748B; }
  table { width: 100%; border-collapse: collapse; margin-top: 8px; }
  th { background: ${primary}; color: #fff; text-align: left; padding: 6px 8px; font-size: 11px; }
  td { padding: 6px 8px; border-bottom: 1px solid #E2E8F0; vertical-align: top; }
  .num { text-align: right; white-space: nowrap; }
  .total td { font-weight: 700; font-size: 13px; border-top: 2px solid ${primary}; }
  .stamp { margin-top: 10px; display: inline-block; padding: 4px 10px; border: 2px solid #C62828; color: #C62828; font-weight: 700; }
  .sign { display: grid; grid-template-columns: 1fr 1fr; gap: 40px; margin-top: 46px; text-align: center; }
  .sign div { border-top: 1px solid #94A3B8; padding-top: 4px; }
</style></head><body>
  <div class="head">
    <div class="brand">${logo ? `<img src="${logo}" alt="">` : ''}<div><h2>${escapeHtml(branding.appName)}</h2><div class="muted">${escapeHtml(branding.tagline)}</div></div></div>
    <div style="text-align:right"><h1>BUKTI PEMBAYARAN KOMISI</h1><div class="muted">${escapeHtml(settlement.settlementNumber)}</div></div>
  </div>
  ${cancelled ? `<div class="stamp">DIBATALKAN — ${escapeHtml(settlement.cancelReason ?? '')}</div>` : ''}
  <div class="grid">
    <div><span>Reseller</span><b>${escapeHtml(settlement.resellerName)}</b> (${escapeHtml(settlement.resellerCode)})</div>
    <div><span>Tanggal Bayar</span>${escapeHtml(date(settlement.settlementDate))}</div>
    <div><span>Metode</span>${escapeHtml(paymentMethodLabel(settlement.paymentMethod))}</div>
    <div><span>No. Referensi</span>${escapeHtml(settlement.paymentReference)}</div>
    <div><span>Jurnal</span>${escapeHtml(settlement.journalEntryNumber ?? '-')}</div>
    <div><span>Dicatat oleh</span>${escapeHtml(settlement.createdByName ?? '-')}</div>
  </div>
  <table>
    <thead><tr><th>#</th><th>Invoice / Transaksi</th><th>Tanggal</th><th class="num">Komisi</th><th class="num">Dibayar</th></tr></thead>
    <tbody>${rows}</tbody>
    <tfoot><tr class="total"><td colspan="4">Total Dibayarkan</td><td class="num">${idr(settlement.totalAmount)}</td></tr></tfoot>
  </table>
  ${settlement.notes ? `<p><span class="muted">Catatan:</span> ${escapeHtml(settlement.notes)}</p>` : ''}
  <div class="sign"><div>Diserahkan oleh</div><div>Diterima oleh (${escapeHtml(settlement.resellerName)})</div></div>
</body></html>`;
}

export async function printCommissionSettlement(appDb: AppDatabase, settlement: SettlementRecord): Promise<void> {
  const cfg = getPrinterConfig(appDb);
  await printHtml(buildCommissionSettlementHtml(appDb, settlement), cfg, 210, 1100);
}

/** A4 "Kuitansi Pembayaran Piutang" built from the stored payment record (never from client input). */
export function buildCustomerPaymentHtml(appDb: AppDatabase, payment: CustomerPaymentRecord): string {
  const branding = getBranding(appDb);
  const primary = safeBrandColor(branding.primaryColor, '#0D47A1');
  const font = safeBrandFont(branding.fontFamily);
  const logo = brandLogoDataUrl(appDb, defaultBrandLogoPath());
  const idr = (n: number) => 'Rp ' + Math.round(n).toLocaleString('id-ID');
  const date = (ms: number) => new Date(ms).toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' });
  const rows = payment.allocations
    .map((a, i) => `<tr><td>${i + 1}</td><td>${escapeHtml(a.invoiceNumber)}<div class="muted">${escapeHtml(a.transactionNumber)}</div></td><td class="num"><b>${idr(a.amount)}</b></td></tr>`)
    .join('');
  const unallocated = payment.unallocatedAmount > 0
    ? `<tr><td>${payment.allocations.length + 1}</td><td>Saldo piutang tanpa invoice</td><td class="num"><b>${idr(payment.unallocatedAmount)}</b></td></tr>`
    : '';
  return `<!doctype html><html><head><meta charset="utf-8"><title>Kuitansi ${escapeHtml(payment.paymentNumber)}</title>
<style>
  @page { size: A4; margin: 14mm; }
  body { font-family: ${font}; color: #1E293B; font-size: 12px; margin: 0; }
  .head { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid ${primary}; padding-bottom: 10px; }
  .brand { display: flex; gap: 10px; align-items: center; }
  .brand img { max-height: 46px; max-width: 70px; }
  h1 { font-size: 18px; margin: 0; color: ${primary}; }
  h2 { font-size: 13px; margin: 0 0 2px; }
  .muted { color: #64748B; font-size: 10.5px; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 24px; margin: 14px 0; }
  .grid div span { display: inline-block; width: 120px; color: #64748B; }
  .amount { margin: 12px 0; padding: 12px 16px; border: 2px solid ${primary}; border-radius: 8px; font-size: 20px; font-weight: 800; color: ${primary}; }
  table { width: 100%; border-collapse: collapse; margin-top: 8px; }
  th { background: ${primary}; color: #fff; text-align: left; padding: 6px 8px; font-size: 11px; }
  td { padding: 6px 8px; border-bottom: 1px solid #E2E8F0; vertical-align: top; }
  .num { text-align: right; white-space: nowrap; }
  .stamp { margin-top: 10px; display: inline-block; padding: 4px 10px; border: 2px solid #C62828; color: #C62828; font-weight: 700; }
  .sign { display: grid; grid-template-columns: 1fr 1fr; gap: 40px; margin-top: 46px; text-align: center; }
  .sign div { border-top: 1px solid #94A3B8; padding-top: 4px; }
</style></head><body>
  <div class="head">
    <div class="brand">${logo ? `<img src="${logo}" alt="">` : ''}<div><h2>${escapeHtml(branding.appName)}</h2><div class="muted">${escapeHtml(branding.tagline)}</div></div></div>
    <div style="text-align:right"><h1>KUITANSI PEMBAYARAN PIUTANG</h1><div class="muted">${escapeHtml(payment.paymentNumber)}</div></div>
  </div>
  ${payment.status === 'VOID' ? `<div class="stamp">DIBATALKAN — ${escapeHtml(payment.voidReason ?? '')}</div>` : ''}
  <div class="grid">
    <div><span>Diterima dari</span><b>${escapeHtml(payment.customerName)}</b> (${escapeHtml(payment.customerCode)})</div>
    <div><span>Tanggal Bayar</span>${escapeHtml(date(payment.paymentDate))}</div>
    <div><span>Metode</span>${escapeHtml(paymentMethodLabel(payment.paymentMethod))}</div>
    <div><span>No. Referensi</span>${escapeHtml(payment.reference ?? '-')}</div>
    <div><span>Sisa Piutang</span>${payment.balanceAfter === null ? '-' : idr(payment.balanceAfter)}</div>
    <div><span>Dicatat oleh</span>${escapeHtml(payment.createdByName ?? '-')}</div>
  </div>
  <div class="amount">${idr(payment.amount)}</div>
  <table>
    <thead><tr><th>#</th><th>Untuk Pembayaran</th><th class="num">Jumlah</th></tr></thead>
    <tbody>${rows}${unallocated}</tbody>
  </table>
  ${payment.notes ? `<p><span class="muted">Catatan:</span> ${escapeHtml(payment.notes)}</p>` : ''}
  <div class="sign"><div>Penyetor (${escapeHtml(payment.customerName)})</div><div>Penerima</div></div>
</body></html>`;
}

export async function printCustomerPayment(appDb: AppDatabase, payment: CustomerPaymentRecord): Promise<void> {
  const cfg = getPrinterConfig(appDb);
  await printHtml(buildCustomerPaymentHtml(appDb, payment), cfg, 210, 1100);
}

export async function printAssetCard(appDb: AppDatabase, detail: AssetDetail): Promise<void> {
  const cfg = getPrinterConfig(appDb);
  await printHtml(buildAssetCardHtml(appDb, detail), cfg, 210, 1100);
}

/** A4 "Kartu Aset Tetap" built from the stored asset record and its ledger (never from client input). */
export function buildAssetCardHtml(appDb: AppDatabase, detail: AssetDetail): string {
  const branding = getBranding(appDb);
  const primary = safeBrandColor(branding.primaryColor, '#0D47A1');
  const font = safeBrandFont(branding.fontFamily);
  const logo = brandLogoDataUrl(appDb, defaultBrandLogoPath());
  const a = detail.asset;
  const idr = (n: number) => 'Rp ' + Math.round(n).toLocaleString('id-ID');
  const status: Record<string, string> = { ACTIVE: 'Aktif', MAINTENANCE: 'Dalam Perbaikan', DISPOSED: 'Dilepas', RETIRED: 'Dihentikan' };
  const condition: Record<string, string> = { GOOD: 'Baik', FAIR: 'Cukup', DAMAGED: 'Rusak Ringan', BROKEN: 'Rusak Berat' };
  const method = a.depreciationMethod === 'STRAIGHT_LINE' ? 'Garis Lurus' : 'Saldo Menurun';
  const field = (label: string, value: string) => `<div><span>${escapeHtml(label)}</span>${escapeHtml(value)}</div>`;
  const scheduleRows = detail.schedule
    .slice(0, 72)
    .map((s) => `<tr${s.posted ? '' : ' class="proj"'}><td>${escapeHtml(s.period)}</td><td class="num">${idr(s.charge)}</td><td class="num">${idr(s.accumulated)}</td><td class="num">${idr(s.bookValue)}</td><td>${s.opening ? 'Saldo awal' : s.posted ? 'Diposting' : 'Proyeksi'}</td></tr>`)
    .join('');
  const movementRows = detail.movements
    .slice(0, 15)
    .map((m) => `<tr><td>${escapeHtml(m.movementDate)}</td><td>${escapeHtml(m.movementType)}</td><td>${escapeHtml([m.toLocation, m.toPerson].filter(Boolean).join(' / ') || '-')}</td><td>${escapeHtml(m.reason ?? '-')}</td></tr>`)
    .join('');
  return `<!doctype html><html><head><meta charset="utf-8"><title>Kartu Aset ${escapeHtml(a.assetCode)}</title>
<style>
  @page { size: A4; margin: 12mm; }
  body { font-family: ${font}; color: #1E293B; font-size: 11px; margin: 0; }
  .head { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid ${primary}; padding-bottom: 8px; }
  .brand { display: flex; gap: 10px; align-items: center; }
  .brand img { max-height: 44px; max-width: 70px; }
  h1 { font-size: 17px; margin: 0; color: ${primary}; }
  h2 { font-size: 13px; margin: 0 0 2px; }
  h3 { font-size: 12px; color: ${primary}; margin: 14px 0 4px; }
  .muted { color: #64748B; font-size: 10px; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 24px; margin: 10px 0; }
  .grid div span { display: inline-block; width: 140px; color: #64748B; }
  .values { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin: 8px 0; }
  .values div { border: 1px solid #E2E8F0; border-radius: 6px; padding: 6px 8px; }
  .values b { display: block; font-size: 13px; color: ${primary}; }
  table { width: 100%; border-collapse: collapse; }
  th { background: ${primary}; color: #fff; text-align: left; padding: 4px 6px; font-size: 10px; }
  td { padding: 3px 6px; border-bottom: 1px solid #E2E8F0; }
  tr.proj td { color: #64748B; font-style: italic; }
  .num { text-align: right; white-space: nowrap; }
  .sign { display: grid; grid-template-columns: 1fr 1fr; gap: 40px; margin-top: 36px; text-align: center; }
  .sign div { border-top: 1px solid #94A3B8; padding-top: 4px; }
</style></head><body>
  <div class="head">
    <div class="brand">${logo ? `<img src="${logo}" alt="">` : ''}<div><h2>${escapeHtml(branding.appName)}</h2><div class="muted">${escapeHtml(branding.tagline)}</div></div></div>
    <div style="text-align:right"><h1>KARTU ASET TETAP</h1><div class="muted">${escapeHtml(a.assetCode)} • ${escapeHtml(a.origin === 'OLD' ? 'Inventaris Lama' : 'Inventaris Baru')}</div></div>
  </div>
  <div class="grid">
    ${field('Nama Aset', a.name)}
    ${field('Kategori', a.categoryName)}
    ${field('Merek / Model', [a.brand, a.model].filter(Boolean).join(' / ') || '-')}
    ${field('No. Seri', a.serialNumber ?? '-')}
    ${field('Lokasi', a.location ?? '-')}
    ${field('Penanggung Jawab', a.responsiblePerson ?? '-')}
    ${field('Kondisi', condition[a.condition] ?? a.condition)}
    ${field('Status', status[a.status] ?? a.status)}
    ${field('Tanggal Perolehan', a.acquisitionDate)}
    ${field('Mulai Penyusutan', a.depreciationStartDate)}
    ${field('Metode / Tarif', `${method} ${a.depreciationRatePercent}% / tahun`)}
    ${field('Masa Manfaat', `${a.usefulLifeMonths} bulan`)}
    ${a.origin === 'OLD' ? field('Mulai Pembukuan', a.openingPeriod) : field('Pemasok', a.supplierName ?? '-')}
    ${a.origin === 'OLD' ? field('Akum. Saldo Awal', idr(a.openingAccumulatedDepreciation)) : field('No. Faktur', a.purchaseInvoiceNumber ?? '-')}
  </div>
  <div class="values">
    <div>Harga Perolehan<b>${idr(a.acquisitionCost)}</b></div>
    <div>Nilai Residu<b>${idr(a.residualValue)}</b></div>
    <div>Akumulasi Penyusutan<b>${idr(a.accumulatedDepreciation)}</b></div>
    <div>Nilai Buku<b>${idr(a.bookValue)}</b></div>
  </div>
  <h3>Jadwal Penyusutan</h3>
  <table><thead><tr><th>Periode</th><th class="num">Penyusutan</th><th class="num">Akumulasi</th><th class="num">Nilai Buku</th><th>Status</th></tr></thead><tbody>${scheduleRows || '<tr><td colspan="5">Belum ada penyusutan.</td></tr>'}</tbody></table>
  ${detail.schedule.length > 72 ? `<p class="muted">… ${detail.schedule.length - 72} periode berikutnya tidak ditampilkan.</p>` : ''}
  <h3>Riwayat Mutasi</h3>
  <table><thead><tr><th>Tanggal</th><th>Jenis</th><th>Lokasi / PJ</th><th>Keterangan</th></tr></thead><tbody>${movementRows || '<tr><td colspan="4">-</td></tr>'}</tbody></table>
  ${a.notes ? `<p><span class="muted">Catatan:</span> ${escapeHtml(a.notes)}</p>` : ''}
  <div class="sign"><div>Penanggung Jawab (${escapeHtml(a.responsiblePerson ?? '-')})</div><div>Diperiksa oleh</div></div>
  <p class="muted" style="margin-top:12px">Dicetak ${escapeHtml(new Date().toLocaleString('id-ID'))}</p>
</body></html>`;
}
