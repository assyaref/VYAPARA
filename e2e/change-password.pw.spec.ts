import { expect, test } from '@playwright/test';
import {
  ADMIN_CREDENTIALS,
  callBridge,
  launchApp,
  logoutAndReload,
  setupAdminViaUi,
  type AppFixture,
} from './helpers/app';

let fixture: AppFixture;

test.afterEach(async () => {
  await fixture?.cleanup();
});

test('ganti password: dialog dari sidebar, sesi tetap jalan, login dengan sandi baru', async () => {
  const NEW_PASSWORD = 'SandiBaru987654';
  fixture = await launchApp();
  await setupAdminViaUi(fixture);
  const page = fixture.page;

  await page.getByRole('button', { name: /ganti password/i }).click();
  const dialog = page.getByRole('dialog', { name: /ganti kata sandi/i });
  await expect(dialog).toBeVisible();

  // Wrong current password is rejected by the main process.
  await page.fill('#cp-current', 'BukanSandiIni123');
  await page.fill('#cp-next', NEW_PASSWORD);
  await page.fill('#cp-confirm', NEW_PASSWORD);
  await dialog.locator('button[type="submit"]').click();
  await expect(dialog.getByText(/kata sandi saat ini salah/i)).toBeVisible();

  await page.fill('#cp-current', ADMIN_CREDENTIALS.password);
  await dialog.locator('button[type="submit"]').click();
  await expect(dialog.getByText(/berhasil diganti/i)).toBeVisible();
  await dialog.getByRole('button', { name: /selesai/i }).click();
  await expect(dialog).toBeHidden();

  // Old sessions are revoked; the renderer must be holding the newly issued token.
  const products = await callBridge(page, 'getProducts');
  expect(products.ok).toBe(true);

  await logoutAndReload(fixture);
  await page.fill('#email', ADMIN_CREDENTIALS.email);
  await page.fill('#password', ADMIN_CREDENTIALS.password);
  await page.locator('button[type="submit"]').click();
  await expect(page.getByText(/email atau kata sandi salah/i)).toBeVisible();

  await page.fill('#password', NEW_PASSWORD);
  await page.locator('button[type="submit"]').click();
  await expect(page.getByText(/omzet hari ini/i).first()).toBeVisible();
});
