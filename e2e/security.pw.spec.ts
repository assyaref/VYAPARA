import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import {
  callBridge,
  launchAuthenticatedApp,
  type AppFixture,
  type SettingRecord,
} from './helpers/app';

let fixture: AppFixture;

test.afterEach(async () => {
  await fixture?.cleanup();
});

test('token sesi disimpan terenkripsi di profil E2E', async () => {
  fixture = await launchAuthenticatedApp();
  const raw = await readFile(join(fixture.profileDir, 'session.token'), 'utf8');
  expect(raw.startsWith('enc1:')).toBe(true);
});

test('navigasi ke origin eksternal ditolak', async () => {
  fixture = await launchAuthenticatedApp();
  const initialUrl = fixture.page.url();

  await fixture.page.evaluate(() => {
    window.location.assign('https://example.com');
  });
  await fixture.page.waitForTimeout(500);

  expect(fixture.page.url()).toBe(initialUrl);
});

test('pengaturan sensitif tidak diekspos atau ditimpa dari renderer', async () => {
  fixture = await launchAuthenticatedApp();

  const settings = await callBridge<SettingRecord[]>(fixture.page, 'settingsList');
  expect(settings.ok).toBe(true);
  expect(settings.data?.some((setting) => setting.key === 'license_key')).toBe(false);

  const attempt = await callBridge(fixture.page, 'settingsUpsert', {
    key: 'license_key',
    value: 'RAHASIA',
  });
  expect(attempt.ok).toBe(false);
  expect(attempt.error?.code).toBe('FORBIDDEN');
});

test('payload transaksi invalid ditolak oleh validasi IPC', async () => {
  fixture = await launchAuthenticatedApp();

  const result = await callBridge(fixture.page, 'createTransaction', {
    items: [],
    discountAmount: 0,
    payments: [],
  });

  expect(result.ok).toBe(false);
  expect(result.error?.code).toBe('VALIDATION');
});
