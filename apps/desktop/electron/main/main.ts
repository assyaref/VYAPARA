import { app, BrowserWindow, ipcMain, Menu, shell, session, dialog, nativeImage, safeStorage } from 'electron';
import * as path from 'path';
import * as os from 'os';
import { pathToFileURL } from 'url';
import { z } from 'zod';
import * as fs from 'fs';
import { openAppDatabase } from './db/open';
import { findLatestGoodSnapshot, isIntact, replaceDatabaseWithSnapshot, runDailyBackup } from './db/safety';
import { getLogDirectory, installFileLogger } from './services/logger';
import { getSyncCoordinator, initSyncCoordinator } from './sync';
import { checkForUpdates, downloadUpdate, installUpdate, getUpdateStatus, onUpdateStatus } from './services/updater';
import { ensureSuperadmin, getBranding, setBranding, copyLogo, copyIcon, resetIcon, brandLogoDataUrl, wipeSessions, wipeNonSuperadminUsers, factoryReset } from './services/superadmin';
import { logAudit, listAuditLogs } from './services/audit';
import { getLicenseStatus, activateLicense, verifyLicense } from './services/license';
import { getPrinterConfig, setPrinterConfig, listPrinters, printReceipt, printInvoice, printDeliveryOrder, buildPrintPreviewHtml, buildCommissionSettlementHtml, printCommissionSettlement, buildCustomerPaymentHtml, printCustomerPayment, buildAssetCardHtml, printAssetCard, generatePdfFromHtml, type ReceiptPayload, type DeliveryOrderPayload } from './services/printer';
import { importProductsCsv, importCustomersCsv } from './services/import-export';
import {
  CustomerCreateSchema,
  CustomerIdSchema,
  CustomerQuerySchema,
  CustomerPaymentSchema,
  CustomerTransactionsQuerySchema,
  CustomerUpdateSchema,
  ExpenseCreateSchema,
  IncomeCreateSchema,
  IncomeExpenseQuerySchema,
  PermissionsGetAllSchema,
  PurchaseOrderCreateSchema,
  PurchaseOrderIdSchema,
  PurchaseOrderQuerySchema,
  PurchaseOrderUpdateSchema,
  PurchaseReturnCreateSchema,
  PurchaseReturnQuerySchema,
  ReceiveGoodsSchema,
  ReportQuerySchema,
  BestSellingQuerySchema,
  CashDrawerCloseSchema,
  CashDrawerOpenSchema,
  CashDrawerQuerySchema,
  CashMovementsQuerySchema,
  CashierPerformanceQuerySchema,
  ShiftRecapQuerySchema,
  RoleCreateSchema,
  RoleIdSchema,
  RoleQuerySchema,
  RolePermissionsSchema,
  RoleUpdateSchema,
  SettingsListSchema,
  SettingsUpsertSchema,
  SupplierCreateSchema,
  SupplierIdSchema,
  SupplierInvoiceCreateSchema,
  SupplierInvoiceIdSchema,
  SupplierInvoicePaySchema,
  SupplierInvoiceQuerySchema,
  SupplierQuerySchema,
  SupplierTransactionsQuerySchema,
  SupplierUpdateSchema,
  UserCreateSchema,
  UserIdSchema,
  UserQuerySchema,
  UserUpdateSchema,
} from 'vyapara-shared';

type AppInfo = {
  name: string;
  version: string;
  platform: string;
};

type EnvironmentStatus = {
  online: boolean;
};

const APP_NAME = 'PARKER GRAFIKA';
const VERSION = app.getVersion() || '1.0.0';

const SENSITIVE_SETTING_KEYS = new Set([
  'license_key',
  'license_organization_id',
  'license_organization_name',
  'license_activated_at',
  'license_last_verify_at',
  'license_server_url',
]);

const TransactionCreateSchema = z.object({
  token: z.string().optional(),
  items: z.array(z.object({
    productId: z.string().min(1).optional(),
    quantity: z.number().finite().positive(),
    discountAmount: z.number().finite().nonnegative().default(0),
    printingSpecification: z.discriminatedUnion('category', [
      z.object({
        category: z.literal('banner'),
        widthCm: z.number().finite().positive().max(100_000),
        heightCm: z.number().finite().positive().max(100_000),
        quantity: z.number().int().positive().max(1_000_000),
      }),
      z.object({
        category: z.literal('sticker'),
        method: z.enum(['area', 'sheet', 'piece']),
        widthCm: z.number().finite().positive().max(100_000).optional(),
        heightCm: z.number().finite().positive().max(100_000).optional(),
        quantity: z.number().int().positive().max(1_000_000),
      }),
      z.object({
        category: z.literal('invoice'),
        quantity: z.number().int().positive().max(1_000_000),
      }),
    ]).optional(),
    manualPrinting: z.discriminatedUnion('category', [
      z.object({
        category: z.literal('banner'),
        productName: z.string().trim().min(1).max(255),
        widthM: z.number().finite().positive().max(100_000),
        heightM: z.number().finite().positive().max(100_000),
        quantity: z.number().int().positive().max(1_000_000),
        pricePerSqm: z.number().int().nonnegative(),
        finishingCost: z.number().int().nonnegative(),
        designCost: z.number().int().nonnegative(),
        additionalCost: z.number().int().nonnegative(),
        salePrice: z.number().int().nonnegative(),
        notes: z.string().max(5000).optional(),
      }),
      z.object({
        category: z.literal('sticker'),
        productName: z.string().trim().min(1).max(255),
        method: z.enum(['area', 'sheet', 'piece']),
        widthM: z.number().finite().positive().max(100_000).optional(),
        heightM: z.number().finite().positive().max(100_000).optional(),
        quantity: z.number().int().positive().max(1_000_000),
        materialType: z.string().trim().min(1).max(120),
        printCost: z.number().int().nonnegative(),
        laminatingCost: z.number().int().nonnegative(),
        cuttingCost: z.number().int().nonnegative(),
        designCost: z.number().int().nonnegative(),
        salePrice: z.number().int().nonnegative(),
        notes: z.string().max(5000).optional(),
      }),
      z.object({
        category: z.literal('invoice'),
        productName: z.string().trim().min(1).max(255),
        paperSize: z.string().trim().min(1).max(120),
        plyCount: z.number().int().positive().max(100),
        sheetCount: z.number().int().positive().max(1_000_000),
        bookCount: z.number().int().positive().max(1_000_000),
        paperCost: z.number().int().nonnegative(),
        printCost: z.number().int().nonnegative(),
        designCost: z.number().int().nonnegative(),
        numberingCost: z.number().int().nonnegative(),
        bindingCost: z.number().int().nonnegative(),
        additionalCost: z.number().int().nonnegative(),
        salePrice: z.number().int().nonnegative(),
        notes: z.string().max(5000).optional(),
      }),
    ]).optional(),
  })).min(1).max(500),
  discountAmount: z.number().finite().nonnegative().default(0),
  payments: z.array(z.object({
    method: z.enum(['cash', 'transfer', 'qris', 'debit', 'credit']),
    amount: z.number().finite().nonnegative(),
  })).min(1).max(20),
  customerId: z.string().optional(),
  notes: z.string().max(5000).optional(),
  idempotencyKey: z.string().optional(),
  loyaltyPointsRedeemed: z.number().finite().nonnegative().optional(),
  invoiceAmount: z.number().finite().nonnegative().optional(),
  resellerCommission: z.number().finite().nonnegative().optional(),
  resellerName: z.string().max(255).optional(),
  netStoreAmount: z.number().finite().nonnegative().optional(),
});

function clampLimit(value: unknown, fallback = 50): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(Math.max(Math.trunc(parsed), 1), 1000);
}

installFileLogger(path.join(app.getPath('userData'), 'logs'));

let appDb: ReturnType<typeof openAppDatabase> | null = null;
let activeToken: string | null = null;
let tokenLoaded = false;

function databasePath(): string {
  return path.join(app.getPath('userData'), 'database', 'vyapara.db');
}

function autoBackupDirectory(): string {
  return path.join(app.getPath('userData'), 'database', 'auto-backups');
}

function getDb(): ReturnType<typeof openAppDatabase> {
  if (!appDb) {
    const dbPath = databasePath();
    const persistentDir = path.join(process.env.LOCALAPPDATA || app.getPath('appData'), 'VYAPARA-License');
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    fs.mkdirSync(persistentDir, { recursive: true });
    appDb = openAppDatabase(
      dbPath,
      path.join(persistentDir, 'device-identity.json'),
      { backupDir: autoBackupDirectory() },
    );
  }
  return appDb;
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Opens the database and verifies it before the UI starts. On failure (locked,
 * corrupt, unreadable, failed migration) the user gets a clear dialog with the
 * option to retry, restore the newest good automatic snapshot, or quit —
 * instead of the app silently disappearing.
 */
async function openDatabaseWithRecovery(): Promise<boolean> {
  for (;;) {
    let failure: unknown = null;
    try {
      const db = getDb();
      if (isIntact(db.sqlite)) return true;
      failure = new Error('Pemeriksaan integritas basis data gagal (quick_check).');
      try { db.close(); } catch { /* ignore */ }
      appDb = null;
    } catch (error) {
      failure = error;
      appDb = null;
    }
    console.error('Database could not be opened', failure);

    const snapshot = findLatestGoodSnapshot(autoBackupDirectory());
    const RESTORE = 'Pulihkan dari cadangan otomatis';
    const RETRY = 'Coba lagi';
    const LOGS = 'Buka folder log';
    const QUIT = 'Keluar';
    const buttons = snapshot ? [RESTORE, RETRY, LOGS, QUIT] : [RETRY, LOGS, QUIT];
    const { response } = await dialog.showMessageBox({
      type: 'error',
      title: 'PARKER GRAFIKA — Basis data bermasalah',
      message: 'Basis data PARKER GRAFIKA tidak dapat dibuka.',
      detail: [
        `Penyebab: ${errorText(failure)}`,
        '',
        'Jika aplikasi PARKER GRAFIKA lain sedang terbuka atau komputer baru menyala, tunggu sebentar lalu pilih "Coba lagi".',
        snapshot
          ? `Cadangan otomatis terbaru yang valid: ${path.basename(snapshot)}`
          : 'Tidak ada cadangan otomatis yang valid. Hubungi dukungan teknis dan sertakan folder log.',
      ].join('\n'),
      buttons,
      defaultId: 0,
      cancelId: buttons.length - 1,
      noLink: true,
    });
    const choice = buttons[response];
    if (choice === QUIT) return false;
    if (choice === LOGS) {
      await shell.openPath(getLogDirectory() ?? app.getPath('userData'));
      continue;
    }
    if (choice === RESTORE && snapshot) {
      const confirm = await dialog.showMessageBox({
        type: 'warning',
        title: 'Konfirmasi pemulihan',
        message: `Pulihkan basis data dari ${path.basename(snapshot)}?`,
        detail: 'Data yang dibuat setelah waktu cadangan tersebut tidak ikut terpulihkan. Berkas basis data yang rusak TIDAK dihapus — disimpan dengan akhiran ".corrupt-…" di folder yang sama.',
        buttons: ['Pulihkan', 'Batal'],
        defaultId: 0,
        cancelId: 1,
        noLink: true,
      });
      if (confirm.response !== 0) continue;
      try {
        const quarantined = replaceDatabaseWithSnapshot(databasePath(), snapshot);
        console.info('Database restored from snapshot', snapshot, 'damaged file kept as', quarantined);
      } catch (error) {
        console.error('Snapshot restore failed', error);
        dialog.showErrorBox('Pemulihan gagal', errorText(error));
      }
    }
  }
}

function runDailyBackupSafely(): void {
  if (!appDb) return;
  try {
    const written = runDailyBackup(appDb.sqlite, autoBackupDirectory());
    if (written) console.info('Daily automatic backup written', written);
  } catch (error) {
    console.error('Daily automatic backup failed', error);
  }
}

/** Renderer crash / hang recovery so a cashier never gets stuck on a blank window. */
function attachCrashRecovery(win: BrowserWindow, label: string): void {
  let unresponsivePrompt = false;
  win.webContents.on('render-process-gone', (_event, details) => {
    console.error(`Renderer process gone (${label})`, details.reason, `exitCode=${details.exitCode}`);
    if (details.reason === 'clean-exit' || win.isDestroyed()) return;
    const isMain = win === mainWindow;
    void dialog.showMessageBox(win, {
      type: 'error',
      title: 'PARKER GRAFIKA',
      message: 'Tampilan aplikasi berhenti mendadak.',
      detail: 'Data yang sudah tersimpan tetap aman. Pilih "Muat ulang" untuk melanjutkan.',
      buttons: isMain ? ['Muat ulang', 'Tutup aplikasi'] : ['Muat ulang', 'Tutup jendela'],
      defaultId: 0,
      cancelId: 1,
      noLink: true,
    }).then(({ response }) => {
      if (win.isDestroyed()) return;
      if (response === 0) win.webContents.reload();
      else if (isMain) app.quit();
      else win.destroy();
    }).catch(() => { /* window gone */ });
  });
  win.on('unresponsive', () => {
    console.warn(`Window unresponsive (${label})`);
    if (unresponsivePrompt || win.isDestroyed()) return;
    unresponsivePrompt = true;
    void dialog.showMessageBox(win, {
      type: 'warning',
      title: 'PARKER GRAFIKA',
      message: 'Aplikasi tidak merespons.',
      detail: 'Proses mungkin masih berjalan (misalnya laporan besar). Tunggu, atau muat ulang tampilan. Data yang sudah tersimpan tetap aman.',
      buttons: ['Tunggu', 'Muat ulang'],
      defaultId: 0,
      cancelId: 0,
      noLink: true,
    }).then(({ response }) => {
      if (response === 1 && !win.isDestroyed()) win.webContents.reload();
    }).catch(() => { /* window gone */ }).finally(() => { unresponsivePrompt = false; });
  });
  win.on('responsive', () => console.info(`Window responsive again (${label})`));
  win.webContents.on('did-fail-load', (_event, code, description, url) => {
    console.error(`Failed to load (${label})`, code, description, url);
  });
}

function licensePersistencePath(): string {
  return path.join(process.env.LOCALAPPDATA || app.getPath('appData'), 'VYAPARA-License', 'activation.json');
}

function tokenFile(): string {
  return path.join(app.getPath('userData'), 'session.token');
}

function loadToken(): string | null {
  if (!tokenLoaded) {
    tokenLoaded = true;
    try {
      const raw = fs.readFileSync(tokenFile(), 'utf8').trim();
      if (!raw) {
        activeToken = null;
      } else if (raw.startsWith('enc1:')) {
        const encoded = raw.slice(5);
        activeToken = safeStorage.isEncryptionAvailable()
          ? safeStorage.decryptString(Buffer.from(encoded, 'base64'))
          : Buffer.from(encoded, 'base64').toString('utf8');
      } else {
        activeToken = raw;
      }
    } catch {
      activeToken = null;
    }
  }
  return activeToken;
}

function setActiveToken(token: string | null): void {
  tokenLoaded = true;
  activeToken = token;
  try {
    if (!token) {
      fs.rmSync(tokenFile(), { force: true });
      return;
    }
    const encoded = safeStorage.isEncryptionAvailable()
      ? safeStorage.encryptString(token).toString('base64')
      : Buffer.from(token, 'utf8').toString('base64');
    fs.writeFileSync(tokenFile(), `enc1:${encoded}`, { mode: 0o600 });
  } catch (error) {
    console.error('Failed to persist session token', error instanceof Error ? error.message : String(error));
  }
}

function publicUser(user: {
  id: string;
  name: string;
  email: string;
  role: string;
  permissions: string[];
  mustChangePassword: boolean;
}) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    permissions: user.permissions,
    mustChangePassword: user.mustChangePassword,
  };
}

let mainWindow: BrowserWindow | null;
const customerTransactionWindows = new Map<string, BrowserWindow>();

const gotLock = app.requestSingleInstanceLock();

if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }

  });
}

function createCustomerTransactionWindow(customerId: string): BrowserWindow {
  const existing = customerTransactionWindows.get(customerId);
  if (existing && !existing.isDestroyed()) {
    if (existing.isMinimized()) existing.restore();
    existing.focus();
    return existing;
  }

  if (!mainWindow) {
    throw new Error('Jendela utama belum tersedia');
  }

  const preloadPath = path.join(__dirname, '..', 'preload', 'preload.mjs');
  const defaultIcon = path.join(__dirname, '..', '..', 'assets', 'brand', 'parker-grafika-icon.png');
  let iconNative: Electron.NativeImage;
  try {
    iconNative = nativeImage.createFromPath(defaultIcon);
  } catch {
    iconNative = nativeImage.createEmpty();
  }

  const popup = new BrowserWindow({
    width: 1100,
    height: 750,
    minWidth: 900,
    minHeight: 600,
    center: true,
    resizable: true,
    parent: mainWindow,
    modal: false,
    title: 'Transaksi & Piutang Pelanggan - PARKER GRAFIKA',
    icon: iconNative,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      webSecurity: true,
      preload: preloadPath,
    },
  });

  customerTransactionWindows.set(customerId, popup);
  attachCrashRecovery(popup, 'Transaksi Pelanggan');
  popup.on('closed', () => {
    if (customerTransactionWindows.get(customerId) === popup) {
      customerTransactionWindows.delete(customerId);
    }
  });

  const hash = `#customer-transactions?customerId=${encodeURIComponent(customerId)}`;
  const isDev = !!process.env.ELECTRON_RENDERER_URL;
  if (isDev) {
    popup.loadURL(`http://localhost:1420/${hash}`).catch((error) => {
      console.error('Failed to load customer transaction window:', error);
    });
  } else {
    const possiblePaths = [
      path.join(__dirname, '..', 'dist', 'index.html'),
      path.join(__dirname, '..', '..', 'dist', 'index.html'),
      path.join(app.getAppPath(), 'dist', 'index.html'),
    ];
    const indexPath = possiblePaths.find((candidate) => fs.existsSync(candidate));
    if (indexPath) {
      popup.loadFile(indexPath, { hash: `customer-transactions?customerId=${encodeURIComponent(customerId)}` }).catch((error) => {
        console.error('Failed to load customer transaction window:', error);
      });
    }
  }

  popup.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  popup.webContents.on('will-navigate', (event) => event.preventDefault());
  return popup;
}

const resellerDetailWindows = new Map<string, BrowserWindow>();

