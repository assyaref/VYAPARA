# Graph Report - VYAPARA POS Windows Desktop hybird - PARKER GRAFIKA  (2026-12-15)

## Corpus Check
- 295 files · ~362,721 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 28 file(s) not represented in the graph (top: .pid 8, .csv 5, (none) 3)

## Summary
- 2848 nodes · 6514 edges · 157 communities (128 shown, 29 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 21 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `1002cded`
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
- Reports.tsx
- compilerOptions
- fixed-assets.ts
- AppError
- Dashboard.tsx
- sync
- transactions.ts
- superadmin-crud.ts
- demo.mjs
- vyapara.d.ts
- desktop/src/App.tsx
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
- printing.ts
- sql.d.ts
- supplier.ts
- customer.ts
- e2e-loyalty.cjs
- license.ts
- e2e-procurement.cjs
- reports.ts
- e2e-unpacked.cjs
- perf-probe.cjs
- safety.ts
- depreciation.ts
- steps
- sync-engine.test.ts
- seed-reports.cjs
- App
- fixed-assets.test.ts
- src/app.ts
- disposeAsset
- services/sync.ts
- win
- e2e-supplier-invoice.cjs
- applyMigrations
- reseller-commission.test.ts
- printer.ts
- e2e-smoke.cjs
- assets.d.ts
- helpers/app.ts
- xlsx.ts
- e2e-purchase-return.cjs
- owner.ts
- ref_node_crypto
- ref_fs
- dependencies
- e2e-superadmin.cjs
- assetShared.tsx
- e2e-customer-window.cjs
- tsconfig.electron.json
- e2e-stock-opname.cjs
- admin.ts
- http.ts
- steps
- procurement.ts
- e2e-license.cjs
- ref_os
- getReconciliation
- ref_path
- ErrorBoundary
- VyaparaDatabase
- shot-assets.cjs
- import-export.ts
- StockOpname.tsx
- e2e-piutang.cjs
- reseller-commission.ts
- createSyncCoordinator
- superadmin.ts
- @fontsource/inter@^5.2.2
- outbox.ts
- verify2.cjs
- seed-demo.mjs
- Products.tsx
- e2e-reseller-commission.cjs
- e2e-customer-payment.cjs
- POS
- migrate
- POS.tsx
- verify3.cjs
- stress-4.5.test.ts
- e2e-pos-dual-value.cjs
- shot-panduan-lengkap.cjs
- create-backup.cjs
- shot-manual.cjs
- create-superadmin.mjs
- CustomerPaymentDialog.tsx
- e2e-shot-pos.cjs
- sales-invoices.ts
- ref_playwright
- createSettlement
- nowIso
- requestJson
- createWindow
- schemas.test.ts
- drizzle-kit
- package.json
- pos.ts
- effectiveUnitPrice
- parseRupiahInput
- globals@^6.1.0
- getDb
- @playwright/test@^1.65.0
- @types/react@^19.3.0
- credentials.ts
- shot-manual2.cjs
- inbound.ts
- @types/react-dom@^19.3.0
- typescript-eslint@^8.24.1
- main.ts
- evaluateDualValue
- vite-tsconfig-paths@^6.1.1
- e2e-debug-pos.cjs
- eslint@^9.21.2
- postcss@^8.4.33
- @types/node@^22.13.1
- @types/babel__core@^7.20.5
- @types/better-sqlite3@^9.6.0
- typescript@^5.9.3

## God Nodes (most connected - your core abstractions)
1. `AppError` - 173 edges
2. `AppDatabase` - 94 edges
3. `createWindow()` - 79 edges
4. `useAuth` - 49 edges
5. `logAudit()` - 38 edges
6. `setupAdmin()` - 37 edges
7. `App()` - 34 edges
8. `vyaparaApi()` - 34 edges
9. `POS()` - 33 edges
10. `money()` - 33 edges

## Surprising Connections (you probably didn't know these)
- `assertInvoiceValues()` --calls--> `evaluateDualValue()`  [EXTRACTED]
  apps/desktop/electron/main/services/sales-invoices.ts → packages/shared/src/dual-value.ts
- `runDownloadOnce()` --calls--> `encodeCursor()`  [EXTRACTED]
  apps/desktop/electron/main/sync/download.ts → packages/shared/src/sync.ts
- `preparePrintSale()` --calls--> `createProduct()`  [EXTRACTED]
  apps/desktop/electron/main/services/transactions.test.ts → apps/desktop/electron/main/services/products.ts
- `seedProductWithStock()` --calls--> `createProduct()`  [EXTRACTED]
  apps/desktop/electron/main/services/transactions.test.ts → apps/desktop/electron/main/services/products.ts
- `createDb()` --calls--> `AppDatabase`  [EXTRACTED]
  apps/desktop/electron/main/services/admin.test.ts → apps/desktop/electron/main/db/open.ts

## Import Cycles
- None detected.

## Communities (157 total, 29 thin omitted)

### Community 0 - "asset-import.ts"
Cohesion: 0.08
Nodes (34): ASSET_IMPORT_COLUMNS, AssetImportReport, AssetImportRowResult, buildAssetImportTemplate(), Column, COMMON_COLUMNS, CONDITION_MAP, csvCell() (+26 more)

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

### Community 15 - "Reports.tsx"
Cohesion: 0.07
Nodes (22): BestSellingRow, CashierRow, ExpenseRow, GrossProfitRow, paymentMethodLabel(), PrintDocument, PrintDraft, PrintingReport (+14 more)

### Community 16 - "compilerOptions"
Cohesion: 0.12
Nodes (15): compilerOptions, esModuleInterop, forceConsistentCasingInFileNames, module, moduleResolution, noUncheckedIndexedAccess, outDir, resolveJsonModule (+7 more)

### Community 17 - "fixed-assets.ts"
Cohesion: 0.05
Nodes (38): DEFAULT_RATE_BP, DEFAULT_USEFUL_LIFE_MONTHS, DEPRECIATION_METHODS, ScheduleRow, ASSET_CONDITIONS, ASSET_JOURNAL_SOURCE, ASSET_ORIGINS, ASSET_STATUSES (+30 more)

### Community 18 - "AppError"
Cohesion: 0.10
Nodes (37): AppError, CatalogCategory, CatalogUnit, createCategory(), createUnit(), deleteCategory(), deleteUnit(), normDescription() (+29 more)

### Community 19 - "Dashboard.tsx"
Cohesion: 0.09
Nodes (42): api, ApiError, Freshness, OwnerAccount, OwnerSummary, request(), tokenStore, App() (+34 more)

### Community 20 - "sync"
Cohesion: 0.10
Nodes (19): context, dockerfile, interval, retries, start_period, test, timeout, services (+11 more)

### Community 21 - "transactions.ts"
Cohesion: 0.13
Nodes (13): getSettings(), readValue(), StoreSettings, updateSettings(), DailySalesRow, dailySalesSummary(), listTransactions(), localDateKey() (+5 more)

### Community 22 - "superadmin-crud.ts"
Cohesion: 0.20
Nodes (22): hashPassword(), assertWritable(), coerce(), createRow(), CRUD_TABLES, CrudColumn, CrudTableDef, CrudTableInfo (+14 more)

### Community 23 - "demo.mjs"
Cohesion: 0.09
Nodes (32): builderArgs, desktopDir, releaseDir, root, api(), args, CATEGORIES, DASH_PORT (+24 more)

### Community 24 - "vyapara.d.ts"
Cohesion: 0.33
Nodes (5): *.css, SyncConnection, SyncStatusSnapshot, VyaparaIpcResult, Window

### Community 25 - "desktop/src/App.tsx"
Cohesion: 0.07
Nodes (38): AlertRow, App(), Dashboard(), dayKey(), fmtIDR(), fmtShort(), icons, idr (+30 more)

### Community 29 - "createWindow"
Cohesion: 0.29
Nodes (9): checkForUpdates(), downloadUpdate(), getUpdateStatus(), installUpdate(), loadAutoUpdater(), onUpdateStatus(), setStatus(), status (+1 more)

### Community 30 - "main/db/open.ts"
Cohesion: 0.07
Nodes (3): AppDatabaseOptions, AppOrm, MIGRATIONS

### Community 31 - "schema.ts"
Cohesion: 0.05
Nodes (38): cashDrawers, cashMovements, categories, customers, customerTransactions, deviceIdentity, expenseRecords, goodsReceiving (+30 more)

### Community 32 - "inventory.ts"
Cohesion: 0.09
Nodes (42): getAssetReport(), stockOpnameReport(), stockValuationReport(), validDateOrUndefined(), logAudit(), addOpnameItem(), assertOpnameOpen(), bulkAddOpnameItems() (+34 more)

### Community 33 - "schemas.ts"
Cohesion: 0.05
Nodes (73): AuthChangePasswordSchema, AuthTokenSchema, BestSellingQuerySchema, CashDrawerCloseSchema, CashDrawerOpenSchema, CashDrawerQuerySchema, CashierPerformanceQuerySchema, CashMovementsQuerySchema (+65 more)

### Community 34 - "e2e-f7-prelogin.cjs"
Cohesion: 0.25
Nodes (6): { _electron: electron }, fs, os, path, results, root

### Community 35 - "ResellerCommission.tsx"
Cohesion: 0.09
Nodes (55): BADGE, btn, btnPrimary, ChartEmpty(), ColumnChart(), csvCell(), dateText(), exportCsv() (+47 more)

### Community 36 - "e2e-mgmt-acceptance.cjs"
Cohesion: 0.25
Nodes (6): { _electron: electron }, fs, os, path, results, root

### Community 37 - "build"
Cohesion: 0.12
Nodes (16): build, appId, directories, electronDist, electronVersion, files, npmRebuild, nsis (+8 more)

### Community 38 - "auth.ts"
Cohesion: 0.08
Nodes (43): AppDatabase, assertNotLocked(), assertPasswordPolicy(), assertPermission(), changePassword(), clearFailures(), failures, hashToken() (+35 more)

### Community 39 - "asset-reports.ts"
Cohesion: 0.12
Nodes (24): asOfReport(), ASSET_REPORT_TYPES, AssetReport, AssetReportType, DISPOSAL_LABEL, disposalReport(), filterAssets(), METHOD_LABEL (+16 more)

### Community 40 - "ref_node_crypto"
Cohesion: 0.10
Nodes (24): app, backupCfg, config, port, BackupConfig, backupConfigFromEnv(), BackupObject, BackupRunResult (+16 more)

### Community 41 - "printing.ts"
Cohesion: 0.18
Nodes (15): assertConfig(), assertMoney(), assertPositive(), calculateManualPrintingQuote(), calculatePrintingQuote(), defaultPrintingQuote(), ManualPrintingInput, ManualPrintingQuote (+7 more)

### Community 43 - "supplier.ts"
Cohesion: 0.13
Nodes (25): createContext(), createSupplier(), createSupplierInvoice(), deactivateSupplier(), generateSupplierCode(), getSupplier(), getSupplierBalance(), getSupplierInvoice() (+17 more)

### Community 44 - "customer.ts"
Cohesion: 0.06
Nodes (58): createCustomer(), customerCode(), CustomerRecord, CustomerRow, CustomerTransactionRecord, CustomerTxRow, CustomerWindowDashboard, deactivateCustomer() (+50 more)

### Community 45 - "e2e-loyalty.cjs"
Cohesion: 0.25
Nodes (6): { _electron: electron }, fs, os, path, results, root

### Community 46 - "license.ts"
Cohesion: 0.13
Nodes (23): DeviceIdentity, getOrCreateDeviceIdentity(), identityFilePath(), persist(), readPersisted(), activateLicense(), ActivationResult, getLicenseStatus() (+15 more)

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

### Community 52 - "safety.ts"
Cohesion: 0.12
Nodes (19): openAppDatabase(), fileIsIntact(), findLatestGoodSnapshot(), isIntact(), listSnapshots(), localDate(), prune(), replaceDatabaseWithSnapshot() (+11 more)

### Community 53 - "depreciation.ts"
Cohesion: 0.20
Nodes (22): accumulatedBefore(), addMonths(), annualStraightLine(), bookValue(), buildSchedule(), chargeForPeriod(), DEFAULT_METHOD, depreciableAmount() (+14 more)

### Community 54 - "steps"
Cohesion: 0.10
Nodes (19): GH_TOKEN, VYAPARA_PUBLISH, jobs, release, name, on, release, permissions (+11 more)

### Community 55 - "sync-engine.test.ts"
Cohesion: 0.13
Nodes (30): SyncOutboxStatus, SyncConnectionInfo, SyncEnrollInput, DownloadRunResult, runDownloadOnce(), getDownloadCursor(), getSyncState(), listUploadCandidates() (+22 more)

### Community 56 - "seed-reports.cjs"
Cohesion: 0.09
Nodes (14): argv, cleanup, crypto, Database, db, dbPath, fs, int() (+6 more)

### Community 57 - "App"
Cohesion: 0.05
Nodes (54): AuthState, useAuth, User, UserRole, CatalogPage(), Category, Unit, ChangePasswordDialog() (+46 more)

### Community 58 - "fixed-assets.test.ts"
Cohesion: 0.16
Nodes (19): currentPeriod(), isValidPeriod(), assertPeriodNotFuture(), ASSET_ACCOUNTS, eligibleRows(), getAssetDashboard(), getAssetDetail(), listAssets() (+11 more)

### Community 59 - "src/app.ts"
Cohesion: 0.06
Nodes (35): DeviceRegisterResponse, DeviceTokenRenewResponse, SyncDownloadResponse, SyncUploadResponse, TransportError, TransportOptions, ADMIN_DASHBOARD_HTML, applyOwnerCors() (+27 more)

### Community 60 - "disposeAsset"
Cohesion: 0.19
Nodes (26): dateToMillis(), addAssetDocument(), addMaintenance(), assertModifiable(), cleanText(), correctOpeningBalance(), creditAccountFor(), disposeAsset() (+18 more)

### Community 61 - "services/sync.ts"
Cohesion: 0.08
Nodes (19): AuthScope, downloadEvents(), ExistingEventRow, UploadEventInput, validateEventBusiness(), download(), json(), makeEvent() (+11 more)

### Community 62 - "win"
Cohesion: 0.33
Nodes (6): win, publisherName, artifactName, icon, signtoolOptions, target

### Community 63 - "e2e-supplier-invoice.cjs"
Cohesion: 0.25
Nodes (6): { _electron: electron }, fs, os, path, results, root

### Community 64 - "applyMigrations"
Cohesion: 0.25
Nodes (8): applyMigrations(), applySql(), countOf(), normalizeLegacySchema(), renameColumnIfNeeded(), seedCatalog(), splitSql(), tableColumns()

### Community 65 - "reseller-commission.test.ts"
Cohesion: 0.15
Nodes (19): aggregateByReseller(), chooseGranularity(), getCommissionDashboard(), getResellerDetail(), getResellerPerformance(), getResellerProfitability(), LEDGER_ACCOUNTS, listCommissions() (+11 more)

### Community 66 - "printer.ts"
Cohesion: 0.19
Nodes (32): buildAssetCardHtml(), buildCommissionSettlementHtml(), buildCustomerPaymentHtml(), buildDeliveryOrderDotMatrixHtml(), buildInvoiceHtml(), buildPrintPreviewHtml(), buildReceiptHtml(), buildReportHtml() (+24 more)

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
Cohesion: 0.12
Nodes (29): addDays(), authenticateOwner(), createOwnerAccount(), dayDiff(), DUMMY_HASH, EventRow, hashOwnerPassword(), listOwnerAccounts() (+21 more)

### Community 73 - "ref_node_crypto"
Cohesion: 0.08
Nodes (18): SyncServerConfig, applyMigrations(), here, MIGRATIONS, openSyncServerDb(), require, SyncServerDb, createSyncServer() (+10 more)

### Community 74 - "ref_fs"
Cohesion: 0.13
Nodes (10): { app, nativeImage }, fs, path, { app, BrowserWindow }, fs, fs, lines, replacement (+2 more)

### Community 75 - "dependencies"
Cohesion: 0.18
Nodes (11): dependencies, bcryptjs@^3.0.3, better-sqlite3@^13.2.0, react@^19.3.1, react-dom@^19.3.1, zustand@^5.1.0, better-sqlite3, react (+3 more)

### Community 76 - "e2e-superadmin.cjs"
Cohesion: 0.25
Nodes (6): { _electron: electron }, fs, os, path, results, root

### Community 77 - "assetShared.tsx"
Cohesion: 0.10
Nodes (66): dateTimeText(), money(), Panel(), vyaparaApi(), AssetDetailWindow(), Detail, DOC_LABEL, Tab (+58 more)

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

### Community 89 - "http.ts"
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

### Community 94 - "ref_os"
Cohesion: 0.15
Nodes (10): { _electron: electron }, fs, os, path, root, { _electron: electron }, fs, os (+2 more)

### Community 95 - "getReconciliation"
Cohesion: 0.29
Nodes (8): companyPaidByInvoice(), deriveCommissionStatus(), effectiveCommission(), getLedgerBalanceCheck(), getReconciliation(), reconciliationIndicator(), toCommissionListRow(), toMs()

### Community 96 - "ref_path"
Cohesion: 0.18
Nodes (8): { app, BrowserWindow }, fs, input, output, path, { _electron: electron }, path, root

### Community 97 - "ErrorBoundary"
Cohesion: 0.18
Nodes (5): ErrorBoundary, ErrorBoundaryProps, ErrorBoundaryState, rootElement, reportRendererError()

### Community 99 - "shot-assets.cjs"
Cohesion: 0.22
Nodes (7): { _electron: electron }, fs, os, outDir, path, profile, root

### Community 100 - "import-export.ts"
Cohesion: 0.19
Nodes (9): headerIndex(), importCustomersCsv(), importProductsCsv(), ImportReport, ImportRowError, parseCsv(), createDb(), toNum() (+1 more)

### Community 101 - "StockOpname.tsx"
Cohesion: 0.19
Nodes (13): ReasonDialog(), ReasonRequest, fmtDate(), idr(), isOpen(), Opname, OpnameItem, OpnameValuation (+5 more)

### Community 102 - "e2e-piutang.cjs"
Cohesion: 0.25
Nodes (6): { _electron: electron }, fs, os, path, results, root

### Community 103 - "reseller-commission.ts"
Cohesion: 0.08
Nodes (26): COMMISSION_STATUSES, CommissionDashboard, CommissionFilters, CommissionJoinedRow, CommissionListRow, CommissionRow, CommissionStatus, ensureReseller() (+18 more)

### Community 104 - "createSyncCoordinator"
Cohesion: 0.20
Nodes (18): createSyncCoordinator(), clearTimer(), ensureToken(), refreshCounts(), runCycle(), schedule(), setPhase(), startPeriodic() (+10 more)

### Community 105 - "superadmin.ts"
Cohesion: 0.09
Nodes (18): ReceiptPayload, PrintCallback, printWindows, receipt, ALL_PERMISSIONS, Branding, copyIcon(), copyLogo() (+10 more)

### Community 106 - "@fontsource/inter@^5.2.2"
Cohesion: 0.20
Nodes (6): @fontsource/inter@^5.2.2, @neondatabase/serverless@^1.2.0, postcss@^8.4.33, @fontsource/inter, postcss, @neondatabase/serverless

### Community 107 - "outbox.ts"
Cohesion: 0.08
Nodes (29): countOutboxEvents(), recordStockMovement(), appendOutboxEvent(), AppendOutboxInput, eventPayloadSchemas, isoDateSchema, listOutboxEvents(), mapRow() (+21 more)

### Community 108 - "verify2.cjs"
Cohesion: 0.33
Nodes (5): custTxns, Database, db, receivables, txns

### Community 109 - "seed-demo.mjs"
Cohesion: 0.22
Nodes (9): byDevice, DEVICES, METHODS, now, pick(), PRODUCTS, rand(), stock (+1 more)

### Community 110 - "Products.tsx"
Cohesion: 0.11
Nodes (9): BarcodeSvg(), EMPTY_FORM, idr(), makePrintConfig(), PRINT_CATEGORY_NAMES, PRINT_FIELD_LABELS, Product, ProductsPage() (+1 more)

### Community 111 - "e2e-reseller-commission.cjs"
Cohesion: 0.20
Nodes (7): checks, { _electron: electron }, fs, os, path, profile, root

### Community 112 - "e2e-customer-payment.cjs"
Cohesion: 0.20
Nodes (7): checks, { _electron: electron }, fs, os, path, profile, root

### Community 113 - "POS"
Cohesion: 0.17
Nodes (13): hueFromString(), idr(), initials(), paymentMethodName(), POS(), addPrintingToCart(), buildReceiptPayload(), openPrintPreview() (+5 more)

### Community 114 - "migrate"
Cohesion: 0.47
Nodes (4): connect(), hasPendingMigrationsOnExistingData(), migrate(), remediateKnownPassword()

### Community 115 - "POS.tsx"
Cohesion: 0.12
Nodes (8): CartItem, emptyManualPrintingDraft, emptyPrintingDraft, ManualPrintingCategory, ManualPrintingDraft, PAYMENT_METHODS, PaymentLine, PrintingDraft

### Community 116 - "verify3.cjs"
Cohesion: 0.33
Nodes (5): customerCols, customers, Database, db, receivables

### Community 117 - "stress-4.5.test.ts"
Cohesion: 0.16
Nodes (6): getPendingConflicts(), adminId(), createSale(), makeDb(), seedProduct(), { state }

### Community 118 - "e2e-pos-dual-value.cjs"
Cohesion: 0.22
Nodes (7): checks, { _electron: electron }, fs, os, path, profile, root

### Community 119 - "shot-panduan-lengkap.cjs"
Cohesion: 0.22
Nodes (8): DUMP, dumpLines, { _electron: electron }, fs, os, outDir, path, root

### Community 120 - "create-backup.cjs"
Cohesion: 0.18
Nodes (6): crypto, Database, db, fs, OUTPUT_PATH, path

### Community 121 - "shot-manual.cjs"
Cohesion: 0.33
Nodes (5): { _electron: electron }, fs, os, path, root

### Community 122 - "create-superadmin.mjs"
Cohesion: 0.29
Nodes (5): db, email, now, role, user

### Community 124 - "CustomerPaymentDialog.tsx"
Cohesion: 0.15
Nodes (21): Customer(), CustomerRecord, CustomerPaymentDialog(), digits(), fifo(), fmtInput(), METHODS, money() (+13 more)

### Community 125 - "e2e-shot-pos.cjs"
Cohesion: 0.29
Nodes (6): { _electron: electron }, fs, os, path, profile, root

### Community 126 - "sales-invoices.ts"
Cohesion: 0.36
Nodes (9): assertCommissionEditable(), assertInvoiceValues(), ensureSalesInvoice(), getSalesInvoiceByTransaction(), invoiceNumber(), listSalesInvoices(), readInvoice(), SalesInvoiceRecord (+1 more)

### Community 127 - "ref_playwright"
Cohesion: 0.12
Nodes (13): { chromium }, path, { _electron: electron }, fs, os, outDir, path, root (+5 more)

### Community 128 - "createSettlement"
Cohesion: 0.20
Nodes (15): cancelCommission(), cashAccountFor(), commissionById(), commissionByInvoice(), commissionPaidAmount(), createSettlement(), idr(), liveJournal() (+7 more)

### Community 129 - "nowIso"
Cohesion: 0.15
Nodes (29): handleRequest(), requireAdminToken(), AppError, addHoursIso(), nowIso(), randomToken(), safeEqualHex(), sha256Hex() (+21 more)

### Community 130 - "requestJson"
Cohesion: 0.28
Nodes (7): classifyHttpError(), joinUrl(), readJsonLimited(), registerDeviceTransport(), renewDeviceTokenTransport(), requestJson(), SyncTransportError

### Community 131 - "createWindow"
Cohesion: 0.12
Nodes (17): attachCrashRecovery(), clampLimit(), createAssetDetailWindow(), createCustomerTransactionWindow(), createResellerDetailWindow(), createWindow(), assetHandler(), commissionHandler() (+9 more)

### Community 132 - "schemas.test.ts"
Cohesion: 0.17
Nodes (11): AuthLoginSchema, AuthSetupSchema, ipcFail(), ipcOk(), PaymentLineSchema, PERMISSIONS, ProductCreateSchema, ProductUpdateSchema (+3 more)

### Community 134 - "package.json"
Cohesion: 0.07
Nodes (39): devDependencies, autoprefixer@^10.4.16, drizzle-orm@^0.45.4, electron@^45.3.1, eslint-plugin-react@^7.37.4, eslint-plugin-react-hooks@^5.2.0, @fontsource/inter@^5.2.2, globals@^6.1.0 (+31 more)

### Community 135 - "pos.ts"
Cohesion: 0.36
Nodes (8): assertMoney(), PAYMENT_METHODS, PaymentLine, PaymentMethod, quoteSale(), SaleQuote, Settlement, settlePayments()

### Community 136 - "effectiveUnitPrice"
Cohesion: 0.40
Nodes (5): effectiveUnitPrice(), addToCart(), changeQuantity(), removeFromCart(), setQuantity()

### Community 137 - "parseRupiahInput"
Cohesion: 0.50
Nodes (5): manualPrintingFromDraft(), parseRupiahInput(), addManualPrintingToCart(), setNetStoreFromInput(), rupiahInputValue()

### Community 139 - "getDb"
Cohesion: 0.22
Nodes (9): autoBackupDirectory(), databasePath(), errorText(), openDatabaseWithRecovery(), runDailyBackupSafely(), getLogDirectory(), installFileLogger(), rotateIfNeeded() (+1 more)

### Community 142 - "credentials.ts"
Cohesion: 0.24
Nodes (10): api, send(), withToken(), clearSyncCredentials(), credsEncPath(), credsPath(), loadSyncCredentials(), saveSyncCredentials() (+2 more)

### Community 143 - "shot-manual2.cjs"
Cohesion: 0.33
Nodes (5): { _electron: electron }, fs, os, path, root

### Community 144 - "inbound.ts"
Cohesion: 0.09
Nodes (45): buildConflictRecord(), detectConcurrentUpdate(), detectConflictForEvent(), detectDuplicateEvent(), detectOutOfOrderEvent(), detectStaleVersion(), getEntityVersion(), upsertEntityVersion() (+37 more)

### Community 147 - "main.ts"
Cohesion: 0.03
Nodes (14): AppInfo, assetDetailWindows, customerTransactionWindows, EnvironmentStatus, gotLock, loadToken(), resellerDetailWindows, SENSITIVE_SETTING_KEYS (+6 more)

### Community 148 - "evaluateDualValue"
Cohesion: 0.46
Nodes (6): commissionFromNet(), DualValueMode, DualValueResult, evaluateDualValue(), rp(), toRupiahInt()

### Community 150 - "e2e-debug-pos.cjs"
Cohesion: 0.29
Nodes (6): { _electron: electron }, fs, os, path, profile, root

## Knowledge Gaps
- **2 isolated node(s):** `RFC-4180`, `./tsconfig.json`
  These have ≤1 connection - possible missing edges. (Counts symbols only; 1213 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **29 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `jsbarcode` connect `desktop/package.json` to `Products.tsx`?**
  _High betweenness centrality (0.054) - this node is a cross-community bridge._
- **What connects `RFC-4180`, `./tsconfig.json` to the rest of the system?**
  _2 weakly-connected nodes found - possible missing edges._
- **Should `asset-import.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.08412698412698413 - nodes in this community are weakly interconnected._
- **Why does `useAuth` connect `App` to `ResellerCommission.tsx`, `StockOpname.tsx`, `assetShared.tsx`, `Products.tsx`, `Reports.tsx`, `POS`, `POS.tsx`, `desktop/src/App.tsx`, `CustomerPaymentDialog.tsx`?**
  _High betweenness centrality (0.039) - this node is a cross-community bridge._
- **Should `web/package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.08387096774193549 - nodes in this community are weakly interconnected._
- **Why does `AppError` connect `AppError` to `asset-import.ts`, `createSettlement`, `inbound.ts`, `fixed-assets.ts`, `transactions.ts`, `superadmin-crud.ts`, `inventory.ts`, `auth.ts`, `asset-reports.ts`, `supplier.ts`, `customer.ts`, `reports.ts`, `safety.ts`, `fixed-assets.test.ts`, `disposeAsset`, `reseller-commission.test.ts`, `printer.ts`, `admin.ts`, `procurement.ts`, `import-export.ts`, `reseller-commission.ts`, `superadmin.ts`, `outbox.ts`, `sales-invoices.ts`?**
  _High betweenness centrality (0.038) - this node is a cross-community bridge._
- **Should `compilerOptions` be split into smaller, more focused modules?**
  _Cohesion score 0.10526315789473684 - nodes in this community are weakly interconnected._