# Graph Report - VYAPARA POS Windows Desktop hybird  (2026-12-01)

## Corpus Check
- 241 files · ~269,747 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 29 file(s) not represented in the graph (top: .pid 8, .csv 5, (none) 3)

## Summary
- 2247 nodes · 4677 edges · 144 communities (114 shown, 30 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 15 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `24df36e1`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- useAuth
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
- db.test.ts
- ref_node_crypto
- Dashboard.tsx
- sync
- outbox.ts
- superadmin-crud.ts
- demo.mjs
- vyapara.d.ts
- inbound.ts
- createWindow
- main/db/open.ts
- schema.ts
- inventory.ts
- schemas.ts
- e2e-f7-prelogin.cjs
- finance.ts
- e2e-mgmt-acceptance.cjs
- build
- auth.ts
- sync-engine.test.ts
- ref_node_crypto
- src/app.ts
- sql.d.ts
- supplier.ts
- ErrorBoundary
- e2e-loyalty.cjs
- helpers/app.ts
- e2e-procurement.cjs
- reports.ts
- e2e-unpacked.cjs
- perf-probe.cjs
- StockOpname.tsx
- e2e-shot-pos.cjs
- steps
- superadmin.ts
- seed-reports.cjs
- App
- pos.ts
- src/sync.ts
- App.tsx
- AppError
- ref_node_crypto
- e2e-supplier-invoice.cjs
- Reports.tsx
- products.ts
- printer.ts
- e2e-smoke.cjs
- assets.d.ts
- sync-server.test.ts
- AppError
- e2e-purchase-return.cjs
- owner.ts
- createSyncCoordinator
- ref_fs
- dependencies
- e2e-superadmin.cjs
- ResellerCommission.tsx
- ref_node_fs
- tsconfig.electron.json
- e2e-stock-opname.cjs
- admin.ts
- nowIso
- steps
- procurement.ts
- e2e-license.cjs
- ref_path
- license.ts
- e2e-debug-pos.cjs
- Settings.tsx
- eslint-plugin-react-hooks@^5.2.0
- ref_react
- ref_vitest
- create-superadmin.mjs
- e2e-piutang.cjs
- reseller-commission.ts
- PurchaseReturns.tsx
- reseller-commission.test.ts
- POS.tsx
- ref_os
- store.ts
- printer.test.ts
- createSettlement
- e2e-reseller-commission.cjs
- getCommissionDashboard
- import-export.ts
- workspaces
- @types/react-dom@^19.3.0
- vitest@^5.1.0
- VyaparaDatabase
- Products.tsx
- stress-4.5.test.ts
- create-backup.cjs
- schemas.test.ts
- requestJson
- electron-builder@^26.18.0
- CustomerTransactionWindow.tsx
- credentials.ts
- nsis
- typescript@^5.9.3
- sales-invoices.ts
- OfflineSync.tsx
- postcss@^8.4.33
- shot-login-credit.cjs
- build-installer.mjs
- drizzle-kit
- audit.ts
- @neondatabase/serverless@^1.2.0
- tailwindcss@^4.3.5
- vite-tsconfig-paths@^6.1.1
- eslint-plugin-react-hooks@^5.2.0
- transactions.ts
- seed-demo.mjs
- globals@^6.1.0
- @types/react@^19.3.0
- unbuild@^3.0.1

## God Nodes (most connected - your core abstractions)
1. `AppError` - 125 edges
2. `AppDatabase` - 78 edges
3. `createWindow()` - 61 edges
4. `setupAdmin()` - 37 edges
5. `handleRequest()` - 31 edges
6. `useAuth` - 31 edges
7. `createSyncCoordinator()` - 28 edges
8. `App()` - 23 edges
9. `createProduct()` - 23 edges
10. `createTransaction()` - 20 edges

## Surprising Connections (you probably didn't know these)
- `runDownloadOnce()` --calls--> `encodeCursor()`  [EXTRACTED]
  apps/desktop/electron/main/sync/download.ts → packages/shared/src/sync.ts
- `createDb()` --calls--> `AppDatabase`  [EXTRACTED]
  apps/desktop/electron/main/services/finance.test.ts → apps/desktop/electron/main/db/open.ts
- `createDb()` --calls--> `AppDatabase`  [EXTRACTED]
  apps/desktop/electron/main/services/reports.test.ts → apps/desktop/electron/main/db/open.ts
- `createDb()` --calls--> `AppDatabase`  [EXTRACTED]
  apps/desktop/electron/main/services/supplier.payment.test.ts → apps/desktop/electron/main/db/open.ts
- `createDb()` --calls--> `AppDatabase`  [EXTRACTED]
  apps/desktop/electron/main/services/supplier.test.ts → apps/desktop/electron/main/db/open.ts

## Import Cycles
- None detected.

## Communities (144 total, 30 thin omitted)

### Community 0 - "useAuth"
Cohesion: 0.09
Nodes (25): AuthState, useAuth, User, UserRole, CatalogPage(), Category, Unit, Customer() (+17 more)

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
Cohesion: 0.04
Nodes (13): openAppDatabase(), AppInfo, customerTransactionWindows, EnvironmentStatus, getDb(), gotLock, loadToken(), resellerDetailWindows (+5 more)

### Community 16 - "compilerOptions"
Cohesion: 0.12
Nodes (15): compilerOptions, esModuleInterop, forceConsistentCasingInFileNames, module, moduleResolution, noUncheckedIndexedAccess, outDir, resolveJsonModule (+7 more)

### Community 17 - "db.test.ts"
Cohesion: 0.10
Nodes (15): assertIntegrity(), backupDatabase(), restoreDatabase(), custTxns, Database, db, receivables, txns (+7 more)

### Community 18 - "ref_node_crypto"
Cohesion: 0.09
Nodes (17): SyncServerConfig, applyMigrations(), here, MIGRATIONS, openSyncServerDb(), require, SyncServerDb, createSyncServer() (+9 more)

### Community 19 - "Dashboard.tsx"
Cohesion: 0.09
Nodes (42): api, ApiError, Freshness, OwnerAccount, OwnerSummary, request(), tokenStore, App() (+34 more)

### Community 20 - "sync"
Cohesion: 0.10
Nodes (19): context, dockerfile, interval, retries, start_period, test, timeout, services (+11 more)

### Community 21 - "outbox.ts"
Cohesion: 0.08
Nodes (25): countOutboxEvents(), AppendOutboxInput, eventPayloadSchemas, isoDateSchema, listOutboxEvents(), mapRow(), markOutboxAcknowledged(), markOutboxConflict() (+17 more)

### Community 22 - "superadmin-crud.ts"
Cohesion: 0.22
Nodes (21): assertWritable(), coerce(), createRow(), CRUD_TABLES, CrudColumn, CrudTableDef, CrudTableInfo, deleteRows() (+13 more)

### Community 23 - "demo.mjs"
Cohesion: 0.12
Nodes (28): api(), args, CATEGORIES, DASH_PORT, DESKTOP_MAIN, ELECTRON, fail(), flag() (+20 more)

### Community 24 - "vyapara.d.ts"
Cohesion: 0.33
Nodes (5): *.css, SyncConnection, SyncStatusSnapshot, VyaparaIpcResult, Window

### Community 25 - "inbound.ts"
Cohesion: 0.13
Nodes (27): buildConflictRecord(), detectConcurrentUpdate(), detectConflictForEvent(), detectDuplicateEvent(), detectOutOfOrderEvent(), detectStaleVersion(), getEntityVersion(), upsertEntityVersion() (+19 more)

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
Cohesion: 0.10
Nodes (23): addOpnameItem(), approveStockAdjustment(), completeStockOpname(), createStockAdjustment(), createStockOpname(), generateOpnameNumber(), getCurrentStock(), getOpnameItem() (+15 more)

### Community 33 - "schemas.ts"
Cohesion: 0.05
Nodes (73): AuthChangePasswordSchema, AuthTokenSchema, BestSellingQuerySchema, CashDrawerCloseSchema, CashDrawerOpenSchema, CashDrawerQuerySchema, CashierPerformanceQuerySchema, CashMovementsQuerySchema (+65 more)

### Community 34 - "e2e-f7-prelogin.cjs"
Cohesion: 0.25
Nodes (6): { _electron: electron }, fs, os, path, results, root

### Community 35 - "finance.ts"
Cohesion: 0.13
Nodes (24): CashDrawerRecord, CashFlow, CashMovementRecord, closeCashDrawer(), DrawerRow, ExpenseRecord, ExpenseRow, getCashDrawer() (+16 more)

### Community 36 - "e2e-mgmt-acceptance.cjs"
Cohesion: 0.25
Nodes (6): { _electron: electron }, fs, os, path, results, root

### Community 37 - "build"
Cohesion: 0.14
Nodes (14): build, appId, directories, electronDist, electronVersion, files, npmRebuild, productName (+6 more)

### Community 38 - "auth.ts"
Cohesion: 0.09
Nodes (39): AppDatabase, createDb(), assertNotLocked(), assertPasswordPolicy(), assertPermission(), changePassword(), clearFailures(), failures (+31 more)

### Community 39 - "sync-engine.test.ts"
Cohesion: 0.21
Nodes (14): SyncOutboxStatus, DownloadRunResult, runDownloadOnce(), applyInboundEventAtomically(), InboundEvent, insertQuarantine(), validateInbound(), getDownloadCursor() (+6 more)

### Community 40 - "ref_node_crypto"
Cohesion: 0.10
Nodes (24): app, backupCfg, config, port, BackupConfig, backupConfigFromEnv(), BackupObject, BackupRunResult (+16 more)

### Community 41 - "src/app.ts"
Cohesion: 0.17
Nodes (23): ADMIN_DASHBOARD_HTML, applyOwnerCors(), handleRequest(), requireAdminToken(), sendHtml(), HttpError, readJsonBody(), requireBearerDeviceAuth() (+15 more)

### Community 43 - "supplier.ts"
Cohesion: 0.12
Nodes (27): createSupplier(), createSupplierInvoice(), deactivateSupplier(), generateSupplierCode(), getSupplier(), getSupplierBalance(), getSupplierInvoice(), getSupplierTransaction() (+19 more)

### Community 44 - "ErrorBoundary"
Cohesion: 0.22
Nodes (3): ErrorBoundary, ErrorBoundaryProps, ErrorBoundaryState

### Community 45 - "e2e-loyalty.cjs"
Cohesion: 0.25
Nodes (6): { _electron: electron }, fs, os, path, results, root

### Community 46 - "helpers/app.ts"
Cohesion: 0.19
Nodes (18): ADMIN_CREDENTIALS, AppFixture, AppInfo, authenticateViaIpc(), BridgeMethod, callBridge(), createTestProduct(), IpcResult (+10 more)

### Community 47 - "e2e-procurement.cjs"
Cohesion: 0.25
Nodes (6): { _electron: electron }, fs, os, path, results, root

### Community 49 - "reports.ts"
Cohesion: 0.12
Nodes (33): BestSellingRow, CashierPerformanceRow, dateExpression(), ExpenseReportRow, getBestSellingProducts(), getCashierPerformance(), getExpenseReport(), getGrossProfit() (+25 more)

### Community 50 - "e2e-unpacked.cjs"
Cohesion: 0.25
Nodes (6): { _electron: electron }, fs, os, path, results, root

### Community 51 - "perf-probe.cjs"
Cohesion: 0.25
Nodes (7): { _electron: electron }, fs, os, path, profile, root, t0

### Community 52 - "StockOpname.tsx"
Cohesion: 0.32
Nodes (7): fmtDate(), idr(), Opname, OpnameItem, Product, StockOpname(), Valuation

### Community 53 - "e2e-shot-pos.cjs"
Cohesion: 0.29
Nodes (6): { _electron: electron }, fs, os, path, profile, root

### Community 54 - "steps"
Cohesion: 0.10
Nodes (19): GH_TOKEN, VYAPARA_PUBLISH, jobs, release, name, on, release, permissions (+11 more)

### Community 55 - "superadmin.ts"
Cohesion: 0.10
Nodes (24): clampLimit(), createCustomerTransactionWindow(), createResellerDetailWindow(), createWindow(), isOnline(), licensePersistencePath(), publicUser(), listPrinters() (+16 more)

### Community 56 - "seed-reports.cjs"
Cohesion: 0.09
Nodes (14): argv, cleanup, crypto, Database, db, dbPath, fs, int() (+6 more)

### Community 57 - "App"
Cohesion: 0.20
Nodes (15): App(), applyToDocument(), Branding, cache, DEFAULTS, FONT_OPTIONS, getBranding(), listeners (+7 more)

### Community 58 - "pos.ts"
Cohesion: 0.36
Nodes (8): assertMoney(), PAYMENT_METHODS, PaymentLine, PaymentMethod, quoteSale(), SaleQuote, Settlement, settlePayments()

### Community 59 - "src/sync.ts"
Cohesion: 0.06
Nodes (45): DeviceRegisterResponse, DeviceTokenRenewResponse, SyncDownloadResponse, SyncUploadResponse, TransportError, TransportOptions, AuthScope, downloadEvents() (+37 more)

### Community 60 - "App.tsx"
Cohesion: 0.19
Nodes (13): AlertRow, Dashboard(), dayKey(), fmtIDR(), fmtShort(), icons, idr, KpiCard() (+5 more)

### Community 61 - "AppError"
Cohesion: 0.10
Nodes (34): AppError, createCustomer(), customerCode(), CustomerRow, CustomerTransactionRecord, CustomerTxRow, CustomerWindowDashboard, deactivateCustomer() (+26 more)

### Community 62 - "ref_node_crypto"
Cohesion: 0.21
Nodes (8): DeviceIdentity, getOrCreateDeviceIdentity(), identityFilePath(), persist(), readPersisted(), privPem, { publicKey, privateKey }, pubPem

### Community 63 - "e2e-supplier-invoice.cjs"
Cohesion: 0.25
Nodes (6): { _electron: electron }, fs, os, path, results, root

### Community 64 - "Reports.tsx"
Cohesion: 0.10
Nodes (20): PrintPreviewDialog(), PrintPreviewDialogProps, BestSellingRow, CashierRow, ExpenseRow, GrossProfitRow, paymentMethodLabel(), PrintDocument (+12 more)

### Community 65 - "products.ts"
Cohesion: 0.13
Nodes (21): applyStockMovement(), createContext(), assertReference(), assertUnique(), createProduct(), deactivateProduct(), listCategories(), listProducts() (+13 more)

### Community 66 - "printer.ts"
Cohesion: 0.19
Nodes (27): buildCommissionSettlementHtml(), buildDeliveryOrderDotMatrixHtml(), buildInvoiceHtml(), buildPrintPreviewHtml(), buildReceiptHtml(), buildReportHtml(), DEFAULT_CONFIG, escapeHtml() (+19 more)

### Community 67 - "e2e-smoke.cjs"
Cohesion: 0.22
Nodes (7): { _electron: electron }, fs, os, path, profile, results, root

### Community 68 - "assets.d.ts"
Cohesion: 0.29
Nodes (6): *.ico, *.jpeg, *.jpg, *.png, *.svg, *.webp

### Community 69 - "sync-server.test.ts"
Cohesion: 0.48
Nodes (6): download(), json(), makeEvent(), register(), salePayload(), upload()

### Community 70 - "AppError"
Cohesion: 0.23
Nodes (11): CatalogCategory, CatalogUnit, createCategory(), createUnit(), deleteCategory(), deleteUnit(), normDescription(), normName() (+3 more)

### Community 71 - "e2e-purchase-return.cjs"
Cohesion: 0.25
Nodes (6): { _electron: electron }, fs, os, path, results, root

### Community 72 - "owner.ts"
Cohesion: 0.13
Nodes (22): addDays(), dayDiff(), DUMMY_HASH, EventRow, hashOwnerPassword(), loadEvents(), localDate(), localMidnightUtc() (+14 more)

### Community 73 - "createSyncCoordinator"
Cohesion: 0.35
Nodes (12): createSyncCoordinator(), clearTimer(), ensureToken(), refreshCounts(), runCycle(), schedule(), setPhase(), startPeriodic() (+4 more)

### Community 74 - "ref_fs"
Cohesion: 0.18
Nodes (7): { app, BrowserWindow }, fs, fs, lines, replacement, content, fs

### Community 75 - "dependencies"
Cohesion: 0.22
Nodes (9): dependencies, better-sqlite3@^13.2.0, react@^19.3.1, react-dom@^19.3.1, zustand@^5.1.0, better-sqlite3, react, react-dom (+1 more)

### Community 76 - "e2e-superadmin.cjs"
Cohesion: 0.25
Nodes (6): { _electron: electron }, fs, os, path, results, root

### Community 77 - "ResellerCommission.tsx"
Cohesion: 0.10
Nodes (55): BADGE, btn, btnPrimary, ChartEmpty(), ColumnChart(), csvCell(), dateText(), exportCsv() (+47 more)

### Community 78 - "ref_node_fs"
Cohesion: 0.38
Nodes (6): clearSyncCredentials(), credsPath(), loadSyncCredentials(), saveSyncCredentials(), SyncCredentials, userDataDir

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
Cohesion: 0.17
Nodes (22): AppError, addHoursIso(), nowIso(), randomToken(), safeEqualHex(), sha256Hex(), authenticateBearerToken(), AuthenticatedDevice (+14 more)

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
Cohesion: 0.11
Nodes (15): { chromium }, path, { _electron: electron }, path, root, { _electron: electron }, fs, os (+7 more)

### Community 95 - "license.ts"
Cohesion: 0.24
Nodes (15): activateLicense(), ActivationResult, getLicenseStatus(), KEYS, LicenseStatus, normalizeServerUrl(), persistCurrentLicense(), PersistedLicense (+7 more)

### Community 96 - "e2e-debug-pos.cjs"
Cohesion: 0.29
Nodes (6): { _electron: electron }, fs, os, path, profile, root

### Community 97 - "Settings.tsx"
Cohesion: 0.17
Nodes (16): PasswordVisibilityToggle(), PasswordVisibilityToggleProps, AdminUser, Permission, permissionGroupLabels, Role, Setting, Settings() (+8 more)

### Community 98 - "eslint-plugin-react-hooks@^5.2.0"
Cohesion: 0.33
Nodes (4): eslint-plugin-react-hooks@^5.2.0, @types/react@^19.3.0, eslint-plugin-react-hooks, @types/react

### Community 99 - "ref_react"
Cohesion: 0.16
Nodes (9): Category, rootElement, idr(), Invoice, Payables, statusCls(), statusLabel(), Supplier (+1 more)

### Community 101 - "create-superadmin.mjs"
Cohesion: 0.29
Nodes (5): db, email, now, role, user

### Community 102 - "e2e-piutang.cjs"
Cohesion: 0.25
Nodes (6): { _electron: electron }, fs, os, path, results, root

### Community 103 - "reseller-commission.ts"
Cohesion: 0.07
Nodes (32): COMMISSION_STATUSES, CommissionDashboard, CommissionFilters, CommissionJoinedRow, CommissionListRow, CommissionRow, CommissionStatus, companyPaidByInvoice() (+24 more)

### Community 104 - "PurchaseReturns.tsx"
Cohesion: 0.38
Nodes (6): fmtDate(), idr(), PoDetail, PurchaseOrder, PurchaseReturn, PurchaseReturns()

### Community 105 - "reseller-commission.test.ts"
Cohesion: 0.17
Nodes (15): aggregateByReseller(), getResellerDetail(), getResellerPerformance(), getResellerProfitability(), LEDGER_ACCOUNTS, listCommissions(), listJournalEntries(), listRecentOrders() (+7 more)

### Community 106 - "POS.tsx"
Cohesion: 0.27
Nodes (11): CartItem, effectiveUnitPrice(), hueFromString(), idr(), initials(), parseRupiahInput(), PAYMENT_METHODS, PaymentLine (+3 more)

### Community 107 - "ref_os"
Cohesion: 0.15
Nodes (10): { _electron: electron }, fs, os, path, root, { _electron: electron }, fs, os (+2 more)

### Community 108 - "store.ts"
Cohesion: 0.18
Nodes (20): SyncConnectionInfo, SyncEnrollInput, getSyncState(), listUploadCandidates(), markOutboxAck(), markOutboxRetryable(), markOutboxSyncingBatch(), markOutboxTerminal() (+12 more)

### Community 109 - "printer.test.ts"
Cohesion: 0.14
Nodes (9): ReceiptPayload, PrintCallback, printWindows, receipt, setBranding(), api, send(), withToken() (+1 more)

### Community 110 - "createSettlement"
Cohesion: 0.26
Nodes (13): logAudit(), cancelCommission(), cancelSettlement(), cashAccountFor(), commissionById(), commissionPaidAmount(), createSettlement(), getSettlement() (+5 more)

### Community 111 - "e2e-reseller-commission.cjs"
Cohesion: 0.20
Nodes (7): checks, { _electron: electron }, fs, os, path, profile, root

### Community 112 - "getCommissionDashboard"
Cohesion: 0.33
Nodes (7): chooseGranularity(), getCommissionDashboard(), listSettlements(), msExpression(), periodKey(), queryCommissionRows(), toMillis()

### Community 113 - "import-export.ts"
Cohesion: 0.36
Nodes (8): headerIndex(), importCustomersCsv(), importProductsCsv(), ImportReport, ImportRowError, parseCsv(), toNum(), RFC-4180

### Community 114 - "workspaces"
Cohesion: 0.67
Nodes (3): workspaces, nohoist, packages

### Community 118 - "Products.tsx"
Cohesion: 0.47
Nodes (5): BarcodeSvg(), EMPTY_FORM, idr(), Product, ProductsPage()

### Community 119 - "stress-4.5.test.ts"
Cohesion: 0.16
Nodes (6): getPendingConflicts(), adminId(), createSale(), makeDb(), seedProduct(), { state }

### Community 120 - "create-backup.cjs"
Cohesion: 0.15
Nodes (8): crypto, Database, db, fs, OUTPUT_PATH, path, bcryptjs@^3.0.3, bcryptjs

### Community 121 - "schemas.test.ts"
Cohesion: 0.17
Nodes (11): AuthLoginSchema, AuthSetupSchema, ipcFail(), ipcOk(), PaymentLineSchema, PERMISSIONS, ProductCreateSchema, ProductUpdateSchema (+3 more)

### Community 122 - "requestJson"
Cohesion: 0.38
Nodes (6): classifyHttpError(), joinUrl(), readJsonLimited(), registerDeviceTransport(), requestJson(), SyncTransportError

### Community 124 - "CustomerTransactionWindow.tsx"
Cohesion: 0.48
Nodes (6): CustomerTransactionWindow(), Dashboard, dateText(), money(), PageButton(), statusClass()

### Community 125 - "credentials.ts"
Cohesion: 0.46
Nodes (6): clearSyncCredentials(), credsEncPath(), credsPath(), loadSyncCredentials(), saveSyncCredentials(), SyncCredentials

### Community 126 - "nsis"
Cohesion: 0.33
Nodes (6): nsis, allowToChangeInstallationDirectory, deleteAppDataOnUninstall, include, oneClick, perMachine

### Community 128 - "sales-invoices.ts"
Cohesion: 0.19
Nodes (16): assertCommissionEditable(), commissionByInvoice(), ensureReseller(), idr(), liveJournal(), nextResellerCode(), normalizeResellerName(), syncCommissionLedger() (+8 more)

### Community 129 - "OfflineSync.tsx"
Cohesion: 0.47
Nodes (4): initial, OfflineSync(), phaseLabel(), SyncConnectionPanel()

### Community 131 - "shot-login-credit.cjs"
Cohesion: 0.33
Nodes (5): { _electron: electron }, fs, os, path, root

### Community 132 - "build-installer.mjs"
Cohesion: 0.33
Nodes (4): builderArgs, desktopDir, releaseDir, root

### Community 139 - "transactions.ts"
Cohesion: 0.18
Nodes (12): recordStockMovement(), getSettings(), readValue(), StoreSettings, updateSettings(), assertQuantity(), createTransaction(), listTransactions() (+4 more)

### Community 140 - "seed-demo.mjs"
Cohesion: 0.22
Nodes (9): byDevice, DEVICES, METHODS, now, pick(), PRODUCTS, rand(), stock (+1 more)

## Knowledge Gaps
- **2 isolated node(s):** `RFC-4180`, `./tsconfig.json`
  These have ≤1 connection - possible missing edges. (Counts symbols only; 975 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **30 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `loadAutoUpdater()` connect `createWindow` to `desktop/package.json`?**
  _High betweenness centrality (0.247) - this node is a cross-community bridge._
- **What connects `RFC-4180`, `./tsconfig.json` to the rest of the system?**
  _2 weakly-connected nodes found - possible missing edges._
- **Should `useAuth` be split into smaller, more focused modules?**
  _Cohesion score 0.0873440285204991 - nodes in this community are weakly interconnected._
- **Why does `electron-updater` connect `desktop/package.json` to `createWindow`?**
  _High betweenness centrality (0.247) - this node is a cross-community bridge._
- **Should `web/package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.08387096774193549 - nodes in this community are weakly interconnected._
- **Why does `jsbarcode` connect `desktop/package.json` to `Products.tsx`?**
  _High betweenness centrality (0.210) - this node is a cross-community bridge._
- **Should `compilerOptions` be split into smaller, more focused modules?**
  _Cohesion score 0.10526315789473684 - nodes in this community are weakly interconnected._