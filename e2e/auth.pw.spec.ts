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

test('autentikasi: setup, login salah, login benar, sesi bertahan setelah restart', async () => {
  fixture = await launchApp();
  await setupAdminViaUi(fixture);

  await logoutAndReload(fixture);
  await expect(fixture.page.getByRole('heading', { name: /masuk ke aplikasi/i })).toBeVisible();

  await fixture.page.fill('#email', ADMIN_CREDENTIALS.email);
  await fixture.page.fill('#password', 'KataSandiSalah123');
  await fixture.page.locator('button[type="submit"]').click();
  await expect(fixture.page.getByText(/email atau kata sandi salah/i)).toBeVisible();

  await fixture.page.fill('#password', ADMIN_CREDENTIALS.password);
  await fixture.page.locator('button[type="submit"]').click();
  await expect(fixture.page.getByText(/omzet hari ini/i).first()).toBeVisible();

  const profileDir = fixture.profileDir;
  await fixture.close();
  fixture = await launchApp(profileDir);
  await expect(fixture.page.getByText(/omzet hari ini/i).first()).toBeVisible();

  const session = await callBridge<{ user: { email: string } }>(fixture.page, 'authSession');
  expect(session.ok).toBe(true);
  expect(session.data?.user.email).toBe(ADMIN_CREDENTIALS.email);
});
