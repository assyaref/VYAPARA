# Graph Report - VYAPARA POS Windows Desktop hybird  (2026-12-01)

## Corpus Check
- 277 files · ~329,023 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 30 file(s) not represented in the graph (top: .pid 8, .csv 5, (none) 3)

## Summary
- 2592 nodes · 6106 edges · 140 communities (111 shown, 29 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 20 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `afbb9109`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- asset-import.ts
- web/package.json
- e2e-acceptance.cjs
- compilerOptions
- compilerOptions
- compilerOptions
- compilerOptions
- devDependencies
- package.json
- desktop/package.json
- scripts
- shared/package.json
- scripts
- electron-vite
- sync-server/package.json
- sync/index.ts
- compilerOptions
- fixed-assets.ts
- ref_node_crypto
- Dashboard.tsx
- sync
- outbox.ts
- superadmin-crud.ts
- demo.mjs
- vyapara.d.ts
- ref_node_crypto
- createWindow
- main/db/open.ts
- schema.ts
- inventory.ts
- schemas.ts
- e2e-f7-prelogin.cjs
- ResellerCommission.tsx
- e2e-mgmt-acceptance.cjs
- build
- auth.ts
- asset-reports.ts
- ref_node_crypto
- src/app.ts
- sql.d.ts
- supplier.ts
- ErrorBoundary
- e2e-loyalty.cjs
- license.ts
- e2e-procurement.cjs
- reports.ts
- e2e-unpacked.cjs
- perf-probe.cjs
- src/app.ts
- depreciation.ts
- steps
- superadmin.ts
- seed-reports.cjs
- App
- createBackupService
- src/sync.ts
- StockOpname.tsx
- customer.ts
- win
- e2e-supplier-invoice.cjs
- Settings.tsx
- AppDatabase
- printer.ts
- e2e-smoke.cjs
- assets.d.ts
- helpers/app.ts
- xlsx.ts
- e2e-purchase-return.cjs
- owner.ts
- services/sync.ts
- ref_fs
- dependencies
- e2e-superadmin.cjs
- assetShared.tsx
- e2e-customer-window.cjs
- tsconfig.electron.json
- e2e-stock-opname.cjs
- admin.ts
- nowIso
- steps
- procurement.ts
- e2e-license.cjs
- ref_os
- globals@^6.1.0
- e2e-debug-pos.cjs
- sync/credentials.ts
- @types/react@^19.3.0
- shot-assets.cjs
- credentials.ts
- @playwright/test@^1.65.0
- e2e-piutang.cjs
- reseller-commission.ts
- typescript-eslint@^8.24.1
- stress-4.5.test.ts
- src/db/open.ts
- ref_os
- sync-engine.test.ts
- seed-demo.mjs
- ref_node_crypto
- e2e-reseller-commission.cjs
- e2e-customer-payment.cjs
- import-export.ts
- workspaces
- @types/react-dom@^19.3.0
- pos.ts
- @types/better-sqlite3@^9.6.0
- e2e-pos-dual-value.cjs
- sales-invoices.ts
- create-backup.cjs
- SupplierInvoices.tsx
- evaluateDualValue
- ref_react
- e2e-shot-pos.cjs
- OfflineSync.tsx
- shot-manual2.cjs
- AppError
- loadToken
- @fontsource/inter@^5.2.2
- globals@^6.1.0
- db.test.ts
- drizzle-kit
- @playwright/test@^1.65.0
- prettier@^3.5.3
- tailwindcss@^4.3.5
- vite-tsconfig-paths@^6.1.1
- @types/react-dom@^19.3.0
- typescript@^5.9.3

## God Nodes (most connected - your core abstractions)
1. `AppError` - 163 edges
2. `AppDatabase` - 91 edges
3. `createWindow()` - 72 edges
4. `useAuth` - 49 edges
5. `logAudit()` - 37 edges
6. `setupAdmin()` - 37 edges
7. `vyaparaApi()` - 34 edges
8. `money()` - 33 edges
9. `App()` - 32 edges
10. `handleRequest()` - 31 edges

## Surprising Connections (you probably didn't know these)
- `assertInvoiceValues()` --calls--> `evaluateDualValue()`  [EXTRACTED]
  apps/desktop/electron/main/services/sales-invoices.ts → packages/shared/src/dual-value.ts
- `POS()` --calls--> `commissionFromNet()`  [EXTRACTED]
  apps/desktop/src/POS.tsx → packages/shared/src/dual-value.ts
- `POS()` --calls--> `evaluateDualValue()`  [EXTRACTED]
  apps/desktop/src/POS.tsx → packages/shared/src/dual-value.ts
- `POS()` --calls--> `toRupiahInt()`  [EXTRACTED]
  apps/desktop/src/POS.tsx → packages/shared/src/dual-value.ts
- `createTransaction()` --calls--> `evaluateDualValue()`  [EXTRACTED]
  apps/desktop/electron/main/services/transactions.ts → packages/shared/src/dual-value.ts

## Import Cycles
- None detected.

## Communities (140 total, 29 thin omitted)

### Community 0 - "asset-import.ts"
Cohesion: 0.10
Nodes (27): ASSET_IMPORT_COLUMNS, AssetImportReport, AssetImportRowResult, buildAssetImportTemplate(), Column, COMMON_COLUMNS, CONDITION_MAP, csvCell() (+19 more)

### Community 1 - "web/package.json"
Cohesion: 0.08
Nodes (30): dependencies, react@^19.3.1, react-dom@^19.3.1, description, devDependencies, tailwindcss@^4.3.5, @tailwindcss/vite@^4.3.5, @types/react@^19.3.0 (+22 more)

### Community 2 - "e2e-acceptance.cjs"
Cohesion: 0.25
Nodes (6): { _electron: electron }, fs, os, path, results, root

### Community 3 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, esModuleInterop, forceConsistentCasingInFileNames, isolatedModules, jsx, lib, module, moduleResolution (+10 more)

### Community 4 - "compilerOptions"
Cohesion: 0.10
Nodes (20): compilerOptions, allowSyntheticDefaultImports, esModuleInterop, forceConsistentCasingInFileNames, isolatedModules, jsx, lib, module (+12 more)

### Community 5 - "compilerOptions"
Cohesion: 0.10
Nodes (20): compilerOptions, allowSyntheticDefaultImports, downlevelIteration, esModuleInterop, exactOptionalPropertyTypes, forceConsistentCasingInFileNames, isolatedModules, lib (+12 more)

### Community 6 - "compilerOptions"
Cohesion: 0.09
Nodes (22): compilerOptions, allowSyntheticDefaultImports, esModuleInterop, forceConsistentCasingInFileNames, isolatedModules, jsx, lib, module (+14 more)

### Community 7 - "devDependencies"
Cohesion: 0.07
Nodes (27): devDependencies, autoprefixer@^10.4.16, drizzle-orm@^0.45.4, electron-builder@^26.18.0, eslint@^9.21.2, eslint-plugin-react@^7.37.4, eslint-plugin-react-hooks@^5.2.0, tailwindcss@^4.3.5 (+19 more)

### Community 8 - "package.json"
Cohesion: 0.08
Nodes (37): devDependencies, autoprefixer@^10.4.16, drizzle-orm@^0.45.4, electron@^45.3.1, eslint@^9.21.2, eslint-plugin-react@^7.37.4, eslint-plugin-react-hooks@^5.2.0, @fontsource/inter@^5.2.2 (+29 more)

### Community 9 - "desktop/package.json"
Cohesion: 0.11
Nodes (22): author, dependencies, better-sqlite3@^13.1.1, electron-pos-printer@^1.4.0, electron-updater@^6.8.11, jsbarcode@^3.11.0, react@^19.3.1, react-dom@^19.3.1 (+14 more)

### Community 10 - "scripts"
Cohesion: 0.11
Nodes (18): scripts, build, build:electron, build:installer, build:web, dev, electron:build, electron:dev (+10 more)

### Community 11 - "shared/package.json"
Cohesion: 0.20
Nodes (10): dependencies, zod@^4.6.7, zod, main, name, private, scripts, build (+2 more)

### Community 12 - "scripts"
Cohesion: 0.25
Nodes (8): scripts, build, dev, electron:build, electron:dev, lint, preview, typecheck

### Community 14 - "sync-server/package.json"
Cohesion: 0.09
Nodes (27): dependencies, better-sqlite3@^12.8.0, vyapara-shared@workspace:*, zod@^4.3.6, devDependencies, tsx@^4.20.6, @types/better-sqlite3@^7.6.13, @types/node@^25.5.2 (+19 more)

### Community 15 - "sync/index.ts"
Cohesion: 0.27
Nodes (5): openAppDatabase(), getDb(), SyncCoordinator, getSyncCoordinator(), initSyncCoordinator()

### Community 16 - "compilerOptions"
Cohesion: 0.12
Nodes (15): compilerOptions, esModuleInterop, forceConsistentCasingInFileNames, module, moduleResolution, noUncheckedIndexedAccess, outDir, resolveJsonModule (+7 more)

### Community 17 - "fixed-assets.ts"
Cohesion: 0.06
Nodes (74): monthsAgo(), dateToMillis(), periodEndDate(), periodStartDate(), usefulLifeFromRate(), addAssetDocument(), addMaintenance(), assertModifiable() (+66 more)

### Community 18 - "ref_node_crypto"
Cohesion: 0.08
Nodes (23): DeviceIdentity, getOrCreateDeviceIdentity(), identityFilePath(), persist(), readPersisted(), normalizeSyncBaseUrl(), { state }, openSyncServerDb() (+15 more)

### Community 19 - "Dashboard.tsx"
Cohesion: 0.09
Nodes (42): api, ApiError, Freshness, OwnerAccount, OwnerSummary, request(), tokenStore, App() (+34 more)

### Community 20 - "sync"
Cohesion: 0.10
Nodes (19): context, dockerfile, interval, retries, start_period, test, timeout, services (+11 more)

### Community 21 - "outbox.ts"
Cohesion: 0.06
Nodes (44): countOutboxEvents(), recordStockMovement(), appendOutboxEvent(), AppendOutboxInput, eventPayloadSchemas, isoDateSchema, listOutboxEvents(), mapRow() (+36 more)

### Community 22 - "superadmin-crud.ts"
Cohesion: 0.22
Nodes (21): assertWritable(), coerce(), createRow(), CRUD_TABLES, CrudColumn, CrudTableDef, CrudTableInfo, deleteRows() (+13 more)

### Community 23 - "demo.mjs"
Cohesion: 0.12
Nodes (28): api(), args, CATEGORIES, DASH_PORT, DESKTOP_MAIN, ELECTRON, fail(), flag() (+20 more)

### Community 24 - "vyapara.d.ts"
Cohesion: 0.33
Nodes (5): *.css, SyncConnection, SyncStatusSnapshot, VyaparaIpcResult, Window

### Community 25 - "ref_node_crypto"
Cohesion: 0.10
Nodes (44): buildConflictRecord(), detectConcurrentUpdate(), detectConflictForEvent(), detectDuplicateEvent(), detectOutOfOrderEvent(), detectStaleVersion(), getEntityVersion(), upsertEntityVersion() (+36 more)

### Community 29 - "createWindow"
Cohesion: 0.18
Nodes (13): checkForUpdates(), downloadUpdate(), getUpdateStatus(), installUpdate(), loadAutoUpdater(), onUpdateStatus(), setStatus(), status (+5 more)

### Community 30 - "main/db/open.ts"
Cohesion: 0.07
Nodes (13): applyMigrations(), applySql(), AppOrm, connect(), countOf(), MIGRATIONS, normalizeLegacySchema(), renameColumnIfNeeded() (+5 more)

### Community 31 - "schema.ts"
Cohesion: 0.05
Nodes (37): cashDrawers, cashMovements, categories, customers, customerTransactions, deviceIdentity, expenseRecords, goodsReceiving (+29 more)

### Community 32 - "inventory.ts"
Cohesion: 0.09
Nodes (45): AppError, stockOpnameReport(), AuditRecord, logAudit(), addOpnameItem(), applyStockMovement(), approveStockAdjustment(), assertOpnameOpen() (+37 more)

### Community 33 - "schemas.ts"
Cohesion: 0.05
Nodes (93): AppInfo, assetDetailWindows, customerTransactionWindows, EnvironmentStatus, gotLock, resellerDetailWindows, SENSITIVE_SETTING_KEYS, TransactionCreateSchema (+85 more)

### Community 34 - "e2e-f7-prelogin.cjs"
Cohesion: 0.25
Nodes (6): { _electron: electron }, fs, os, path, results, root

### Community 35 - "ResellerCommission.tsx"
Cohesion: 0.09
Nodes (51): BADGE, btn, btnPrimary, ChartEmpty(), ColumnChart(), csvCell(), exportCsv(), FilterBar() (+43 more)

### Community 36 - "e2e-mgmt-acceptance.cjs"
Cohesion: 0.25
Nodes (6): { _electron: electron }, fs, os, path, results, root

### Community 37 - "build"
Cohesion: 0.12
Nodes (16): build, appId, directories, electronDist, electronVersion, files, npmRebuild, nsis (+8 more)

### Community 38 - "auth.ts"
Cohesion: 0.12
Nodes (34): AppDatabase, createDb(), setup(), assertNotLocked(), assertPasswordPolicy(), assertPermission(), changePassword(), clearFailures() (+26 more)

### Community 39 - "asset-reports.ts"
Cohesion: 0.09
Nodes (37): asOfReport(), ASSET_REPORT_TYPES, AssetReport, AssetReportType, DISPOSAL_LABEL, disposalReport(), filterAssets(), getAssetReport() (+29 more)

### Community 40 - "ref_node_crypto"
Cohesion: 0.14
Nodes (14): app, backupCfg, config, port, BackupConfig, backupConfigFromEnv(), BackupObject, BackupRunResult (+6 more)

### Community 41 - "src/app.ts"
Cohesion: 0.17
Nodes (24): ADMIN_DASHBOARD_HTML, applyOwnerCors(), handleRequest(), requireAdminToken(), sendHtml(), SyncServerConfig, SyncServerDb, HttpError (+16 more)

### Community 43 - "supplier.ts"
Cohesion: 0.12
Nodes (27): createSupplier(), createSupplierInvoice(), deactivateSupplier(), generateSupplierCode(), getSupplier(), getSupplierBalance(), getSupplierInvoice(), getSupplierTransaction() (+19 more)

### Community 44 - "ErrorBoundary"
Cohesion: 0.22
Nodes (3): ErrorBoundary, ErrorBoundaryProps, ErrorBoundaryState

### Community 45 - "e2e-loyalty.cjs"
Cohesion: 0.25
Nodes (6): { _electron: electron }, fs, os, path, results, root

### Community 46 - "license.ts"
Cohesion: 0.24
Nodes (15): activateLicense(), ActivationResult, getLicenseStatus(), KEYS, LicenseStatus, normalizeServerUrl(), persistCurrentLicense(), PersistedLicense (+7 more)

### Community 47 - "e2e-procurement.cjs"
Cohesion: 0.25
Nodes (6): { _electron: electron }, fs, os, path, results, root

### Community 49 - "reports.ts"
Cohesion: 0.07
Nodes (56): CashDrawerRecord, CashFlow, CashMovementRecord, closeCashDrawer(), DrawerRow, ExpenseRecord, ExpenseRow, getCashDrawer() (+48 more)

### Community 50 - "e2e-unpacked.cjs"
Cohesion: 0.25
Nodes (6): { _electron: electron }, fs, os, path, results, root

### Community 51 - "perf-probe.cjs"
Cohesion: 0.25
Nodes (7): { _electron: electron }, fs, os, path, profile, root, t0

### Community 52 - "src/app.ts"
Cohesion: 0.23
Nodes (9): AppError, createLicense(), generateLicenseKey(), LicenseRecord, listLicenses(), mapLicense(), maskLicenseKey(), revokeLicense() (+1 more)

### Community 53 - "depreciation.ts"
Cohesion: 0.17
Nodes (26): accumulatedBefore(), addMonths(), annualStraightLine(), bookValue(), buildSchedule(), chargeForPeriod(), DEFAULT_METHOD, DEFAULT_RATE_BP (+18 more)

### Community 54 - "steps"
Cohesion: 0.10
Nodes (19): GH_TOKEN, VYAPARA_PUBLISH, jobs, release, name, on, release, permissions (+11 more)

### Community 55 - "superadmin.ts"
Cohesion: 0.09
Nodes (18): ReceiptPayload, PrintCallback, printWindows, receipt, ALL_PERMISSIONS, Branding, copyIcon(), copyLogo() (+10 more)

### Community 56 - "seed-reports.cjs"
Cohesion: 0.09
Nodes (14): argv, cleanup, crypto, Database, db, dbPath, fs, int() (+6 more)

### Community 57 - "App"
Cohesion: 0.05
Nodes (76): AlertRow, App(), Dashboard(), dayKey(), fmtIDR(), fmtShort(), icons, idr (+68 more)

### Community 58 - "createBackupService"
Cohesion: 0.20
Nodes (10): createBackupService(), doRun(), prune(), runIfDue(), runNow(), snapshot(), decodeXml(), rfc3986() (+2 more)

### Community 59 - "src/sync.ts"
Cohesion: 0.07
Nodes (37): classifyHttpError(), DeviceRegisterResponse, DeviceTokenRenewResponse, joinUrl(), readJsonLimited(), registerDeviceTransport(), requestJson(), SyncDownloadResponse (+29 more)

### Community 60 - "StockOpname.tsx"
Cohesion: 0.21
Nodes (11): fmtDate(), idr(), isOpen(), Opname, OpnameItem, OpnameValuation, Product, STATUS_CLS (+3 more)

### Community 61 - "customer.ts"
Cohesion: 0.07
Nodes (46): createCustomer(), customerCode(), CustomerRecord, CustomerRow, CustomerTransactionRecord, CustomerTxRow, CustomerWindowDashboard, deactivateCustomer() (+38 more)

### Community 62 - "win"
Cohesion: 0.33
Nodes (6): win, publisherName, artifactName, icon, signtoolOptions, target

### Community 63 - "e2e-supplier-invoice.cjs"
Cohesion: 0.25
Nodes (6): { _electron: electron }, fs, os, path, results, root

### Community 64 - "Settings.tsx"
Cohesion: 0.17
Nodes (13): AdminUser, Permission, permissionGroupLabels, Role, Setting, UserEditForm, call(), Column (+5 more)

### Community 65 - "AppDatabase"
Cohesion: 0.16
Nodes (20): listStockMovements(), setup(), assertReference(), assertUnique(), createProduct(), deactivateProduct(), listCategories(), listProducts() (+12 more)

### Community 66 - "printer.ts"
Cohesion: 0.13
Nodes (42): clampLimit(), createAssetDetailWindow(), createCustomerTransactionWindow(), createResellerDetailWindow(), createWindow(), isOnline(), licensePersistencePath(), publicUser() (+34 more)

### Community 67 - "e2e-smoke.cjs"
Cohesion: 0.22
Nodes (7): { _electron: electron }, fs, os, path, profile, results, root

### Community 68 - "assets.d.ts"
Cohesion: 0.29
Nodes (6): *.ico, *.jpeg, *.jpg, *.png, *.svg, *.webp

### Community 69 - "helpers/app.ts"
Cohesion: 0.19
Nodes (18): ADMIN_CREDENTIALS, AppFixture, AppInfo, authenticateViaIpc(), BridgeMethod, callBridge(), createTestProduct(), IpcResult (+10 more)

### Community 70 - "xlsx.ts"
Cohesion: 0.24
Nodes (14): buildXlsx(), buildZip(), cellXml(), columnLetter(), crc32(), CRC_TABLE, dosDateTime(), stripControlChars() (+6 more)

### Community 71 - "e2e-purchase-return.cjs"
Cohesion: 0.25
Nodes (6): { _electron: electron }, fs, os, path, results, root

### Community 72 - "owner.ts"
Cohesion: 0.13
Nodes (24): addDays(), dayDiff(), DUMMY_HASH, EventRow, hashOwnerPassword(), loadEvents(), localDate(), localMidnightUtc() (+16 more)

### Community 73 - "services/sync.ts"
Cohesion: 0.16
Nodes (13): AuthScope, downloadEvents(), ExistingEventRow, ingestEventsBatch(), UploadEventInput, validateEventBusiness(), decodeCursor(), PerEventAck (+5 more)

### Community 74 - "ref_fs"
Cohesion: 0.12
Nodes (12): { app, BrowserWindow }, fs, { app, BrowserWindow }, fs, input, output, path, fs (+4 more)

### Community 75 - "dependencies"
Cohesion: 0.20
Nodes (10): dependencies, bcryptjs@^3.0.3, better-sqlite3@^13.2.0, react@^19.3.1, react-dom@^19.3.1, zustand@^5.1.0, better-sqlite3, react (+2 more)

### Community 76 - "e2e-superadmin.cjs"
Cohesion: 0.25
Nodes (6): { _electron: electron }, fs, os, path, results, root

### Community 77 - "assetShared.tsx"
Cohesion: 0.10
Nodes (70): dateText(), dateTimeText(), KpiCard(), kpiIcons, money(), vyaparaApi(), AssetDashboard(), Dashboard (+62 more)

### Community 78 - "e2e-customer-window.cjs"
Cohesion: 0.22
Nodes (7): checks, { _electron: electron }, fs, os, path, profile, root

### Community 81 - "tsconfig.electron.json"
Cohesion: 0.29
Nodes (6): compilerOptions, moduleResolution, exclude, extends, include, ./tsconfig.json

### Community 87 - "e2e-stock-opname.cjs"
Cohesion: 0.25
Nodes (6): { _electron: electron }, fs, os, path, results, root

### Community 88 - "admin.ts"
Cohesion: 0.13
Nodes (23): AdminPermissionRecord, AdminRoleRecord, AdminUserRecord, countActiveSuperadmins(), createRole(), createUser(), deactivateRole(), deactivateUser() (+15 more)

### Community 89 - "nowIso"
Cohesion: 0.32
Nodes (14): addHoursIso(), nowIso(), randomToken(), safeEqualHex(), sha256Hex(), authenticateBearerToken(), AuthenticatedDevice, DeviceAuthResult (+6 more)

### Community 90 - "steps"
Cohesion: 0.12
Nodes (16): jobs, verify, name, on, pull_request, push, branches, branches (+8 more)

### Community 91 - "procurement.ts"
Cohesion: 0.10
Nodes (27): cancelPurchaseOrder(), createPurchaseOrder(), createPurchaseReturn(), getGoodsReceiving(), getPurchaseHistory(), getPurchaseOrder(), getPurchaseReturn(), GoodsReceivingItemRecord (+19 more)

### Community 92 - "e2e-license.cjs"
Cohesion: 0.17
Nodes (9): crypto, DB, { _electron: electron }, fs, os, path, results, root (+1 more)

### Community 94 - "ref_os"
Cohesion: 0.15
Nodes (10): { _electron: electron }, fs, os, path, root, { _electron: electron }, fs, os (+2 more)

### Community 96 - "e2e-debug-pos.cjs"
Cohesion: 0.29
Nodes (6): { _electron: electron }, fs, os, path, profile, root

### Community 97 - "sync/credentials.ts"
Cohesion: 0.42
Nodes (6): clearSyncCredentials(), credsPath(), loadSyncCredentials(), saveSyncCredentials(), SyncCredentials, userDataDir

### Community 99 - "shot-assets.cjs"
Cohesion: 0.22
Nodes (7): { _electron: electron }, fs, os, outDir, path, profile, root

### Community 100 - "credentials.ts"
Cohesion: 0.46
Nodes (6): clearSyncCredentials(), credsEncPath(), credsPath(), loadSyncCredentials(), saveSyncCredentials(), SyncCredentials

### Community 102 - "e2e-piutang.cjs"
Cohesion: 0.25
Nodes (6): { _electron: electron }, fs, os, path, results, root

### Community 103 - "reseller-commission.ts"
Cohesion: 0.06
Nodes (71): aggregateByReseller(), assertCommissionEditable(), cancelCommission(), cancelSettlement(), cashAccountFor(), chooseGranularity(), COMMISSION_STATUSES, commissionById() (+63 more)

### Community 105 - "stress-4.5.test.ts"
Cohesion: 0.20
Nodes (4): adminId(), createSale(), seedProduct(), { state }

### Community 106 - "src/db/open.ts"
Cohesion: 0.18
Nodes (6): applyMigrations(), here, MIGRATIONS, require, desktopSrc, sharedSrc

### Community 107 - "ref_os"
Cohesion: 0.11
Nodes (15): { chromium }, path, { _electron: electron }, path, root, { _electron: electron }, fs, os (+7 more)

### Community 108 - "sync-engine.test.ts"
Cohesion: 0.11
Nodes (44): SyncOutboxStatus, createSyncCoordinator(), clearTimer(), ensureToken(), refreshCounts(), runCycle(), schedule(), setPhase() (+36 more)

### Community 109 - "seed-demo.mjs"
Cohesion: 0.22
Nodes (9): byDevice, DEVICES, METHODS, now, pick(), PRODUCTS, rand(), stock (+1 more)

### Community 110 - "ref_node_crypto"
Cohesion: 0.11
Nodes (12): builderArgs, desktopDir, releaseDir, root, db, email, now, role (+4 more)

### Community 111 - "e2e-reseller-commission.cjs"
Cohesion: 0.20
Nodes (7): checks, { _electron: electron }, fs, os, path, profile, root

### Community 112 - "e2e-customer-payment.cjs"
Cohesion: 0.20
Nodes (7): checks, { _electron: electron }, fs, os, path, profile, root

### Community 113 - "import-export.ts"
Cohesion: 0.36
Nodes (8): headerIndex(), importCustomersCsv(), importProductsCsv(), ImportReport, ImportRowError, parseCsv(), toNum(), RFC-4180

### Community 114 - "workspaces"
Cohesion: 0.67
Nodes (3): workspaces, nohoist, packages

### Community 116 - "pos.ts"
Cohesion: 0.36
Nodes (8): assertMoney(), PAYMENT_METHODS, PaymentLine, PaymentMethod, quoteSale(), SaleQuote, Settlement, settlePayments()

### Community 118 - "e2e-pos-dual-value.cjs"
Cohesion: 0.22
Nodes (7): checks, { _electron: electron }, fs, os, path, profile, root

### Community 119 - "sales-invoices.ts"
Cohesion: 0.39
Nodes (8): assertInvoiceValues(), ensureSalesInvoice(), getSalesInvoiceByTransaction(), invoiceNumber(), listSalesInvoices(), readInvoice(), SalesInvoiceRecord, updateSalesInvoice()

### Community 120 - "create-backup.cjs"
Cohesion: 0.12
Nodes (8): VyaparaDatabase, crypto, Database, db, fs, OUTPUT_PATH, path, bcryptjs

### Community 121 - "SupplierInvoices.tsx"
Cohesion: 0.36
Nodes (7): idr(), Invoice, Payables, statusCls(), statusLabel(), Supplier, SupplierInvoices()

### Community 122 - "evaluateDualValue"
Cohesion: 0.46
Nodes (6): commissionFromNet(), DualValueMode, DualValueResult, evaluateDualValue(), rp(), toRupiahInt()

### Community 124 - "ref_react"
Cohesion: 0.06
Nodes (43): CustomerRecord, CustomerPaymentDialog(), digits(), fifo(), fmtInput(), METHODS, money(), newKey() (+35 more)

### Community 125 - "e2e-shot-pos.cjs"
Cohesion: 0.29
Nodes (6): { _electron: electron }, fs, os, path, profile, root

### Community 126 - "OfflineSync.tsx"
Cohesion: 0.47
Nodes (4): initial, OfflineSync(), phaseLabel(), SyncConnectionPanel()

### Community 127 - "shot-manual2.cjs"
Cohesion: 0.33
Nodes (5): { _electron: electron }, fs, os, path, root

### Community 128 - "AppError"
Cohesion: 0.23
Nodes (11): CatalogCategory, CatalogUnit, createCategory(), createUnit(), deleteCategory(), deleteUnit(), normDescription(), normName() (+3 more)

### Community 129 - "loadToken"
Cohesion: 0.67
Nodes (3): loadToken(), setActiveToken(), tokenFile()

### Community 130 - "@fontsource/inter@^5.2.2"
Cohesion: 0.20
Nodes (6): @fontsource/inter@^5.2.2, @neondatabase/serverless@^1.2.0, postcss@^8.4.33, @fontsource/inter, postcss, @neondatabase/serverless

### Community 132 - "db.test.ts"
Cohesion: 0.10
Nodes (15): assertIntegrity(), backupDatabase(), restoreDatabase(), custTxns, Database, db, receivables, txns (+7 more)

## Knowledge Gaps
- **2 isolated node(s):** `RFC-4180`, `./tsconfig.json`
  These have ≤1 connection - possible missing edges. (Counts symbols only; 1066 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **29 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `electron` connect `createWindow` to `schemas.ts`, `printer.ts`, `sync/credentials.ts`, `credentials.ts`, `package.json`, `ref_fs`, `superadmin.ts`?**
  _High betweenness centrality (0.073) - this node is a cross-community bridge._
- **What connects `RFC-4180`, `./tsconfig.json` to the rest of the system?**
  _2 weakly-connected nodes found - possible missing edges._
- **Should `asset-import.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.10344827586206896 - nodes in this community are weakly interconnected._
- **Why does `AppError` connect `inventory.ts` to `asset-import.ts`, `AppError`, `db.test.ts`, `fixed-assets.ts`, `outbox.ts`, `superadmin-crud.ts`, `ref_node_crypto`, `auth.ts`, `asset-reports.ts`, `supplier.ts`, `reports.ts`, `superadmin.ts`, `customer.ts`, `AppDatabase`, `printer.ts`, `admin.ts`, `procurement.ts`, `reseller-commission.ts`, `import-export.ts`, `sales-invoices.ts`?**
  _High betweenness centrality (0.045) - this node is a cross-community bridge._
- **Should `web/package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.08387096774193549 - nodes in this community are weakly interconnected._
- **Why does `loadAutoUpdater()` connect `createWindow` to `desktop/package.json`?**
  _High betweenness centrality (0.035) - this node is a cross-community bridge._
- **Should `compilerOptions` be split into smaller, more focused modules?**
  _Cohesion score 0.10526315789473684 - nodes in this community are weakly interconnected._