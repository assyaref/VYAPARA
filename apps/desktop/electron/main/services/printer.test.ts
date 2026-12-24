import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BrowserWindow as ElectronBrowserWindow } from 'electron';
import { AppDatabase } from '../db/open';

type PrintCallback = NonNullable<Parameters<ElectronBrowserWindow['webContents']['print']>[1]>;

const printWindows = vi.hoisted(() => ({
  instances: [] as Array<{
    closed: boolean;
    printCallback: PrintCallback | null;
  }>,
}));

vi.mock('electron', () => ({
  app: { getAppPath: () => `${process.cwd()}/apps/desktop` },
  BrowserWindow: class MockBrowserWindow {
    closed = false;
    printCallback: PrintCallback | null = null;
    webContents = {
      print: (_options: unknown, callback: PrintCallback) => {
        this.printCallback = callback;
      },
    };

    constructor() {
      printWindows.instances.push(this);
    }

    async loadURL(): Promise<void> {}
    close(): void {
      this.closed = true;
    }
    isDestroyed(): boolean {
      return this.closed;
    }
  },
}));

import { buildDeliveryOrderDotMatrixHtml, buildInvoiceHtml, buildPrintPreviewHtml, buildReceiptHtml, printReceipt } from './printer';
import type { ReceiptPayload } from './printer';
import { getBranding, setBranding } from './superadmin';

const receipt: ReceiptPayload = {
  storeName: 'Toko Contoh',
  transactionNumber: 'INV-001',
  date: '22 Nov 2026',
  items: [{ name: 'Produk', qty: 1, unitPrice: 10_000, subtotal: 10_000 }],
  subtotal: 10_000,
  discount: 0,
  total: 10_000,
  payments: [{ method: 'cash', amount: 10_000 }],
  change: 0,
};

describe('print documents', () => {
  let db: AppDatabase;

  beforeEach(() => {
    printWindows.instances.length = 0;
    db = new AppDatabase(':memory:');
  });

  afterEach(() => {
    db.close();
  });

  it('prints known payment method labels in receipt, invoice, and delivery order', () => {
    expect(buildReceiptHtml(receipt, { printerName: '', paperWidth: '80mm', silent: false })).toContain('Tunai');
    expect(buildInvoiceHtml(receipt)).toContain('Pembayaran: Tunai');
    expect(buildDeliveryOrderDotMatrixHtml({
      storeName: 'Toko Contoh',
      transactionNumber: 'INV-001',
      date: '22 Nov 2026',
      items: [],
      subtotal: 0,
      payments: [{ method: 'qris', amount: 0 }],
    })).toContain('Metode Pembayaran : QRIS');
  });

  it('uses PARKER GRAFIKA as the default brand, including when upgrading old branding settings', () => {
    expect(getBranding(db).appName).toBe('PARKER GRAFIKA');

    const previewHtml = buildPrintPreviewHtml(db, { document: 'receipt', payload: receipt });
    expect(previewHtml).toContain('data:image/png;base64,');

    db.sqlite.prepare(
      `INSERT INTO settings (key, value, updated_at) VALUES ('brand_app_name', 'VYAPARA', ?)`,
    ).run(new Date().toISOString());

    expect(getBranding(db).appName).toBe('PARKER GRAFIKA');
  });

  it('uses saved superadmin branding and edited recipient/date across print previews', () => {
    setBranding(db, {
      appName: 'TOKO KHUSUS',
      tagline: 'Brand usaha',
      receiptFooter: 'Terima kasih dari toko kami',
      primaryColor: '#123456',
      accentColor: '#654321',
    });

    const receiptHtml = buildPrintPreviewHtml(db, {
      document: 'receipt',
      payload: { ...receipt, date: 'Tanggal pilihan', customerName: 'Penerima pilihan' },
    });
    expect(receiptHtml).toContain('TOKO KHUSUS');
    expect(receiptHtml).toContain('Tanggal pilihan');
    expect(receiptHtml).toContain('Kepada Yth: Penerima pilihan');
    expect(receiptHtml).toContain('Terima kasih dari toko kami');

    const invoiceHtml = buildPrintPreviewHtml(db, {
      document: 'invoice',
      payload: { ...receipt, date: 'Tanggal invoice', customerName: 'Penerima invoice', dueDate: null },
    });
    expect(invoiceHtml).toContain('color: #123456');
    expect(invoiceHtml).toContain('Tanggal invoice');
    expect(invoiceHtml).toContain('Kepada Yth:');

    const deliveryHtml = buildPrintPreviewHtml(db, {
      document: 'deliveryOrder',
      payload: {
        storeName: 'Ignored renderer brand',
        transactionNumber: 'INV-001',
        date: 'Tanggal DO',
        customerName: 'Penerima DO',
        items: [],
        subtotal: 0,
      },
    });
    expect(deliveryHtml).toContain('TOKO KHUSUS');
    expect(deliveryHtml).toContain('Tanggal DO');
    expect(deliveryHtml).toContain('Penerima DO');
  });

  it('keeps the print window open until Electron reports print completion', async () => {
    const pendingPrint = printReceipt(db, receipt);
    await vi.waitFor(() => expect(printWindows.instances[0]?.printCallback).not.toBeNull());

    const printWindow = printWindows.instances[0]!;
    expect(printWindow.closed).toBe(false);
    printWindow.printCallback?.(true, '');

    await expect(pendingPrint).resolves.toBeUndefined();
    expect(printWindow.closed).toBe(true);
  });

  it('closes the print window and surfaces the native print error', async () => {
    const pendingPrint = printReceipt(db, receipt);
    await vi.waitFor(() => expect(printWindows.instances[0]?.printCallback).not.toBeNull());
    const printWindow = printWindows.instances[0]!;
    printWindow.printCallback?.(false, 'Print job canceled');

    await expect(pendingPrint).rejects.toThrow('Print job canceled');
    expect(printWindow.closed).toBe(true);
  });
});
