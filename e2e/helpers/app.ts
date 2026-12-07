import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { _electron as electron, type ElectronApplication, type Page } from 'playwright';

export type IpcResult<T = unknown> = {
  ok: boolean;
  success?: boolean;
  data?: T;
  error?: { code: string; message: string };
};

export type BridgeMethod =
  | 'getAppInfo'
  | 'authNeedsSetup'
  | 'authSetup'
  | 'authLogin'
  | 'authSession'
  | 'authChangePassword'
  | 'getProducts'
  | 'createProduct'
  | 'createTransaction'
  | 'getTransactions'
  | 'printPreview'
  | 'settingsList'
  | 'settingsUpsert';

export type AppInfo = { name: string; version: string; platform: string };
export type ProductRecord = { id: string; name: string; price: number; stock: number };
export type TransactionRecord = {
  id: string;
  transactionNumber: string;
  totalAmount: number;
  status: string;
};
export type SettingRecord = { key: string; value: string; updated_at: string };

export const ADMIN_CREDENTIALS = {
  name: 'QA Admin',
  email: 'qa@vyapara.test',
  password: 'Rahasia12345',
};

export interface AppFixture {
  app: ElectronApplication;
  page: Page;
  profileDir: string;
  close: () => Promise<void>;
  cleanup: () => Promise<void>;
}

async function waitForBridge(page: Page): Promise<void> {
  await page.waitForFunction(
    () => Boolean((window as unknown as { vyapara?: unknown }).vyapara),
    null,
    { timeout: 30_000 },
  );
}

export async function readAppInfo(page: Page): Promise<AppInfo> {
  return page.evaluate(async () => {
    const bridge = window as unknown as { vyapara: { getAppInfo: () => Promise<AppInfo> } };
    return bridge.vyapara.getAppInfo();
  });
}

export async function callBridge<T = unknown>(
  page: Page,
  method: BridgeMethod,
  ...args: unknown[]
): Promise<IpcResult<T>> {
  return page.evaluate(
    async ({ method, args }) => {
      const bridge = (window as unknown as {
        vyapara: Record<string, (...values: unknown[]) => Promise<IpcResult>>;
      }).vyapara;
      return (await bridge[method](...args)) as IpcResult<T>;
    },
    { method, args },
  );
}

export async function launchApp(existingProfileDir?: string): Promise<AppFixture> {
  const profileDir = existingProfileDir ?? (await mkdtemp(join(tmpdir(), 'vyapara-e2e-')));
  const appDataDir = join(profileDir, 'appdata');
  const localAppDataDir = join(profileDir, 'localappdata');
  await Promise.all([
    mkdir(appDataDir, { recursive: true }),
    mkdir(localAppDataDir, { recursive: true }),
  ]);

  const app = await electron.launch({
    executablePath: join(process.cwd(), 'node_modules', 'electron', 'dist', 'electron.exe'),
    args: [
      '--no-sandbox',
      `--user-data-dir=${profileDir}`,
      join(process.cwd(), 'apps', 'desktop', 'out', 'main', 'main.js'),
    ],
    env: {
      ...process.env,
      NODE_ENV: 'production',
      APPDATA: appDataDir,
      LOCALAPPDATA: localAppDataDir,
    },
    timeout: 45_000,
  });

  const page = await app.firstWindow({ timeout: 45_000 });
  await waitForBridge(page);

  return {
    app,
    page,
    profileDir,
    close: async () => {
      await app.close().catch(() => undefined);
    },
    cleanup: async () => {
      await app.close().catch(() => undefined);
      await rm(profileDir, { recursive: true, force: true }).catch(() => undefined);
    },
  };
}

export async function setupAdminViaUi(fixture: AppFixture): Promise<void> {
  const page = fixture.page;
  await page.locator('#name').waitFor({ state: 'visible' });
  await page.fill('#name', ADMIN_CREDENTIALS.name);
  await page.fill('#email', ADMIN_CREDENTIALS.email);
  await page.fill('#password', ADMIN_CREDENTIALS.password);
  await page.fill('#confirm', ADMIN_CREDENTIALS.password);
  await page.locator('button[type="submit"]').click();
  await page.waitForFunction(
    () => /omzet hari ini/i.test(document.body.innerText || ''),
    null,
    { timeout: 20_000 },
  );
}

export async function logoutAndReload(fixture: AppFixture): Promise<void> {
  await fixture.page.evaluate(async () => {
    const bridge = window as unknown as { vyapara: { authLogout: () => Promise<unknown> } };
    await bridge.vyapara.authLogout();
  });
  await fixture.page.reload({ waitUntil: 'domcontentloaded' });
  await waitForBridge(fixture.page);
}

export async function authenticateViaIpc(fixture: AppFixture): Promise<void> {
  const result = await callBridge(
    fixture.page,
    'authLogin',
    ADMIN_CREDENTIALS.email,
    ADMIN_CREDENTIALS.password,
  );
  if (!result.ok) {
    throw new Error(result.error?.message ?? 'Gagal login E2E');
  }
  await fixture.page.reload({ waitUntil: 'domcontentloaded' });
  await waitForBridge(fixture.page);
  await fixture.page.waitForFunction(
    () => /omzet hari ini/i.test(document.body.innerText || ''),
    null,
    { timeout: 20_000 },
  );
}

export async function setupAndAuthenticate(fixture: AppFixture): Promise<void> {
  const needs = await callBridge<{ needsSetup: boolean }>(fixture.page, 'authNeedsSetup');
  if (!needs.ok || !needs.data?.needsSetup) {
    throw new Error('Profil E2E diharapkan belum memiliki administrator');
  }
  const setup = await callBridge(fixture.page, 'authSetup', ADMIN_CREDENTIALS);
  if (!setup.ok) {
    throw new Error(setup.error?.message ?? 'Gagal setup administrator E2E');
  }
  await authenticateViaIpc(fixture);
}

export async function launchAuthenticatedApp(): Promise<AppFixture> {
  const fixture = await launchApp();
  await setupAndAuthenticate(fixture);
  return fixture;
}

export async function createTestProduct(
  fixture: AppFixture,
  name: string,
  price: number,
): Promise<ProductRecord> {
  const result = await callBridge<ProductRecord>(fixture.page, 'createProduct', {
    name,
    sku: `E2E-${Date.now()}`,
    price,
    cost: 0,
    stock: 10,
  });
  if (!result.ok || !result.data) {
    throw new Error(result.error?.message ?? 'Gagal membuat produk E2E');
  }
  return result.data;
}