/** Reseller detail popup — same isolation and loading rules as the customer transaction window. */
function createResellerDetailWindow(resellerId: string, tab: 'detail' | 'transactions' | 'history'): BrowserWindow {
  const route = `reseller-detail?resellerId=${encodeURIComponent(resellerId)}&tab=${tab}`;
  const existing = resellerDetailWindows.get(resellerId);
  if (existing && !existing.isDestroyed()) {
    if (existing.isMinimized()) existing.restore();
    existing.webContents.send('reseller-window:tab', tab);
    existing.focus();
    return existing;
  }
  if (!mainWindow) {
    throw new Error('Jendela utama belum tersedia');
  }
  const preloadPath = path.join(__dirname, '..', 'preload', 'preload.mjs');
  let iconNative: Electron.NativeImage;
  try {
    iconNative = nativeImage.createFromPath(path.join(__dirname, '..', '..', 'assets', 'brand', 'parker-grafika-icon.png'));
  } catch {
    iconNative = nativeImage.createEmpty();
  }
  const popup = new BrowserWindow({
    width: 1180,
    height: 780,
    minWidth: 900,
    minHeight: 600,
    center: true,
    resizable: true,
    parent: mainWindow,
    modal: false,
    title: 'Detail Reseller & Komisi - PARKER GRAFIKA',
    icon: iconNative,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      webSecurity: true,
      preload: preloadPath,
    },
  });
  resellerDetailWindows.set(resellerId, popup);
  attachCrashRecovery(popup, 'Detail Reseller');
  popup.on('closed', () => {
    if (resellerDetailWindows.get(resellerId) === popup) resellerDetailWindows.delete(resellerId);
  });
  if (process.env.ELECTRON_RENDERER_URL) {
    popup.loadURL(`http://localhost:1420/#${route}`).catch((error) => console.error('Failed to load reseller window:', error));
  } else {
    const indexPath = [
      path.join(__dirname, '..', 'dist', 'index.html'),
      path.join(__dirname, '..', '..', 'dist', 'index.html'),
      path.join(app.getAppPath(), 'dist', 'index.html'),
    ].find((candidate) => fs.existsSync(candidate));
    if (indexPath) {
      popup.loadFile(indexPath, { hash: route }).catch((error) => console.error('Failed to load reseller window:', error));
    }
  }
  popup.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  popup.webContents.on('will-navigate', (event) => event.preventDefault());
  return popup;
}

const assetDetailWindows = new Map<string, BrowserWindow>();

/** Fixed asset detail popup — same isolation and loading rules as the reseller detail window. */
function createAssetDetailWindow(assetId: string): BrowserWindow {
  const route = `asset-detail?assetId=${encodeURIComponent(assetId)}`;
  const existing = assetDetailWindows.get(assetId);
  if (existing && !existing.isDestroyed()) {
    if (existing.isMinimized()) existing.restore();
    existing.webContents.send('asset-window:refresh');
    existing.focus();
    return existing;
  }
  if (!mainWindow) {
    throw new Error('Jendela utama belum tersedia');
  }
  const preloadPath = path.join(__dirname, '..', 'preload', 'preload.mjs');
  let iconNative: Electron.NativeImage;
  try {
    iconNative = nativeImage.createFromPath(path.join(__dirname, '..', '..', 'assets', 'brand', 'parker-grafika-icon.png'));
  } catch {
    iconNative = nativeImage.createEmpty();
  }
  const popup = new BrowserWindow({
    width: 1180,
    height: 820,
    minWidth: 900,
    minHeight: 600,
    center: true,
    resizable: true,
    parent: mainWindow,
    modal: false,
    title: 'Detail Aset Tetap - PARKER GRAFIKA',
    icon: iconNative,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      webSecurity: true,
      preload: preloadPath,
    },
  });
  assetDetailWindows.set(assetId, popup);
  attachCrashRecovery(popup, 'Detail Aset');
  popup.on('closed', () => {
    if (assetDetailWindows.get(assetId) === popup) assetDetailWindows.delete(assetId);
    // let the main window refresh lists after edits made in the popup
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('asset-window:closed', assetId);
  });
  if (process.env.ELECTRON_RENDERER_URL) {
    popup.loadURL(`http://localhost:1420/#${route}`).catch((error) => console.error('Failed to load asset window:', error));
  } else {
    const indexPath = [
      path.join(__dirname, '..', 'dist', 'index.html'),
      path.join(__dirname, '..', '..', 'dist', 'index.html'),
      path.join(app.getAppPath(), 'dist', 'index.html'),
    ].find((candidate) => fs.existsSync(candidate));
    if (indexPath) {
      popup.loadFile(indexPath, { hash: route }).catch((error) => console.error('Failed to load asset window:', error));
    }
  }
  popup.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  popup.webContents.on('will-navigate', (event) => event.preventDefault());
  return popup;
}

const isOnline = () => {
  return Object.keys(os.networkInterfaces()).length > 0;
};

