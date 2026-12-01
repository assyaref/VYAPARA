# Graph Report - VYAPARA POS Windows Desktop hybird  (2026-12-01)

## Corpus Check
- 276 files · ~326,187 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 30 file(s) not represented in the graph (top: .pid 8, .csv 5, (none) 3)

## Summary
- 2586 nodes · 6098 edges · 131 communities (105 shown, 26 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 20 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `b574dc21`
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
- main.ts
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
- fixed-assets.test.ts
- steps
- superadmin.ts
- seed-reports.cjs
- App
- electron
- src/sync.ts
- ref_react
- customer.ts
- win
- e2e-supplier-invoice.cjs
- shot-login-credit.cjs
- AppDatabase
- printer.ts
- e2e-smoke.cjs
- assets.d.ts
- helpers/app.ts
- xlsx.ts
- e2e-purchase-return.cjs
- owner.ts
- build-installer.mjs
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
- ref_vitest
- @types/react@^19.3.0
- shot-assets.cjs
- credentials.ts
- @playwright/test@^1.65.0
- e2e-piutang.cjs
- reseller-commission.ts
- typescript-eslint@^8.24.1
- stress-4.5.test.ts
- eslint@^9.21.2
- ref_os
- sync-engine.test.ts
- seed-demo.mjs
- ref_node_crypto
- e2e-reseller-commission.cjs
- e2e-customer-payment.cjs
- import-export.ts
- workspaces
- @types/react-dom@^19.3.0
- @types/babel__core@^7.20.5
- @types/better-sqlite3@^9.6.0
- e2e-pos-dual-value.cjs
- sales-invoices.ts
- create-backup.cjs
- sync-server.test.ts
- @vitejs/plugin-react@^1.2.0
- ref_react
- AppError
- @fontsource/inter@^5.2.2
- db.test.ts
- drizzle-kit
- vite-tsconfig-paths@^6.1.1
- transactions.ts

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
- `createTransaction()` --calls--> `evaluateDualValue()`  [EXTRACTED]
  apps/desktop/electron/main/services/transactions.ts → packages/shared/src/dual-value.ts
- `createTransaction()` --calls--> `quoteSale()`  [EXTRACTED]
  apps/desktop/electron/main/services/transactions.ts → packages/shared/src/pos.ts
- `createTransaction()` --calls--> `settlePayments()`  [EXTRACTED]
  apps/desktop/electron/main/services/transactions.ts → packages/shared/src/pos.ts
- `runDownloadOnce()` --calls--> `encodeCursor()`  [EXTRACTED]
  apps/desktop/electron/main/sync/download.ts → packages/shared/src/sync.ts
- `createDb()` --calls--> `AppDatabase`  [EXTRACTED]
  apps/desktop/electron/main/services/customer.test.ts → apps/desktop/electron/main/db/open.ts

## Import Cycles
- None detected.

## Communities (131 total, 26 thin omitted)

### Community 0 - "asset-import.ts"
Cohesion: 0.10
Nodes (30): ASSET_IMPORT_COLUMNS, AssetImportReport, AssetImportRowResult, buildAssetImportTemplate(), Column, COMMON_COLUMNS, CONDITION_MAP, csvCell() (+22 more)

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
Cohesion: 0.07
Nodes (42): devDependencies, autoprefixer@^10.4.16, drizzle-orm@^0.45.4, eslint-plugin-react@^7.37.4, eslint-plugin-react-hooks@^5.2.0, @fontsource/inter@^5.2.2, globals@^6.1.0, @playwright/test@^1.65.0 (+34 more)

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

### Community 15 - "main.ts"
Cohesion: 0.08
Nodes (27): AppInfo, assetDetailWindows, customerTransactionWindows, EnvironmentStatus, gotLock, loadToken(), resellerDetailWindows, SENSITIVE_SETTING_KEYS (+19 more)

### Community 16 - "compilerOptions"
Cohesion: 0.12
Nodes (15): compilerOptions, esModuleInterop, forceConsistentCasingInFileNames, module, moduleResolution, noUncheckedIndexedAccess, outDir, resolveJsonModule (+7 more)

### Community 17 - "fixed-assets.ts"
Cohesion: 0.05
Nodes (70): accumulatedBefore(), addMonths(), annualStraightLine(), bookValue(), buildSchedule(), chargeForPeriod(), DEFAULT_METHOD, DEFAULT_RATE_BP (+62 more)

### Community 18 - "ref_node_crypto"
Cohesion: 0.09
Nodes (15): SyncServerConfig, applyMigrations(), here, MIGRATIONS, openSyncServerDb(), require, createSyncServer(), json() (+7 more)

### Community 19 - "Dashboard.tsx"
Cohesion: 0.09
Nodes (42): api, ApiError, Freshness, OwnerAccount, OwnerSummary, request(), tokenStore, App() (+34 more)

### Community 20 - "sync"
Cohesion: 0.10
Nodes (19): context, dockerfile, interval, retries, start_period, test, timeout, services (+11 more)

### Community 21 - "outbox.ts"
Cohesion: 0.07
Nodes (34): countOutboxEvents(), DeviceIdentity, getOrCreateDeviceIdentity(), identityFilePath(), persist(), readPersisted(), recordStockMovement(), appendOutboxEvent() (+26 more)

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
Cohesion: 0.29
Nodes (9): checkForUpdates(), downloadUpdate(), getUpdateStatus(), installUpdate(), loadAutoUpdater(), onUpdateStatus(), setStatus(), status (+1 more)

### Community 30 - "main/db/open.ts"
Cohesion: 0.08
Nodes (12): applyMigrations(), applySql(), AppOrm, connect(), countOf(), MIGRATIONS, normalizeLegacySchema(), renameColumnIfNeeded() (+4 more)

### Community 31 - "schema.ts"
Cohesion: 0.05
Nodes (37): cashDrawers, cashMovements, categories, customers, customerTransactions, deviceIdentity, expenseRecords, goodsReceiving (+29 more)

### Community 32 - "inventory.ts"
Cohesion: 0.08
Nodes (45): stockOpnameReport(), AuditRecord, listAuditLogs(), logAudit(), addOpnameItem(), approveStockAdjustment(), assertOpnameOpen(), bulkAddOpnameItems() (+37 more)

### Community 33 - "schemas.ts"
Cohesion: 0.05
Nodes (79): assertMoney(), PAYMENT_METHODS, PaymentLine, PaymentMethod, quoteSale(), SaleQuote, Settlement, settlePayments() (+71 more)

### Community 34 - "e2e-f7-prelogin.cjs"
Cohesion: 0.25
Nodes (6): { _electron: electron }, fs, os, path, results, root

### Community 35 - "ResellerCommission.tsx"
Cohesion: 0.08
Nodes (50): BADGE, btn, btnPrimary, ChartEmpty(), ColumnChart(), csvCell(), exportCsv(), FilterBar() (+42 more)

### Community 36 - "e2e-mgmt-acceptance.cjs"
Cohesion: 0.25
Nodes (6): { _electron: electron }, fs, os, path, results, root

### Community 37 - "build"
Cohesion: 0.12
Nodes (16): build, appId, directories, electronDist, electronVersion, files, npmRebuild, nsis (+8 more)

### Community 38 - "auth.ts"
Cohesion: 0.15
Nodes (28): assertNotLocked(), assertPasswordPolicy(), assertPermission(), changePassword(), clearFailures(), failures, hashToken(), issueSession() (+20 more)

### Community 39 - "asset-reports.ts"
Cohesion: 0.08
Nodes (37): asOfReport(), ASSET_REPORT_TYPES, AssetReport, AssetReportType, DISPOSAL_LABEL, disposalReport(), filterAssets(), getAssetReport() (+29 more)

### Community 40 - "ref_node_crypto"
Cohesion: 0.10
Nodes (24): app, backupCfg, config, port, BackupConfig, backupConfigFromEnv(), BackupObject, BackupRunResult (+16 more)

### Community 41 - "src/app.ts"
Cohesion: 0.19
Nodes (17): ADMIN_DASHBOARD_HTML, applyOwnerCors(), handleRequest(), sendHtml(), SyncServerDb, HttpError, readJsonBody(), requireBearerDeviceAuth() (+9 more)

### Community 43 - "supplier.ts"
Cohesion: 0.15
Nodes (24): createSupplier(), createSupplierInvoice(), deactivateSupplier(), generateSupplierCode(), getSupplier(), getSupplierBalance(), getSupplierInvoice(), getSupplierTransaction() (+16 more)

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
Nodes (55): CashDrawerRecord, CashFlow, CashMovementRecord, closeCashDrawer(), DrawerRow, ExpenseRecord, ExpenseRow, getCashDrawer() (+47 more)

### Community 50 - "e2e-unpacked.cjs"
Cohesion: 0.25
Nodes (6): { _electron: electron }, fs, os, path, results, root

### Community 51 - "perf-probe.cjs"
Cohesion: 0.25
Nodes (7): { _electron: electron }, fs, os, path, profile, root, t0

### Community 52 - "src/app.ts"
Cohesion: 0.24
Nodes (9): AppError, activateLicense(), createLicense(), generateLicenseKey(), LicenseRecord, listLicenses(), mapLicense(), maskLicenseKey() (+1 more)

### Community 53 - "fixed-assets.test.ts"
Cohesion: 0.18
Nodes (32): AppError, dateToMillis(), periodOf(), addAssetDocument(), addMaintenance(), assertModifiable(), cleanText(), correctOpeningBalance() (+24 more)

### Community 54 - "steps"
Cohesion: 0.10
Nodes (19): GH_TOKEN, VYAPARA_PUBLISH, jobs, release, name, on, release, permissions (+11 more)

### Community 55 - "superadmin.ts"
Cohesion: 0.16
Nodes (13): ALL_PERMISSIONS, Branding, copyIcon(), copyLogo(), setup(), DEFAULT_BRANDING, ensureSuperadmin(), factoryReset() (+5 more)

### Community 56 - "seed-reports.cjs"
Cohesion: 0.09
Nodes (14): argv, cleanup, crypto, Database, db, dbPath, fs, int() (+6 more)

### Community 57 - "App"
Cohesion: 0.04
Nodes (83): AlertRow, App(), Dashboard(), dayKey(), fmtIDR(), fmtShort(), icons, idr (+75 more)

### Community 58 - "electron"
Cohesion: 0.25
Nodes (7): api, send(), withToken(), { app, BrowserWindow }, fs, electron@^45.3.1, electron

### Community 59 - "src/sync.ts"
Cohesion: 0.06
Nodes (45): DeviceRegisterResponse, DeviceTokenRenewResponse, SyncDownloadResponse, SyncUploadResponse, TransportError, TransportOptions, AuthScope, downloadEvents() (+37 more)

### Community 60 - "ref_react"
Cohesion: 0.09
Nodes (19): Category, KategoriPage(), rootElement, initial, OfflineSync(), phaseLabel(), SyncConnectionPanel(), ReasonRequest (+11 more)

### Community 61 - "customer.ts"
Cohesion: 0.07
Nodes (45): createCustomer(), customerCode(), CustomerRecord, CustomerRow, CustomerTransactionRecord, CustomerTxRow, CustomerWindowDashboard, deactivateCustomer() (+37 more)

### Community 62 - "win"
Cohesion: 0.33
Nodes (6): win, publisherName, artifactName, icon, signtoolOptions, target

### Community 63 - "e2e-supplier-invoice.cjs"
Cohesion: 0.25
Nodes (6): { _electron: electron }, fs, os, path, results, root

### Community 64 - "shot-login-credit.cjs"
Cohesion: 0.33
Nodes (5): { _electron: electron }, fs, os, path, root

### Community 65 - "AppDatabase"
Cohesion: 0.10
Nodes (32): AppDatabase, createDb(), setup(), createDb(), setup(), applyStockMovement(), listStockMovements(), createContext() (+24 more)

### Community 66 - "printer.ts"
Cohesion: 0.10
Nodes (47): clampLimit(), createAssetDetailWindow(), createCustomerTransactionWindow(), createResellerDetailWindow(), createWindow(), isOnline(), licensePersistencePath(), publicUser() (+39 more)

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
Cohesion: 0.12
Nodes (29): addDays(), authenticateOwner(), createOwnerAccount(), dayDiff(), DUMMY_HASH, EventRow, hashOwnerPassword(), listOwnerAccounts() (+21 more)

### Community 73 - "build-installer.mjs"
Cohesion: 0.33
Nodes (4): builderArgs, desktopDir, releaseDir, root

### Community 74 - "ref_fs"
Cohesion: 0.13
Nodes (11): { _electron: electron }, fs, os, path, profile, root, fs, lines (+3 more)

### Community 75 - "dependencies"
Cohesion: 0.20
Nodes (10): dependencies, bcryptjs@^3.0.3, better-sqlite3@^13.2.0, react@^19.3.1, react-dom@^19.3.1, zustand@^5.1.0, better-sqlite3, react (+2 more)

### Community 76 - "e2e-superadmin.cjs"
Cohesion: 0.25
Nodes (6): { _electron: electron }, fs, os, path, results, root

### Community 77 - "assetShared.tsx"
Cohesion: 0.10
Nodes (72): dateText(), dateTimeText(), KpiCard(), kpiIcons, money(), Panel(), todayIso(), vyaparaApi() (+64 more)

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
Nodes (22): AdminPermissionRecord, AdminRoleRecord, AdminUserRecord, countActiveSuperadmins(), createRole(), createUser(), deactivateRole(), deactivateUser() (+14 more)

### Community 89 - "nowIso"
Cohesion: 0.30
Nodes (15): requireAdminToken(), addHoursIso(), nowIso(), randomToken(), safeEqualHex(), sha256Hex(), authenticateBearerToken(), AuthenticatedDevice (+7 more)

### Community 90 - "steps"
Cohesion: 0.12
Nodes (16): jobs, verify, name, on, pull_request, push, branches, branches (+8 more)

### Community 91 - "procurement.ts"
Cohesion: 0.10
Nodes (26): cancelPurchaseOrder(), createPurchaseOrder(), createPurchaseReturn(), getGoodsReceiving(), getPurchaseHistory(), getPurchaseOrder(), getPurchaseReturn(), GoodsReceivingItemRecord (+18 more)

### Community 92 - "e2e-license.cjs"
Cohesion: 0.17
Nodes (9): crypto, DB, { _electron: electron }, fs, os, path, results, root (+1 more)

### Community 94 - "ref_os"
Cohesion: 0.15
Nodes (10): { _electron: electron }, fs, os, path, root, { _electron: electron }, fs, os (+2 more)

### Community 96 - "e2e-debug-pos.cjs"
Cohesion: 0.29
Nodes (6): { _electron: electron }, fs, os, path, profile, root

### Community 97 - "ref_vitest"
Cohesion: 0.18
Nodes (8): clearSyncCredentials(), credsPath(), loadSyncCredentials(), saveSyncCredentials(), SyncCredentials, userDataDir, desktopSrc, sharedSrc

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
Nodes (66): aggregateByReseller(), assertCommissionEditable(), cancelCommission(), cashAccountFor(), chooseGranularity(), COMMISSION_STATUSES, commissionById(), commissionByInvoice() (+58 more)

### Community 105 - "stress-4.5.test.ts"
Cohesion: 0.18
Nodes (5): adminId(), createSale(), makeDb(), seedProduct(), { state }

### Community 107 - "ref_os"
Cohesion: 0.11
Nodes (15): { chromium }, path, { _electron: electron }, path, root, { _electron: electron }, fs, os (+7 more)

### Community 108 - "sync-engine.test.ts"
Cohesion: 0.09
Nodes (50): SyncOutboxStatus, createSyncCoordinator(), clearTimer(), ensureToken(), refreshCounts(), runCycle(), schedule(), setPhase() (+42 more)

### Community 109 - "seed-demo.mjs"
Cohesion: 0.22
Nodes (9): byDevice, DEVICES, METHODS, now, pick(), PRODUCTS, rand(), stock (+1 more)

### Community 110 - "ref_node_crypto"
Cohesion: 0.17
Nodes (8): db, email, now, role, user, privPem, { publicKey, privateKey }, pubPem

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

### Community 118 - "e2e-pos-dual-value.cjs"
Cohesion: 0.22
Nodes (7): checks, { _electron: electron }, fs, os, path, profile, root

### Community 119 - "sales-invoices.ts"
Cohesion: 0.13
Nodes (25): assertInvoiceValues(), ensureSalesInvoice(), getSalesInvoiceByTransaction(), invoiceNumber(), listSalesInvoices(), readInvoice(), SalesInvoiceRecord, updateSalesInvoice() (+17 more)

### Community 120 - "create-backup.cjs"
Cohesion: 0.12
Nodes (8): VyaparaDatabase, crypto, Database, db, fs, OUTPUT_PATH, path, bcryptjs

### Community 121 - "sync-server.test.ts"
Cohesion: 0.48
Nodes (6): download(), json(), makeEvent(), register(), salePayload(), upload()

### Community 124 - "ref_react"
Cohesion: 0.07
Nodes (40): Customer(), CustomerRecord, CustomerPaymentDialog(), digits(), fifo(), fmtInput(), METHODS, money() (+32 more)

### Community 128 - "AppError"
Cohesion: 0.23
Nodes (11): CatalogCategory, CatalogUnit, createCategory(), createUnit(), deleteCategory(), deleteUnit(), normDescription(), normName() (+3 more)

### Community 130 - "@fontsource/inter@^5.2.2"
Cohesion: 0.20
Nodes (6): @fontsource/inter@^5.2.2, @neondatabase/serverless@^1.2.0, postcss@^8.4.33, @fontsource/inter, postcss, @neondatabase/serverless

### Community 132 - "db.test.ts"
Cohesion: 0.09
Nodes (17): openAppDatabase(), getDb(), assertIntegrity(), backupDatabase(), restoreDatabase(), custTxns, Database, db (+9 more)

### Community 139 - "transactions.ts"
Cohesion: 0.13
Nodes (18): creditSale(), transact(), sell(), getSettings(), readValue(), StoreSettings, updateSettings(), assertQuantity() (+10 more)

## Knowledge Gaps
- **2 isolated node(s):** `RFC-4180`, `./tsconfig.json`
  These have ≤1 connection - possible missing edges. (Counts symbols only; 1061 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **26 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `loadAutoUpdater()` connect `createWindow` to `desktop/package.json`?**
  _High betweenness centrality (0.079) - this node is a cross-community bridge._
- **What connects `RFC-4180`, `./tsconfig.json` to the rest of the system?**
  _2 weakly-connected nodes found - possible missing edges._
- **Should `asset-import.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.09879032258064516 - nodes in this community are weakly interconnected._
- **Why does `electron-updater` connect `desktop/package.json` to `createWindow`?**
  _High betweenness centrality (0.079) - this node is a cross-community bridge._
- **Should `web/package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.08387096774193549 - nodes in this community are weakly interconnected._
- **Why does `electron` connect `electron` to `ref_vitest`, `printer.ts`, `credentials.ts`, `package.json`, `main.ts`, `createWindow`?**
  _High betweenness centrality (0.065) - this node is a cross-community bridge._
- **Should `compilerOptions` be split into smaller, more focused modules?**
  _Cohesion score 0.10526315789473684 - nodes in this community are weakly interconnected._