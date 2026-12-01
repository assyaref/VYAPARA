# Graph Report - VYAPARA POS Windows Desktop hybird  (2026-12-01)

## Corpus Check
- 252 files · ~279,939 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 29 file(s) not represented in the graph (top: .pid 8, .csv 5, (none) 3)

## Summary
- 2330 nodes · 4947 edges · 144 communities (117 shown, 27 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 16 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `1c6f3d54`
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
- inbound.ts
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
- licenses.ts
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
- reseller-commission.test.ts
- steps
- superadmin.ts
- seed-reports.cjs
- App
- pos.ts
- src/sync.ts
- App.tsx
- customer.ts
- customer-payments.ts
- e2e-supplier-invoice.cjs
- Reports.tsx
- AppDatabase
- printer.ts
- e2e-smoke.cjs
- assets.d.ts
- customer.test.ts
- commissionUi.tsx
- e2e-purchase-return.cjs
- owner.ts
- createSyncCoordinator
- ref_fs
- dependencies
- e2e-superadmin.cjs
- SettlementTab
- e2e-customer-window.cjs
- tsconfig.electron.json
- e2e-stock-opname.cjs
- admin.ts
- nowIso
- steps
- procurement.ts
- e2e-license.cjs
- ref_path
- store.ts
- e2e-debug-pos.cjs
- Settings.tsx
- eslint-plugin-react-hooks@^5.2.0
- ref_react
- applyMigrations
- CustomerTransactionWindow.tsx
- e2e-piutang.cjs
- reseller-commission.ts
- PurchaseReturns.tsx
- stress-4.5.test.ts
- POS.tsx
- ref_os
- sync-engine.test.ts
- seed-demo.mjs
- createSettlement
- e2e-reseller-commission.cjs
- e2e-customer-payment.cjs
- import-export.ts
- workspaces
- @types/react-dom@^19.3.0
- vitest@^5.1.0
- electron
- e2e-pos-dual-value.cjs
- dual-value.ts
- create-backup.cjs
- sync-server.test.ts
- Products.tsx
- electron-builder@^26.18.0
- CustomerPaymentDialog.tsx
- shot-manual.cjs
- nsis
- typescript@^5.9.3
- sales-invoices.ts
- ref_react
- postcss@^8.4.33
- computeInvoicePaymentStates
- db.test.ts
- drizzle-kit
- @types/babel__core@^7.20.5
- @neondatabase/serverless@^1.2.0
- tailwindcss@^4.3.5
- vite-tsconfig-paths@^6.1.1
- gen-license-keypair.mjs
- transactions.ts
- ensureReseller
- eslint-plugin-react-hooks@^5.2.0
- @tailwindcss/vite@^4.3.5
- @vitejs/plugin-react@^1.2.0

## God Nodes (most connected - your core abstractions)
1. `AppError` - 131 edges
2. `AppDatabase` - 82 edges
3. `createWindow()` - 64 edges
4. `setupAdmin()` - 37 edges
5. `handleRequest()` - 31 edges
6. `useAuth` - 31 edges
7. `createSyncCoordinator()` - 28 edges
8. `createTransaction()` - 25 edges
9. `createProduct()` - 25 edges
10. `App()` - 23 edges

## Surprising Connections (you probably didn't know these)
- `assertInvoiceValues()` --calls--> `evaluateDualValue()`  [EXTRACTED]
  apps/desktop/electron/main/services/sales-invoices.ts → packages/shared/src/dual-value.ts
- `createTransaction()` --calls--> `evaluateDualValue()`  [EXTRACTED]
  apps/desktop/electron/main/services/transactions.ts → packages/shared/src/dual-value.ts
- `runDownloadOnce()` --calls--> `encodeCursor()`  [EXTRACTED]
  apps/desktop/electron/main/sync/download.ts → packages/shared/src/sync.ts
- `createTransaction()` --calls--> `quoteSale()`  [EXTRACTED]
  apps/desktop/electron/main/services/transactions.ts → packages/shared/src/pos.ts
- `createTransaction()` --calls--> `settlePayments()`  [EXTRACTED]
  apps/desktop/electron/main/services/transactions.ts → packages/shared/src/pos.ts

## Import Cycles
- None detected.

## Communities (144 total, 27 thin omitted)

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
Nodes (42): devDependencies, autoprefixer@^10.4.16, drizzle-orm@^0.45.4, eslint@^9.21.2, eslint-plugin-react@^7.37.4, @fontsource/inter@^5.2.2, globals@^6.1.0, @playwright/test@^1.65.0 (+34 more)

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

### Community 17 - "inbound.ts"
Cohesion: 0.13
Nodes (23): recordStockMovement(), createSalesReturn(), SalesReturnItemRecord, SalesReturnRecord, TiRow, TrRow, upsertEntityVersion(), applyBusinessEvent() (+15 more)

### Community 18 - "ref_node_crypto"
Cohesion: 0.09
Nodes (17): SyncServerConfig, applyMigrations(), here, MIGRATIONS, openSyncServerDb(), require, createSyncServer(), json() (+9 more)

### Community 19 - "Dashboard.tsx"
Cohesion: 0.09
Nodes (42): api, ApiError, Freshness, OwnerAccount, OwnerSummary, request(), tokenStore, App() (+34 more)

### Community 20 - "sync"
Cohesion: 0.10
Nodes (19): context, dockerfile, interval, retries, start_period, test, timeout, services (+11 more)

### Community 21 - "outbox.ts"
Cohesion: 0.09
Nodes (21): appendOutboxEvent(), AppendOutboxInput, eventPayloadSchemas, isoDateSchema, markOutboxAcknowledged(), markOutboxConflict(), markOutboxFailed(), OutboxEvent (+13 more)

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
Cohesion: 0.13
Nodes (27): buildConflictRecord(), detectConcurrentUpdate(), detectConflictForEvent(), detectDuplicateEvent(), detectOutOfOrderEvent(), detectStaleVersion(), getEntityVersion(), applyAutoResolution() (+19 more)

### Community 29 - "createWindow"
Cohesion: 0.29
Nodes (9): checkForUpdates(), downloadUpdate(), getUpdateStatus(), installUpdate(), loadAutoUpdater(), onUpdateStatus(), setStatus(), status (+1 more)

### Community 30 - "main/db/open.ts"
Cohesion: 0.08
Nodes (5): AppOrm, MIGRATIONS, normalizeLegacySchema(), renameColumnIfNeeded(), tableColumns()

### Community 31 - "schema.ts"
Cohesion: 0.05
Nodes (37): cashDrawers, cashMovements, categories, customers, customerTransactions, deviceIdentity, expenseRecords, goodsReceiving (+29 more)

### Community 32 - "inventory.ts"
Cohesion: 0.11
Nodes (22): addOpnameItem(), approveStockAdjustment(), completeStockOpname(), createStockAdjustment(), createStockOpname(), generateOpnameNumber(), getCurrentStock(), getOpnameItem() (+14 more)

### Community 33 - "schemas.ts"
Cohesion: 0.04
Nodes (84): AuthChangePasswordSchema, AuthLoginSchema, AuthSetupSchema, AuthTokenSchema, BestSellingQuerySchema, CashDrawerCloseSchema, CashDrawerOpenSchema, CashDrawerQuerySchema (+76 more)

### Community 34 - "e2e-f7-prelogin.cjs"
Cohesion: 0.25
Nodes (6): { _electron: electron }, fs, os, path, results, root

### Community 35 - "ResellerCommission.tsx"
Cohesion: 0.12
Nodes (19): kpiIcons, paymentMethodLabel(), td, tdR, th, thR, CommissionRow, DashboardData (+11 more)

### Community 36 - "e2e-mgmt-acceptance.cjs"
Cohesion: 0.25
Nodes (6): { _electron: electron }, fs, os, path, results, root

### Community 37 - "build"
Cohesion: 0.14
Nodes (14): build, appId, directories, electronDist, electronVersion, files, npmRebuild, productName (+6 more)

### Community 38 - "auth.ts"
Cohesion: 0.15
Nodes (28): assertNotLocked(), assertPasswordPolicy(), assertPermission(), changePassword(), clearFailures(), failures, hashToken(), issueSession() (+20 more)

### Community 39 - "licenses.ts"
Cohesion: 0.24
Nodes (9): AppError, activateLicense(), createLicense(), generateLicenseKey(), LicenseRecord, listLicenses(), mapLicense(), maskLicenseKey() (+1 more)

### Community 40 - "ref_node_crypto"
Cohesion: 0.10
Nodes (24): app, backupCfg, config, port, BackupConfig, backupConfigFromEnv(), BackupObject, BackupRunResult (+16 more)

### Community 41 - "src/app.ts"
Cohesion: 0.21
Nodes (16): ADMIN_DASHBOARD_HTML, applyOwnerCors(), handleRequest(), sendHtml(), SyncServerDb, HttpError, readJsonBody(), requireBearerDeviceAuth() (+8 more)

### Community 43 - "supplier.ts"
Cohesion: 0.12
Nodes (25): createContext(), createSupplier(), createSupplierInvoice(), deactivateSupplier(), generateSupplierCode(), getSupplier(), getSupplierBalance(), getSupplierInvoice() (+17 more)

### Community 44 - "ErrorBoundary"
Cohesion: 0.22
Nodes (3): ErrorBoundary, ErrorBoundaryProps, ErrorBoundaryState

### Community 45 - "e2e-loyalty.cjs"
Cohesion: 0.25
Nodes (6): { _electron: electron }, fs, os, path, results, root

### Community 46 - "helpers/app.ts"
Cohesion: 0.06
Nodes (54): DeviceIdentity, getOrCreateDeviceIdentity(), identityFilePath(), persist(), readPersisted(), activateLicense(), ActivationResult, getLicenseStatus() (+46 more)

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

### Community 52 - "StockOpname.tsx"
Cohesion: 0.32
Nodes (7): fmtDate(), idr(), Opname, OpnameItem, Product, StockOpname(), Valuation

### Community 53 - "reseller-commission.test.ts"
Cohesion: 0.16
Nodes (18): aggregateByReseller(), chooseGranularity(), getCommissionDashboard(), getResellerDetail(), getResellerPerformance(), getResellerProfitability(), LEDGER_ACCOUNTS, listCommissions() (+10 more)

### Community 54 - "steps"
Cohesion: 0.10
Nodes (19): GH_TOKEN, VYAPARA_PUBLISH, jobs, release, name, on, release, permissions (+11 more)

### Community 55 - "superadmin.ts"
Cohesion: 0.18
Nodes (12): ALL_PERMISSIONS, Branding, copyIcon(), copyLogo(), DEFAULT_BRANDING, ensureSuperadmin(), factoryReset(), FONT_WHITELIST (+4 more)

### Community 56 - "seed-reports.cjs"
Cohesion: 0.09
Nodes (14): argv, cleanup, crypto, Database, db, dbPath, fs, int() (+6 more)

### Community 57 - "App"
Cohesion: 0.21
Nodes (14): App(), applyToDocument(), Branding, cache, DEFAULTS, FONT_OPTIONS, getBranding(), listeners (+6 more)

### Community 58 - "pos.ts"
Cohesion: 0.36
Nodes (8): assertMoney(), PAYMENT_METHODS, PaymentLine, PaymentMethod, quoteSale(), SaleQuote, Settlement, settlePayments()

### Community 59 - "src/sync.ts"
Cohesion: 0.06
Nodes (45): DeviceRegisterResponse, DeviceTokenRenewResponse, SyncDownloadResponse, SyncUploadResponse, TransportError, TransportOptions, AuthScope, downloadEvents() (+37 more)

### Community 60 - "App.tsx"
Cohesion: 0.19
Nodes (13): AlertRow, Dashboard(), dayKey(), fmtIDR(), fmtShort(), icons, idr, KpiCard() (+5 more)

### Community 61 - "customer.ts"
Cohesion: 0.16
Nodes (18): createCustomer(), customerCode(), CustomerRow, CustomerTransactionRecord, CustomerTxRow, CustomerWindowDashboard, deactivateCustomer(), getCustomer() (+10 more)

### Community 62 - "customer-payments.ts"
Cohesion: 0.15
Nodes (19): AuditRecord, listAuditLogs(), logAudit(), CUSTOMER_PAYMENT_METHODS, CustomerPaymentMethod, CustomerPaymentRecord, CustomerReceivableSummary, getCustomerPayment() (+11 more)

### Community 63 - "e2e-supplier-invoice.cjs"
Cohesion: 0.25
Nodes (6): { _electron: electron }, fs, os, path, results, root

### Community 64 - "Reports.tsx"
Cohesion: 0.10
Nodes (20): PrintPreviewDialog(), PrintPreviewDialogProps, BestSellingRow, CashierRow, ExpenseRow, GrossProfitRow, paymentMethodLabel(), PrintDocument (+12 more)

### Community 65 - "AppDatabase"
Cohesion: 0.10
Nodes (31): AppDatabase, createDb(), createDb(), applyStockMovement(), listStockMovements(), assertReference(), assertUnique(), createProduct() (+23 more)

### Community 66 - "printer.ts"
Cohesion: 0.11
Nodes (42): clampLimit(), createCustomerTransactionWindow(), createResellerDetailWindow(), createWindow(), isOnline(), licensePersistencePath(), publicUser(), buildCommissionSettlementHtml() (+34 more)

### Community 67 - "e2e-smoke.cjs"
Cohesion: 0.22
Nodes (7): { _electron: electron }, fs, os, path, profile, results, root

### Community 68 - "assets.d.ts"
Cohesion: 0.29
Nodes (6): *.ico, *.jpeg, *.jpg, *.png, *.svg, *.webp

### Community 69 - "customer.test.ts"
Cohesion: 0.16
Nodes (10): CustomerRecord, appendOutboxEventMock, countOutboxEvents(), createCustomerRecord(), createDb(), createTestDb(), getAdminUserId(), realAppendOutboxEvent (+2 more)

### Community 70 - "commissionUi.tsx"
Cohesion: 0.16
Nodes (16): BADGE, btn, btnPrimary, ChartEmpty(), ColumnChart(), csvCell(), Filters, HBarChart() (+8 more)

### Community 71 - "e2e-purchase-return.cjs"
Cohesion: 0.25
Nodes (6): { _electron: electron }, fs, os, path, results, root

### Community 72 - "owner.ts"
Cohesion: 0.11
Nodes (29): addDays(), authenticateOwner(), createOwnerAccount(), dayDiff(), DUMMY_HASH, EventRow, hashOwnerPassword(), listOwnerAccounts() (+21 more)

### Community 73 - "createSyncCoordinator"
Cohesion: 0.22
Nodes (16): createSyncCoordinator(), clearTimer(), ensureToken(), refreshCounts(), runCycle(), schedule(), setPhase(), startPeriodic() (+8 more)

### Community 74 - "ref_fs"
Cohesion: 0.13
Nodes (11): { _electron: electron }, fs, os, path, profile, root, fs, lines (+3 more)

### Community 75 - "dependencies"
Cohesion: 0.22
Nodes (9): dependencies, better-sqlite3@^13.2.0, react@^19.3.1, react-dom@^19.3.1, zustand@^5.1.0, better-sqlite3, react, react-dom (+1 more)

### Community 76 - "e2e-superadmin.cjs"
Cohesion: 0.25
Nodes (6): { _electron: electron }, fs, os, path, results, root

### Community 77 - "SettlementTab"
Cohesion: 0.27
Nodes (21): dateText(), exportCsv(), FilterBar(), KpiCard(), money(), Panel(), StatusBadge(), todayIso() (+13 more)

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
Cohesion: 0.10
Nodes (34): AppError, AdminPermissionRecord, AdminRoleRecord, AdminUserRecord, countActiveSuperadmins(), createRole(), createUser(), deactivateRole() (+26 more)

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

### Community 94 - "ref_path"
Cohesion: 0.11
Nodes (15): { chromium }, path, { _electron: electron }, path, root, { _electron: electron }, fs, os (+7 more)

### Community 95 - "store.ts"
Cohesion: 0.28
Nodes (12): listUploadCandidates(), markOutboxAck(), markOutboxRetryable(), markOutboxSyncingBatch(), markOutboxTerminal(), revertSyncingToPending(), UploadCandidate, uploadEventsTransport() (+4 more)

### Community 96 - "e2e-debug-pos.cjs"
Cohesion: 0.29
Nodes (6): { _electron: electron }, fs, os, path, profile, root

### Community 97 - "Settings.tsx"
Cohesion: 0.16
Nodes (16): PasswordVisibilityToggle(), PasswordVisibilityToggleProps, AdminUser, Permission, permissionGroupLabels, Role, Setting, Settings() (+8 more)

### Community 98 - "eslint-plugin-react-hooks@^5.2.0"
Cohesion: 0.33
Nodes (4): eslint-plugin-react-hooks@^5.2.0, @types/react@^19.3.0, eslint-plugin-react-hooks, @types/react

### Community 99 - "ref_react"
Cohesion: 0.36
Nodes (7): idr(), Invoice, Payables, statusCls(), statusLabel(), Supplier, SupplierInvoices()

### Community 100 - "applyMigrations"
Cohesion: 0.28
Nodes (7): applyMigrations(), applySql(), connect(), countOf(), seedCatalog(), splitSql(), remediateKnownPassword()

### Community 101 - "CustomerTransactionWindow.tsx"
Cohesion: 0.36
Nodes (8): CustomerTransactionWindow(), Dashboard, dateText(), money(), PageButton(), statusClass(), ReasonDialog(), ReasonRequest

### Community 102 - "e2e-piutang.cjs"
Cohesion: 0.25
Nodes (6): { _electron: electron }, fs, os, path, results, root

### Community 103 - "reseller-commission.ts"
Cohesion: 0.07
Nodes (35): cancelSettlement(), COMMISSION_STATUSES, CommissionDashboard, CommissionFilters, CommissionJoinedRow, CommissionListRow, CommissionRow, CommissionStatus (+27 more)

### Community 104 - "PurchaseReturns.tsx"
Cohesion: 0.38
Nodes (6): fmtDate(), idr(), PoDetail, PurchaseOrder, PurchaseReturn, PurchaseReturns()

### Community 105 - "stress-4.5.test.ts"
Cohesion: 0.18
Nodes (5): adminId(), createSale(), makeDb(), seedProduct(), { state }

### Community 106 - "POS.tsx"
Cohesion: 0.19
Nodes (12): subscribeBranding(), CartItem, effectiveUnitPrice(), hueFromString(), idr(), initials(), parseRupiahInput(), PAYMENT_METHODS (+4 more)

### Community 107 - "ref_os"
Cohesion: 0.15
Nodes (10): { _electron: electron }, fs, os, path, root, { _electron: electron }, fs, os (+2 more)

### Community 108 - "sync-engine.test.ts"
Cohesion: 0.13
Nodes (24): SyncConnectionInfo, SyncEnrollInput, DownloadRunResult, runDownloadOnce(), InboundEvent, getDownloadCursor(), getSyncState(), recoverStaleSyncingOutbox() (+16 more)

### Community 109 - "seed-demo.mjs"
Cohesion: 0.22
Nodes (9): byDevice, DEVICES, METHODS, now, pick(), PRODUCTS, rand(), stock (+1 more)

### Community 110 - "createSettlement"
Cohesion: 0.20
Nodes (15): cancelCommission(), cashAccountFor(), commissionById(), commissionByInvoice(), commissionPaidAmount(), createSettlement(), idr(), liveJournal() (+7 more)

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

### Community 117 - "electron"
Cohesion: 0.25
Nodes (7): api, send(), withToken(), { app, BrowserWindow }, fs, electron@^45.3.1, electron

### Community 118 - "e2e-pos-dual-value.cjs"
Cohesion: 0.22
Nodes (7): checks, { _electron: electron }, fs, os, path, profile, root

### Community 119 - "dual-value.ts"
Cohesion: 0.46
Nodes (6): commissionFromNet(), DualValueMode, DualValueResult, evaluateDualValue(), rp(), toRupiahInt()

### Community 120 - "create-backup.cjs"
Cohesion: 0.05
Nodes (26): VyaparaDatabase, crypto, Database, db, fs, OUTPUT_PATH, path, custTxns (+18 more)

### Community 121 - "sync-server.test.ts"
Cohesion: 0.48
Nodes (6): download(), json(), makeEvent(), register(), salePayload(), upload()

### Community 122 - "Products.tsx"
Cohesion: 0.47
Nodes (5): BarcodeSvg(), EMPTY_FORM, idr(), Product, ProductsPage()

### Community 124 - "CustomerPaymentDialog.tsx"
Cohesion: 0.31
Nodes (10): CustomerPaymentDialog(), digits(), fifo(), fmtInput(), METHODS, money(), newKey(), Summary (+2 more)

### Community 125 - "shot-manual.cjs"
Cohesion: 0.33
Nodes (5): { _electron: electron }, fs, os, path, root

### Community 126 - "nsis"
Cohesion: 0.33
Nodes (6): nsis, allowToChangeInstallationDirectory, deleteAppDataOnUninstall, include, oneClick, perMachine

### Community 128 - "sales-invoices.ts"
Cohesion: 0.36
Nodes (9): assertCommissionEditable(), assertInvoiceValues(), ensureSalesInvoice(), getSalesInvoiceByTransaction(), invoiceNumber(), listSalesInvoices(), readInvoice(), SalesInvoiceRecord (+1 more)

### Community 129 - "ref_react"
Cohesion: 0.18
Nodes (6): Category, rootElement, initial, OfflineSync(), phaseLabel(), SyncConnectionPanel()

### Community 131 - "computeInvoicePaymentStates"
Cohesion: 0.60
Nodes (4): computeInvoicePaymentStates(), InvoicePaymentState, tenderSplit(), unallocatedPool()

### Community 132 - "db.test.ts"
Cohesion: 0.39
Nodes (3): assertIntegrity(), backupDatabase(), restoreDatabase()

### Community 138 - "gen-license-keypair.mjs"
Cohesion: 0.50
Nodes (3): privPem, { publicKey, privateKey }, pubPem

### Community 139 - "transactions.ts"
Cohesion: 0.14
Nodes (15): creditSale(), transact(), sell(), getSettings(), readValue(), StoreSettings, updateSettings(), assertQuantity() (+7 more)

### Community 140 - "ensureReseller"
Cohesion: 0.67
Nodes (3): ensureReseller(), nextResellerCode(), normalizeResellerName()

## Knowledge Gaps
- **2 isolated node(s):** `RFC-4180`, `./tsconfig.json`
  These have ≤1 connection - possible missing edges. (Counts symbols only; 1017 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **27 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `electron` connect `electron` to `printer.ts`, `package.json`, `helpers/app.ts`, `main.ts`, `createWindow`?**
  _High betweenness centrality (0.057) - this node is a cross-community bridge._
- **What connects `RFC-4180`, `./tsconfig.json` to the rest of the system?**
  _2 weakly-connected nodes found - possible missing edges._
- **Should `useAuth` be split into smaller, more focused modules?**
  _Cohesion score 0.08522727272727272 - nodes in this community are weakly interconnected._
- **Why does `AppError` connect `admin.ts` to `sales-invoices.ts`, `db.test.ts`, `transactions.ts`, `inbound.ts`, `outbox.ts`, `superadmin-crud.ts`, `inventory.ts`, `auth.ts`, `supplier.ts`, `reports.ts`, `reseller-commission.test.ts`, `superadmin.ts`, `customer.ts`, `customer-payments.ts`, `AppDatabase`, `printer.ts`, `procurement.ts`, `reseller-commission.ts`, `createSettlement`, `import-export.ts`?**
  _High betweenness centrality (0.031) - this node is a cross-community bridge._
- **Should `web/package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.08387096774193549 - nodes in this community are weakly interconnected._
- **Why does `loadAutoUpdater()` connect `createWindow` to `desktop/package.json`?**
  _High betweenness centrality (0.028) - this node is a cross-community bridge._
- **Should `compilerOptions` be split into smaller, more focused modules?**
  _Cohesion score 0.10526315789473684 - nodes in this community are weakly interconnected._