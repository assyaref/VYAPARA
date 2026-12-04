import { expect, test } from '@playwright/test';
import {
  callBridge,
  createTestProduct,
  launchAuthenticatedApp,
  type AppFixture,
  type TransactionRecord,
} from './helpers/app';

let fixture: AppFixture;

test.afterEach(async () => {
  await fixture?.cleanup();
});

test('transaksi POS: tambah produk, subtotal dan total benar, checkout tersimpan', async () => {
  fixture = await launchAuthenticatedApp();
  const product = await createTestProduct(fixture, 'Produk E2E Kopi', 25_000);

  await fixture.page.getByRole('button', { name: /kasir \(pos\)/i }).click();
  await fixture.page.getByPlaceholder('Cari produk atau layanan…').fill(product.name);

  const card = fixture.page.locator('button.group', { hasText: product.name });
  await card.click();
  await fixture.page.getByRole('button', { name: `Tambah jumlah ${product.name}` }).click();

  const subtotalValue = fixture.page.locator(
    'xpath=//span[text()="Subtotal"]/following-sibling::span[1]',
  );
  const totalValue = fixture.page.locator(
    'xpath=//span[text()="Total"]/following-sibling::span[1]',
  );
  await expect(subtotalValue).toHaveText(/50\.000/);
  await expect(totalValue).toHaveText(/50\.000/);

  await fixture.page.getByLabel('Jumlah bayar').fill('50000');
  await fixture.page.getByRole('button', { name: /periksa pesanan & bayar/i }).click();
  await expect(fixture.page.getByRole('heading', { name: /periksa pesanan/i })).toBeVisible();
  await fixture.page.getByRole('button', { name: /konfirmasi & bayar/i }).click();
  await expect(fixture.page.getByText(/INV-\d{8}-[0-9A-F]{6}/).first()).toBeVisible({ timeout: 20_000 });

  const transactions = await callBridge<TransactionRecord[]>(fixture.page, 'getTransactions');
  expect(transactions.ok).toBe(true);
  expect(transactions.data?.[0]?.totalAmount).toBe(50_000);
});