function createWindow() {
  // electron-vite sets ELECTRON_RENDERER_URL only in dev; packaged apps never have it
  const isDev = !!process.env.ELECTRON_RENDERER_URL;
  let allowedNavigationUrl = '';

  const preloadPath = path.join(__dirname, '..', 'preload', 'preload.mjs');

  let windowTitle = APP_NAME;
  let windowIcon: string | null = null;
  try {
    const b = getBranding(getDb());
    windowTitle = b.appName || APP_NAME;
    windowIcon = b.iconPath ?? null;
  } catch { /* branding optional at startup */ }
  const defaultIcon = path.join(__dirname, '..', '..', 'assets', 'brand', 'parker-grafika-icon.png');
  const iconNative = (() => {
    try {
      if (windowIcon && fs.existsSync(windowIcon)) {
        return nativeImage.createFromPath(windowIcon);
      }
    } catch { /* fall back */ }
    return nativeImage.createFromPath(defaultIcon);
  })();
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1366,
    minHeight: 768,
    title: windowTitle,
    icon: iconNative,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      webSecurity: true,
      preload: preloadPath,
    },
  });

  attachCrashRecovery(mainWindow, 'Jendela utama');

  if (isDev) {
    allowedNavigationUrl = 'http://localhost:1420/';
    mainWindow.loadURL('http://localhost:1420').catch((err) => {
      console.error('Failed to load dev server:', err);
    });
  } else {
    const possiblePaths = [
      path.join(__dirname, '..', 'dist', 'index.html'),
      path.join(__dirname, '..', '..', 'dist', 'index.html'),
      path.join(__dirname, '..', '..', '..', 'dist', 'index.html'),
      path.join(app.getAppPath(), 'dist', 'index.html'),
      path.join(app.getAppPath(), '..', 'dist', 'index.html'),
    ];

    let indexPath = '';
    for (const p of possiblePaths) {
      if (fs.existsSync(p)) {
        indexPath = p;
        break;
      }
    }

    if (indexPath) {
      allowedNavigationUrl = pathToFileURL(indexPath).href;
      mainWindow.loadFile(indexPath).catch((err) => {
        console.error('Failed to load app:', err);
      });
    } else {
      console.error('Could not find index.html in any of the expected paths');
      console.error('Checked paths:', possiblePaths);
    }
  }

  Menu.setApplicationMenu(null);

  ipcMain.handle('app:getInfo', async (): Promise<AppInfo> => {
    return {
      name: APP_NAME,
      version: VERSION,
      platform: process.platform,
    };
  });

  ipcMain.handle('app:getEnvironmentStatus', async (): Promise<EnvironmentStatus> => {
    return {
      online: isOnline(),
    };
  });

  ipcMain.handle('auth:needsSetup', async () => {
    try {
      const { needsSetup } = await import('./services/auth');
      return { ok: true, success: true, data: { needsSetup: needsSetup(getDb()) } };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('auth:setup', async (_event: any, input: { name: string; email: string; password: string }) => {
    try {
      const { setupAdmin } = await import('./services/auth');
      const result = setupAdmin(getDb(), input);
      setActiveToken(result.token);
      return { ok: true, success: true, data: { token: result.token, user: publicUser(result.user) } };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('auth:login', async (_event: any, input: { email: string; password: string }) => {
    try {
      const { login } = await import('./services/auth');
      const result = login(getDb(), input);
      setActiveToken(result.token);
      return { ok: true, success: true, data: { token: result.token, user: publicUser(result.user) } };
    } catch (error: any) {
      const code = error.code || 'INTERNAL';
      const message = error.message || 'Terjadi kesalahan';
      return { ok: false, success: false, error: { code, message } };
    }
  });

  ipcMain.handle('auth:session', async () => {
    try {
      const { readSession } = await import('./services/auth');
      const token = loadToken();
      if (!token) {
        return { ok: false, success: false, error: { code: 'UNAUTHENTICATED', message: 'Sesi tidak ditemukan' } };
      }
      const user = readSession(getDb(), token);
      if (!user) {
        setActiveToken(null);
        return { ok: false, success: false, error: { code: 'UNAUTHENTICATED', message: 'Sesi tidak berlaku' } };
      }
      return { ok: true, success: true, data: { token, user: publicUser(user) } };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('auth:logout', async (_event: any, input: { token?: string } | undefined) => {
    try {
      const { logout } = await import('./services/auth');
      const token = input?.token || loadToken();
      if (token) {
        logout(getDb(), token);
      }
      setActiveToken(null);
      return { ok: true, success: true };
    } catch (error: any) {
      setActiveToken(null);
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('auth:changePassword', async (_event: any, input: { token: string; currentPassword: string; nextPassword: string }) => {
    try {
      const { changePassword } = await import('./services/auth');
      const result = changePassword(getDb(), input.token, input.currentPassword, input.nextPassword);
      setActiveToken(result.token);
      return { ok: true, success: true, data: { token: result.token, user: publicUser(result.user) } };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('product:getAll', async (event: any, input: { token: string; search?: string; categoryId?: string; includeInactive?: boolean }) => {
    try {
      const { listProducts } = await import('./services/products');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, input.token);
      assertPermission(user, 'product:read');
      const result = listProducts(appDb, input, true);
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('product:create', async (event: any, input: { token: string; name: string; description?: string; categoryId?: string; unitId?: string; barcode?: string; sku?: string; price: number; cost?: number; stock: number; printConfig?: unknown; imageData?: string | null }) => {
    try {
      const { createProduct } = await import('./services/products');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, input.token);
      assertPermission(user, 'product:write');
      const result = createProduct(appDb, { ...input, cost: input.cost ?? 0, userId: user.id });
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('product:update', async (event: any, input: { token: string; id: string; name?: string; description?: string; categoryId?: string; unitId?: string; barcode?: string; sku?: string; price?: number; cost?: number; stock?: number; isActive?: boolean; printConfig?: unknown; imageData?: string | null }) => {
    try {
      const { updateProduct } = await import('./services/products');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, input.token);
      assertPermission(user, 'product:write');
      const result = updateProduct(appDb, { ...input, userId: user.id });
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('product:deactivate', async (event: any, input: { token: string; id: string }) => {
    try {
      const { deactivateProduct } = await import('./services/products');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, input.token);
      assertPermission(user, 'product:write');
      const result = deactivateProduct(appDb, input.id, user.id);
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('category:getAll', async (event: any, input: { token: string }) => {
    try {
      const { listCategories } = await import('./services/products');
      const { requireUser } = await import('./services/auth');
      const appDb = getDb();
      requireUser(appDb, input?.token);
      const result = listCategories(appDb);
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('unit:getAll', async (event: any, input: { token: string }) => {
    try {
      const { listUnits } = await import('./services/products');
      const { requireUser } = await import('./services/auth');
      const appDb = getDb();
      requireUser(appDb, input?.token);
      const result = listUnits(appDb);
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('printingOrder:getAll', async (_event: any, input: { token?: string; limit?: number }) => {
    try {
      const { listPrintingOrders } = await import('./services/printing-orders');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, input?.token ?? '');
      assertPermission(user, 'transaction:read');
      return { ok: true, success: true, data: listPrintingOrders(appDb, input?.limit) };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('printingOrder:updateStatus', async (_event: any, input: { token?: string; id: string; status: unknown }) => {
    try {
      const { updatePrintingOrderStatus } = await import('./services/printing-orders');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, input?.token ?? '');
      assertPermission(user, 'transaction:write');
      const order = updatePrintingOrderStatus(appDb, input.id, input.status);
      return { ok: true, success: true, data: order };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('transaction:create', async (_event: any, input: unknown) => {
    try {
      const parsed = TransactionCreateSchema.parse(input);
      const { createTransaction } = await import('./services/transactions');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token ?? '');
      assertPermission(user, 'transaction:write');
      const result = createTransaction(appDb, user.id, {
        ...parsed,
        idempotencyKey: parsed.idempotencyKey ?? crypto.randomUUID(),
      });
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('salesInvoice:list', async (_event: any, input: { token: string; limit?: number }) => {
    try {
      const { listSalesInvoices } = await import('./services/sales-invoices');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, input.token);
      assertPermission(user, 'transaction:read');
      return { ok: true, success: true, data: listSalesInvoices(appDb, input.limit) };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('salesInvoice:update', async (_event: any, input: unknown) => {
    try {
      const schema = z.object({
        token: z.string().optional(),
        invoiceId: z.string().min(1),
        invoiceAmount: z.number().finite().nonnegative(),
        resellerCommission: z.number().finite().nonnegative(),
        resellerName: z.string().max(255).optional(),
      });
      const parsed = schema.parse(input);
      const { updateSalesInvoice } = await import('./services/sales-invoices');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token ?? '');
      assertPermission(user, 'transaction:write');
      return {
        ok: true,
        success: true,
        data: updateSalesInvoice(appDb, {
          invoiceId: parsed.invoiceId,
          invoiceAmount: parsed.invoiceAmount,
          resellerCommission: parsed.resellerCommission,
          resellerName: parsed.resellerName,
          userId: user.id,
        }),
      };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  // ===== Reseller Settlement & Commission =====

  const commissionFilterSchema = z.object({
    token: z.string().optional(),
    startDate: z.string().max(40).optional(),
    endDate: z.string().max(40).optional(),
    resellerId: z.string().max(80).optional(),
    search: z.string().max(120).optional(),
  });

  const commissionHandler = <S extends z.ZodTypeAny>(
    channel: string,
    permission: 'finance:read' | 'finance:write' | 'transaction:read',
    schema: S,
    run: (
      svc: typeof import('./services/reseller-commission'),
      appDb: ReturnType<typeof getDb>,
      parsed: z.infer<S>,
      user: { id: string; name: string },
    ) => unknown,
  ) => {
    ipcMain.handle(channel, async (_event: any, input: unknown) => {
      try {
        const parsed = schema.parse(input ?? {});
        const svc = await import('./services/reseller-commission');
        const { requireUser, assertPermission } = await import('./services/auth');
        const appDb = getDb();
        const user = requireUser(appDb, (parsed as { token?: string }).token ?? '');
        assertPermission(user, permission);
        return { ok: true, success: true, data: run(svc, appDb, parsed, user) };
      } catch (error: any) {
        if (error instanceof z.ZodError) {
          return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Input tidak valid' } };
        }
        return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
      }
    });
  };

  ipcMain.handle('dashboard:salesSummary', async (_event: any, input: unknown) => {
    try {
      const parsed = z.object({ token: z.string().optional(), days: z.number().int().min(1).max(92).optional() }).parse(input ?? {});
      const { dailySalesSummary } = await import('./services/transactions');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token ?? '');
      assertPermission(user, 'transaction:read');
      return { ok: true, success: true, data: dailySalesSummary(appDb, parsed.days ?? 7) };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Input tidak valid' } };
      }
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  commissionHandler('dashboard:recentOrders', 'transaction:read',
    z.object({ token: z.string().optional(), limit: z.number().int().min(1).max(100).optional() }),
    (svc, appDb, parsed) => svc.listRecentOrders(appDb, parsed.limit ?? 10));
  commissionHandler('commission:resellers', 'finance:read', commissionFilterSchema,
    (svc, appDb, parsed) => svc.listResellers(appDb, parsed.search));
  commissionHandler('commission:dashboard', 'finance:read', commissionFilterSchema,
    (svc, appDb, parsed) => svc.getCommissionDashboard(appDb, parsed));
  commissionHandler('commission:performance', 'finance:read', commissionFilterSchema,
    (svc, appDb, parsed) => svc.getResellerPerformance(appDb, parsed));
  commissionHandler('commission:resellerDetail', 'finance:read',
    commissionFilterSchema.extend({ resellerId: z.string().min(1).max(80) }),
    (svc, appDb, parsed) => svc.getResellerDetail(appDb, parsed.resellerId, { startDate: parsed.startDate, endDate: parsed.endDate }));
  commissionHandler('commission:list', 'finance:read',
    commissionFilterSchema.extend({ view: z.enum(['unpaid', 'paid', 'all']).optional() }),
    (svc, appDb, parsed) => svc.listCommissions(appDb, parsed));
  commissionHandler('commission:settlements', 'finance:read',
    commissionFilterSchema.extend({ status: z.enum(['ACTIVE', 'CANCELLED']).optional() }),
    (svc, appDb, parsed) => svc.listSettlements(appDb, parsed));
  commissionHandler('commission:settlement', 'finance:read',
    z.object({ token: z.string().optional(), settlementId: z.string().min(1).max(80) }),
    (svc, appDb, parsed) => ({ ...svc.getSettlement(appDb, parsed.settlementId), journals: svc.listJournalEntries(appDb, { sourceId: parsed.settlementId }) }));
  commissionHandler('commission:reconciliation', 'finance:read',
    commissionFilterSchema.extend({
      indicator: z.enum(['MATCHED', 'PARTIALLY_MATCHED', 'UNMATCHED']).optional(),
      resellerOnly: z.boolean().optional(),
    }),
    (svc, appDb, parsed) => svc.getReconciliation(appDb, parsed));
  commissionHandler('commission:profitability', 'finance:read', commissionFilterSchema,
    (svc, appDb, parsed) => svc.getResellerProfitability(appDb, parsed));
  commissionHandler('commission:createSettlement', 'finance:write',
    z.object({
      token: z.string().optional(),
      resellerId: z.string().min(1).max(80),
      items: z.array(z.object({ commissionId: z.string().min(1).max(80), amount: z.number().int().positive() })).min(1).max(500),
      paymentMethod: z.enum(['cash', 'transfer', 'qris', 'ewallet', 'other']),
      paymentDate: z.string().min(1).max(40),
      paymentReference: z.string().trim().min(1, 'Nomor referensi pembayaran wajib diisi').max(100),
      notes: z.string().max(500).optional(),
      idempotencyKey: z.string().min(8).max(100).optional(),
    }),
    (svc, appDb, parsed, user) => svc.createSettlement(appDb, { ...parsed, userId: user.id }));
  commissionHandler('commission:cancelSettlement', 'finance:write',
    z.object({ token: z.string().optional(), settlementId: z.string().min(1).max(80), reason: z.string().trim().min(3, 'Alasan pembatalan minimal 3 karakter').max(300) }),
    (svc, appDb, parsed, user) => svc.cancelSettlement(appDb, { settlementId: parsed.settlementId, reason: parsed.reason, userId: user.id }));
  commissionHandler('commission:cancel', 'finance:write',
    z.object({ token: z.string().optional(), commissionId: z.string().min(1).max(80), reason: z.string().trim().min(3, 'Alasan pembatalan minimal 3 karakter').max(300) }),
    (svc, appDb, parsed, user) => svc.cancelCommission(appDb, { commissionId: parsed.commissionId, reason: parsed.reason, userId: user.id }));
  commissionHandler('commission:settlementReceiptHtml', 'finance:read',
    z.object({ token: z.string().optional(), settlementId: z.string().min(1).max(80) }),
    (svc, appDb, parsed) => buildCommissionSettlementHtml(appDb, svc.getSettlement(appDb, parsed.settlementId)));

  ipcMain.handle('commission:printSettlement', async (_event: any, input: unknown) => {
    try {
      const parsed = z.object({ token: z.string().optional(), settlementId: z.string().min(1).max(80) }).parse(input ?? {});
      const { getSettlement } = await import('./services/reseller-commission');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token ?? '');
      assertPermission(user, 'finance:read');
      await printCommissionSettlement(appDb, getSettlement(appDb, parsed.settlementId));
      return { ok: true, success: true };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Input tidak valid' } };
      }
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('commission:openResellerWindow', async (_event: any, input: unknown) => {
    try {
      const parsed = z.object({ token: z.string().optional(), resellerId: z.string().min(1).max(80), tab: z.enum(['detail', 'transactions', 'history']).optional() }).parse(input ?? {});
      const { getResellerDetail } = await import('./services/reseller-commission');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token ?? '');
      assertPermission(user, 'finance:read');
      getResellerDetail(appDb, parsed.resellerId); // throws NOT_FOUND for unknown ids
      createResellerDetailWindow(parsed.resellerId, parsed.tab ?? 'detail');
      return { ok: true, success: true, data: { resellerId: parsed.resellerId } };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Input tidak valid' } };
      }
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  // ===== Inventory Valuation & Fixed Asset Management =====

  const assetHandler = <S extends z.ZodTypeAny>(
    channel: string,
    permission: 'asset:read' | 'asset:write' | 'inventory:read' | 'inventory:opname' | 'inventory:write',
    schema: S,
    run: (
      svc: { assets: typeof import('./services/fixed-assets'); inventory: typeof import('./services/inventory'); reports: typeof import('./services/asset-reports') },
      appDb: ReturnType<typeof getDb>,
      parsed: z.infer<S>,
      user: { id: string; name: string; permissions: string[] },
    ) => unknown,
  ) => {
    ipcMain.handle(channel, async (_event: any, input: unknown) => {
      try {
        const parsed = schema.parse(input ?? {});
        const [assets, inventory, reports] = await Promise.all([
          import('./services/fixed-assets'),
          import('./services/inventory'),
          import('./services/asset-reports'),
        ]);
        const { requireUser, assertPermission } = await import('./services/auth');
        const appDb = getDb();
        const user = requireUser(appDb, (parsed as { token?: string }).token ?? '');
        assertPermission(user, permission);
        return { ok: true, success: true, data: await run({ assets, inventory, reports }, appDb, parsed, user) };
      } catch (error: any) {
        if (error instanceof z.ZodError) {
          return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Input tidak valid' } };
        }
        return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
      }
    });
  };

  const tokenOnly = z.object({ token: z.string().optional() });
  const idSchema = z.string().min(1).max(80);
  const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal YYYY-MM-DD');
  const periodSchema = z.string().regex(/^\d{4}-\d{2}$/, 'Format periode YYYY-MM');
  const moneySchema = z.number().int('Nominal harus bilangan bulat').nonnegative().max(1_000_000_000_000);
  const assetStatusSchema = z.enum(['ACTIVE', 'MAINTENANCE', 'DISPOSED', 'RETIRED', 'INACTIVE']);
  const optText = (max: number) => z.string().max(max).optional();
  const nullableText = (max: number) => z.string().max(max).nullable().optional();

  // --- stock opname & inventory valuation (merchandise inventory, HPP based) ---
  assetHandler('inventory:opnameValuation', 'inventory:read',
    tokenOnly.extend({ opnameId: idSchema, categoryId: optText(80) }),
    ({ inventory }, appDb, p) => inventory.getOpnameValuation(appDb, p.opnameId, { categoryId: p.categoryId }));
  assetHandler('inventory:opnameHistory', 'inventory:read',
    tokenOnly.extend({ status: z.enum(['draft', 'in_progress', 'completed', 'cancelled']).optional(), startDate: dateSchema.optional(), endDate: dateSchema.optional(), limit: z.number().int().min(1).max(1000).optional() }),
    ({ inventory }, appDb, p) => inventory.listStockOpnames(appDb, { status: p.status, startDate: p.startDate, endDate: p.endDate, limit: p.limit ?? 200 }));
  assetHandler('inventory:updateOpname', 'inventory:opname',
    tokenOnly.extend({ opnameId: idSchema, location: nullableText(120), notes: nullableText(500) }),
    ({ inventory }, appDb, p, user) => inventory.updateStockOpname(appDb, { opnameId: p.opnameId, location: p.location, notes: p.notes, userId: user.id }));
  assetHandler('inventory:saveOpnameItem', 'inventory:opname',
    tokenOnly.extend({ opnameId: idSchema, productId: idSchema, physicalStock: z.number().finite().nonnegative().max(1_000_000_000), notes: optText(300) }),
    ({ inventory }, appDb, p, user) => inventory.addOpnameItem(appDb, { opnameId: p.opnameId, productId: p.productId, physicalStock: p.physicalStock, notes: p.notes, userId: user.id }));
  assetHandler('inventory:removeOpnameItem', 'inventory:opname',
    tokenOnly.extend({ itemId: idSchema }),
    ({ inventory }, appDb, p, user) => { inventory.removeOpnameItem(appDb, { itemId: p.itemId, userId: user.id }); return { removed: true }; });
  assetHandler('inventory:reviseOpnameItem', 'inventory:opname',
    tokenOnly.extend({ itemId: idSchema, physicalStock: z.number().finite().nonnegative().max(1_000_000_000), notes: nullableText(300), reason: z.string().trim().min(3, 'Alasan revisi minimal 3 karakter').max(300) }),
    ({ inventory }, appDb, p, user) => inventory.reviseCompletedOpnameItem(appDb, { itemId: p.itemId, physicalStock: p.physicalStock, notes: p.notes, reason: p.reason, userId: user.id }));
  assetHandler('inventory:bulkAddOpnameItems', 'inventory:opname',
    tokenOnly.extend({ opnameId: idSchema, categoryId: optText(80) }),
    ({ inventory }, appDb, p, user) => inventory.bulkAddOpnameItems(appDb, { opnameId: p.opnameId, categoryId: p.categoryId, userId: user.id }));
  assetHandler('inventory:cancelOpname', 'inventory:opname',
    tokenOnly.extend({ opnameId: idSchema, reason: z.string().trim().min(3, 'Alasan pembatalan minimal 3 karakter').max(300) }),
    ({ inventory }, appDb, p, user) => inventory.cancelStockOpname(appDb, { opnameId: p.opnameId, reason: p.reason, userId: user.id }));
  assetHandler('inventory:stockValuation', 'inventory:read',
    tokenOnly.extend({ categoryId: optText(80), search: optText(120) }),
    ({ inventory }, appDb, p) => inventory.getStockValuation(appDb, { categoryId: p.categoryId, search: p.search }));
  assetHandler('inventory:saveValuationSnapshot', 'inventory:write',
    tokenOnly.extend({ notes: optText(500) }),
    ({ inventory }, appDb, p, user) => inventory.saveValuationSnapshot(appDb, { notes: p.notes, userId: user.id }));
  assetHandler('inventory:valuationSnapshots', 'inventory:read', tokenOnly,
    ({ inventory }, appDb) => inventory.listValuationSnapshots(appDb));
  assetHandler('inventory:valuationSnapshot', 'inventory:read',
    tokenOnly.extend({ snapshotId: idSchema }),
    ({ inventory }, appDb, p) => inventory.getValuationSnapshot(appDb, p.snapshotId));

  // --- fixed assets ---
  const assetCoreFields = {
    name: z.string().trim().min(2, 'Nama aset wajib diisi').max(200),
    categoryId: idSchema,
    brand: optText(120),
    model: optText(120),
    serialNumber: optText(120),
    condition: z.enum(['GOOD', 'FAIR', 'DAMAGED', 'BROKEN']).optional(),
    location: optText(120),
    responsiblePerson: optText(120),
    acquisitionDate: dateSchema,
    acquisitionCost: moneySchema.positive('Harga perolehan wajib > 0'),
    residualValue: moneySchema.optional(),
    depreciationMethod: z.enum(['STRAIGHT_LINE', 'DECLINING_BALANCE']).optional(),
    depreciationRatePercent: z.number().finite().gt(0).max(100).optional(),
    usefulLifeMonths: z.number().int().min(1).max(1200).optional(),
    depreciationStartDate: dateSchema.optional(),
    notes: optText(1000),
  };
  assetHandler('asset:settings', 'asset:read', tokenOnly, ({ assets }, appDb) => assets.getAssetSettings(appDb));
  assetHandler('asset:setSettings', 'asset:write', tokenOnly.extend({ openingDate: dateSchema }),
    ({ assets }, appDb, p, user) => assets.setAssetSettings(appDb, { openingDate: p.openingDate, userId: user.id }));
  assetHandler('asset:categories', 'asset:read', tokenOnly, ({ assets }, appDb) => assets.listAssetCategories(appDb));
  assetHandler('asset:createCategory', 'asset:write',
    tokenOnly.extend({ code: z.string().trim().min(2).max(6), name: z.string().trim().min(2).max(120), defaultMethod: z.enum(['STRAIGHT_LINE', 'DECLINING_BALANCE']).optional(), defaultRatePercent: z.number().gt(0).max(100).optional(), defaultUsefulLifeMonths: z.number().int().min(1).max(1200).optional() }),
    ({ assets }, appDb, p, user) => assets.createAssetCategory(appDb, { ...p, userId: user.id }));
  assetHandler('asset:locations', 'asset:read', tokenOnly, ({ assets }, appDb) => assets.listAssetLocations(appDb));
  assetHandler('asset:list', 'asset:read',
    tokenOnly.extend({ origin: z.enum(['OLD', 'NEW']).optional(), status: assetStatusSchema.optional(), categoryId: optText(80), location: optText(120), search: optText(120) }),
    ({ assets }, appDb, p) => assets.listAssets(appDb, p));
  assetHandler('asset:detail', 'asset:read', tokenOnly.extend({ assetId: idSchema }),
    ({ assets }, appDb, p) => assets.getAssetDetail(appDb, p.assetId));
  assetHandler('asset:register', 'asset:write',
    tokenOnly.extend({
      ...assetCoreFields,
      origin: z.enum(['OLD', 'NEW']),
      openingDate: dateSchema.optional(),
      fundingSource: z.enum(['CASH', 'BANK', 'PAYABLE']).optional(),
      supplierId: optText(80),
      supplierName: optText(200),
      supplierInvoiceId: optText(80),
      supplierInvoiceItemId: optText(80),
      purchaseInvoiceNumber: optText(120),
      paymentReference: optText(120),
    }),
    ({ assets }, appDb, p, user) => assets.registerAsset(appDb, { ...p, userId: user.id }));
  assetHandler('asset:update', 'asset:write',
    tokenOnly.extend({
      assetId: idSchema,
      name: assetCoreFields.name.optional(),
      categoryId: idSchema.optional(),
      brand: nullableText(120),
      model: nullableText(120),
      serialNumber: nullableText(120),
      condition: assetCoreFields.condition,
      notes: nullableText(1000),
      supplierName: nullableText(200),
      purchaseInvoiceNumber: nullableText(120),
      paymentReference: nullableText(120),
      acquisitionDate: dateSchema.optional(),
      acquisitionCost: moneySchema.positive().optional(),
      residualValue: moneySchema.optional(),
      depreciationMethod: assetCoreFields.depreciationMethod,
      depreciationRatePercent: assetCoreFields.depreciationRatePercent,
      usefulLifeMonths: assetCoreFields.usefulLifeMonths,
      depreciationStartDate: dateSchema.optional(),
      fundingSource: z.enum(['CASH', 'BANK', 'PAYABLE']).optional(),
      reason: optText(300),
    }),
    ({ assets }, appDb, p, user) => assets.updateAsset(appDb, { ...p, userId: user.id }));
  assetHandler('asset:transfer', 'asset:write',
    tokenOnly.extend({ assetId: idSchema, toLocation: optText(120), toPerson: optText(120), date: dateSchema.optional(), reason: z.string().trim().min(3, 'Alasan mutasi minimal 3 karakter').max(300) }),
    ({ assets }, appDb, p, user) => assets.transferAsset(appDb, { ...p, userId: user.id }));
  assetHandler('asset:setStatus', 'asset:write',
    tokenOnly.extend({ assetId: idSchema, status: z.enum(['ACTIVE', 'MAINTENANCE']), reason: z.string().trim().min(3).max(300) }),
    ({ assets }, appDb, p, user) => assets.setAssetStatus(appDb, { ...p, userId: user.id }));
  assetHandler('asset:correctOpening', 'asset:write',
    tokenOnly.extend({ assetId: idSchema, openingAccumulatedDepreciation: moneySchema, reason: z.string().trim().min(5, 'Alasan koreksi minimal 5 karakter').max(300) }),
    ({ assets }, appDb, p, user) => assets.correctOpeningBalance(appDb, { ...p, userId: user.id }));
  assetHandler('asset:addMaintenance', 'asset:write',
    tokenOnly.extend({ assetId: idSchema, maintenanceDate: dateSchema, maintenanceType: z.enum(['PREVENTIVE', 'CORRECTIVE', 'INSPECTION', 'UPGRADE']), description: z.string().trim().min(3).max(500), vendor: optText(200), cost: moneySchema.optional(), nextDueDate: dateSchema.optional() }),
    ({ assets }, appDb, p, user) => assets.addMaintenance(appDb, { ...p, userId: user.id }));
  assetHandler('asset:maintenance', 'asset:read',
    tokenOnly.extend({ assetId: optText(80), startDate: dateSchema.optional(), endDate: dateSchema.optional(), upcoming: z.boolean().optional() }),
    ({ assets }, appDb, p) => assets.listMaintenance(appDb, p));
  assetHandler('asset:depreciationPreview', 'asset:read', tokenOnly.extend({ period: periodSchema, assetId: optText(80) }),
    ({ assets }, appDb, p) => assets.previewDepreciation(appDb, p));
  assetHandler('asset:runDepreciation', 'asset:write', tokenOnly.extend({ period: periodSchema, assetId: optText(80) }),
    ({ assets }, appDb, p, user) => assets.runDepreciation(appDb, { ...p, userId: user.id }));
  assetHandler('asset:depreciationHistory', 'asset:read',
    tokenOnly.extend({ assetId: optText(80), startPeriod: periodSchema.optional(), endPeriod: periodSchema.optional(), categoryId: optText(80) }),
    ({ assets }, appDb, p) => assets.listDepreciationHistory(appDb, p));
  assetHandler('asset:disposalPreview', 'asset:read', tokenOnly.extend({ assetId: idSchema, disposalDate: dateSchema, proceeds: moneySchema.optional() }),
    ({ assets }, appDb, p) => assets.previewDisposal(appDb, p));
  assetHandler('asset:dispose', 'asset:write',
    tokenOnly.extend({ assetId: idSchema, disposalDate: dateSchema, disposalType: z.enum(['SALE', 'WRITE_OFF', 'RETIREMENT']), proceeds: moneySchema.optional(), proceedsAccount: z.enum(['CASH', 'BANK']).optional(), buyer: optText(200), reason: z.string().trim().min(3, 'Alasan pelepasan minimal 3 karakter').max(500) }),
    ({ assets }, appDb, p, user) => assets.disposeAsset(appDb, { ...p, userId: user.id }));
  assetHandler('asset:disposals', 'asset:read',
    tokenOnly.extend({ startDate: dateSchema.optional(), endDate: dateSchema.optional(), categoryId: optText(80), disposalType: z.enum(['SALE', 'WRITE_OFF', 'RETIREMENT']).optional() }),
    ({ assets }, appDb, p) => assets.listDisposals(appDb, p));
  assetHandler('asset:movements', 'asset:read',
    tokenOnly.extend({ assetId: optText(80), startDate: dateSchema.optional(), endDate: dateSchema.optional(), movementType: optText(40), location: optText(120) }),
    ({ assets }, appDb, p) => assets.listAssetMovements(appDb, p));
  assetHandler('asset:dashboard', 'asset:read', tokenOnly, ({ assets }, appDb) => assets.getAssetDashboard(appDb));
  assetHandler('asset:purchaseInvoiceLines', 'asset:write', tokenOnly.extend({ search: optText(120) }),
    ({ assets }, appDb, p) => assets.listPurchaseInvoiceLines(appDb, p.search));
  assetHandler('asset:cardHtml', 'asset:read', tokenOnly.extend({ assetId: idSchema }),
    ({ assets }, appDb, p) => buildAssetCardHtml(appDb, assets.getAssetDetail(appDb, p.assetId)));
  assetHandler('asset:printCard', 'asset:read', tokenOnly.extend({ assetId: idSchema }),
    async ({ assets }, appDb, p) => { await printAssetCard(appDb, assets.getAssetDetail(appDb, p.assetId)); return { printed: true }; });
  assetHandler('asset:saveCardPdf', 'asset:read', tokenOnly.extend({ assetId: idSchema }),
    async ({ assets }, appDb, p) => {
      const detail = assets.getAssetDetail(appDb, p.assetId);
      const result = await dialog.showSaveDialog({ title: 'Simpan Kartu Aset (PDF)', defaultPath: `Kartu-Aset-${detail.asset.assetCode}.pdf`, filters: [{ name: 'PDF', extensions: ['pdf'] }] });
      if (result.canceled || !result.filePath) return { saved: false };
      fs.writeFileSync(result.filePath, await generatePdfFromHtml(buildAssetCardHtml(appDb, detail), { pageSize: 'A4' }));
      return { saved: true, path: result.filePath };
    });

  // documents are copied into the app data folder so they survive moves of the original file
  const ASSET_DOC_EXTENSIONS = ['pdf', 'png', 'jpg', 'jpeg', 'webp', 'doc', 'docx', 'xls', 'xlsx', 'txt'];
  const ASSET_DOC_MIME: Record<string, string> = {
    pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', txt: 'text/plain',
    doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  };
  const assetDocumentsRoot = () => path.join(app.getPath('userData'), 'asset-documents');
  assetHandler('asset:documents', 'asset:read', tokenOnly.extend({ assetId: idSchema }),
    ({ assets }, appDb, p) => assets.listAssetDocuments(appDb, p.assetId));
  assetHandler('asset:attachDocument', 'asset:write',
    tokenOnly.extend({ assetId: idSchema, docType: z.enum(['INVOICE', 'PHOTO', 'WARRANTY', 'CONTRACT', 'OTHER']) }),
    async ({ assets }, appDb, p, user) => {
      assets.getAsset(appDb, p.assetId); // NOT_FOUND guard before opening the dialog
      const picked = await dialog.showOpenDialog({ title: 'Pilih Dokumen Aset', properties: ['openFile'], filters: [{ name: 'Dokumen', extensions: ASSET_DOC_EXTENSIONS }] });
      if (picked.canceled || !picked.filePaths[0]) return { attached: false };
      const source = picked.filePaths[0];
      const ext = path.extname(source).slice(1).toLowerCase();
      if (!ASSET_DOC_EXTENSIONS.includes(ext)) throw Object.assign(new Error('Jenis file tidak didukung'), { code: 'VALIDATION' });
      const stat = fs.statSync(source);
      if (stat.size > 20 * 1024 * 1024) throw Object.assign(new Error('Ukuran dokumen maksimal 20 MB'), { code: 'VALIDATION' });
      const dir = path.join(assetDocumentsRoot(), p.assetId.replace(/[^a-zA-Z0-9-]/g, ''));
      fs.mkdirSync(dir, { recursive: true });
      const baseName = path.basename(source).replace(/[^\w.\- ]/g, '_').slice(-120);
      const target = path.join(dir, `${Date.now()}-${baseName}`);
      fs.copyFileSync(source, target);
      const doc = assets.addAssetDocument(appDb, { assetId: p.assetId, docType: p.docType, fileName: path.basename(source), storedPath: target, mimeType: ASSET_DOC_MIME[ext], sizeBytes: stat.size, userId: user.id });
      return { attached: true, document: doc };
    });
  assetHandler('asset:openDocument', 'asset:read', tokenOnly.extend({ documentId: idSchema }),
    async ({ assets }, appDb, p) => {
      const doc = assets.getAssetDocument(appDb, p.documentId);
      const resolved = path.resolve(doc.storedPath);
      if (!resolved.startsWith(path.resolve(assetDocumentsRoot()))) throw Object.assign(new Error('Lokasi dokumen tidak valid'), { code: 'VALIDATION' });
      if (!fs.existsSync(resolved)) throw Object.assign(new Error('File dokumen tidak ditemukan di disk'), { code: 'NOT_FOUND' });
      const message = await shell.openPath(resolved);
      if (message) throw Object.assign(new Error(message), { code: 'INTERNAL' });
      return { opened: true };
    });
  assetHandler('asset:removeDocument', 'asset:write', tokenOnly.extend({ documentId: idSchema }),
    ({ assets }, appDb, p, user) => { assets.removeAssetDocument(appDb, { documentId: p.documentId, userId: user.id }); return { removed: true }; });
  assetHandler('asset:openWindow', 'asset:read', tokenOnly.extend({ assetId: idSchema }),
    ({ assets }, appDb, p) => {
      assets.getAsset(appDb, p.assetId); // NOT_FOUND for unknown ids
      createAssetDetailWindow(p.assetId);
      return { assetId: p.assetId };
    });

  // --- import Inventaris Lama / Baru (CSV) ---
  const originSchema = z.enum(['OLD', 'NEW']);
  assetHandler('asset:saveImportTemplate', 'asset:write', tokenOnly.extend({ origin: originSchema }),
    async (_svc, appDb, p) => {
      const { buildAssetImportTemplate } = await import('./services/asset-import');
      const label = p.origin === 'OLD' ? 'Inventaris-Lama' : 'Inventaris-Baru';
      const result = await dialog.showSaveDialog({
        title: `Simpan Template Import ${p.origin === 'OLD' ? 'Inventaris Lama' : 'Inventaris Baru'}`,
        defaultPath: `Template-Import-${label}.csv`,
        filters: [{ name: 'CSV', extensions: ['csv'] }],
      });
      if (result.canceled || !result.filePath) return { saved: false };
      fs.writeFileSync(result.filePath, buildAssetImportTemplate(appDb, p.origin), 'utf8');
      return { saved: true, path: result.filePath };
    });
  assetHandler('asset:pickImportFile', 'asset:write', tokenOnly,
    async () => {
      const picked = await dialog.showOpenDialog({ title: 'Pilih File CSV Inventaris', properties: ['openFile'], filters: [{ name: 'CSV', extensions: ['csv', 'txt'] }] });
      if (picked.canceled || !picked.filePaths[0]) return { canceled: true };
      const filePath = picked.filePaths[0];
      if (fs.statSync(filePath).size > 5 * 1024 * 1024) throw Object.assign(new Error('Ukuran file CSV maksimal 5 MB'), { code: 'VALIDATION' });
      return { canceled: false, fileName: path.basename(filePath), csvText: fs.readFileSync(filePath, 'utf8') };
    });
  assetHandler('asset:importCsv', 'asset:write',
    tokenOnly.extend({ origin: originSchema, csvText: z.string().min(1, 'File CSV kosong').max(5 * 1024 * 1024), dryRun: z.boolean().optional() }),
    async (_svc, appDb, p, user) => {
      const { importAssetsCsv } = await import('./services/asset-import');
      return importAssetsCsv(appDb, { origin: p.origin, csvText: p.csvText, dryRun: p.dryRun, userId: user.id });
    });

  // --- reports (PDF / Excel / CSV exports reuse file:savePdf, file:saveXlsx, file:saveCsv) ---
  const reportTypeSchema = z.enum(['stock-valuation', 'stock-opname', 'old-asset-register', 'new-asset-register', 'fixed-asset-register', 'depreciation-schedule', 'accumulated-depreciation', 'book-value', 'asset-movement', 'asset-disposal']);
  ipcMain.handle('asset:report', async (_event: any, input: unknown) => {
    try {
      const p = tokenOnly.extend({ type: reportTypeSchema, startDate: dateSchema.optional(), endDate: dateSchema.optional(), categoryId: optText(80), location: optText(120), status: assetStatusSchema.optional(), opnameId: optText(80) }).parse(input ?? {});
      const { getAssetReport, STOCK_REPORT_TYPES } = await import('./services/asset-reports');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, p.token ?? '');
      assertPermission(user, STOCK_REPORT_TYPES.includes(p.type) ? 'inventory:read' : 'asset:read');
      return { ok: true, success: true, data: getAssetReport(appDb, p.type, p) };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Input tidak valid' } };
      }
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('file:saveXlsx', async (_event: any, input: unknown) => {
    try {
      const cell = z.union([z.string().max(2000), z.number(), z.null()]);
      const p = z.object({
        token: z.string().optional(),
        filename: z.string().max(200).optional(),
        sheetName: z.string().max(60).optional(),
        title: z.string().max(200).optional(),
        subtitle: z.string().max(300).optional(),
        headers: z.array(z.string().max(120)).min(1).max(60),
        columnTypes: z.array(z.enum(['text', 'money', 'number', 'date', 'percent'])).max(60).optional(),
        rows: z.array(z.array(cell).max(60)).max(100_000),
        totals: z.array(cell).max(60).optional(),
      }).parse(input ?? {});
      const { requireUser } = await import('./services/auth');
      const { buildXlsx } = await import('./services/xlsx');
      requireUser(getDb(), p.token ?? '');
      const result = await dialog.showSaveDialog({
        title: 'Simpan Laporan Excel',
        defaultPath: p.filename ?? 'laporan.xlsx',
        filters: [{ name: 'Excel Workbook', extensions: ['xlsx'] }],
      });
      if (result.canceled || !result.filePath) return { ok: true, success: true, data: { saved: false } };
      fs.writeFileSync(result.filePath, buildXlsx({ sheetName: p.sheetName ?? 'Laporan', title: p.title, subtitle: p.subtitle, headers: p.headers, columnTypes: p.columnTypes, rows: p.rows, totals: p.totals }));
      return { ok: true, success: true, data: { saved: true, path: result.filePath } };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Input tidak valid' } };
      }
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('transaction:getAll', async (event: any, input: { token: string; limit?: number }) => {
    try {
      const { listTransactions } = await import('./services/transactions');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, input.token);
      assertPermission(user, 'transaction:read');
      const limit = Math.min(Math.max(Number(input?.limit) || 200, 1), 1000);
      const result = listTransactions(appDb, limit);
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('transaction:summary', async (event: any, input: { token: string; items: any; discountAmount: number; taxRateBps: number; payments: any }) => {
    try {
      const { todaySummary } = await import('./services/transactions');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, input.token);
      assertPermission(user, 'transaction:read');
      const summary = todaySummary(appDb);
      return { ok: true, success: true, data: { subtotal: summary.total, discountAmount: 0, taxAmount: 0, total: summary.total, count: summary.count } };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('dialog:pickSavePath', async (_event: any, input: { token: string; defaultName?: string }) => {
    try {
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, input?.token);
      assertPermission(user, 'settings:write');
      const { canceled, filePath } = await dialog.showSaveDialog({
        title: 'Simpan Backup Database',
        defaultPath: input?.defaultName ?? 'vyapara-backup.vyapara-backup',
        filters: [{ name: 'PARKER GRAFIKA Backup', extensions: ['vyapara-backup'] }],
      });
      if (canceled || !filePath) return { ok: true, success: true, data: { path: null } };
      return { ok: true, success: true, data: { path: filePath } };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('dialog:pickRestoreFile', async (_event: any, input: { token: string }) => {
    try {
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, input?.token);
      assertPermission(user, 'settings:write');
      const { canceled, filePaths } = await dialog.showOpenDialog({
        title: 'Pilih File Backup untuk Restore',
        properties: ['openFile'],
        filters: [{ name: 'PARKER GRAFIKA Backup', extensions: ['vyapara-backup', 'db', 'sqlite', 'bak'] }],
      });
      if (canceled || !filePaths?.[0]) return { ok: true, success: true, data: { path: null } };
      return { ok: true, success: true, data: { path: filePaths[0] } };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('database:backup', async (event: any, input: { token: string; backupPath: string }) => {
    try {
      const { backupDatabase } = await import('./services/backup');
      const { requireUser, assertPermission } = await import('./services/auth');
      if (!input || typeof input.backupPath !== 'string' || input.backupPath.trim().length < 3) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: 'Lokasi cadangan tidak valid' } };
      }
      const appDb = getDb();
      const user = requireUser(appDb, input.token);
      assertPermission(user, 'settings:write');
      const result = await backupDatabase(appDb, input.backupPath);
      return { ok: true, success: true, data: { path: result } };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('database:restore', async (event: any, input: { token: string; backupPath: string }) => {
    try {
      const { restoreDatabase } = await import('./services/backup');
      const { requireUser, assertPermission } = await import('./services/auth');
      if (!input || typeof input.backupPath !== 'string' || input.backupPath.trim().length < 3) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: 'File cadangan tidak valid' } };
      }
      const appDb = getDb();
      const user = requireUser(appDb, input.token);
      assertPermission(user, 'settings:write');
      await restoreDatabase(appDb, input.backupPath);
      logAudit(appDb, { userId: user.id, userName: user.name, action: 'database.restore', entity: 'database', detail: `Restore dari ${input.backupPath}` });
      return { ok: true, success: true };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('settings:get', async (event: any, input: { token: string }) => {
    try {
      const { getSettings } = await import('./services/settings');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, input.token);
      assertPermission(user, 'settings:read');
      const result = getSettings(appDb);
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('settings:update', async (event: any, input: { token: string; taxRateBps: number; storeName: string; receiptFooter: string }) => {
    try {
      const { updateSettings } = await import('./services/settings');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, input.token);
      assertPermission(user, 'settings:write');
      const result = updateSettings(appDb, input);
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('inventory:getMovements', async (event: any, input: { token: string; productId?: string; movementType?: string; startDate?: string; endDate?: string; limit?: number }) => {
    try {
      const { listStockMovements } = await import('./services/inventory');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, input.token);
      assertPermission(user, 'inventory:read');
      const result = listStockMovements(appDb, { productId: input.productId, movementType: input.movementType, startDate: input.startDate, endDate: input.endDate, limit: clampLimit(input.limit) });
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('inventory:createAdjustment', async (event: any, input: { token: string; productId: string; adjustmentType: 'increase' | 'decrease'; quantity: number; reason?: string; referenceNumber?: string; notes?: string }) => {
    try {
      const { createStockAdjustment } = await import('./services/inventory');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, input.token);
      assertPermission(user, 'inventory:adjust');
      const result = createStockAdjustment(appDb, { ...input, userId: user.id });
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('inventory:approveAdjustment', async (event: any, input: { token: string; adjustmentId: string; approved: boolean; notes?: string }) => {
    try {
      const { approveStockAdjustment } = await import('./services/inventory');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, input.token);
      assertPermission(user, 'inventory:approve');
      const result = approveStockAdjustment(appDb, { ...input, approverId: user.id });
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('inventory:getAdjustments', async (event: any, input: { token: string; status?: string; productId?: string; limit?: number }) => {
    try {
      const { listStockAdjustments } = await import('./services/inventory');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, input.token);
      assertPermission(user, 'inventory:read');
      const result = listStockAdjustments(appDb, { status: input.status, productId: input.productId, limit: clampLimit(input.limit) });
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('inventory:createOpname', async (event: any, input: { token: string; location?: string; notes?: string }) => {
    try {
      const { createStockOpname } = await import('./services/inventory');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, input.token);
      assertPermission(user, 'inventory:opname');
      const result = createStockOpname(appDb, { ...input, userId: user.id });
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('inventory:addOpnameItem', async (event: any, input: { token: string; opnameId: string; productId: string; physicalStock: number; notes?: string }) => {
    try {
      const { addOpnameItem } = await import('./services/inventory');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, input.token);
      assertPermission(user, 'inventory:opname');
      const result = addOpnameItem(appDb, input);
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('inventory:listOpnameItems', async (event: any, input: { token: string; opnameId: string }) => {
    try {
      const { listOpnameItems } = await import('./services/inventory');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, input.token);
      assertPermission(user, 'inventory:read');
      const result = listOpnameItems(appDb, input.opnameId);
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('inventory:completeOpname', async (event: any, input: { token: string; opnameId: string }) => {
    try {
      const { completeStockOpname } = await import('./services/inventory');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, input.token);
      assertPermission(user, 'inventory:opname');
      const result = completeStockOpname(appDb, { ...input, userId: user.id });
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('inventory:getOpnames', async (event: any, input: { token: string; status?: string; limit?: number }) => {
    try {
      const { listStockOpnames } = await import('./services/inventory');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, input.token);
      assertPermission(user, 'inventory:read');
      const result = listStockOpnames(appDb, { status: input.status, limit: clampLimit(input.limit) });
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('inventory:getLowStockAlerts', async (event: any, input: { token: string }) => {
    try {
      const { getLowStockAlerts } = await import('./services/inventory');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, input.token);
      assertPermission(user, 'inventory:read');
      const result = getLowStockAlerts(appDb);
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('inventory:getValuation', async (event: any, input: { token: string }) => {
    try {
      const { getInventoryValuation } = await import('./services/inventory');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, input.token);
      assertPermission(user, 'inventory:read');
      const result = getInventoryValuation(appDb);
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('inventory:upsertSettings', async (event: any, input: { token: string; productId: string; minimumStock?: number; maximumStock?: number; reorderPoint?: number; isLowStockAlertEnabled?: boolean }) => {
    try {
      const { upsertProductInventorySettings } = await import('./services/inventory');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, input.token);
      assertPermission(user, 'inventory:write');
      const result = upsertProductInventorySettings(appDb, input);
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  // ===== Produksi & Stok Non-PO =====

  const productionCreateSchema = z.object({
    token: z.string().optional(),
    productId: idSchema,
    quantityUsed: z.number().finite().positive(),
    quantityWaste: z.number().finite().nonnegative().default(0),
    printingOrderId: idSchema,
    notes: optText(500),
    idempotencyKey: z.string().min(8).max(128),
  });

  const stockInNonPOCreateSchema = z.object({
    token: z.string().optional(),
    productId: idSchema,
    quantity: z.number().finite().positive(),
    unitId: idSchema,
    unitPrice: moneySchema,
    supplierId: idSchema.optional(),
    notes: optText(500),
    idempotencyKey: z.string().min(8).max(128),
  });

  const stockOutGeneralCreateSchema = z.object({
    token: z.string().optional(),
    productId: idSchema,
    quantity: z.number().finite().positive(),
    notes: optText(500),
    idempotencyKey: z.string().min(8).max(128),
  });

  ipcMain.handle('inventory:recordProductionUsage', async (event: any, input: unknown) => {
    try {
      const parsed = productionCreateSchema.parse(input ?? {});
      const { recordProductionUsage } = await import('./services/inventory');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token ?? '');
      assertPermission(user, 'inventory:write');
      const result = recordProductionUsage(appDb, {
        ...parsed,
        operatorId: user.id,
        idempotencyKey: parsed.idempotencyKey ?? crypto.randomUUID(),
      });
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Input tidak valid' } };
      }
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('inventory:recordStockInNonPO', async (event: any, input: unknown) => {
    try {
      const parsed = stockInNonPOCreateSchema.parse(input ?? {});
      const { recordStockInNonPO } = await import('./services/inventory');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token ?? '');
      assertPermission(user, 'inventory:write');
      const result = recordStockInNonPO(appDb, {
        ...parsed,
        idempotencyKey: parsed.idempotencyKey ?? crypto.randomUUID(),
      });
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Input tidak valid' } };
      }
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('inventory:recordStockOutGeneral', async (event: any, input: unknown) => {
    try {
      const parsed = stockOutGeneralCreateSchema.parse(input ?? {});
      const { recordStockOutGeneral } = await import('./services/inventory');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token ?? '');
      assertPermission(user, 'inventory:write');
      const result = recordStockOutGeneral(appDb, {
        ...parsed,
        idempotencyKey: parsed.idempotencyKey ?? crypto.randomUUID(),
      });
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Input tidak valid' } };
      }
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('inventory:listProductionUsages', async (event: any, input: { token: string; productId?: string; printingOrderId?: string; startDate?: string; endDate?: string; limit?: number }) => {
    try {
      const { listProductionUsages } = await import('./services/inventory');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, input.token);
      assertPermission(user, 'inventory:read');
      const result = listProductionUsages(appDb, {
        productId: input.productId,
        printingOrderId: input.printingOrderId,
        startDate: input.startDate,
        endDate: input.endDate,
        limit: clampLimit(input.limit),
      });
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('supplier:create', async (event: any, input: unknown) => {
    try {
      const parsed = SupplierCreateSchema.parse(input);
      const { createSupplier } = await import('./services/supplier');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'supplier:write');
      const result = createSupplier(appDb, { ...parsed, userId: user.id });
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      const code = error.code || 'INTERNAL';
      const message = error.message || 'Terjadi kesalahan';
      return { ok: false, success: false, error: { code, message } };
    }
  });

  ipcMain.handle('supplier:getAll', async (event: any, input: unknown) => {
    try {
      const parsed = SupplierQuerySchema.parse(input);
      const { listSuppliers } = await import('./services/supplier');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'supplier:read');
      const result = listSuppliers(appDb, { status: parsed.status, search: parsed.search, limit: parsed.limit });
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      const code = error.code || 'INTERNAL';
      const message = error.message || 'Terjadi kesalahan';
      return { ok: false, success: false, error: { code, message } };
    }
  });

  ipcMain.handle('supplier:update', async (event: any, input: unknown) => {
    try {
      const parsed = SupplierUpdateSchema.parse(input);
      const { updateSupplier } = await import('./services/supplier');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'supplier:write');
      const { token: _, ...supplierInput } = parsed;
      const cleanInput: { id: string; name?: string; contactPerson?: string; phone?: string; email?: string; address?: string; city?: string; postalCode?: string; country?: string; taxId?: string; notes?: string } = {
        id: supplierInput.id,
        name: supplierInput.name,
        contactPerson: supplierInput.contactPerson ?? undefined,
        phone: supplierInput.phone ?? undefined,
        email: supplierInput.email ?? undefined,
        address: supplierInput.address ?? undefined,
        city: supplierInput.city ?? undefined,
        postalCode: supplierInput.postalCode ?? undefined,
        country: supplierInput.country ?? undefined,
        taxId: supplierInput.taxId ?? undefined,
        notes: supplierInput.notes ?? undefined,
      };
      const result = updateSupplier(appDb, cleanInput);
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      const code = error.code || 'INTERNAL';
      const message = error.message || 'Terjadi kesalahan';
      return { ok: false, success: false, error: { code, message } };
    }
  });

  ipcMain.handle('supplier:deactivate', async (event: any, input: unknown) => {
    try {
      const parsed = SupplierIdSchema.parse(input);
      const { deactivateSupplier } = await import('./services/supplier');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'supplier:delete');
      deactivateSupplier(appDb, parsed.id);
      return { ok: true, success: true };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      const code = error.code || 'INTERNAL';
      const message = error.message || 'Terjadi kesalahan';
      return { ok: false, success: false, error: { code, message } };
    }
  });

  ipcMain.handle('supplier:getTransactions', async (event: any, input: unknown) => {
    try {
      const parsed = SupplierTransactionsQuerySchema.parse(input);
      const { listSupplierTransactions } = await import('./services/supplier');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'supplier:transactions');
      const result = listSupplierTransactions(appDb, { supplierId: parsed.supplierId, transactionType: parsed.transactionType, startDate: parsed.startDate, endDate: parsed.endDate, limit: parsed.limit });
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      const code = error.code || 'INTERNAL';
      const message = error.message || 'Terjadi kesalahan';
      return { ok: false, success: false, error: { code, message } };
    }
  });

  ipcMain.handle('supplier:invoiceCreate', async (_event: any, input: unknown) => {
    try {
      const parsed = SupplierInvoiceCreateSchema.parse(input);
      const { createSupplierInvoice } = await import('./services/supplier');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'supplier:transactions');
      const result = createSupplierInvoice(appDb, { ...parsed, userId: user.id });
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message || 'Terjadi kesalahan' } };
    }
  });

  ipcMain.handle('supplier:invoiceGetAll', async (_event: any, input: unknown) => {
    try {
      const parsed = SupplierInvoiceQuerySchema.parse(input);
      const { listSupplierInvoices } = await import('./services/supplier');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'supplier:read');
      const result = listSupplierInvoices(appDb, parsed);
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message || 'Terjadi kesalahan' } };
    }
  });

  ipcMain.handle('supplier:invoiceGet', async (_event: any, input: unknown) => {
    try {
      const parsed = SupplierInvoiceIdSchema.parse(input);
      const { getSupplierInvoice } = await import('./services/supplier');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'supplier:read');
      const result = getSupplierInvoice(appDb, parsed.id);
      if (!result) {
        return { ok: false, success: false, error: { code: 'NOT_FOUND', message: 'Invoice tidak ditemukan' } };
      }
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message || 'Terjadi kesalahan' } };
    }
  });

  ipcMain.handle('supplier:invoicePay', async (_event: any, input: unknown) => {
    try {
      const parsed = SupplierInvoicePaySchema.parse(input);
      const { paySupplierInvoice } = await import('./services/supplier');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'supplier:transactions');
      const result = paySupplierInvoice(appDb, { ...parsed, userId: user.id });
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message || 'Terjadi kesalahan' } };
    }
  });

  ipcMain.handle('supplier:getPayables', async (_event: any, input: { token: string }) => {
    try {
      const { getPayablesSummary } = await import('./services/supplier');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, input.token);
      assertPermission(user, 'supplier:read');
      return { ok: true, success: true, data: getPayablesSummary(appDb) };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message || 'Terjadi kesalahan' } };
    }
  });

  // ===== Procurement =====

  ipcMain.handle('procurement:createPurchaseOrder', async (event: any, input: unknown) => {
    try {
      const parsed = PurchaseOrderCreateSchema.parse(input);
      const { createPurchaseOrder } = await import('./services/procurement');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'procurement:write');
      const result = createPurchaseOrder(appDb, { ...parsed, userId: user.id });
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      const code = error.code || 'INTERNAL';
      const message = error.message || 'Terjadi kesalahan';
      return { ok: false, success: false, error: { code, message } };
    }
  });

  ipcMain.handle('procurement:getPurchaseOrders', async (event: any, input: unknown) => {
    try {
      const parsed = PurchaseOrderQuerySchema.parse(input);
      const { listPurchaseOrders } = await import('./services/procurement');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'procurement:read');
      const result = listPurchaseOrders(appDb, { status: parsed.status, supplierId: parsed.supplierId, startDate: parsed.startDate, endDate: parsed.endDate, limit: parsed.limit });
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      const code = error.code || 'INTERNAL';
      const message = error.message || 'Terjadi kesalahan';
      return { ok: false, success: false, error: { code, message } };
    }
  });

  ipcMain.handle('procurement:getPurchaseOrder', async (event: any, input: unknown) => {
    try {
      const parsed = PurchaseOrderIdSchema.parse(input);
      const { getPurchaseOrder } = await import('./services/procurement');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'procurement:read');
      const result = getPurchaseOrder(appDb, parsed.id);
      if (!result) {
        return { ok: false, success: false, error: { code: 'NOT_FOUND', message: 'Purchase order tidak ditemukan' } };
      }
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      const code = error.code || 'INTERNAL';
      const message = error.message || 'Terjadi kesalahan';
      return { ok: false, success: false, error: { code, message } };
    }
  });

  ipcMain.handle('procurement:updatePurchaseOrder', async (event: any, input: unknown) => {
    try {
      const parsed = PurchaseOrderUpdateSchema.parse(input);
      const { updatePurchaseOrder } = await import('./services/procurement');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'procurement:write');
      const result = updatePurchaseOrder(appDb, parsed.id, {
        supplierId: parsed.supplierId,
        items: parsed.items,
        notes: parsed.notes,
      });
      if (!result) {
        return { ok: false, success: false, error: { code: 'NOT_FOUND', message: 'Purchase order tidak ditemukan' } };
      }
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      const code = error.code || 'INTERNAL';
      const message = error.message || 'Terjadi kesalahan';
      return { ok: false, success: false, error: { code, message } };
    }
  });

  ipcMain.handle('procurement:cancelPurchaseOrder', async (event: any, input: unknown) => {
    try {
      const parsed = PurchaseOrderIdSchema.parse(input);
      const { cancelPurchaseOrder } = await import('./services/procurement');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'procurement:write');
      const result = cancelPurchaseOrder(appDb, parsed.id);
      if (!result) {
        return { ok: false, success: false, error: { code: 'NOT_FOUND', message: 'Purchase order tidak ditemukan' } };
      }
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      const code = error.code || 'INTERNAL';
      const message = error.message || 'Terjadi kesalahan';
      return { ok: false, success: false, error: { code, message } };
    }
  });

  ipcMain.handle('procurement:receiveGoods', async (event: any, input: unknown) => {
    try {
      const parsed = ReceiveGoodsSchema.parse(input);
      const { receiveGoods } = await import('./services/procurement');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'procurement:write');
      const result = receiveGoods(appDb, { ...parsed, userId: user.id });
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      const code = error.code || 'INTERNAL';
      const message = error.message || 'Terjadi kesalahan';
      return { ok: false, success: false, error: { code, message } };
    }
  });

  ipcMain.handle('procurement:getReceiving', async (event: any, input: { token: string; purchaseOrderId?: string; limit?: number }) => {
    try {
      const { listGoodsReceiving } = await import('./services/procurement');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, input.token);
      assertPermission(user, 'procurement:read');
      const result = listGoodsReceiving(appDb, { purchaseOrderId: input.purchaseOrderId, limit: clampLimit(input.limit) });
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      const code = error.code || 'INTERNAL';
      const message = error.message || 'Terjadi kesalahan';
      return { ok: false, success: false, error: { code, message } };
    }
  });

  ipcMain.handle('procurement:createPurchaseReturn', async (event: any, input: unknown) => {
    try {
      const parsed = PurchaseReturnCreateSchema.parse(input);
      const { createPurchaseReturn } = await import('./services/procurement');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'procurement:write');
      const result = createPurchaseReturn(appDb, { ...parsed, userId: user.id });
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      const code = error.code || 'INTERNAL';
      const message = error.message || 'Terjadi kesalahan';
      return { ok: false, success: false, error: { code, message } };
    }
  });

  ipcMain.handle('procurement:getPurchaseReturns', async (event: any, input: unknown) => {
    try {
      const parsed = PurchaseReturnQuerySchema.parse(input);
      const { listPurchaseReturns } = await import('./services/procurement');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'procurement:read');
      const result = listPurchaseReturns(appDb, { purchaseOrderId: parsed.purchaseOrderId, limit: parsed.limit });
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      const code = error.code || 'INTERNAL';
      const message = error.message || 'Terjadi kesalahan';
      return { ok: false, success: false, error: { code, message } };
    }
  });

  // ===== Finance =====

  ipcMain.handle('finance:openCashDrawer', async (event: any, input: unknown) => {
    try {
      const parsed = CashDrawerOpenSchema.parse(input);
      const { openCashDrawer } = await import('./services/finance');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'finance:write');
      const result = openCashDrawer(appDb, { userId: user.id, openingBalance: parsed.openingBalance, notes: parsed.notes });
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      const code = error.code || 'INTERNAL';
      const message = error.message || 'Terjadi kesalahan';
      return { ok: false, success: false, error: { code, message } };
    }
  });

  ipcMain.handle('finance:closeCashDrawer', async (event: any, input: unknown) => {
    try {
      const parsed = CashDrawerCloseSchema.parse(input);
      const { closeCashDrawer } = await import('./services/finance');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'finance:write');
      const result = closeCashDrawer(appDb, { cashDrawerId: parsed.cashDrawerId, closingBalance: parsed.closingBalance, notes: parsed.notes, userId: user.id });
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      const code = error.code || 'INTERNAL';
      const message = error.message || 'Terjadi kesalahan';
      return { ok: false, success: false, error: { code, message } };
    }
  });

  ipcMain.handle('finance:getCashDrawers', async (event: any, input: unknown) => {
    try {
      const parsed = CashDrawerQuerySchema.parse(input);
      const { listCashDrawers } = await import('./services/finance');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'finance:read');
      const result = listCashDrawers(appDb, { status: parsed.status, userId: parsed.userId, startDate: parsed.startDate, endDate: parsed.endDate, limit: parsed.limit });
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      const code = error.code || 'INTERNAL';
      const message = error.message || 'Terjadi kesalahan';
      return { ok: false, success: false, error: { code, message } };
    }
  });

  ipcMain.handle('finance:recordIncome', async (event: any, input: unknown) => {
    try {
      const parsed = IncomeCreateSchema.parse(input);
      const { recordIncome } = await import('./services/finance');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'finance:write');
      const result = recordIncome(appDb, { ...parsed, createdBy: user.id });
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      const code = error.code || 'INTERNAL';
      const message = error.message || 'Terjadi kesalahan';
      return { ok: false, success: false, error: { code, message } };
    }
  });

  ipcMain.handle('finance:recordExpense', async (event: any, input: unknown) => {
    try {
      const parsed = ExpenseCreateSchema.parse(input);
      const { recordExpense } = await import('./services/finance');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'finance:write');
      const result = recordExpense(appDb, { ...parsed, createdBy: user.id });
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      const code = error.code || 'INTERNAL';
      const message = error.message || 'Terjadi kesalahan';
      return { ok: false, success: false, error: { code, message } };
    }
  });

  ipcMain.handle('finance:getCashMovements', async (event: any, input: unknown) => {
    try {
      const parsed = CashMovementsQuerySchema.parse(input);
      const { listCashMovements } = await import('./services/finance');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'finance:read');
      const result = listCashMovements(appDb, { cashDrawerId: parsed.cashDrawerId, movementType: parsed.movementType, startDate: parsed.startDate, endDate: parsed.endDate, limit: parsed.limit });
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      const code = error.code || 'INTERNAL';
      const message = error.message || 'Terjadi kesalahan';
      return { ok: false, success: false, error: { code, message } };
    }
  });

  ipcMain.handle('finance:getIncomeExpense', async (event: any, input: unknown) => {
    try {
      const parsed = IncomeExpenseQuerySchema.parse(input);
      const { listIncomeRecords, listExpenseRecords } = await import('./services/finance');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'finance:read');
      const income = listIncomeRecords(appDb, { startDate: parsed.startDate, endDate: parsed.endDate, limit: 1000 });
      const expense = listExpenseRecords(appDb, { startDate: parsed.startDate, endDate: parsed.endDate, limit: 1000 });
      return { ok: true, success: true, data: { income, expense } };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      const code = error.code || 'INTERNAL';
      const message = error.message || 'Terjadi kesalahan';
      return { ok: false, success: false, error: { code, message } };
    }
  });

  ipcMain.handle('finance:getProfitAndLoss', async (event: any, input: unknown) => {
    try {
      const parsed = IncomeExpenseQuerySchema.parse(input);
      const { getProfitAndLoss } = await import('./services/finance');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'finance:read');
      const result = getProfitAndLoss(appDb, { startDate: parsed.startDate, endDate: parsed.endDate });
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      const code = error.code || 'INTERNAL';
      const message = error.message || 'Terjadi kesalahan';
      return { ok: false, success: false, error: { code, message } };
    }
  });

  ipcMain.handle('finance:getCashFlow', async (event: any, input: unknown) => {
    try {
      const parsed = IncomeExpenseQuerySchema.parse(input);
      const { getCashFlow } = await import('./services/finance');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'finance:read');
      const result = getCashFlow(appDb, { startDate: parsed.startDate, endDate: parsed.endDate });
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      const code = error.code || 'INTERNAL';
      const message = error.message || 'Terjadi kesalahan';
      return { ok: false, success: false, error: { code, message } };
    }
  });

  // ===== Customer =====

  // The customer transaction window channels accept `customerId` (what the renderer sends)
  // as well as the canonical `id`, so either caller shape validates.
  const parseCustomerWindowInput = (input: unknown) => {
    const raw = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
    return CustomerIdSchema.parse({ ...raw, id: raw.id ?? raw.customerId });
  };

  ipcMain.handle('customer:openWindow', async (_event: any, input: unknown) => {
    try {
      const parsed = parseCustomerWindowInput(input);
      const { getCustomer } = await import('./services/customer');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'customer:read');
      if (!getCustomer(appDb, parsed.id)) {
        return { ok: false, success: false, error: { code: 'NOT_FOUND', message: 'Pelanggan tidak ditemukan' } };
      }
      createCustomerTransactionWindow(parsed.id);
      return { ok: true, success: true, data: { customerId: parsed.id } };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Input tidak valid' } };
      }
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('customer:getWindowDashboard', async (_event: any, input: unknown) => {
    try {
      const parsed = parseCustomerWindowInput(input);
      const { getCustomerWindowDashboard } = await import('./services/customer');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'customer:read');
      return { ok: true, success: true, data: getCustomerWindowDashboard(appDb, parsed.id) };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Input tidak valid' } };
      }
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('customer:create', async (event: any, input: unknown) => {
    try {
      const parsed = CustomerCreateSchema.parse(input);
      const { createCustomer } = await import('./services/customer');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'customer:write');
      const result = createCustomer(appDb, { ...parsed, userId: user.id });
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      const code = error.code || 'INTERNAL';
      const message = error.message || 'Terjadi kesalahan';
      return { ok: false, success: false, error: { code, message } };
    }
  });

  ipcMain.handle('customer:getAll', async (event: any, input: unknown) => {
    try {
      const parsed = CustomerQuerySchema.parse(input);
      const { listCustomers } = await import('./services/customer');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'customer:read');
      const result = listCustomers(appDb, { status: parsed.status, search: parsed.search, limit: parsed.limit });
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      const code = error.code || 'INTERNAL';
      const message = error.message || 'Terjadi kesalahan';
      return { ok: false, success: false, error: { code, message } };
    }
  });

  ipcMain.handle('customer:getCustomer', async (event: any, input: unknown) => {
    try {
      const parsed = CustomerIdSchema.parse(input);
      const { getCustomer, getCustomerReceivables } = await import('./services/customer');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'customer:read');
      const result = getCustomer(appDb, parsed.id);
      if (!result) {
        return { ok: false, success: false, error: { code: 'NOT_FOUND', message: 'Pelanggan tidak ditemukan' } };
      }
      const receivables = getCustomerReceivables(appDb, parsed.id);
      return { ok: true, success: true, data: { ...result, receivables } };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      const code = error.code || 'INTERNAL';
      const message = error.message || 'Terjadi kesalahan';
      return { ok: false, success: false, error: { code, message } };
    }
  });

  ipcMain.handle('customer:update', async (event: any, input: unknown) => {
    try {
      const parsed = CustomerUpdateSchema.parse(input);
      const { updateCustomer } = await import('./services/customer');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'customer:write');
      const result = updateCustomer(appDb, parsed);
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      const code = error.code || 'INTERNAL';
      const message = error.message || 'Terjadi kesalahan';
      return { ok: false, success: false, error: { code, message } };
    }
  });

  ipcMain.handle('customer:deactivate', async (event: any, input: unknown) => {
    try {
      const parsed = CustomerIdSchema.parse(input);
      const { deactivateCustomer } = await import('./services/customer');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'customer:write');
      deactivateCustomer(appDb, parsed.id);
      return { ok: true, success: true };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      const code = error.code || 'INTERNAL';
      const message = error.message || 'Terjadi kesalahan';
      return { ok: false, success: false, error: { code, message } };
    }
  });

  ipcMain.handle('customer:getTransactions', async (event: any, input: unknown) => {
    try {
      const parsed = CustomerTransactionsQuerySchema.parse(input);
      const { listCustomerTransactions } = await import('./services/customer');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'customer:read');
      const result = listCustomerTransactions(appDb, { customerId: parsed.customerId, transactionType: parsed.transactionType, startDate: parsed.startDate, endDate: parsed.endDate, limit: parsed.limit });
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      const code = error.code || 'INTERNAL';
      const message = error.message || 'Terjadi kesalahan';
      return { ok: false, success: false, error: { code, message } };
    }
  });

  ipcMain.handle('customer:getReceivables', async (event: any, input: unknown) => {
    try {
      const parsed = CustomerIdSchema.parse(input);
      const { getCustomerReceivables } = await import('./services/customer');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'customer:read');
      const result = getCustomerReceivables(appDb, parsed.id);
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      const code = error.code || 'INTERNAL';
      const message = error.message || 'Terjadi kesalahan';
      return { ok: false, success: false, error: { code, message } };
    }
  });

  ipcMain.handle('customer:payCredit', async (_event: any, input: unknown) => {
    try {
      const parsed = CustomerPaymentSchema.parse(input);
      const { payCustomerCredit } = await import('./services/customer');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'customer:write');
      const result = payCustomerCredit(appDb, { ...parsed, userId: user.id });
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message || 'Terjadi kesalahan' } };
    }
  });

  // ===== Customer receivable payments (Pembayaran Piutang) =====

  const customerPaymentHandler = <S extends z.ZodTypeAny>(
    channel: string,
    permission: 'customer:read' | 'customer:write' | 'finance:write',
    schema: S,
    run: (
      svc: typeof import('./services/customer-payments'),
      appDb: ReturnType<typeof getDb>,
      parsed: z.infer<S>,
      user: { id: string },
    ) => unknown,
  ) => {
    ipcMain.handle(channel, async (_event: any, input: unknown) => {
      try {
        const parsed = schema.parse(input ?? {});
        const svc = await import('./services/customer-payments');
        const { requireUser, assertPermission } = await import('./services/auth');
        const appDb = getDb();
        const user = requireUser(appDb, (parsed as { token?: string }).token ?? '');
        assertPermission(user, permission);
        return { ok: true, success: true, data: run(svc, appDb, parsed, user) };
      } catch (error: any) {
        if (error instanceof z.ZodError) {
          return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Input tidak valid' } };
        }
        return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
      }
    });
  };

  customerPaymentHandler('customerPayment:receivables', 'customer:read',
    z.object({ token: z.string().optional(), customerId: z.string().min(1).max(80) }),
    (svc, appDb, parsed) => svc.getCustomerReceivableSummary(appDb, parsed.customerId));
  customerPaymentHandler('customerPayment:receive', 'customer:write',
    z.object({
      token: z.string().optional(),
      customerId: z.string().min(1).max(80),
      amount: z.number().int('Nominal harus bilangan bulat').positive('Nominal harus lebih dari 0').max(1_000_000_000_000),
      paymentMethod: z.enum(['cash', 'transfer', 'qris', 'debit', 'ewallet', 'other']),
      paymentDate: z.string().min(1).max(40),
      reference: z.string().max(100).optional(),
      notes: z.string().max(500).optional(),
      allocations: z.array(z.object({ invoiceId: z.string().min(1).max(80), amount: z.number().int().positive() })).max(500).optional(),
      idempotencyKey: z.string().min(8).max(100).optional(),
    }),
    (svc, appDb, parsed, user) => svc.receiveCustomerPayment(appDb, { ...parsed, userId: user.id }));
  customerPaymentHandler('customerPayment:void', 'finance:write',
    z.object({ token: z.string().optional(), paymentId: z.string().min(1).max(80), reason: z.string().trim().min(3, 'Alasan pembatalan minimal 3 karakter').max(300) }),
    (svc, appDb, parsed, user) => svc.voidCustomerPayment(appDb, { paymentId: parsed.paymentId, reason: parsed.reason, userId: user.id }));
  customerPaymentHandler('customerPayment:list', 'customer:read',
    z.object({
      token: z.string().optional(),
      customerId: z.string().max(80).optional(),
      startDate: z.string().max(40).optional(),
      endDate: z.string().max(40).optional(),
      status: z.enum(['ACTIVE', 'VOID']).optional(),
      search: z.string().max(120).optional(),
    }),
    (svc, appDb, parsed) => svc.listCustomerPayments(appDb, parsed));
  customerPaymentHandler('customerPayment:receiptHtml', 'customer:read',
    z.object({ token: z.string().optional(), paymentId: z.string().min(1).max(80) }),
    (svc, appDb, parsed) => buildCustomerPaymentHtml(appDb, svc.getCustomerPayment(appDb, parsed.paymentId)));

  ipcMain.handle('customerPayment:print', async (_event: any, input: unknown) => {
    try {
      const parsed = z.object({ token: z.string().optional(), paymentId: z.string().min(1).max(80) }).parse(input ?? {});
      const { getCustomerPayment } = await import('./services/customer-payments');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token ?? '');
      assertPermission(user, 'customer:read');
      await printCustomerPayment(appDb, getCustomerPayment(appDb, parsed.paymentId));
      return { ok: true, success: true };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Input tidak valid' } };
      }
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('customer:getStats', async (_event: any, input: unknown) => {
    try {
      const parsed = CustomerIdSchema.parse(input);
      const { getCustomerStats } = await import('./services/customer');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'customer:read');
      return { ok: true, success: true, data: getCustomerStats(appDb, parsed.id) };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message || 'Terjadi kesalahan' } };
    }
  });

  // ===== Reports =====

  ipcMain.handle('report:sales', async (event: any, input: unknown) => {
    try {
      const parsed = ReportQuerySchema.parse(input);
      const { getSalesReport } = await import('./services/reports');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'reports:read');
      const result = getSalesReport(appDb, parsed.startDate ? new Date(parsed.startDate).toISOString() : undefined, parsed.endDate ? new Date(parsed.endDate + 86399999).toISOString() : undefined, 'day');
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      const code = error.code || 'INTERNAL';
      const message = error.message || 'Terjadi kesalahan';
      return { ok: false, success: false, error: { code, message } };
    }
  });

  ipcMain.handle('report:printing', async (_event: any, input: unknown) => {
    try {
      const parsed = ReportQuerySchema.parse(input);
      const { getPrintingReport } = await import('./services/printing-orders');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'reports:read');
      const result = getPrintingReport(
        appDb,
        parsed.startDate === undefined ? undefined : new Date(parsed.startDate).toISOString(),
        parsed.endDate === undefined ? undefined : new Date(parsed.endDate).toISOString(),
      );
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Masukan laporan tidak valid' } };
      }
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message || 'Gagal memuat laporan cetakan' } };
    }
  });

  ipcMain.handle('report:bestSelling', async (event: any, input: unknown) => {
    try {
      const parsed = BestSellingQuerySchema.parse(input);
      const { getBestSellingProducts } = await import('./services/reports');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'reports:read');
      const result = getBestSellingProducts(appDb, parsed.startDate ? new Date(parsed.startDate).toISOString() : undefined, parsed.endDate ? new Date(parsed.endDate + 86399999).toISOString() : undefined, parsed.limit);
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      const code = error.code || 'INTERNAL';
      const message = error.message || 'Terjadi kesalahan';
      return { ok: false, success: false, error: { code, message } };
    }
  });

  ipcMain.handle('report:slowMoving', async (event: any, input: unknown) => {
    try {
      const parsed = ReportQuerySchema.parse(input);
      const { getSlowMovingProducts } = await import('./services/reports');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'reports:read');
      const result = getSlowMovingProducts(appDb, 90);
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      const code = error.code || 'INTERNAL';
      const message = error.message || 'Terjadi kesalahan';
      return { ok: false, success: false, error: { code, message } };
    }
  });

  ipcMain.handle('report:grossProfit', async (event: any, input: unknown) => {
    try {
      const parsed = ReportQuerySchema.parse(input);
      const { getGrossProfit } = await import('./services/reports');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'reports:read');
      const result = getGrossProfit(appDb, parsed.startDate ? new Date(parsed.startDate).toISOString() : undefined, parsed.endDate ? new Date(parsed.endDate + 86399999).toISOString() : undefined);
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      const code = error.code || 'INTERNAL';
      const message = error.message || 'Terjadi kesalahan';
      return { ok: false, success: false, error: { code, message } };
    }
  });

  ipcMain.handle('report:inventoryValuation', async (event: any, input: unknown) => {
    try {
      const parsed = ReportQuerySchema.parse(input);
      const { getInventoryValuation } = await import('./services/reports');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'reports:read');
      const result = getInventoryValuation(appDb);
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      const code = error.code || 'INTERNAL';
      const message = error.message || 'Terjadi kesalahan';
      return { ok: false, success: false, error: { code, message } };
    }
  });

  ipcMain.handle('report:purchase', async (event: any, input: unknown) => {
    try {
      const parsed = ReportQuerySchema.parse(input);
      const { getPurchaseReport } = await import('./services/reports');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'reports:read');
      const result = getPurchaseReport(appDb, parsed.startDate ? new Date(parsed.startDate).toISOString() : undefined, parsed.endDate ? new Date(parsed.endDate + 86399999).toISOString() : undefined);
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      const code = error.code || 'INTERNAL';
      const message = error.message || 'Terjadi kesalahan';
      return { ok: false, success: false, error: { code, message } };
    }
  });

  ipcMain.handle('report:expense', async (event: any, input: unknown) => {
    try {
      const parsed = ReportQuerySchema.parse(input);
      const { getExpenseReport } = await import('./services/reports');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'reports:read');
      const result = getExpenseReport(appDb, parsed.startDate ? new Date(parsed.startDate).toISOString() : undefined, parsed.endDate ? new Date(parsed.endDate + 86399999).toISOString() : undefined);
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      const code = error.code || 'INTERNAL';
      const message = error.message || 'Terjadi kesalahan';
      return { ok: false, success: false, error: { code, message } };
    }
  });

  ipcMain.handle('report:cashierPerformance', async (event: any, input: unknown) => {
    try {
      const parsed = CashierPerformanceQuerySchema.parse(input);
      const { getCashierPerformance } = await import('./services/reports');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'reports:read');
      const result = getCashierPerformance(appDb, parsed.startDate ? new Date(parsed.startDate).toISOString() : undefined, parsed.endDate ? new Date(parsed.endDate + 86399999).toISOString() : undefined);
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      const code = error.code || 'INTERNAL';
      const message = error.message || 'Terjadi kesalahan';
      return { ok: false, success: false, error: { code, message } };
    }
  });

  ipcMain.handle('report:transaction', async (event: any, input: unknown) => {
    try {
      const parsed = ReportQuerySchema.parse(input);
      const { getTransactionReport } = await import('./services/reports');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'reports:read');
      const result = getTransactionReport(appDb, parsed.startDate ? new Date(parsed.startDate).toISOString() : undefined, parsed.endDate ? new Date(parsed.endDate + 86399999).toISOString() : undefined, parsed.limit);
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      const code = error.code || 'INTERNAL';
      const message = error.message || 'Terjadi kesalahan';
      return { ok: false, success: false, error: { code, message } };
    }
  });

  ipcMain.handle('report:transactionDetail', async (_event: any, input: unknown) => {
    try {
      const parsed = CustomerIdSchema.parse(input);
      const { getReportTransactionDetail } = await import('./services/reports');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'reports:read');
      const detail = getReportTransactionDetail(appDb, parsed.id);
      if (!detail) {
        return { ok: false, success: false, error: { code: 'NOT_FOUND', message: 'Transaksi tidak ditemukan' } };
      }
      return { ok: true, success: true, data: detail };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      const code = error.code || 'INTERNAL';
      const message = error.message || 'Terjadi kesalahan';
      return { ok: false, success: false, error: { code, message } };
    }
  });

  // ===== Settings & Administration =====

  ipcMain.handle('settings:list', async (event: any, input: unknown) => {
    try {
      const parsed = SettingsListSchema.parse(input);
      const { listSettings } = await import('./services/admin');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'settings:read');
      const result = listSettings(appDb).filter((setting) => !SENSITIVE_SETTING_KEYS.has(setting.key.toLowerCase()));
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      const code = error.code || 'INTERNAL';
      const message = error.message || 'Terjadi kesalahan';
      return { ok: false, success: false, error: { code, message } };
    }
  });

  ipcMain.handle('settings:upsert', async (event: any, input: unknown) => {
    try {
      const parsed = SettingsUpsertSchema.parse(input);
      const { upsertSetting } = await import('./services/admin');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'settings:write');
      if (SENSITIVE_SETTING_KEYS.has(parsed.key.toLowerCase())) {
        return { ok: false, success: false, error: { code: 'FORBIDDEN', message: 'Kunci pengaturan ini tidak dapat diubah dari UI' } };
      }
      const result = upsertSetting(appDb, { key: parsed.key, value: parsed.value });
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      const code = error.code || 'INTERNAL';
      const message = error.message || 'Terjadi kesalahan';
      return { ok: false, success: false, error: { code, message } };
    }
  });

  ipcMain.handle('users:getAll', async (event: any, input: unknown) => {
    try {
      const parsed = UserQuerySchema.parse(input);
      const { listUsers } = await import('./services/admin');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'settings:write');
      const result = listUsers(appDb, { roleId: parsed.roleId, search: parsed.search, limit: parsed.limit });
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      const code = error.code || 'INTERNAL';
      const message = error.message || 'Terjadi kesalahan';
      return { ok: false, success: false, error: { code, message } };
    }
  });

  ipcMain.handle('users:create', async (event: any, input: unknown) => {
    try {
      const parsed = UserCreateSchema.parse(input);
      const { createUser } = await import('./services/admin');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'settings:write');
      const result = createUser(appDb, parsed, user.role);
      logAudit(appDb, {
        userId: user.id,
        userName: user.name,
        action: 'users.create',
        entity: 'users',
        entityId: result.id,
        detail: `Pengguna ${result.name} (${result.email}) dengan peran ${result.roleName ?? '-'}`,
      });
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      const code = error.code || 'INTERNAL';
      const message = error.message || 'Terjadi kesalahan';
      return { ok: false, success: false, error: { code, message } };
    }
  });

  ipcMain.handle('users:update', async (event: any, input: unknown) => {
    try {
      const parsed = UserUpdateSchema.parse(input);
      const { updateUser } = await import('./services/admin');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'settings:write');
      const result = updateUser(appDb, parsed, user.role, user.id);
      logAudit(appDb, {
        userId: user.id,
        userName: user.name,
        action: 'users.update',
        entity: 'users',
        entityId: result.id,
        detail: `Pengguna ${result.name} diperbarui (aktif: ${result.isActive ? 'ya' : 'tidak'})`,
      });
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      const code = error.code || 'INTERNAL';
      const message = error.message || 'Terjadi kesalahan';
      return { ok: false, success: false, error: { code, message } };
    }
  });

  ipcMain.handle('users:deactivate', async (event: any, input: unknown) => {
    try {
      const parsed = UserIdSchema.parse(input);
      const { deactivateUser, getUser } = await import('./services/admin');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'settings:write');
      const target = getUser(appDb, parsed.id);
      deactivateUser(appDb, parsed.id, user.id);
      logAudit(appDb, {
        userId: user.id,
        userName: user.name,
        action: 'users.deactivate',
        entity: 'users',
        entityId: parsed.id,
        detail: `Pengguna ${target?.name ?? parsed.id} dinonaktifkan`,
      });
      return { ok: true, success: true };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      const code = error.code || 'INTERNAL';
      const message = error.message || 'Terjadi kesalahan';
      return { ok: false, success: false, error: { code, message } };
    }
  });

  ipcMain.handle('roles:getAll', async (event: any, input: unknown) => {
    try {
      const parsed = RoleQuerySchema.parse(input);
      const { listRoles } = await import('./services/admin');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'settings:write');
      const result = listRoles(appDb);
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      const code = error.code || 'INTERNAL';
      const message = error.message || 'Terjadi kesalahan';
      return { ok: false, success: false, error: { code, message } };
    }
  });

  ipcMain.handle('roles:create', async (event: any, input: unknown) => {
    try {
      const parsed = RoleCreateSchema.parse(input);
      const { createRole } = await import('./services/admin');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'settings:write');
      const result = createRole(appDb, parsed);
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      const code = error.code || 'INTERNAL';
      const message = error.message || 'Terjadi kesalahan';
      return { ok: false, success: false, error: { code, message } };
    }
  });

  ipcMain.handle('roles:update', async (event: any, input: unknown) => {
    try {
      const parsed = RoleUpdateSchema.parse(input);
      const { updateRole } = await import('./services/admin');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'settings:write');
      const result = updateRole(appDb, parsed);
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      const code = error.code || 'INTERNAL';
      const message = error.message || 'Terjadi kesalahan';
      return { ok: false, success: false, error: { code, message } };
    }
  });

  ipcMain.handle('roles:deactivate', async (event: any, input: unknown) => {
    try {
      const parsed = RoleIdSchema.parse(input);
      const { deactivateRole } = await import('./services/admin');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'settings:write');
      deactivateRole(appDb, parsed.id);
      return { ok: true, success: true };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      const code = error.code || 'INTERNAL';
      const message = error.message || 'Terjadi kesalahan';
      return { ok: false, success: false, error: { code, message } };
    }
  });

  ipcMain.handle('roles:getPermissions', async (_event: any, input: unknown) => {
    try {
      const parsed = RoleIdSchema.parse(input);
      const { listRolePermissions } = await import('./services/admin');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'settings:read');
      return { ok: true, success: true, data: listRolePermissions(appDb, parsed.id) };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message || 'Terjadi kesalahan' } };
    }
  });

  ipcMain.handle('roles:setPermissions', async (_event: any, input: unknown) => {
    try {
      const parsed = RolePermissionsSchema.parse(input);
      const { setRolePermissions } = await import('./services/admin');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'settings:write');
      const result = setRolePermissions(appDb, { roleId: parsed.roleId, permissions: parsed.permissions }, user.role);
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message || 'Terjadi kesalahan' } };
    }
  });

  ipcMain.handle('permissions:getAll', async (event: any, input: unknown) => {
    try {
      const parsed = PermissionsGetAllSchema.parse(input);
      const { listPermissions } = await import('./services/admin');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'settings:write');
      const result = listPermissions(appDb);
      return { ok: true, success: true, data: result };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      const code = error.code || 'INTERNAL';
      const message = error.message || 'Terjadi kesalahan';
      return { ok: false, success: false, error: { code, message } };
    }
  });

  ipcMain.handle('sync:getStatus', async (_event: any, input: { token: string }) => {
    try {
      const { requireUser } = await import('./services/auth');
      const db = getDb();
      requireUser(db, input?.token);
      const coord = getSyncCoordinator() ?? initSyncCoordinator(db);
      return { ok: true, success: true, data: coord.getStatus() };
    } catch (_error: any) {
      return { ok: false, success: false, error: { code: 'INTERNAL', message: 'Gagal membaca status sinkronisasi' } };
    }
  });

  ipcMain.handle('sync:trigger', async (_event: any, input: { token: string }) => {
    try {
      const { requireUser } = await import('./services/auth');
      const db = getDb();
      requireUser(db, input?.token);
      const coord = getSyncCoordinator() ?? initSyncCoordinator(db);
      const data = await coord.trigger('manual');
      return { ok: true, success: true, data };
    } catch (_error: any) {
      return { ok: false, success: false, error: { code: 'INTERNAL', message: 'Gagal memicu sinkronisasi' } };
    }
  });

  // Sync connection: the sync server may be a different host than the license server.
  // The organization always comes from the activated license, so data stays bound to the licensed tenant.
  ipcMain.handle('sync:getConnection', async (_event: any, input: { token: string }) => {
    try {
      const { requireUser } = await import('./services/auth');
      const db = getDb();
      requireUser(db, input?.token);
      const coord = getSyncCoordinator() ?? initSyncCoordinator(db);
      const license = getLicenseStatus(db);
      return {
        ok: true,
        success: true,
        data: {
          ...coord.getConnection(),
          licenseServerUrl: license.state === 'licensed' ? license.serverUrl || null : null,
          licenseOrganizationId: license.state === 'licensed' ? license.organizationId : null,
          licenseOrganizationName: license.state === 'licensed' ? license.organizationName : null,
        },
      };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: 'Gagal membaca koneksi sinkronisasi' } };
    }
  });

  ipcMain.handle('sync:enroll', async (_event: any, input: unknown) => {
    try {
      const { requireUser, assertPermission } = await import('./services/auth');
      const db = getDb();
      const user = requireUser(db, (input as any)?.token);
      assertPermission(user, 'settings:write');
      const parsed = z.object({
        apiBaseUrl: z.string().trim().min(1, 'URL server sync wajib diisi').max(300),
        enrollmentSecret: z.string().trim().min(16, 'Kode pendaftaran minimal 16 karakter').max(256),
        deviceName: z.string().trim().max(120).optional(),
      }).parse(input);
      const license = getLicenseStatus(db);
      if (license.state !== 'licensed' || !z.string().uuid().safeParse(license.organizationId).success) {
        return { ok: false, success: false, error: { code: 'LICENSE_REQUIRED', message: 'Aktifkan lisensi terlebih dahulu sebelum menyambungkan sinkronisasi' } };
      }
      const coord = getSyncCoordinator() ?? initSyncCoordinator(db);
      const data = await coord.enroll({ ...parsed, organizationId: license.organizationId });
      return { ok: true, success: true, data };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Input tidak valid' } };
      }
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message || 'Gagal menyambungkan sinkronisasi' } };
    }
  });

  // ===== Catalog (categories & units) =====

  ipcMain.handle('category:create', async (_event: any, input: { token: string; name: string; description?: string | null }) => {
    try {
      const { requireUser, assertPermission } = await import('./services/auth');
      const { createCategory } = await import('./services/catalog');
      const appDb = getDb();
      const user = requireUser(appDb, input.token);
      assertPermission(user, 'settings:write');
      const data = createCategory(appDb, input);
      return { ok: true, success: true, data };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('category:update', async (_event: any, input: { token: string; id: string; name?: string; description?: string | null }) => {
    try {
      const { requireUser, assertPermission } = await import('./services/auth');
      const { renameCategory } = await import('./services/catalog');
      const appDb = getDb();
      const user = requireUser(appDb, input.token);
      assertPermission(user, 'settings:write');
      renameCategory(appDb, input);
      return { ok: true, success: true };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('category:delete', async (_event: any, input: { token: string; id: string }) => {
    try {
      const { requireUser, assertPermission } = await import('./services/auth');
      const { deleteCategory } = await import('./services/catalog');
      const appDb = getDb();
      const user = requireUser(appDb, input.token);
      assertPermission(user, 'settings:write');
      deleteCategory(appDb, input.id);
      return { ok: true, success: true };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('unit:create', async (_event: any, input: { token: string; name: string; symbol?: string | null }) => {
    try {
      const { requireUser, assertPermission } = await import('./services/auth');
      const { createUnit } = await import('./services/catalog');
      const appDb = getDb();
      const user = requireUser(appDb, input.token);
      assertPermission(user, 'settings:write');
      const data = createUnit(appDb, input);
      return { ok: true, success: true, data };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('unit:update', async (_event: any, input: { token: string; id: string; name?: string; symbol?: string | null }) => {
    try {
      const { requireUser, assertPermission } = await import('./services/auth');
      const { renameUnit } = await import('./services/catalog');
      const appDb = getDb();
      const user = requireUser(appDb, input.token);
      assertPermission(user, 'settings:write');
      renameUnit(appDb, input);
      return { ok: true, success: true };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('unit:delete', async (_event: any, input: { token: string; id: string }) => {
    try {
      const { requireUser, assertPermission } = await import('./services/auth');
      const { deleteUnit } = await import('./services/catalog');
      const appDb = getDb();
      const user = requireUser(appDb, input.token);
      assertPermission(user, 'settings:write');
      deleteUnit(appDb, input.id);
      return { ok: true, success: true };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('update:check', async () => {
    try {
      const status = await checkForUpdates();
      return { ok: true, success: true, data: status };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('update:download', async () => {
    try {
      const status = await downloadUpdate();
      return { ok: true, success: true, data: status };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('update:install', async () => {
    try {
      await installUpdate();
      return { ok: true, success: true };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('update:getStatus', async () => {
    return { ok: true, success: true, data: getUpdateStatus() };
  });

  // ===== Superadmin & Branding =====

  ipcMain.handle('branding:get', async () => {
    try {
      const appDb = getDb();
      const branding = getBranding(appDb);
      const logoDataUrl = brandLogoDataUrl(appDb);
      return { ok: true, success: true, data: { ...branding, logoDataUrl } };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('branding:set', async (_event: any, input: { token: string; patch: Record<string, string | null> }) => {
    try {
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, input.token);
      assertPermission(user, 'settings:write');
      if (user.role !== 'superadmin') {
        return { ok: false, success: false, error: { code: 'FORBIDDEN', message: 'Hanya superadmin yang boleh mengubah branding' } };
      }
      const patch: any = {};
      for (const [k, v] of Object.entries(input.patch || {})) {
        if (v === null) continue;
        patch[k] = v;
      }
      const branding = setBranding(appDb, patch);
      const logoDataUrl = brandLogoDataUrl(appDb);
      return { ok: true, success: true, data: { ...branding, logoDataUrl } };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('branding:pickLogo', async (_event: any, input: { token: string }) => {
    try {
      const { requireUser, assertPermission } = await import('./services/auth');
      const { dialog } = await import('electron');
      const appDb = getDb();
      const user = requireUser(appDb, input.token);
      assertPermission(user, 'settings:write');
      if (user.role !== 'superadmin') {
        return { ok: false, success: false, error: { code: 'FORBIDDEN', message: 'Hanya superadmin yang boleh mengganti logo' } };
      }
      const result = await dialog.showOpenDialog({
        title: 'Pilih Logo Aplikasi',
        filters: [{ name: 'Gambar', extensions: ['png', 'jpg', 'jpeg', 'webp', 'svg', 'gif'] }],
        properties: ['openFile'],
      });
      if (result.canceled || !result.filePaths[0]) {
        return { ok: true, success: true, data: { canceled: true } };
      }
      const { logoPath } = copyLogo(appDb, result.filePaths[0], app.getPath('userData'));
      const logoDataUrl = brandLogoDataUrl(appDb);
      return { ok: true, success: true, data: { canceled: false, logoPath, logoDataUrl } };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('branding:resetLogo', async (_event: any, input: { token: string }) => {
    try {
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, input.token);
      assertPermission(user, 'settings:write');
      appDb.sqlite.prepare(`DELETE FROM settings WHERE key = 'brand_logo_path'`).run();
      return { ok: true, success: true };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('branding:pickIcon', async (_event: any, input: { token: string }) => {
    try {
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, input.token);
      assertPermission(user, 'settings:write');
      if (user.role !== 'superadmin') {
        return { ok: false, success: false, error: { code: 'FORBIDDEN', message: 'Hanya superadmin yang boleh mengganti ikon' } };
      }
      const result = await dialog.showOpenDialog({
        title: 'Pilih Ikon Aplikasi',
        filters: [{ name: 'Gambar', extensions: ['png', 'jpg', 'jpeg', 'ico', 'webp'] }],
        properties: ['openFile'],
      });
      if (result.canceled || !result.filePaths[0]) {
        return { ok: true, success: true, data: { canceled: true } };
      }
      const { iconPath } = copyIcon(appDb, result.filePaths[0], app.getPath('userData'));
      const image = nativeImage.createFromPath(iconPath);
      BrowserWindow.getAllWindows().forEach((w) => w.setIcon(image));
      return { ok: true, success: true, data: { canceled: false, iconPath } };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('branding:resetIcon', async (_event: any, input: { token: string }) => {
    try {
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, input.token);
      assertPermission(user, 'settings:write');
      if (user.role !== 'superadmin') {
        return { ok: false, success: false, error: { code: 'FORBIDDEN', message: 'Hanya superadmin yang boleh mereset ikon' } };
      }
      resetIcon(appDb);
      const defaultIcon = path.join(__dirname, '..', '..', 'assets', 'brand', 'parker-grafika-icon.png');
      const image = nativeImage.createFromPath(defaultIcon);
      BrowserWindow.getAllWindows().forEach((w) => w.setIcon(image));
      return { ok: true, success: true };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('danger:wipeSessions', async (_event: any, input: { token: string }) => {
    try {
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, input.token);
      assertPermission(user, 'settings:write');
      if (user.role !== 'superadmin') {
        return { ok: false, success: false, error: { code: 'FORBIDDEN', message: 'Hanya superadmin' } };
      }
      const count = wipeSessions(appDb);
      logAudit(appDb, { userId: user.id, userName: user.name, action: 'danger.wipeSessions', entity: 'sessions', detail: `${count} sesi dihapus` });
      return { ok: true, success: true, data: { deleted: count } };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('danger:wipeAdminUsers', async (_event: any, input: { token: string }) => {
    try {
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, input.token);
      assertPermission(user, 'settings:write');
      if (user.role !== 'superadmin') {
        return { ok: false, success: false, error: { code: 'FORBIDDEN', message: 'Hanya superadmin' } };
      }
      const count = wipeNonSuperadminUsers(appDb);
      logAudit(appDb, { userId: user.id, userName: user.name, action: 'danger.wipeAdminUsers', entity: 'users', detail: `${count} akun dihapus` });
      return { ok: true, success: true, data: { deleted: count } };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('danger:factoryReset', async (_event: any, input: { token: string; confirm: string }) => {
    try {
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, input.token);
      assertPermission(user, 'settings:write');
      if (user.role !== 'superadmin') {
        return { ok: false, success: false, error: { code: 'FORBIDDEN', message: 'Hanya superadmin' } };
      }
      if ((input.confirm ?? '') !== 'HAPUS-SEMUA-DATA') {
        return { ok: false, success: false, error: { code: 'CONFIRMATION_REQUIRED', message: 'Ketik HAPUS-SEMUA-DATA untuk konfirmasi' } };
      }
      factoryReset(appDb);
      logAudit(appDb, { userId: user.id, userName: user.name, action: 'danger.factoryReset', entity: 'appdata', detail: 'Factory reset executed by superadmin' });
      return { ok: true, success: true };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  // ===== Superadmin full CRUD (Data Manager) =====
  const SuperadminCrudSchema = z.discriminatedUnion('action', [
    z.object({ action: z.literal('tables'), token: z.string() }),
    z.object({
      action: z.literal('list'), token: z.string(), table: z.string().min(1),
      search: z.string().max(200).optional(), limit: z.number().int().optional(), offset: z.number().int().optional(),
      orderBy: z.string().optional(), orderDir: z.enum(['asc', 'desc']).optional(),
    }),
    z.object({ action: z.literal('create'), token: z.string(), table: z.string().min(1), values: z.record(z.string(), z.unknown()) }),
    z.object({ action: z.literal('update'), token: z.string(), table: z.string().min(1), rowid: z.number().int(), values: z.record(z.string(), z.unknown()) }),
    z.object({ action: z.literal('delete'), token: z.string(), table: z.string().min(1), rowids: z.array(z.number().int()).min(1).max(500) }),
  ]);

  ipcMain.handle('superadmin:crud', async (_event: any, input: unknown) => {
    try {
      const parsed = SuperadminCrudSchema.parse(input);
      const { requireUser } = await import('./services/auth');
      const crud = await import('./services/superadmin-crud');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      if (user.role !== 'superadmin') {
        return { ok: false, success: false, error: { code: 'FORBIDDEN', message: 'Hanya superadmin yang boleh mengakses Data Manager' } };
      }
      const audit = (action: string, table: string, detail: string) =>
        logAudit(appDb, { userId: user.id, userName: user.name, action: `superadmin.crud.${action}`, entity: table, detail });
      switch (parsed.action) {
        case 'tables':
          return { ok: true, success: true, data: crud.listCrudTables(appDb) };
        case 'list':
          return { ok: true, success: true, data: crud.listRows(appDb, parsed) };
        case 'create': {
          const row = crud.createRow(appDb, parsed);
          audit('create', parsed.table, `rowid=${row.__rowid}`);
          return { ok: true, success: true, data: row };
        }
        case 'update': {
          const row = crud.updateRow(appDb, parsed, user.id);
          audit('update', parsed.table, `rowid=${parsed.rowid} kolom=${Object.keys(parsed.values).join(',')}`);
          return { ok: true, success: true, data: row };
        }
        case 'delete': {
          const deleted = crud.deleteRows(appDb, parsed, user.id);
          audit('delete', parsed.table, `${deleted} baris (rowid=${parsed.rowids.join(',')})`);
          return { ok: true, success: true, data: { deleted } };
        }
      }
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message || 'Terjadi kesalahan' } };
    }
  });

  // ===== Printer (thermal ESC/POS) =====

  ipcMain.handle('printer:getConfig', async (_event: any, input: { token: string }) => {
    try {
      const { requireUser } = await import('./services/auth');
      const appDb = getDb();
      requireUser(appDb, input.token);
      const data = getPrinterConfig(appDb);
      return { ok: true, success: true, data };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('printer:setConfig', async (_event: any, input: { token: string; printerName?: string; paperWidth?: '58mm' | '80mm'; silent?: boolean }) => {
    try {
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, input.token);
      assertPermission(user, 'settings:write');
      const { token: _t, ...patch } = input;
      const data = setPrinterConfig(appDb, patch);
      return { ok: true, success: true, data };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('printer:list', async (_event: any, input: { token: string }) => {
    try {
      const { requireUser } = await import('./services/auth');
      const appDb = getDb();
      requireUser(appDb, input.token);
      const printers = await listPrinters();
      return { ok: true, success: true, data: printers };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('printer:preview', async (_event: any, input: { token: string; document: string; payload: unknown }) => {
    try {
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, input.token);
      assertPermission(user, 'transaction:write');

      const document = z.enum(['receipt', 'invoice', 'deliveryOrder']).parse(input.document);
      const paymentSchema = z.object({
        method: z.string().max(80),
        amount: z.number().finite(),
      });
      const receiptSchema = z.object({
        storeName: z.string().max(120).default(''),
        tagline: z.string().max(120).optional(),
        footer: z.string().max(300).optional(),
        transactionNumber: z.string().min(1).max(120),
        date: z.string().min(1).max(120),
        cashier: z.string().max(120).optional(),
        customerName: z.string().max(200).nullable().optional(),
        items: z.array(z.object({
          name: z.string().max(200),
          qty: z.number().finite().nonnegative(),
          unitPrice: z.number().finite(),
          subtotal: z.number().finite(),
        })).max(500),
        subtotal: z.number().finite(),
        discount: z.number().finite(),
        total: z.number().finite(),
        payments: z.array(paymentSchema).max(20),
        change: z.number().finite(),
        dueDate: z.string().max(120).nullable().optional(),
        posAmount: z.number().finite().optional(),
        invoiceAmount: z.number().finite().optional(),
        resellerCommission: z.number().finite().optional(),
        netAmount: z.number().finite().optional(),
      });
      const deliveryOrderSchema = z.object({
        storeName: z.string().max(120).default(''),
        tagline: z.string().max(120).optional(),
        footer: z.string().max(300).optional(),
        transactionNumber: z.string().min(1).max(120),
        date: z.string().min(1).max(120),
        cashier: z.string().max(120).optional(),
        customerName: z.string().max(200).nullable().optional(),
        customerPhone: z.string().max(80).nullable().optional(),
        customerAddress: z.string().max(500).nullable().optional(),
        customerCity: z.string().max(120).nullable().optional(),
        items: z.array(z.object({
          productName: z.string().max(200),
          quantity: z.number().finite().nonnegative(),
          unitPrice: z.number().finite(),
          subtotal: z.number().finite(),
        })).max(500),
        subtotal: z.number().finite(),
        paymentMethod: z.string().max(80).optional(),
        payments: z.array(paymentSchema).max(20).optional(),
        notes: z.string().max(5000).nullable().optional(),
      });
      let html: string;
      if (document === 'deliveryOrder') {
        html = buildPrintPreviewHtml(appDb, {
          document,
          payload: deliveryOrderSchema.parse(input.payload),
        });
      } else if (document === 'invoice') {
        html = buildPrintPreviewHtml(appDb, {
          document,
          payload: receiptSchema.parse(input.payload),
        });
      } else {
        html = buildPrintPreviewHtml(appDb, {
          document,
          payload: receiptSchema.parse(input.payload),
        });
      }
      return { ok: true, success: true, data: { html } };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Data pratinjau cetak tidak valid' } };
      }
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('printer:printReceipt', async (_event: any, input: { token: string; payload: ReceiptPayload }) => {
    try {
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, input.token);
      assertPermission(user, 'transaction:write');
      await printReceipt(appDb, input.payload);
      return { ok: true, success: true };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('printer:printInvoice', async (_event: any, input: { token: string; payload: ReceiptPayload & { dueDate?: string | null } }) => {
    try {
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, input.token);
      assertPermission(user, 'transaction:write');
      await printInvoice(appDb, input.payload);
      return { ok: true, success: true };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  // ===== Import / Export (CSV) =====

  ipcMain.handle('import:productsCsv', async (_event: any, input: { token: string }) => {
    try {
      const { dialog } = await import('electron');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, input.token);
      assertPermission(user, 'product:write');
      const result = await dialog.showOpenDialog({
        title: 'Import Produk dari CSV',
        filters: [{ name: 'CSV', extensions: ['csv'] }],
        properties: ['openFile'],
      });
      if (result.canceled || !result.filePaths[0]) return { ok: true, success: true, data: { canceled: true } };
      const text = fs.readFileSync(result.filePaths[0], 'utf8');
      const report = importProductsCsv(appDb, text, user.id);
      return { ok: true, success: true, data: { canceled: false, ...report } };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('import:customersCsv', async (_event: any, input: { token: string }) => {
    try {
      const { dialog } = await import('electron');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, input.token);
      assertPermission(user, 'customer:write');
      const result = await dialog.showOpenDialog({
        title: 'Import Pelanggan dari CSV',
        filters: [{ name: 'CSV', extensions: ['csv'] }],
        properties: ['openFile'],
      });
      if (result.canceled || !result.filePaths[0]) return { ok: true, success: true, data: { canceled: true } };
      const text = fs.readFileSync(result.filePaths[0], 'utf8');
      const report = importCustomersCsv(appDb, text, user.id);
      return { ok: true, success: true, data: { canceled: false, ...report } };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('file:saveCsv', async (_event: any, input: { token: string; filename?: string; content: string }) => {
    try {
      const { dialog } = await import('electron');
      const { requireUser } = await import('./services/auth');
      const appDb = getDb();
      requireUser(appDb, input.token);
      if (typeof input.content !== 'string' || input.content.length > 50 * 1024 * 1024) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: 'Konten CSV tidak valid' } };
      }
      const result = await dialog.showSaveDialog({
        title: 'Simpan Laporan CSV',
        defaultPath: input.filename ?? 'laporan.csv',
        filters: [{ name: 'CSV', extensions: ['csv'] }],
      });
      if (result.canceled || !result.filePath) return { ok: true, success: true, data: { saved: false } };
      fs.writeFileSync(result.filePath, input.content, 'utf8');
      return { ok: true, success: true, data: { saved: true, path: result.filePath } };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  // ===== PDF Export =====

  ipcMain.handle('file:savePdf', async (_event: any, input: { token: string; filename?: string; title: string; subtitle?: string; headers: string[]; rows: (string | number)[][]; totals?: { label: string; value: string | number }[] }) => {
    try {
      const { dialog } = await import('electron');
      const { requireUser } = await import('./services/auth');
      const { exportReportToPdf } = await import('./services/printer');
      const appDb = getDb();
      requireUser(appDb, input.token);
      
      const result = await dialog.showSaveDialog({
        title: 'Simpan Laporan PDF',
        defaultPath: input.filename ?? 'laporan.pdf',
        filters: [{ name: 'PDF', extensions: ['pdf'] }],
      });
      if (result.canceled || !result.filePath) return { ok: true, success: true, data: { saved: false } };
      
      const user = requireUser(appDb, input.token);
      const generatedBy = user?.name ?? 'Sistem';
      
      await exportReportToPdf(appDb, {
        title: input.title,
        subtitle: input.subtitle,
        headers: input.headers,
        rows: input.rows,
        totals: input.totals,
        generatedAt: new Date().toISOString(),
        generatedBy,
      }, result.filePath);
      
      return { ok: true, success: true, data: { saved: true, path: result.filePath } };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  // ===== Audit Log =====

  ipcMain.handle('audit:list', async (_event: any, input: { token: string; limit?: number }) => {
    try {
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, input.token);
      assertPermission(user, 'reports:read');
      const limit = Math.min(Math.max(Number(input?.limit) || 200, 1), 500);
      return { ok: true, success: true, data: listAuditLogs(appDb, limit) };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  // ===== Delivery Orders (print dot matrix) =====

  ipcMain.handle('printer:printDeliveryOrder', async (_event: any, input: { token: string; payload: DeliveryOrderPayload }) => {
    try {
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, input.token);
      assertPermission(user, 'transaction:write');
      await printDeliveryOrder(appDb, input.payload);
      return { ok: true, success: true };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('transaction:getInvoicePayload', async (_event: any, input: { token: string; transactionId: string }) => {
    try {
      const { requireUser, assertPermission } = await import('./services/auth') as any;
      const appDb = getDb();
      const user = requireUser(appDb, input.token);
      assertPermission(user, 'transaction:read');
      const row = appDb.sqlite.prepare(
        `SELECT t.id, t.transaction_number, t.created_at, t.subtotal, t.discount_amount, t.total_amount, t.pos_amount, t.invoice_amount, t.reseller_commission, t.net_amount, t.payment_method, t.payments_json, c.name AS customer_name
         FROM transactions t LEFT JOIN customers c ON c.id = t.customer_id WHERE t.id = ?`,
      ).get(input.transactionId) as any;
      if (!row) {
        return { ok: false, success: false, error: { code: 'NOT_FOUND', message: 'Transaksi tidak ditemukan' } };
      }
      const items = appDb.sqlite.prepare(
        'SELECT product_name, quantity, price, subtotal FROM transaction_items WHERE transaction_id = ?',
      ).all(input.transactionId) as any[];
      const itemsOut = items.map((i) => ({ productName: i.product_name, quantity: i.quantity, unitPrice: Math.round(i.price), subtotal: Math.round(i.subtotal) }));
      let payments: { method: string; amount: number }[] = [];
      try {
        const parsed = row.payments_json ? JSON.parse(row.payments_json) : [];
        if (Array.isArray(parsed)) {
          payments = parsed.map((p: any) => ({ method: String(p.method ?? 'cash'), amount: Math.round(p.amount ?? 0) }));
        }
      } catch {
        payments = [{ method: row.payment_method ?? 'cash', amount: Math.round(row.total_amount) }];
      }
      const subtotal = Math.round(row.subtotal ?? 0);
      const discount = Math.round(row.discount_amount ?? 0);
      const total = Math.round(row.total_amount ?? subtotal - discount);
      const change = payments.length === 1 && payments[0] ? Math.max(0, Math.round(payments[0].amount - total)) : 0;
      const branding = getBranding(appDb);
      return {
        ok: true,
        success: true,
        data: {
          storeName: branding.appName,
          tagline: branding.tagline,
          footer: branding.receiptFooter,
          transactionNumber: row.transaction_number,
          date: new Date(row.created_at).toLocaleString('id-ID'),
          cashier: user.name,
          customerName: row.customer_name || null,
          items: itemsOut,
          subtotal,
          discount,
          total,
          posAmount: Math.round(row.pos_amount || total),
          invoiceAmount: Math.round(row.invoice_amount || total),
          resellerCommission: Math.round(row.reseller_commission || 0),
          netAmount: Math.round(row.net_amount || total),
          payments,
          change,
        },
      };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('report:shiftRecap', async (event: any, input: unknown) => {
    try {
      const { getShiftRecap } = await import('./services/reports');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const parsed = ShiftRecapQuerySchema.parse(input);
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'reports:read');
      return { ok: true, success: true, data: getShiftRecap(appDb, parsed.startDate, parsed.endDate) };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message || 'Terjadi kesalahan' } };
    }
  });

  ipcMain.handle('report:receivables', async (_event: any, input: unknown) => {
    try {
      const { getReceivablesAging } = await import('./services/reports');
      const { requireUser, assertPermission } = await import('./services/auth');
      const AppDb = getDb();
      const appDb = AppDb;
      const token = (input as any)?.token ?? '';
      const user = requireUser(appDb, token);
      assertPermission(user, 'reports:read');
      return { ok: true, success: true, data: getReceivablesAging(appDb) };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message || 'Terjadi kesalahan' } };
    }
  });

  ipcMain.handle('report:receivableDetail', async (_event: any, input: unknown) => {
    try {
      const parsed = CustomerIdSchema.parse(input);
      const { getReportReceivableDetail } = await import('./services/reports');
      const { requireUser, assertPermission } = await import('./services/auth');
      const appDb = getDb();
      const user = requireUser(appDb, parsed.token);
      assertPermission(user, 'reports:read');
      const detail = getReportReceivableDetail(appDb, parsed.id);
      if (!detail) {
        return { ok: false, success: false, error: { code: 'NOT_FOUND', message: 'Pelanggan tidak ditemukan' } };
      }
      return { ok: true, success: true, data: detail };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return { ok: false, success: false, error: { code: 'VALIDATION', message: error.issues[0]?.message || 'Invalid input' } };
      }
      const code = error.code || 'INTERNAL';
      const message = error.message || 'Terjadi kesalahan';
      return { ok: false, success: false, error: { code, message } };
    }
  });

  // ===== License =====

  ipcMain.handle('license:status', async () => {
    try {
      const appDb = getDb();
      const status = getLicenseStatus(appDb, licensePersistencePath());
      return { ok: true, success: true, data: status };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('license:enforce', async () => {
    try {
      const appDb = getDb();
      // Enforcement is ON for real installs (packaged app) or when forced via env var.
      // Dev/test runs bypass the gate so E2E can drive the UI directly.
      const enforced = app.isPackaged || process.env.VYAPARA_FORCE_LICENSE === '1';
      if (!enforced) {
        return { ok: true, success: true, data: { enforced: false, status: { state: 'licensed', organizationId: 'dev-mode', organizationName: 'Development (license gate skipped)', activatedAt: new Date().toISOString(), serverUrl: '', lastVerifyAt: new Date().toISOString() } } };
      }
      const status = getLicenseStatus(appDb, licensePersistencePath());
      return { ok: true, success: true, data: { enforced: true, status } };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('license:activate', async (_event: any, input: { licenseKey: string; serverUrl: string; organizationName?: string }) => {
    try {
      const appDb = getDb();
      const result = await activateLicense(appDb, input ?? { licenseKey: '', serverUrl: '' }, licensePersistencePath());
      return result.ok
        ? { ok: true, success: true, data: { organizationId: result.organizationId, organizationName: result.organizationName } }
        : { ok: false, success: false, error: { code: 'ACTIVATION_FAILED', message: result.error } };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('license:verify', async () => {
    try {
      const appDb = getDb();
      const status = await verifyLicense(appDb, licensePersistencePath());
      return { ok: true, success: true, data: status };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  // ===== Delivery Orders =====

  ipcMain.handle('deliveryOrder:get', async (_event: any, input: { token: string; transactionId: string }) => {
    try {
      const { requireUser } = await import('./services/auth');
      const appDb = getDb();
      requireUser(appDb, input.token);
      const row = appDb.sqlite.prepare(
        `SELECT t.id, t.transaction_number, t.created_at, t.notes, t.payment_method, t.payments_json, t.customer_id AS customer_id,
                c.name AS customer_name, c.phone AS customer_phone, c.address AS customer_address, c.city AS customer_city
         FROM transactions t
         LEFT JOIN customers c ON c.id = t.customer_id
         WHERE t.id = ?`,
      ).get(input.transactionId) as any;
      if (!row) {
        return { ok: false, success: false, error: { code: 'NOT_FOUND', message: 'Transaksi tidak ditemukan' } };
      }
      const items = appDb.sqlite.prepare(
        `SELECT product_name, quantity, price, subtotal FROM transaction_items WHERE transaction_id = ?`,
      ).all(input.transactionId) as any[];
      const subtotal = items.reduce((s, i) => s + Math.round(i.subtotal), 0);
      let payments: { method: string; amount: number }[] = [];
      try {
        const parsed = row.payments_json ? JSON.parse(row.payments_json) : [];
        if (Array.isArray(parsed)) {
          payments = parsed.map((payment: any) => ({
            method: String(payment.method ?? row.payment_method ?? 'cash'),
            amount: Math.round(Number(payment.amount) || 0),
          }));
        }
      } catch {
        payments = [];
      }
      if (payments.length === 0 && row.payment_method) {
        payments = [{ method: String(row.payment_method), amount: 0 }];
      }
      return {
        ok: true,
        success: true,
        data: {
          id: row.id,
          transactionNumber: row.transaction_number,
          createdAt: row.created_at,
          notes: row.notes,
          paymentMethod: row.payment_method,
          payments,
          customerName: row.customer_name || null,
          customerPhone: row.customer_phone || null,
          customerAddress: row.customer_address || null,
          customerCity: row.customer_city || null,
          items: items.map((i) => ({ productName: i.product_name, quantity: i.quantity, unitPrice: Math.round(i.price), subtotal: Math.round(i.subtotal) })),
          subtotal,
        },
      };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  // ===== Sales Returns =====

  ipcMain.handle('salesReturn:create', async (_event: any, input: { token: string; transactionId: string; notes?: string }) => {
    try {
      const { requireUser } = await import('./services/auth');
      const { createSalesReturn } = await import('./services/sales-returns');
      const appDb = getDb();
      const user = requireUser(appDb, input.token);
      const notes = typeof input.notes === 'string' ? input.notes.slice(0, 300) : undefined;
      const ret = createSalesReturn(appDb, { transactionId: input.transactionId, notes, userId: user.id });
      return { ok: true, success: true, data: ret };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  ipcMain.handle('salesReturn:list', async (_event: any, input: { token: string; limit?: number }) => {
    try {
      const { requireUser } = await import('./services/auth');
      const appDb = getDb();
      requireUser(appDb, input.token);
      const limit = Math.min(Math.max(Number(input?.limit) || 50, 1), 500);
      const rows = appDb.sqlite.prepare(
        `SELECT r.id, r.return_number, r.transaction_id, r.return_date, r.notes, r.status, r.created_at,
                (SELECT COUNT(*) FROM sales_return_items i WHERE i.sales_return_id = r.id) AS item_count,
                (SELECT SUM(i.subtotal) FROM sales_return_items i WHERE i.sales_return_id = r.id) AS total_cost
         FROM sales_returns r
         ORDER BY r.created_at DESC
         LIMIT ?`,
      ).all(limit) as any[];
      return {
        ok: true,
        success: true,
        data: rows.map((r) => ({
          id: r.id,
          returnNumber: r.return_number,
          transactionId: r.transaction_id,
          returnDate: r.return_date,
          notes: r.notes,
          status: r.status,
          createdAt: r.created_at,
          itemCount: r.item_count,
          totalCost: Math.round(r.total_cost ?? 0),
        })),
      };
    } catch (error: any) {
      return { ok: false, success: false, error: { code: error.code || 'INTERNAL', message: error.message } };
    }
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    let allowed = false;
    try {
      const target = new URL(url);
      allowed = Boolean(allowedNavigationUrl) && target.href === allowedNavigationUrl;
    } catch {
      allowed = false;
    }
    if (!allowed) event.preventDefault();
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https:')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled rejection in main process', reason);
});

process.on('uncaughtException', (error) => {
  console.error('Uncaught exception in main process', error);
});

app.on('child-process-gone', (_event, details) => {
  console.error('Child process gone', details.type, details.reason, `exitCode=${details.exitCode}`);
});

ipcMain.on('app:logRendererError', (_event, payload: unknown) => {
  console.error('[renderer]', String(payload ?? '').slice(0, 4000));
});

app.whenReady().then(async () => {
  // A second instance only forwards focus to the first one; it must never touch the database.
  if (!gotLock) return;
  console.info(`${APP_NAME} ${VERSION} starting (packaged=${app.isPackaged})`);
  if (!(await openDatabaseWithRecovery())) {
    app.quit();
    return;
  }
  const db = getDb();
  runDailyBackupSafely();
  // the app often stays open for days at a till: re-check hourly, writes at most one snapshot per day
  setInterval(runDailyBackupSafely, 60 * 60 * 1000).unref();
  ensureSuperadmin(db);
  void verifyLicense(db, licensePersistencePath()).catch(() => {
    console.error('License verification failed at startup; retrying lazily');
  });
  initSyncCoordinator(db).start();
  if (app.isPackaged) {
    session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
      callback({
        responseHeaders: {
          ...details.responseHeaders,
          'Content-Security-Policy': [
            "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: http: https:; connect-src 'self'",
          ],
        },
      });
    });
  }
  onUpdateStatus((s) => {
    try {
      mainWindow?.webContents.send('update:status', s);
    } catch { /* window may be closing */ }
  });
  createWindow();
  if (app.isPackaged) {
    setTimeout(() => { void checkForUpdates(); }, 5000);
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
}).catch((error: unknown) => {
  console.error('Failed to start application', error);
  try {
    dialog.showErrorBox(
      'PARKER GRAFIKA gagal dijalankan',
      `${errorText(error)}\n\nDetail tersimpan di folder log:\n${getLogDirectory() ?? app.getPath('userData')}`,
    );
  } catch { /* dialog unavailable */ }
  app.quit();
});

let quitting = false;
app.on('before-quit', (event) => {
  if (quitting) return;
  event.preventDefault();
  quitting = true;
  // never let a stuck shutdown step keep the process alive
  setTimeout(() => {
    console.error('Shutdown timed out; forcing exit');
    app.exit(0);
  }, 10_000).unref();
  void (async () => {
    try {
      await getSyncCoordinator()?.stop();
    } catch (error) {
      console.error('Failed to stop sync cleanly', error instanceof Error ? error.message : String(error));
    }
    try {
      if (appDb) appDb.close();
    } catch (error) {
      console.error('Failed to close database cleanly', error instanceof Error ? error.message : String(error));
    }
    app.quit();
  })();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});