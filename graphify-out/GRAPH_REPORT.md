# Graph Report - VYAPARA POS Windows Desktop hybird  (2026-12-06)

## Corpus Check
- 285 files · ~353,134 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 30 file(s) not represented in the graph (top: .pid 8, .csv 5, (none) 3)

## Summary
- 2698 nodes · 6216 edges · 153 communities (123 shown, 30 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 21 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `d2e60899`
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
- AppDatabase
- asset-reports.ts
- ref_node_crypto
- ref_vitest
- sql.d.ts
- supplier.ts
- ErrorBoundary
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
- ref_node_fs
- StockOpname.tsx
- win
- e2e-supplier-invoice.cjs
- periodOf
- Reports.tsx
- printer.ts
- e2e-smoke.cjs
- assets.d.ts
- helpers/app.ts
- xlsx.ts
- e2e-purchase-return.cjs
- owner.ts
- applyMigrations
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
- shot-manual2.cjs
- @playwright/test@^1.65.0
- e2e-piutang.cjs
- reseller-commission.ts
- typescript-eslint@^8.24.1
- stress-4.5.test.ts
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
- printer.test.ts
- verify2.cjs
- drizzle-kit
- devDependencies
- globals@^6.1.0
- eslint-plugin-react@^7.37.4
- vite-tsconfig-paths@^6.1.1
- schemas.test.ts
- tailwindcss@^4.3.5
- @tailwindcss/vite@^4.3.5
- @types/react-dom@^19.3.0
- credentials.ts
- typescript@^5.9.3
- inbound.ts
- fixed-assets.test.ts
- logger.ts
- createWindow
- vite@^8.3.8
- vitest@^5.1.0
- migrate
- OfflineSync.tsx
- build-installer.mjs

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
- `createTransaction()` --calls--> `quoteSale()`  [EXTRACTED]
  apps/desktop/electron/main/services/transactions.ts → packages/shared/src/pos.ts
- `createTransaction()` --calls--> `settlePayments()`  [EXTRACTED]
  apps/desktop/electron/main/services/transactions.ts → packages/shared/src/pos.ts
- `runDownloadOnce()` --calls--> `encodeCursor()`  [EXTRACTED]
  apps/desktop/electron/main/sync/download.ts → packages/shared/src/sync.ts
- `assertInvoiceValues()` --calls--> `evaluateDualValue()`  [EXTRACTED]
  apps/desktop/electron/main/services/sales-invoices.ts → packages/shared/src/dual-value.ts
- `createTransaction()` --calls--> `evaluateDualValue()`  [EXTRACTED]
  apps/desktop/electron/main/services/transactions.ts → packages/shared/src/dual-value.ts

## Import Cycles
- None detected.

## Communities (153 total, 30 thin omitted)

### Community 0 - "asset-import.ts"
Cohesion: 0.10
Nodes (28): ASSET_IMPORT_COLUMNS, AssetImportReport, AssetImportRowResult, buildAssetImportTemplate(), Column, COMMON_COLUMNS, CONDITION_MAP, csvCell() (+20 more)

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
Cohesion: 0.12
Nodes (16): drizzle-orm@^0.45.4, postcss@^8.4.33, @types/babel__core@^7.20.5, @types/better-sqlite3@^9.6.0, unbuild@^3.0.1, drizzle-orm, postcss, @types/better-sqlite3 (+8 more)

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
Cohesion: 0.06
Nodes (38): periodEndDate(), usefulLifeFromRate(), ASSET_CONDITIONS, ASSET_JOURNAL_SOURCE, ASSET_ORIGINS, ASSET_STATUSES, AssetCategoryRecord, AssetDashboard (+30 more)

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
Cohesion: 0.08
Nodes (28): countOutboxEvents(), recordStockMovement(), appendOutboxEvent(), AppendOutboxInput, eventPayloadSchemas, isoDateSchema, listOutboxEvents(), mapRow() (+20 more)

### Community 22 - "superadmin-crud.ts"
Cohesion: 0.20
Nodes (22): hashPassword(), assertWritable(), coerce(), createRow(), CRUD_TABLES, CrudColumn, CrudTableDef, CrudTableInfo (+14 more)

### Community 23 - "demo.mjs"
Cohesion: 0.12
Nodes (28): api(), args, CATEGORIES, DASH_PORT, DESKTOP_MAIN, ELECTRON, fail(), flag() (+20 more)

### Community 24 - "vyapara.d.ts"
Cohesion: 0.33
Nodes (5): *.css, SyncConnection, SyncStatusSnapshot, VyaparaIpcResult, Window

### Community 25 - "ref_node_crypto"
Cohesion: 0.15
Nodes (24): buildConflictRecord(), detectConcurrentUpdate(), detectConflictForEvent(), detectDuplicateEvent(), detectOutOfOrderEvent(), detectStaleVersion(), getEntityVersion(), upsertEntityVersion() (+16 more)

### Community 29 - "createWindow"
Cohesion: 0.29
Nodes (9): checkForUpdates(), downloadUpdate(), getUpdateStatus(), installUpdate(), loadAutoUpdater(), onUpdateStatus(), setStatus(), status (+1 more)

### Community 30 - "main/db/open.ts"
Cohesion: 0.08
Nodes (3): AppDatabaseOptions, AppOrm, MIGRATIONS

### Community 31 - "schema.ts"
Cohesion: 0.05
Nodes (37): cashDrawers, cashMovements, categories, customers, customerTransactions, deviceIdentity, expenseRecords, goodsReceiving (+29 more)

### Community 32 - "inventory.ts"
Cohesion: 0.09
Nodes (40): addOpnameItem(), assertOpnameOpen(), bulkAddOpnameItems(), cancelStockOpname(), completeStockOpname(), createStockOpname(), generateOpnameNumber(), getCurrentStock() (+32 more)

### Community 33 - "schemas.ts"
Cohesion: 0.05
Nodes (73): AuthChangePasswordSchema, AuthTokenSchema, BestSellingQuerySchema, CashDrawerCloseSchema, CashDrawerOpenSchema, CashDrawerQuerySchema, CashierPerformanceQuerySchema, CashMovementsQuerySchema (+65 more)

### Community 34 - "e2e-f7-prelogin.cjs"
Cohesion: 0.25
Nodes (6): { _electron: electron }, fs, os, path, results, root

### Community 35 - "ResellerCommission.tsx"
Cohesion: 0.09
Nodes (50): BADGE, btn, btnPrimary, ChartEmpty(), ColumnChart(), csvCell(), exportCsv(), FilterBar() (+42 more)

### Community 36 - "e2e-mgmt-acceptance.cjs"
Cohesion: 0.25
Nodes (6): { _electron: electron }, fs, os, path, results, root

### Community 37 - "build"
Cohesion: 0.12
Nodes (16): build, appId, directories, electronDist, electronVersion, files, npmRebuild, nsis (+8 more)

### Community 38 - "AppDatabase"
Cohesion: 0.07
Nodes (47): AppDatabase, setup(), assertNotLocked(), assertPasswordPolicy(), assertPermission(), changePassword(), clearFailures(), failures (+39 more)

### Community 39 - "asset-reports.ts"
Cohesion: 0.10
Nodes (32): asOfReport(), ASSET_REPORT_TYPES, AssetReport, AssetReportType, DISPOSAL_LABEL, disposalReport(), filterAssets(), getAssetReport() (+24 more)

### Community 40 - "ref_node_crypto"
Cohesion: 0.09
Nodes (25): { state }, app, backupCfg, config, port, BackupConfig, backupConfigFromEnv(), BackupObject (+17 more)

### Community 41 - "ref_vitest"
Cohesion: 0.17
Nodes (16): applyStockMovement(), assertReference(), assertUnique(), createProduct(), deactivateProduct(), listCategories(), listProducts(), listUnits() (+8 more)

### Community 43 - "supplier.ts"
Cohesion: 0.13
Nodes (26): createContext(), createSupplier(), createSupplierInvoice(), deactivateSupplier(), generateSupplierCode(), getSupplier(), getSupplierBalance(), getSupplierInvoice() (+18 more)

### Community 44 - "ErrorBoundary"
Cohesion: 0.18
Nodes (5): ErrorBoundary, ErrorBoundaryProps, ErrorBoundaryState, rootElement, reportRendererError()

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

### Community 52 - "safety.ts"
Cohesion: 0.13
Nodes (22): openAppDatabase(), fileIsIntact(), findLatestGoodSnapshot(), isIntact(), listSnapshots(), localDate(), prune(), replaceDatabaseWithSnapshot() (+14 more)

### Community 53 - "depreciation.ts"
Cohesion: 0.20
Nodes (21): accumulatedBefore(), addMonths(), annualStraightLine(), bookValue(), buildSchedule(), chargeForPeriod(), DEFAULT_METHOD, DEFAULT_RATE_BP (+13 more)

### Community 54 - "steps"
Cohesion: 0.10
Nodes (19): GH_TOKEN, VYAPARA_PUBLISH, jobs, release, name, on, release, permissions (+11 more)

### Community 55 - "store.ts"
Cohesion: 0.28
Nodes (12): listUploadCandidates(), markOutboxAck(), markOutboxRetryable(), markOutboxSyncingBatch(), markOutboxTerminal(), revertSyncingToPending(), UploadCandidate, uploadEventsTransport() (+4 more)

### Community 56 - "seed-reports.cjs"
Cohesion: 0.09
Nodes (14): argv, cleanup, crypto, Database, db, dbPath, fs, int() (+6 more)

### Community 57 - "App"
Cohesion: 0.07
Nodes (47): applyToDocument(), Branding, cache, DEFAULTS, FONT_OPTIONS, getBranding(), listeners, loadBranding() (+39 more)

### Community 58 - "customer.ts"
Cohesion: 0.09
Nodes (38): createCustomer(), customerCode(), CustomerRow, CustomerTransactionRecord, CustomerTxRow, CustomerWindowDashboard, deactivateCustomer(), getCustomer() (+30 more)

### Community 59 - "src/sync.ts"
Cohesion: 0.06
Nodes (50): DeviceRegisterResponse, DeviceTokenRenewResponse, SyncDownloadResponse, SyncUploadResponse, TransportError, TransportOptions, ADMIN_DASHBOARD_HTML, SyncServerDb (+42 more)

### Community 60 - "ref_node_fs"
Cohesion: 0.22
Nodes (8): DeviceIdentity, getOrCreateDeviceIdentity(), identityFilePath(), persist(), readPersisted(), privPem, { publicKey, privateKey }, pubPem

### Community 61 - "StockOpname.tsx"
Cohesion: 0.19
Nodes (12): kpiIcons, fmtDate(), idr(), isOpen(), Opname, OpnameItem, OpnameValuation, Product (+4 more)

### Community 62 - "win"
Cohesion: 0.33
Nodes (6): win, publisherName, artifactName, icon, signtoolOptions, target

### Community 63 - "e2e-supplier-invoice.cjs"
Cohesion: 0.25
Nodes (6): { _electron: electron }, fs, os, path, results, root

### Community 64 - "periodOf"
Cohesion: 0.29
Nodes (12): currentPeriod(), isValidPeriod(), periodOf(), assertPeriodNotFuture(), eligibleRows(), getAssetDashboard(), pendingFor(), policyOf() (+4 more)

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
Cohesion: 0.19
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

### Community 73 - "applyMigrations"
Cohesion: 0.25
Nodes (8): applyMigrations(), applySql(), countOf(), normalizeLegacySchema(), renameColumnIfNeeded(), seedCatalog(), splitSql(), tableColumns()

### Community 74 - "ref_fs"
Cohesion: 0.12
Nodes (12): { app, BrowserWindow }, fs, { app, BrowserWindow }, fs, input, output, path, fs (+4 more)

### Community 75 - "dependencies"
Cohesion: 0.22
Nodes (9): dependencies, better-sqlite3@^13.2.0, react@^19.3.1, react-dom@^19.3.1, zustand@^5.1.0, better-sqlite3, react, react-dom (+1 more)

### Community 76 - "e2e-superadmin.cjs"
Cohesion: 0.25
Nodes (6): { _electron: electron }, fs, os, path, results, root

### Community 77 - "assetShared.tsx"
Cohesion: 0.10
Nodes (70): dateText(), dateTimeText(), KpiCard(), money(), Panel(), vyaparaApi(), AssetDashboard(), Dashboard (+62 more)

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
Cohesion: 0.09
Nodes (38): AppError, AdminPermissionRecord, AdminRoleRecord, AdminUserRecord, countActiveSuperadmins(), createRole(), createUser(), deactivateRole() (+30 more)

### Community 89 - "HttpError"
Cohesion: 0.33
Nodes (6): HttpError, readJsonBody(), requireBearerDeviceAuth(), sendError(), sendJson(), sendOk()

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
Cohesion: 0.13
Nodes (11): { app, nativeImage }, fs, path, { _electron: electron }, path, root, { _electron: electron }, fs (+3 more)

### Community 96 - "ref_playwright"
Cohesion: 0.12
Nodes (13): { chromium }, path, { _electron: electron }, fs, os, path, profile, root (+5 more)

### Community 97 - "transactions.ts"
Cohesion: 0.11
Nodes (21): creditSale(), transact(), sell(), getSettings(), readValue(), StoreSettings, updateSettings(), assertQuantity() (+13 more)

### Community 99 - "shot-assets.cjs"
Cohesion: 0.22
Nodes (7): { _electron: electron }, fs, os, outDir, path, profile, root

### Community 100 - "shot-manual2.cjs"
Cohesion: 0.33
Nodes (5): { _electron: electron }, fs, os, path, root

### Community 102 - "e2e-piutang.cjs"
Cohesion: 0.25
Nodes (6): { _electron: electron }, fs, os, path, results, root

### Community 103 - "reseller-commission.ts"
Cohesion: 0.05
Nodes (74): aggregateByReseller(), assertCommissionEditable(), cancelCommission(), cashAccountFor(), chooseGranularity(), COMMISSION_STATUSES, commissionById(), commissionByInvoice() (+66 more)

### Community 105 - "stress-4.5.test.ts"
Cohesion: 0.18
Nodes (5): adminId(), createSale(), makeDb(), seedProduct(), { state }

### Community 106 - "sync/credentials.ts"
Cohesion: 0.38
Nodes (6): clearSyncCredentials(), credsPath(), loadSyncCredentials(), saveSyncCredentials(), SyncCredentials, userDataDir

### Community 107 - "ref_os"
Cohesion: 0.15
Nodes (10): { _electron: electron }, fs, os, path, root, { _electron: electron }, fs, os (+2 more)

### Community 108 - "coordinator.ts"
Cohesion: 0.18
Nodes (21): createSyncCoordinator(), clearTimer(), ensureToken(), refreshCounts(), runCycle(), schedule(), setPhase(), startPeriodic() (+13 more)

### Community 109 - "seed-demo.mjs"
Cohesion: 0.22
Nodes (9): byDevice, DEVICES, METHODS, now, pick(), PRODUCTS, rand(), stock (+1 more)

### Community 110 - "create-superadmin.mjs"
Cohesion: 0.29
Nodes (5): db, email, now, role, user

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
Cohesion: 0.22
Nodes (12): SyncOutboxStatus, DownloadRunResult, runDownloadOnce(), InboundEvent, getDownloadCursor(), recoverStaleSyncingOutbox(), setDownloadCursor(), makeDb() (+4 more)

### Community 118 - "e2e-pos-dual-value.cjs"
Cohesion: 0.22
Nodes (7): checks, { _electron: electron }, fs, os, path, profile, root

### Community 119 - "shot-panduan-lengkap.cjs"
Cohesion: 0.22
Nodes (8): DUMP, dumpLines, { _electron: electron }, fs, os, outDir, path, root

### Community 120 - "create-backup.cjs"
Cohesion: 0.11
Nodes (9): VyaparaDatabase, crypto, Database, db, fs, OUTPUT_PATH, path, bcryptjs@^3.0.3 (+1 more)

### Community 121 - "useAuth"
Cohesion: 0.05
Nodes (59): AlertRow, App(), Dashboard(), dayKey(), fmtIDR(), fmtShort(), icons, idr (+51 more)

### Community 122 - "verify3.cjs"
Cohesion: 0.33
Nodes (5): customerCols, customers, Database, db, receivables

### Community 124 - "CustomerPaymentDialog.tsx"
Cohesion: 0.13
Nodes (22): CustomerPaymentDialog(), digits(), fifo(), fmtInput(), METHODS, money(), newKey(), PaidPayment (+14 more)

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
Cohesion: 0.20
Nodes (28): logAudit(), dateToMillis(), addAssetDocument(), addMaintenance(), assertModifiable(), cleanText(), correctOpeningBalance(), creditAccountFor() (+20 more)

### Community 129 - "nowIso"
Cohesion: 0.14
Nodes (29): applyOwnerCors(), handleRequest(), requireAdminToken(), sendHtml(), AppError, addHoursIso(), nowIso(), randomToken() (+21 more)

### Community 130 - "@fontsource/inter@^5.2.2"
Cohesion: 0.20
Nodes (6): @fontsource/inter@^5.2.2, @neondatabase/serverless@^1.2.0, postcss@^8.4.33, @fontsource/inter, postcss, @neondatabase/serverless

### Community 131 - "printer.test.ts"
Cohesion: 0.13
Nodes (10): ReceiptPayload, PrintCallback, printWindows, receipt, setBranding(), api, send(), withToken() (+2 more)

### Community 132 - "verify2.cjs"
Cohesion: 0.33
Nodes (5): custTxns, Database, db, receivables, txns

### Community 134 - "devDependencies"
Cohesion: 0.10
Nodes (21): devDependencies, autoprefixer@^10.4.16, eslint@^9.21.2, eslint-plugin-react-hooks@^5.2.0, @fontsource/inter@^5.2.2, @playwright/test@^1.65.0, prettier@^3.5.3, @types/node@^22.13.1 (+13 more)

### Community 138 - "schemas.test.ts"
Cohesion: 0.17
Nodes (11): AuthLoginSchema, AuthSetupSchema, ipcFail(), ipcOk(), PaymentLineSchema, PERMISSIONS, ProductCreateSchema, ProductUpdateSchema (+3 more)

### Community 142 - "credentials.ts"
Cohesion: 0.46
Nodes (6): clearSyncCredentials(), credsEncPath(), credsPath(), loadSyncCredentials(), saveSyncCredentials(), SyncCredentials

### Community 144 - "inbound.ts"
Cohesion: 0.20
Nodes (20): applyAutoResolution(), createConflictRecord(), insertConflictHistory(), updateConflictStatus(), applyBusinessEvent(), applyCustomerPayment(), applyInboundEventAtomically(), applyInventoryMovement() (+12 more)

### Community 145 - "fixed-assets.test.ts"
Cohesion: 0.24
Nodes (10): monthsAgo(), periodStartDate(), ASSET_ACCOUNTS, listPurchaseInvoiceLines(), journalsFor(), LAST, monthsAgo(), newLaptop() (+2 more)

### Community 146 - "logger.ts"
Cohesion: 0.47
Nodes (4): getLogDirectory(), installFileLogger(), rotateIfNeeded(), writeLog()

### Community 147 - "createWindow"
Cohesion: 0.09
Nodes (29): attachCrashRecovery(), clampLimit(), createAssetDetailWindow(), createCustomerTransactionWindow(), createResellerDetailWindow(), createWindow(), isOnline(), licensePersistencePath() (+21 more)

### Community 152 - "migrate"
Cohesion: 0.47
Nodes (4): connect(), hasPendingMigrationsOnExistingData(), migrate(), remediateKnownPassword()

### Community 153 - "OfflineSync.tsx"
Cohesion: 0.47
Nodes (4): initial, OfflineSync(), phaseLabel(), SyncConnectionPanel()

### Community 154 - "build-installer.mjs"
Cohesion: 0.33
Nodes (4): builderArgs, desktopDir, releaseDir, root

## Knowledge Gaps
- **2 isolated node(s):** `RFC-4180`, `./tsconfig.json`
  These have ≤1 connection - possible missing edges. (Counts symbols only; 1136 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **30 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `electron` connect `printer.test.ts` to `printer.ts`, `package.json`, `sync/credentials.ts`, `ref_fs`, `credentials.ts`, `main.ts`, `createWindow`, `createWindow`, `ref_path`?**
  _High betweenness centrality (0.056) - this node is a cross-community bridge._
- **What connects `RFC-4180`, `./tsconfig.json` to the rest of the system?**
  _2 weakly-connected nodes found - possible missing edges._
- **Should `asset-import.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.09885057471264368 - nodes in this community are weakly interconnected._
- **Why does `useAuth` connect `useAuth` to `Reports.tsx`, `ResellerCommission.tsx`, `assetShared.tsx`, `App`, `StockOpname.tsx`?**
  _High betweenness centrality (0.048) - this node is a cross-community bridge._
- **Should `web/package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.08387096774193549 - nodes in this community are weakly interconnected._
- **Why does `AppDatabase` connect `AppDatabase` to `asset-import.ts`, `printer.test.ts`, `main.ts`, `inbound.ts`, `fixed-assets.ts`, `fixed-assets.test.ts`, `createWindow`, `outbox.ts`, `superadmin-crud.ts`, `migrate`, `ref_node_crypto`, `main/db/open.ts`, `inventory.ts`, `asset-reports.ts`, `ref_node_crypto`, `ref_vitest`, `supplier.ts`, `license.ts`, `reports.ts`, `safety.ts`, `store.ts`, `customer.ts`, `ref_node_fs`, `printer.ts`, `admin.ts`, `procurement.ts`, `transactions.ts`, `reseller-commission.ts`, `stress-4.5.test.ts`, `coordinator.ts`, `import-export.ts`, `sync-engine.test.ts`?**
  _High betweenness centrality (0.045) - this node is a cross-community bridge._
- **Should `compilerOptions` be split into smaller, more focused modules?**
  _Cohesion score 0.10526315789473684 - nodes in this community are weakly interconnected._