# Graph Report - VYAPARA POS Windows Desktop hybird  (2026-12-07)

## Corpus Check
- 286 files · ~353,304 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 30 file(s) not represented in the graph (top: .pid 8, .csv 5, (none) 3)

## Summary
- 2699 nodes · 6224 edges · 160 communities (126 shown, 34 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 21 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `e42ce51a`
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
- workspaces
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
- AppDatabase
- sql.d.ts
- supplier.ts
- createSettlement
- e2e-loyalty.cjs
- license.ts
- e2e-procurement.cjs
- reports.ts
- e2e-unpacked.cjs
- perf-probe.cjs
- safety.ts
- depreciation.ts
- steps
- store.ts
- seed-reports.cjs
- App
- customer.ts
- src/sync.ts
- reseller-commission.test.ts
- StockOpname.tsx
- win
- e2e-supplier-invoice.cjs
- AppError
- Reports.tsx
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
- HttpError
- steps
- procurement.ts
- e2e-license.cjs
- ref_path
- globals@^6.1.0
- ref_playwright
- transactions.ts
- @types/react@^19.3.0
- shot-assets.cjs
- catalog.ts
- @playwright/test@^1.65.0
- e2e-piutang.cjs
- reseller-commission.ts
- typescript-eslint@^8.24.1
- licenses.ts
- sync/credentials.ts
- ref_os
- coordinator.ts
- seed-demo.mjs
- create-superadmin.mjs
- e2e-reseller-commission.cjs
- e2e-customer-payment.cjs
- import-export.ts
- requestJson
- @types/react-dom@^19.3.0
- pos.ts
- sync-engine.test.ts
- e2e-pos-dual-value.cjs
- shot-panduan-lengkap.cjs
- create-backup.cjs
- useAuth
- verify3.cjs
- CustomerPaymentDialog.tsx
- e2e-shot-pos.cjs
- sync-server.test.ts
- shot-panduan-singkat.cjs
- logAudit
- nowIso
- @fontsource/inter@^5.2.2
- superadmin.ts
- verify2.cjs
- drizzle-kit
- devDependencies
- sales-invoices.ts
- eslint-plugin-react@^7.37.4
- vite-tsconfig-paths@^6.1.1
- schemas.test.ts
- electron
- @tailwindcss/vite@^4.3.5
- db.test.ts
- credentials.ts
- typescript@^5.9.3
- inbound.ts
- fixed-assets.test.ts
- logger.ts
- createWindow
- evaluateDualValue
- VyaparaDatabase
- e2e-debug-pos.cjs
- eslint@^9.21.2
- eslint-plugin-react-hooks@^5.2.0
- OfflineSync.tsx
- @types/babel__core@^7.20.5
- @types/better-sqlite3@^9.6.0
- @types/node@^22.13.1
- @types/react@^19.3.0
- typescript-eslint@^8.24.1
- unbuild@^3.0.1

## God Nodes (most connected - your core abstractions)
1. `AppError` - 165 edges
2. `AppDatabase` - 91 edges
3. `createWindow()` - 73 edges
4. `useAuth` - 49 edges
5. `logAudit()` - 38 edges
6. `setupAdmin()` - 37 edges
7. `vyaparaApi()` - 34 edges
8. `money()` - 33 edges
9. `App()` - 31 edges
10. `handleRequest()` - 31 edges

## Surprising Connections (you probably didn't know these)
- `assertInvoiceValues()` --calls--> `evaluateDualValue()`  [EXTRACTED]
  apps/desktop/electron/main/services/sales-invoices.ts → packages/shared/src/dual-value.ts
- `createTransaction()` --calls--> `quoteSale()`  [EXTRACTED]
  apps/desktop/electron/main/services/transactions.ts → packages/shared/src/pos.ts
- `createTransaction()` --calls--> `settlePayments()`  [EXTRACTED]
  apps/desktop/electron/main/services/transactions.ts → packages/shared/src/pos.ts
- `runDownloadOnce()` --calls--> `encodeCursor()`  [EXTRACTED]
  apps/desktop/electron/main/sync/download.ts → packages/shared/src/sync.ts
- `POS()` --calls--> `commissionFromNet()`  [EXTRACTED]
  apps/desktop/src/POS.tsx → packages/shared/src/dual-value.ts

## Import Cycles
- None detected.

## Communities (160 total, 34 thin omitted)

### Community 0 - "asset-import.ts"
Cohesion: 0.09
Nodes (32): ASSET_IMPORT_COLUMNS, AssetImportReport, AssetImportRowResult, buildAssetImportTemplate(), Column, COMMON_COLUMNS, CONDITION_MAP, csvCell() (+24 more)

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

### Community 8 - "workspaces"
Cohesion: 0.67
Nodes (3): workspaces, nohoist, packages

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
Cohesion: 0.03
Nodes (11): AppInfo, assetDetailWindows, customerTransactionWindows, EnvironmentStatus, gotLock, resellerDetailWindows, SENSITIVE_SETTING_KEYS, TransactionCreateSchema (+3 more)

### Community 16 - "compilerOptions"
Cohesion: 0.12
Nodes (15): compilerOptions, esModuleInterop, forceConsistentCasingInFileNames, module, moduleResolution, noUncheckedIndexedAccess, outDir, resolveJsonModule (+7 more)

### Community 17 - "fixed-assets.ts"
Cohesion: 0.05
Nodes (43): DEFAULT_RATE_BP, DEFAULT_USEFUL_LIFE_MONTHS, DEPRECIATION_METHODS, ScheduleRow, ASSET_CONDITIONS, ASSET_JOURNAL_SOURCE, ASSET_ORIGINS, ASSET_STATUSES (+35 more)

### Community 18 - "ref_node_crypto"
Cohesion: 0.08
Nodes (17): SyncServerConfig, applyMigrations(), here, MIGRATIONS, openSyncServerDb(), require, createSyncServer(), json() (+9 more)

### Community 19 - "Dashboard.tsx"
Cohesion: 0.06
Nodes (47): ErrorBoundary, ErrorBoundaryProps, ErrorBoundaryState, rootElement, reportRendererError(), api, ApiError, Freshness (+39 more)

### Community 20 - "sync"
Cohesion: 0.10
Nodes (19): context, dockerfile, interval, retries, start_period, test, timeout, services (+11 more)

### Community 21 - "outbox.ts"
Cohesion: 0.09
Nodes (21): countOutboxEvents(), AppendOutboxInput, eventPayloadSchemas, isoDateSchema, listOutboxEvents(), mapRow(), markOutboxAcknowledged(), markOutboxConflict() (+13 more)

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
Cohesion: 0.14
Nodes (23): buildConflictRecord(), detectConcurrentUpdate(), detectConflictForEvent(), detectDuplicateEvent(), detectOutOfOrderEvent(), detectStaleVersion(), getEntityVersion(), classifyConflict() (+15 more)

### Community 29 - "createWindow"
Cohesion: 0.29
Nodes (9): checkForUpdates(), downloadUpdate(), getUpdateStatus(), installUpdate(), loadAutoUpdater(), onUpdateStatus(), setStatus(), status (+1 more)

### Community 30 - "main/db/open.ts"
Cohesion: 0.07
Nodes (15): AppDatabaseOptions, applyMigrations(), applySql(), AppOrm, connect(), countOf(), hasPendingMigrationsOnExistingData(), migrate() (+7 more)

### Community 31 - "schema.ts"
Cohesion: 0.05
Nodes (37): cashDrawers, cashMovements, categories, customers, customerTransactions, deviceIdentity, expenseRecords, goodsReceiving (+29 more)

### Community 32 - "inventory.ts"
Cohesion: 0.10
Nodes (38): logAudit(), addOpnameItem(), assertOpnameOpen(), bulkAddOpnameItems(), cancelStockOpname(), completeStockOpname(), createStockOpname(), generateOpnameNumber() (+30 more)

### Community 33 - "schemas.ts"
Cohesion: 0.05
Nodes (73): AuthChangePasswordSchema, AuthTokenSchema, BestSellingQuerySchema, CashDrawerCloseSchema, CashDrawerOpenSchema, CashDrawerQuerySchema, CashierPerformanceQuerySchema, CashMovementsQuerySchema (+65 more)

### Community 34 - "e2e-f7-prelogin.cjs"
Cohesion: 0.25
Nodes (6): { _electron: electron }, fs, os, path, results, root

### Community 35 - "ResellerCommission.tsx"
Cohesion: 0.09
Nodes (36): BADGE, btn, btnPrimary, ChartEmpty(), ColumnChart(), csvCell(), FilterBar(), Filters (+28 more)

### Community 36 - "e2e-mgmt-acceptance.cjs"
Cohesion: 0.25
Nodes (6): { _electron: electron }, fs, os, path, results, root

### Community 37 - "build"
Cohesion: 0.12
Nodes (16): build, appId, directories, electronDist, electronVersion, files, npmRebuild, nsis (+8 more)

### Community 38 - "auth.ts"
Cohesion: 0.18
Nodes (25): assertNotLocked(), assertPasswordPolicy(), assertPermission(), changePassword(), clearFailures(), failures, hashToken(), issueSession() (+17 more)

### Community 39 - "asset-reports.ts"
Cohesion: 0.11
Nodes (30): asOfReport(), ASSET_REPORT_TYPES, AssetReport, AssetReportType, DISPOSAL_LABEL, disposalReport(), filterAssets(), getAssetReport() (+22 more)

### Community 40 - "ref_node_crypto"
Cohesion: 0.10
Nodes (24): app, backupCfg, config, port, BackupConfig, backupConfigFromEnv(), BackupObject, BackupRunResult (+16 more)

### Community 41 - "AppDatabase"
Cohesion: 0.09
Nodes (32): AppDatabase, setup(), createDb(), setup(), listStockMovements(), setup(), assertReference(), assertUnique() (+24 more)

### Community 43 - "supplier.ts"
Cohesion: 0.12
Nodes (26): createContext(), createSupplier(), createSupplierInvoice(), deactivateSupplier(), generateSupplierCode(), getSupplier(), getSupplierBalance(), getSupplierInvoice() (+18 more)

### Community 44 - "createSettlement"
Cohesion: 0.16
Nodes (19): assertCommissionEditable(), cancelCommission(), cashAccountFor(), commissionById(), commissionByInvoice(), commissionPaidAmount(), createSettlement(), ensureReseller() (+11 more)

### Community 45 - "e2e-loyalty.cjs"
Cohesion: 0.25
Nodes (6): { _electron: electron }, fs, os, path, results, root

### Community 46 - "license.ts"
Cohesion: 0.19
Nodes (20): DeviceIdentity, getOrCreateDeviceIdentity(), identityFilePath(), persist(), readPersisted(), activateLicense(), ActivationResult, getLicenseStatus() (+12 more)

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

### Community 52 - "safety.ts"
Cohesion: 0.13
Nodes (22): openAppDatabase(), fileIsIntact(), findLatestGoodSnapshot(), isIntact(), listSnapshots(), localDate(), prune(), replaceDatabaseWithSnapshot() (+14 more)

### Community 53 - "depreciation.ts"
Cohesion: 0.21
Nodes (21): accumulatedBefore(), addMonths(), annualStraightLine(), bookValue(), buildSchedule(), chargeForPeriod(), DEFAULT_METHOD, depreciableAmount() (+13 more)

### Community 54 - "steps"
Cohesion: 0.10
Nodes (19): GH_TOKEN, VYAPARA_PUBLISH, jobs, release, name, on, release, permissions (+11 more)

### Community 55 - "store.ts"
Cohesion: 0.18
Nodes (20): SyncConnectionInfo, SyncEnrollInput, getSyncState(), listUploadCandidates(), markOutboxAck(), markOutboxRetryable(), markOutboxSyncingBatch(), markOutboxTerminal() (+12 more)

### Community 56 - "seed-reports.cjs"
Cohesion: 0.09
Nodes (14): argv, cleanup, crypto, Database, db, dbPath, fs, int() (+6 more)

### Community 57 - "App"
Cohesion: 0.06
Nodes (59): AlertRow, App(), Dashboard(), dayKey(), fmtIDR(), fmtShort(), icons, idr (+51 more)

### Community 58 - "customer.ts"
Cohesion: 0.07
Nodes (45): createCustomer(), customerCode(), CustomerRecord, CustomerRow, CustomerTransactionRecord, CustomerTxRow, CustomerWindowDashboard, deactivateCustomer() (+37 more)

### Community 59 - "src/sync.ts"
Cohesion: 0.08
Nodes (36): DeviceRegisterResponse, DeviceTokenRenewResponse, SyncDownloadResponse, SyncUploadResponse, TransportError, TransportOptions, ADMIN_DASHBOARD_HTML, SyncServerDb (+28 more)

### Community 60 - "reseller-commission.test.ts"
Cohesion: 0.17
Nodes (16): aggregateByReseller(), chooseGranularity(), getCommissionDashboard(), getResellerDetail(), getResellerPerformance(), getResellerProfitability(), LEDGER_ACCOUNTS, listCommissions() (+8 more)

### Community 61 - "StockOpname.tsx"
Cohesion: 0.19
Nodes (12): kpiIcons, fmtDate(), idr(), isOpen(), Opname, OpnameItem, OpnameValuation, Product (+4 more)

### Community 62 - "win"
Cohesion: 0.33
Nodes (6): win, publisherName, artifactName, icon, signtoolOptions, target

### Community 63 - "e2e-supplier-invoice.cjs"
Cohesion: 0.25
Nodes (6): { _electron: electron }, fs, os, path, results, root

### Community 64 - "AppError"
Cohesion: 0.22
Nodes (14): AppError, applyStockMovement(), approveStockAdjustment(), createStockAdjustment(), getCurrentStock(), getStockAdjustment(), recordStockMovement(), appendOutboxEvent() (+6 more)

### Community 65 - "Reports.tsx"
Cohesion: 0.11
Nodes (18): BestSellingRow, CashierRow, ExpenseRow, GrossProfitRow, paymentMethodLabel(), PrintDocument, PrintDraft, PurchaseRow (+10 more)

### Community 66 - "printer.ts"
Cohesion: 0.17
Nodes (33): AssetDetail, buildAssetCardHtml(), buildCommissionSettlementHtml(), buildCustomerPaymentHtml(), buildDeliveryOrderDotMatrixHtml(), buildInvoiceHtml(), buildPrintPreviewHtml(), buildReceiptHtml() (+25 more)

### Community 67 - "e2e-smoke.cjs"
Cohesion: 0.22
Nodes (7): { _electron: electron }, fs, os, path, profile, results, root

### Community 68 - "assets.d.ts"
Cohesion: 0.29
Nodes (6): *.ico, *.jpeg, *.jpg, *.png, *.svg, *.webp

### Community 69 - "helpers/app.ts"
Cohesion: 0.20
Nodes (18): ADMIN_CREDENTIALS, AppFixture, AppInfo, authenticateViaIpc(), BridgeMethod, callBridge(), createTestProduct(), IpcResult (+10 more)

### Community 70 - "xlsx.ts"
Cohesion: 0.24
Nodes (14): buildXlsx(), buildZip(), cellXml(), columnLetter(), crc32(), CRC_TABLE, dosDateTime(), stripControlChars() (+6 more)

### Community 71 - "e2e-purchase-return.cjs"
Cohesion: 0.25
Nodes (6): { _electron: electron }, fs, os, path, results, root

### Community 72 - "owner.ts"
Cohesion: 0.11
Nodes (30): addDays(), authenticateOwner(), createOwnerAccount(), dayDiff(), DUMMY_HASH, EventRow, hashOwnerPassword(), listOwnerAccounts() (+22 more)

### Community 73 - "services/sync.ts"
Cohesion: 0.16
Nodes (14): AuthScope, downloadEvents(), ExistingEventRow, ingestEventsBatch(), UploadEventInput, validateEventBusiness(), decodeCursor(), encodeCursor() (+6 more)

### Community 74 - "ref_fs"
Cohesion: 0.14
Nodes (10): { _electron: electron }, fs, os, path, root, fs, lines, replacement (+2 more)

### Community 75 - "dependencies"
Cohesion: 0.15
Nodes (16): dependencies, bcryptjs@^3.0.3, better-sqlite3@^13.2.0, react@^19.3.1, react-dom@^19.3.1, zustand@^5.1.0, tailwindcss@^4.3.5, better-sqlite3 (+8 more)

### Community 76 - "e2e-superadmin.cjs"
Cohesion: 0.25
Nodes (6): { _electron: electron }, fs, os, path, results, root

### Community 77 - "assetShared.tsx"
Cohesion: 0.09
Nodes (84): dateText(), dateTimeText(), exportCsv(), KpiCard(), money(), Panel(), StatusBadge(), todayIso() (+76 more)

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

### Community 89 - "HttpError"
Cohesion: 0.26
Nodes (11): applyOwnerCors(), handleRequest(), sendHtml(), HttpError, readJsonBody(), requireBearerDeviceAuth(), sendError(), sendJson() (+3 more)

### Community 90 - "steps"
Cohesion: 0.12
Nodes (16): jobs, verify, name, on, pull_request, push, branches, branches (+8 more)

### Community 91 - "procurement.ts"
Cohesion: 0.10
Nodes (26): cancelPurchaseOrder(), createPurchaseOrder(), createPurchaseReturn(), getGoodsReceiving(), getPurchaseHistory(), getPurchaseOrder(), getPurchaseReturn(), GoodsReceivingItemRecord (+18 more)

### Community 92 - "e2e-license.cjs"
Cohesion: 0.17
Nodes (9): crypto, DB, { _electron: electron }, fs, os, path, results, root (+1 more)

### Community 94 - "ref_path"
Cohesion: 0.12
Nodes (13): { app, nativeImage }, fs, path, { app, BrowserWindow }, fs, input, output, path (+5 more)

### Community 96 - "ref_playwright"
Cohesion: 0.14
Nodes (10): { chromium }, path, { _electron: electron }, path, root, { _electron: electron }, fs, os (+2 more)

### Community 97 - "transactions.ts"
Cohesion: 0.13
Nodes (18): creditSale(), transact(), sell(), getSettings(), readValue(), StoreSettings, updateSettings(), assertQuantity() (+10 more)

### Community 99 - "shot-assets.cjs"
Cohesion: 0.22
Nodes (7): { _electron: electron }, fs, os, outDir, path, profile, root

### Community 100 - "catalog.ts"
Cohesion: 0.23
Nodes (11): CatalogCategory, CatalogUnit, createCategory(), createUnit(), deleteCategory(), deleteUnit(), normDescription(), normName() (+3 more)

### Community 102 - "e2e-piutang.cjs"
Cohesion: 0.25
Nodes (6): { _electron: electron }, fs, os, path, results, root

### Community 103 - "reseller-commission.ts"
Cohesion: 0.08
Nodes (33): cancelSettlement(), COMMISSION_STATUSES, CommissionDashboard, CommissionFilters, CommissionJoinedRow, CommissionListRow, CommissionRow, CommissionStatus (+25 more)

### Community 105 - "licenses.ts"
Cohesion: 0.24
Nodes (9): AppError, activateLicense(), createLicense(), generateLicenseKey(), LicenseRecord, listLicenses(), mapLicense(), maskLicenseKey() (+1 more)

### Community 106 - "sync/credentials.ts"
Cohesion: 0.18
Nodes (10): clearSyncCredentials(), credsPath(), loadSyncCredentials(), saveSyncCredentials(), SyncCredentials, userDataDir, builderArgs, desktopDir (+2 more)

### Community 107 - "ref_os"
Cohesion: 0.15
Nodes (10): { _electron: electron }, fs, os, path, root, { _electron: electron }, fs, os (+2 more)

### Community 108 - "coordinator.ts"
Cohesion: 0.35
Nodes (12): createSyncCoordinator(), clearTimer(), ensureToken(), refreshCounts(), runCycle(), schedule(), setPhase(), startPeriodic() (+4 more)

### Community 109 - "seed-demo.mjs"
Cohesion: 0.22
Nodes (9): byDevice, DEVICES, METHODS, now, pick(), PRODUCTS, rand(), stock (+1 more)

### Community 110 - "create-superadmin.mjs"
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

### Community 114 - "requestJson"
Cohesion: 0.38
Nodes (6): classifyHttpError(), joinUrl(), readJsonLimited(), registerDeviceTransport(), requestJson(), SyncTransportError

### Community 116 - "pos.ts"
Cohesion: 0.36
Nodes (8): assertMoney(), PAYMENT_METHODS, PaymentLine, PaymentMethod, quoteSale(), SaleQuote, Settlement, settlePayments()

### Community 117 - "sync-engine.test.ts"
Cohesion: 0.12
Nodes (17): SyncOutboxStatus, DownloadRunResult, runDownloadOnce(), InboundEvent, getDownloadCursor(), recoverStaleSyncingOutbox(), setDownloadCursor(), adminId() (+9 more)

### Community 118 - "e2e-pos-dual-value.cjs"
Cohesion: 0.22
Nodes (7): checks, { _electron: electron }, fs, os, path, profile, root

### Community 119 - "shot-panduan-lengkap.cjs"
Cohesion: 0.22
Nodes (8): DUMP, dumpLines, { _electron: electron }, fs, os, outDir, path, root

### Community 120 - "create-backup.cjs"
Cohesion: 0.18
Nodes (6): crypto, Database, db, fs, OUTPUT_PATH, path

### Community 121 - "useAuth"
Cohesion: 0.06
Nodes (40): AuthState, useAuth, User, UserRole, CatalogPage(), Category, Unit, Finance() (+32 more)

### Community 122 - "verify3.cjs"
Cohesion: 0.33
Nodes (5): customerCols, customers, Database, db, receivables

### Community 124 - "CustomerPaymentDialog.tsx"
Cohesion: 0.13
Nodes (23): Customer(), CustomerRecord, CustomerPaymentDialog(), digits(), fifo(), fmtInput(), METHODS, money() (+15 more)

### Community 125 - "e2e-shot-pos.cjs"
Cohesion: 0.29
Nodes (6): { _electron: electron }, fs, os, path, profile, root

### Community 126 - "sync-server.test.ts"
Cohesion: 0.48
Nodes (6): download(), json(), makeEvent(), register(), salePayload(), upload()

### Community 127 - "shot-panduan-singkat.cjs"
Cohesion: 0.29
Nodes (6): { _electron: electron }, fs, os, outDir, path, root

### Community 128 - "logAudit"
Cohesion: 0.26
Nodes (22): dateToMillis(), periodOf(), addAssetDocument(), addMaintenance(), assertModifiable(), cleanText(), correctOpeningBalance(), disposeAsset() (+14 more)

### Community 129 - "nowIso"
Cohesion: 0.30
Nodes (15): requireAdminToken(), addHoursIso(), nowIso(), randomToken(), safeEqualHex(), sha256Hex(), authenticateBearerToken(), AuthenticatedDevice (+7 more)

### Community 130 - "@fontsource/inter@^5.2.2"
Cohesion: 0.20
Nodes (6): @fontsource/inter@^5.2.2, @neondatabase/serverless@^1.2.0, postcss@^8.4.33, @fontsource/inter, postcss, @neondatabase/serverless

### Community 131 - "superadmin.ts"
Cohesion: 0.09
Nodes (18): ReceiptPayload, PrintCallback, printWindows, receipt, ALL_PERMISSIONS, Branding, copyIcon(), copyLogo() (+10 more)

### Community 132 - "verify2.cjs"
Cohesion: 0.33
Nodes (5): custTxns, Database, db, receivables, txns

### Community 134 - "devDependencies"
Cohesion: 0.09
Nodes (23): devDependencies, autoprefixer@^10.4.16, drizzle-orm@^0.45.4, @fontsource/inter@^5.2.2, globals@^6.1.0, @playwright/test@^1.65.0, postcss@^8.4.33, prettier@^3.5.3 (+15 more)

### Community 135 - "sales-invoices.ts"
Cohesion: 0.39
Nodes (8): assertInvoiceValues(), ensureSalesInvoice(), getSalesInvoiceByTransaction(), invoiceNumber(), listSalesInvoices(), readInvoice(), SalesInvoiceRecord, updateSalesInvoice()

### Community 138 - "schemas.test.ts"
Cohesion: 0.17
Nodes (11): AuthLoginSchema, AuthSetupSchema, ipcFail(), ipcOk(), PaymentLineSchema, PERMISSIONS, ProductCreateSchema, ProductUpdateSchema (+3 more)

### Community 139 - "electron"
Cohesion: 0.25
Nodes (7): api, send(), withToken(), { app, BrowserWindow }, fs, electron@^45.3.1, electron

### Community 141 - "db.test.ts"
Cohesion: 0.39
Nodes (3): assertIntegrity(), backupDatabase(), restoreDatabase()

### Community 142 - "credentials.ts"
Cohesion: 0.46
Nodes (6): clearSyncCredentials(), credsEncPath(), credsPath(), loadSyncCredentials(), saveSyncCredentials(), SyncCredentials

### Community 144 - "inbound.ts"
Cohesion: 0.19
Nodes (22): upsertEntityVersion(), makeDb(), applyAutoResolution(), createConflictRecord(), insertConflictHistory(), updateConflictStatus(), applyBusinessEvent(), applyCustomerPayment() (+14 more)

### Community 145 - "fixed-assets.test.ts"
Cohesion: 0.16
Nodes (17): isValidPeriod(), assertPeriodNotFuture(), ASSET_ACCOUNTS, eligibleRows(), getAssetDashboard(), listAssets(), listMaintenance(), listPurchaseInvoiceLines() (+9 more)

### Community 146 - "logger.ts"
Cohesion: 0.47
Nodes (4): getLogDirectory(), installFileLogger(), rotateIfNeeded(), writeLog()

### Community 147 - "createWindow"
Cohesion: 0.15
Nodes (16): attachCrashRecovery(), clampLimit(), createAssetDetailWindow(), createCustomerTransactionWindow(), createResellerDetailWindow(), createWindow(), isOnline(), licensePersistencePath() (+8 more)

### Community 148 - "evaluateDualValue"
Cohesion: 0.46
Nodes (6): commissionFromNet(), DualValueMode, DualValueResult, evaluateDualValue(), rp(), toRupiahInt()

### Community 150 - "e2e-debug-pos.cjs"
Cohesion: 0.29
Nodes (6): { _electron: electron }, fs, os, path, profile, root

### Community 153 - "OfflineSync.tsx"
Cohesion: 0.47
Nodes (4): initial, OfflineSync(), phaseLabel(), SyncConnectionPanel()

## Knowledge Gaps
- **2 isolated node(s):** `RFC-4180`, `./tsconfig.json`
  These have ≤1 connection - possible missing edges. (Counts symbols only; 1136 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **34 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `electron` connect `electron` to `printer.ts`, `superadmin.ts`, `sync/credentials.ts`, `dependencies`, `credentials.ts`, `main.ts`, `createWindow`, `createWindow`, `ref_path`?**
  _High betweenness centrality (0.052) - this node is a cross-community bridge._
- **What connects `RFC-4180`, `./tsconfig.json` to the rest of the system?**
  _2 weakly-connected nodes found - possible missing edges._
- **Should `asset-import.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.09090909090909091 - nodes in this community are weakly interconnected._
- **Why does `useAuth` connect `useAuth` to `Reports.tsx`, `ResellerCommission.tsx`, `assetShared.tsx`, `App`, `CustomerPaymentDialog.tsx`, `StockOpname.tsx`?**
  _High betweenness centrality (0.045) - this node is a cross-community bridge._
- **Should `web/package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.08387096774193549 - nodes in this community are weakly interconnected._
- **Why does `loadAutoUpdater()` connect `createWindow` to `desktop/package.json`?**
  _High betweenness centrality (0.040) - this node is a cross-community bridge._
- **Should `compilerOptions` be split into smaller, more focused modules?**
  _Cohesion score 0.10526315789473684 - nodes in this community are weakly interconnected._