import { expect, test } from '@playwright/test';
import {
  ADMIN_CREDENTIALS,
  callBridge,
  launchAuthenticatedApp,
  type AppFixture,
} from './helpers/app';

let fixture: AppFixture;

test.afterEach(async () => {
  await fixture?.cleanup();
});

test('navigasi modul utama dapat dibuka dan pratinjau cetak menghasilkan HTML', async () => {
  fixture = await launchAuthenticatedApp();

  await fixture.page.getByRole('button', { name: 'Produk', exact: true }).click();
  await expect(fixture.page.getByRole('heading', { name: 'Produk', exact: true })).toBeVisible();

  await fixture.page.getByRole('button', { name: /laporan & analisis/i }).click();
  await expect(fixture.page.getByRole('heading', { name: /laporan & analitik/i })).toBeVisible();

  await fixture.page.getByRole('button', { name: /kasir \(pos\)/i }).click();
  await expect(fixture.page.getByPlaceholder('Cari produk atau layanan…')).toBeVisible();

  const preview = await callBridge<{ html: string }>(fixture.page, 'printPreview', {
    document: 'receipt',
    payload: {
      storeName: 'VYAPARA E2E',
      transactionNumber: 'INV-E2E-000001',
      date: new Date().toISOString(),
      cashier: ADMIN_CREDENTIALS.name,
      customerName: null,
      items: [{ name: 'Produk E2E', qty: 1, unitPrice: 25_000, subtotal: 25_000 }],
      subtotal: 25_000,
      discount: 0,
      total: 25_000,
      payments: [{ method: 'Tunai', amount: 25_000 }],
      change: 0,
    },
  });

  expect(preview.ok).toBe(true);
  expect(preview.data?.html).toContain('VYAPARA');
  expect(preview.data?.html).toContain('INV-E2E-000001');
  expect(preview.data?.html).toContain('Produk E2E');
});
