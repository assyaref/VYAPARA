import { expect, test } from '@playwright/test';
import {
  callBridge,
  launchApp,
  readAppInfo,
  setupAndAuthenticate,
  type AppFixture,
  type ProductRecord,
} from './helpers/app';

let fixture: AppFixture;

test.afterEach(async () => {
  await fixture?.cleanup();
});

test('startup membuka jendela utama dan database siap dipakai', async () => {
  fixture = await launchApp();
  const pageErrors: string[] = [];
  fixture.page.on('pageerror', (error) => pageErrors.push(error.message));

  const info = await readAppInfo(fixture.page);
  expect(info.name).toMatch(/VYAPARA/i);
  expect(info.version).toMatch(/^\d+\.\d+\.\d+/);

  await setupAndAuthenticate(fixture);

  await expect(fixture.page.getByText(/omzet hari ini/i).first()).toBeVisible();
  const products = await callBridge<ProductRecord[]>(fixture.page, 'getProducts');
  expect(products.ok).toBe(true);
  expect(Array.isArray(products.data)).toBe(true);
  expect(pageErrors).toEqual([]);
});
