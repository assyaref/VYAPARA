# Graph Report - VYAPARA POS Windows Desktop hybird  (2026-12-01)

## Corpus Check
- 272 files · ~321,992 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 29 file(s) not represented in the graph (top: .pid 8, .csv 5, (none) 3)

## Summary
- 2610 nodes · 5939 edges · 143 communities (115 shown, 28 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 20 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `7282e387`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- SupplierInvoices.tsx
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
- HttpError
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
- pos.ts
- src/sync.ts
- OfflineSync.tsx
- customer.ts
- depreciation.ts
- e2e-supplier-invoice.cjs
- Reports.tsx
- AppDatabase
- printer.ts
- e2e-smoke.cjs
- assets.d.ts
- helpers/app.ts
- xlsx.ts
- e2e-purchase-return.cjs
- owner.ts
- createWindow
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
- schemas.test.ts
- e2e-debug-pos.cjs
- sync/credentials.ts
- eslint-plugin-react-hooks@^5.2.0
- shot-assets.cjs
- credentials.ts
- VyaparaDatabase
- e2e-piutang.cjs
- reseller-commission.ts
- ref_vitest
- stress-4.5.test.ts
- e2e-shot-pos.cjs
- ref_os
- sync-engine.test.ts
- seed-demo.mjs
- ref_node_crypto
- e2e-reseller-commission.cjs
- e2e-customer-payment.cjs
- import-export.ts
- workspaces
- @types/react-dom@^19.3.0
- vitest@^5.1.0
- services/sync.ts
- e2e-pos-dual-value.cjs
- sales-invoices.ts
- create-backup.cjs
- sync-server.test.ts
- fixed-assets.test.ts
- electron-builder@^26.18.0
- ref_react
- shot-manual2.cjs
- nsis
- typescript@^5.9.3
- AppError
- globals@^6.1.0
- postcss@^8.4.33
- @types/react@^19.3.0
- db.test.ts
- drizzle-kit
- unbuild@^3.0.1
- @neondatabase/serverless@^1.2.0
- tailwindcss@^4.3.5
- vite-tsconfig-paths@^6.1.1
- src/db/open.ts
- transactions.ts
- PurchaseReturns.tsx
- eslint-plugin-react-hooks@^5.2.0
- Products.tsx

## God Nodes (most connected - your core abstractions)
1. `AppError` - 161 edges
2. `AppDatabase` - 88 edges
3. `createWindow()` - 71 edges
4. `setupAdmin()` - 37 edges
5. `useAuth` - 36 edges
6. `logAudit()` - 35 edges
7. `vyaparaApi()` - 32 edges
8. `money()` - 31 edges
9. `handleRequest()` - 31 edges
10. `App()` - 30 edges

## Surprising Connections (you probably didn't know these)
- `runDownloadOnce()` --calls--> `encodeCursor()`  [EXTRACTED]
  apps/desktop/electron/main/sync/download.ts → packages/shared/src/sync.ts
- `createDb()` --calls--> `AppDatabase`  [EXTRACTED]
  apps/desktop/electron/main/services/transactions.test.ts → apps/desktop/electron/main/db/open.ts
- `createDb()` --calls--> `AppDatabase`  [EXTRACTED]
  apps/desktop/electron/main/services/finance.test.ts → apps/desktop/electron/main/db/open.ts
- `createDb()` --calls--> `AppDatabase`  [EXTRACTED]
  apps/desktop/electron/main/services/products.test.ts → apps/desktop/electron/main/db/open.ts
- `createDb()` --calls--> `AppDatabase`  [EXTRACTED]
  apps/desktop/electron/main/services/supplier.payment.test.ts → apps/desktop/electron/main/db/open.ts

## Import Cycles
- None detected.

## Communities (143 total, 28 thin omitted)

### Community 0 - "SupplierInvoices.tsx"
Cohesion: 0.36
Nodes (7): idr(), Invoice, Payables, statusCls(), statusLabel(), Supplier, SupplierInvoices()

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
Cohesion: 0.08
Nodes (25): devDependencies, autoprefixer@^10.4.16, drizzle-orm@^0.45.4, eslint@^9.21.2, eslint-plugin-react@^7.37.4, @fontsource/inter@^5.2.2, globals@^6.1.0, @playwright/test@^1.65.0 (+17 more)

### Community 8 - "package.json"
Cohesion: 0.07
Nodes (43): devDependencies, autoprefixer@^10.4.16, drizzle-orm@^0.45.4, electron@^45.3.1, eslint@^9.21.2, eslint-plugin-react@^7.37.4, @fontsource/inter@^5.2.2, @playwright/test@^1.65.0 (+35 more)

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
Nodes (13): openAppDatabase(), AppInfo, assetDetailWindows, customerTransactionWindows, EnvironmentStatus, getDb(), gotLock, resellerDetailWindows (+5 more)

### Community 16 - "compilerOptions"
Cohesion: 0.12
Nodes (15): compilerOptions, esModuleInterop, forceConsistentCasingInFileNames, module, moduleResolution, noUncheckedIndexedAccess, outDir, resolveJsonModule (+7 more)

### Community 17 - "fixed-assets.ts"
Cohesion: 0.05
Nodes (55): currentPeriod(), dateToMillis(), isValidPeriod(), periodEndDate(), usefulLifeFromRate(), assertPeriodNotFuture(), ASSET_CONDITIONS, ASSET_JOURNAL_SOURCE (+47 more)

### Community 18 - "ref_node_crypto"
Cohesion: 0.12
Nodes (12): SyncServerConfig, applyMigrations(), openSyncServerDb(), createSyncServer(), json(), makeEvent(), register(), require (+4 more)

### Community 19 - "Dashboard.tsx"
Cohesion: 0.09
Nodes (42): api, ApiError, Freshness, OwnerAccount, OwnerSummary, request(), tokenStore, App() (+34 more)

### Community 20 - "sync"
Cohesion: 0.10
Nodes (19): context, dockerfile, interval, retries, start_period, test, timeout, services (+11 more)

### Community 21 - "outbox.ts"
Cohesion: 0.08
Nodes (29): countOutboxEvents(), recordStockMovement(), appendOutboxEvent(), AppendOutboxInput, eventPayloadSchemas, isoDateSchema, listOutboxEvents(), mapRow() (+21 more)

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
Cohesion: 0.09
Nodes (44): buildConflictRecord(), detectConcurrentUpdate(), detectConflictForEvent(), detectDuplicateEvent(), detectOutOfOrderEvent(), detectStaleVersion(), getEntityVersion(), upsertEntityVersion() (+36 more)

### Community 29 - "createWindow"
Cohesion: 0.18
Nodes (13): checkForUpdates(), downloadUpdate(), getUpdateStatus(), installUpdate(), loadAutoUpdater(), onUpdateStatus(), setStatus(), status (+5 more)

### Community 30 - "main/db/open.ts"
Cohesion: 0.07
Nodes (12): applyMigrations(), applySql(), AppOrm, connect(), countOf(), MIGRATIONS, normalizeLegacySchema(), renameColumnIfNeeded() (+4 more)

### Community 31 - "schema.ts"
Cohesion: 0.05
Nodes (37): cashDrawers, cashMovements, categories, customers, customerTransactions, deviceIdentity, expenseRecords, goodsReceiving (+29 more)

### Community 32 - "inventory.ts"
Cohesion: 0.06
Nodes (60): setup(), addOpnameItem(), applyStockMovement(), approveStockAdjustment(), assertOpnameOpen(), bulkAddOpnameItems(), cancelStockOpname(), completeStockOpname() (+52 more)

### Community 33 - "schemas.ts"
Cohesion: 0.05
Nodes (73): AuthChangePasswordSchema, AuthTokenSchema, BestSellingQuerySchema, CashDrawerCloseSchema, CashDrawerOpenSchema, CashDrawerQuerySchema, CashierPerformanceQuerySchema, CashMovementsQuerySchema (+65 more)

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
Cohesion: 0.14
Nodes (14): build, appId, directories, electronDist, electronVersion, files, npmRebuild, productName (+6 more)

### Community 38 - "auth.ts"
Cohesion: 0.19
Nodes (24): assertNotLocked(), assertPasswordPolicy(), assertPermission(), changePassword(), clearFailures(), failures, hashToken(), issueSession() (+16 more)

### Community 39 - "asset-reports.ts"
Cohesion: 0.11
Nodes (30): asOfReport(), ASSET_REPORT_TYPES, AssetReport, AssetReportType, DISPOSAL_LABEL, disposalReport(), filterAssets(), getAssetReport() (+22 more)

### Community 40 - "ref_node_crypto"
Cohesion: 0.10
Nodes (24): app, backupCfg, config, port, BackupConfig, backupConfigFromEnv(), BackupObject, BackupRunResult (+16 more)

### Community 41 - "HttpError"
Cohesion: 0.29
Nodes (7): HttpError, readJsonBody(), requireBearerDeviceAuth(), sendError(), sendJson(), sendOk(), SYNC_LIMITS

### Community 43 - "supplier.ts"
Cohesion: 0.12
Nodes (27): createContext(), createSupplier(), createSupplierInvoice(), deactivateSupplier(), generateSupplierCode(), getSupplier(), getSupplierBalance(), getSupplierInvoice() (+19 more)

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
Nodes (54): CashDrawerRecord, CashFlow, CashMovementRecord, closeCashDrawer(), DrawerRow, ExpenseRecord, ExpenseRow, getCashDrawer() (+46 more)

### Community 50 - "e2e-unpacked.cjs"
Cohesion: 0.25
Nodes (6): { _electron: electron }, fs, os, path, results, root

### Community 51 - "perf-probe.cjs"
Cohesion: 0.25
Nodes (7): { _electron: electron }, fs, os, path, profile, root, t0

### Community 52 - "src/app.ts"
Cohesion: 0.17
Nodes (18): ADMIN_DASHBOARD_HTML, applyOwnerCors(), handleRequest(), sendHtml(), SyncServerDb, AppError, AdminOverview, adminOverview() (+10 more)

### Community 53 - "fixed-assets.test.ts"
Cohesion: 0.21
Nodes (30): AppError, logAudit(), periodStartDate(), addAssetDocument(), addMaintenance(), assertModifiable(), cleanText(), correctOpeningBalance() (+22 more)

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
Cohesion: 0.04
Nodes (76): AlertRow, App(), Dashboard(), dayKey(), fmtIDR(), fmtShort(), icons, idr (+68 more)

### Community 58 - "pos.ts"
Cohesion: 0.36
Nodes (8): assertMoney(), PAYMENT_METHODS, PaymentLine, PaymentMethod, quoteSale(), SaleQuote, Settlement, settlePayments()

### Community 59 - "src/sync.ts"
Cohesion: 0.08
Nodes (31): DeviceRegisterResponse, DeviceTokenRenewResponse, SyncDownloadResponse, SyncUploadResponse, TransportError, TransportOptions, aggregateIdSchema, aggregateTypeSchema (+23 more)

### Community 60 - "OfflineSync.tsx"
Cohesion: 0.47
Nodes (4): initial, OfflineSync(), phaseLabel(), SyncConnectionPanel()

### Community 61 - "customer.ts"
Cohesion: 0.09
Nodes (38): createCustomer(), customerCode(), CustomerRecord, CustomerRow, CustomerTransactionRecord, CustomerTxRow, CustomerWindowDashboard, deactivateCustomer() (+30 more)

### Community 62 - "depreciation.ts"
Cohesion: 0.16
Nodes (26): accumulatedBefore(), addMonths(), annualStraightLine(), bookValue(), buildSchedule(), chargeForPeriod(), DEFAULT_METHOD, DEFAULT_RATE_BP (+18 more)

### Community 63 - "e2e-supplier-invoice.cjs"
Cohesion: 0.25
Nodes (6): { _electron: electron }, fs, os, path, results, root

### Community 64 - "Reports.tsx"
Cohesion: 0.11
Nodes (18): BestSellingRow, CashierRow, ExpenseRow, GrossProfitRow, paymentMethodLabel(), PrintDocument, PrintDraft, PurchaseRow (+10 more)

### Community 65 - "AppDatabase"
Cohesion: 0.11
Nodes (16): AppDatabase, createDb(), createDb(), appendOutboxEventMock, createCustomerRecord(), createDb(), createTestDb(), getAdminUserId() (+8 more)

### Community 66 - "printer.ts"
Cohesion: 0.20
Nodes (29): AssetDetail, buildAssetCardHtml(), buildCommissionSettlementHtml(), buildCustomerPaymentHtml(), buildDeliveryOrderDotMatrixHtml(), buildInvoiceHtml(), buildPrintPreviewHtml(), buildReceiptHtml() (+21 more)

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
Nodes (29): addDays(), authenticateOwner(), createOwnerAccount(), dayDiff(), DUMMY_HASH, EventRow, hashOwnerPassword(), listOwnerAccounts() (+21 more)

### Community 73 - "createWindow"
Cohesion: 0.12
Nodes (18): clampLimit(), createAssetDetailWindow(), createCustomerTransactionWindow(), createResellerDetailWindow(), createWindow(), isOnline(), licensePersistencePath(), loadToken() (+10 more)

### Community 74 - "ref_fs"
Cohesion: 0.18
Nodes (7): { app, BrowserWindow }, fs, fs, lines, replacement, content, fs

### Community 75 - "dependencies"
Cohesion: 0.22
Nodes (9): dependencies, better-sqlite3@^13.2.0, react@^19.3.1, react-dom@^19.3.1, zustand@^5.1.0, better-sqlite3, react, react-dom (+1 more)

### Community 76 - "e2e-superadmin.cjs"
Cohesion: 0.25
Nodes (6): { _electron: electron }, fs, os, path, results, root

### Community 77 - "assetShared.tsx"
Cohesion: 0.08
Nodes (80): dateText(), dateTimeText(), KpiCard(), kpiIcons, money(), Panel(), vyaparaApi(), AssetDashboard() (+72 more)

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
Cohesion: 0.12
Nodes (23): AdminPermissionRecord, AdminRoleRecord, AdminUserRecord, countActiveSuperadmins(), createRole(), createUser(), deactivateRole(), deactivateUser() (+15 more)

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

### Community 95 - "schemas.test.ts"
Cohesion: 0.17
Nodes (11): AuthLoginSchema, AuthSetupSchema, ipcFail(), ipcOk(), PaymentLineSchema, PERMISSIONS, ProductCreateSchema, ProductUpdateSchema (+3 more)

### Community 96 - "e2e-debug-pos.cjs"
Cohesion: 0.29
Nodes (6): { _electron: electron }, fs, os, path, profile, root

### Community 97 - "sync/credentials.ts"
Cohesion: 0.38
Nodes (7): ensureToken(), clearSyncCredentials(), credsPath(), loadSyncCredentials(), saveSyncCredentials(), SyncCredentials, userDataDir

### Community 98 - "eslint-plugin-react-hooks@^5.2.0"
Cohesion: 0.33
Nodes (4): eslint-plugin-react-hooks@^5.2.0, @types/react@^19.3.0, eslint-plugin-react-hooks, @types/react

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
Nodes (67): aggregateByReseller(), cancelCommission(), cashAccountFor(), chooseGranularity(), COMMISSION_STATUSES, commissionById(), commissionByInvoice(), CommissionDashboard (+59 more)

### Community 104 - "ref_vitest"
Cohesion: 0.23
Nodes (6): DeviceIdentity, getOrCreateDeviceIdentity(), identityFilePath(), persist(), readPersisted(), { state }

### Community 105 - "stress-4.5.test.ts"
Cohesion: 0.16
Nodes (6): getPendingConflicts(), adminId(), createSale(), makeDb(), seedProduct(), { state }

### Community 106 - "e2e-shot-pos.cjs"
Cohesion: 0.29
Nodes (6): { _electron: electron }, fs, os, path, profile, root

### Community 107 - "ref_os"
Cohesion: 0.11
Nodes (15): { chromium }, path, { _electron: electron }, path, root, { _electron: electron }, fs, os (+7 more)

### Community 108 - "sync-engine.test.ts"
Cohesion: 0.09
Nodes (49): SyncOutboxStatus, createSyncCoordinator(), clearTimer(), refreshCounts(), runCycle(), schedule(), setPhase(), startPeriodic() (+41 more)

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

### Community 117 - "services/sync.ts"
Cohesion: 0.16
Nodes (14): AuthScope, downloadEvents(), ExistingEventRow, ingestEventsBatch(), UploadEventInput, validateEventBusiness(), decodeCursor(), encodeCursor() (+6 more)

### Community 118 - "e2e-pos-dual-value.cjs"
Cohesion: 0.22
Nodes (7): checks, { _electron: electron }, fs, os, path, profile, root

### Community 119 - "sales-invoices.ts"
Cohesion: 0.20
Nodes (15): assertCommissionEditable(), assertInvoiceValues(), ensureSalesInvoice(), getSalesInvoiceByTransaction(), invoiceNumber(), listSalesInvoices(), readInvoice(), SalesInvoiceRecord (+7 more)

### Community 120 - "create-backup.cjs"
Cohesion: 0.15
Nodes (8): crypto, Database, db, fs, OUTPUT_PATH, path, bcryptjs@^3.0.3, bcryptjs

### Community 121 - "sync-server.test.ts"
Cohesion: 0.48
Nodes (6): download(), json(), makeEvent(), register(), salePayload(), upload()

### Community 122 - "fixed-assets.test.ts"
Cohesion: 0.24
Nodes (8): ASSET_ACCOUNTS, listPurchaseInvoiceLines(), journalsFor(), LAST, monthsAgo(), newLaptop(), NOW, listJournalEntries()

### Community 124 - "ref_react"
Cohesion: 0.10
Nodes (25): Customer(), CustomerRecord, CustomerPaymentDialog(), digits(), fifo(), fmtInput(), METHODS, money() (+17 more)

### Community 125 - "shot-manual2.cjs"
Cohesion: 0.33
Nodes (5): { _electron: electron }, fs, os, path, root

### Community 126 - "nsis"
Cohesion: 0.33
Nodes (6): nsis, allowToChangeInstallationDirectory, deleteAppDataOnUninstall, include, oneClick, perMachine

### Community 128 - "AppError"
Cohesion: 0.23
Nodes (11): CatalogCategory, CatalogUnit, createCategory(), createUnit(), deleteCategory(), deleteUnit(), normDescription(), normName() (+3 more)

### Community 132 - "db.test.ts"
Cohesion: 0.10
Nodes (15): assertIntegrity(), backupDatabase(), restoreDatabase(), custTxns, Database, db, receivables, txns (+7 more)

### Community 138 - "src/db/open.ts"
Cohesion: 0.22
Nodes (5): here, MIGRATIONS, require, desktopSrc, sharedSrc

### Community 139 - "transactions.ts"
Cohesion: 0.11
Nodes (18): creditSale(), transact(), sell(), getSettings(), readValue(), StoreSettings, updateSettings(), assertQuantity() (+10 more)

### Community 140 - "PurchaseReturns.tsx"
Cohesion: 0.38
Nodes (6): fmtDate(), idr(), PoDetail, PurchaseOrder, PurchaseReturn, PurchaseReturns()

### Community 142 - "Products.tsx"
Cohesion: 0.47
Nodes (5): BarcodeSvg(), EMPTY_FORM, idr(), Product, ProductsPage()

## Knowledge Gaps
- **2 isolated node(s):** `RFC-4180`, `./tsconfig.json`
  These have ≤1 connection - possible missing edges. (Counts symbols only; 1105 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **28 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `AppError` connect `fixed-assets.test.ts` to `AppError`, `db.test.ts`, `transactions.ts`, `fixed-assets.ts`, `outbox.ts`, `superadmin-crud.ts`, `ref_node_crypto`, `inventory.ts`, `auth.ts`, `asset-reports.ts`, `supplier.ts`, `reports.ts`, `superadmin.ts`, `customer.ts`, `printer.ts`, `createWindow`, `admin.ts`, `procurement.ts`, `reseller-commission.ts`, `import-export.ts`, `sales-invoices.ts`?**
  _High betweenness centrality (0.047) - this node is a cross-community bridge._
- **What connects `RFC-4180`, `./tsconfig.json` to the rest of the system?**
  _2 weakly-connected nodes found - possible missing edges._
- **Should `web/package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.08387096774193549 - nodes in this community are weakly interconnected._
- **Why does `electron` connect `createWindow` to `sync/credentials.ts`, `printer.ts`, `credentials.ts`, `package.json`, `createWindow`, `ref_fs`, `main.ts`, `superadmin.ts`?**
  _High betweenness centrality (0.047) - this node is a cross-community bridge._
- **Should `compilerOptions` be split into smaller, more focused modules?**
  _Cohesion score 0.10526315789473684 - nodes in this community are weakly interconnected._
- **Why does `loadAutoUpdater()` connect `createWindow` to `desktop/package.json`?**
  _High betweenness centrality (0.040) - this node is a cross-community bridge._
- **Should `compilerOptions` be split into smaller, more focused modules?**
  _Cohesion score 0.09523809523809523 - nodes in this community are weakly interconnected._