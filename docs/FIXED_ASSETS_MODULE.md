# Inventory Valuation & Fixed Asset Management

Module that values merchandise inventory (stok opname, valuasi persediaan) and manages fixed assets
(inventaris lama & baru, penyusutan, pemeliharaan, pelepasan, laporan). Introduced by migration
`020-fixed-assets`.

**Separation rule.** Merchandise inventory stays in `products` / `stock_*` and is valued at HPP
(`products.cost`). Fixed assets live in `fixed_assets` / `asset_*` and use their own GL accounts.
The two are never mixed. Selling price is never used as capital value.

---

## 1. Architecture

| Layer | File | Responsibility |
|---|---|---|
| Migration | `apps/desktop/drizzle/020-fixed-assets.sql` | Additive schema, CoA rows, asset categories, permissions |
| Engine | `electron/main/services/depreciation.ts` | Pure depreciation math (no DB) |
| Service | `electron/main/services/fixed-assets.ts` | Register, edit, transfer, opening correction, maintenance, depreciation runs, disposal, documents, dashboard |
| Service | `electron/main/services/inventory.ts` | Stok opname (cost snapshot, edit/remove/bulk/cancel, finalization), stock valuation, valuation snapshots |
| Reports | `electron/main/services/asset-reports.ts` | 10 reports in one tabular shape |
| Export | `electron/main/services/xlsx.ts` | Dependency-free `.xlsx` writer (ZIP store + CRC-32) |
| Print | `electron/main/services/printer.ts` | `buildAssetCardHtml`, `printAssetCard` (Kartu Aset) |
| IPC | `electron/main/main.ts` | `assetHandler(...)`: zod validation → `requireUser` → `assertPermission` → service |
| Bridge | `electron/preload/preload.ts`, `src/vyapara.d.ts` | `window.vyapara.asset*`, `opname*`, `stockValuation`, `saveXlsx` |
| UI | `src/fixedAssets/*`, `src/InventoryValuation.tsx`, `src/StockOpname.tsx` | Pages, form, detail window |
| Window | `createAssetDetailWindow` in `main.ts`, route `#asset-detail?assetId=` | Separate BrowserWindow (same isolation as the reseller window) |

### Menu (sidebar group "Inventaris & Aset")

| Menu | View id | Permission |
|---|---|---|
| Asset Dashboard | `assetDashboard` | `asset:read` |
| Stok Opname | `stockOpname` (existing page, upgraded) | `inventory:read` (write: `inventory:opname`) |
| Inventory Valuation | `inventoryValuation` | `inventory:read` (snapshot: `inventory:write`) |
| Inventaris Lama / Baru | `assetsOld` / `assetsNew` | `asset:read` (write: `asset:write`) |
| Penyusutan | `depreciation` | `asset:read` (posting: `asset:write`) |
| Pemeliharaan Aset | `assetMaintenance` | `asset:read` |
| Pelepasan Aset | `assetDisposal` | `asset:read` (process: `asset:write`) |
| Laporan Aset | `assetReports` | `asset:read` / `inventory:read` per report |

Roles (from `packages/shared` `ROLE_PERMISSIONS`): **admin** gets everything, **viewer** gets
`asset:read`, and **cashier** gets no asset permission. Every IPC handler checks the permission
again on the server side, so hiding the menu is not the only protection.

---

## 2. Database (migration 020)

All money values are integer rupiah. Rates are basis points (2000 = 20 %). Dates are `YYYY-MM-DD`
and periods are `YYYY-MM`. The migration is backward compatible: it only adds tables, nullable
columns, indexes and seed rows.

### Changed existing tables
| Table | Added column | Meaning |
|---|---|---|
| `stock_opname_items` | `unit_cost REAL` | HPP snapshot, frozen at finalization. `NULL` = opname finalized before 020 (historical cost unknown, deliberately not guessed) |
| `stock_opname_items` | `updated_at` | Last edit of the count |
| `stock_opname` | `completed_at`, `cancelled_at`, `cancel_reason` | Finalization / cancellation audit |

The existing `inventory_valuation` / `inventory_valuation_items` tables are reused for valuation
snapshots (`method = 'standard'` = HPP from the product master).

### New tables
| Table | Key columns | Constraints |
|---|---|---|
| `asset_categories` | `code`, `name`, `default_method`, `default_rate_bp`, `default_useful_life_months` | unique code and name. 6 seeded categories (master config, not sample data) |
| `fixed_assets` | `asset_code`, `origin` OLD/NEW, `acquisition_date`, `acquisition_cost`, `residual_value`, `useful_life_months`, `depreciation_method`, `depreciation_rate_bp`, `depreciation_start_date`, `opening_period`, `opening_accumulated_depreciation`, `funding_source`, supplier and invoice links, `status`, `recognition_journal_id`, `deleted_at` | unique `asset_code`. FKs to category, supplier, supplier invoice (item), journal. CHECK residual < cost and opening accumulated ≤ depreciable amount |
| `asset_depreciations` | `asset_id`, `period`, `amount`, `accumulated_after`, `book_value_after`, `status`, `journal_entry_id`, `run_id` | **partial unique index `(asset_id, period) WHERE status='POSTED'`**, which prevents double depreciation at DB level |
| `asset_movements` | `movement_type` (REGISTER, EDIT, TRANSFER, STATUS, OPENING_CORRECTION, MAINTENANCE, DISPOSAL, RETIREMENT, DOCUMENT), from/to location and person, `reason`, `detail` JSON | Full change history per asset |
| `asset_maintenance` | `maintenance_date`, `maintenance_type`, `description`, `vendor`, `cost`, `next_due_date` | |
| `asset_disposals` | `disposal_number`, `disposal_type` SALE/WRITE_OFF/RETIREMENT, `proceeds`, cost, accumulated, `book_value`, `gain_loss`, `journal_entry_id` | unique per asset |
| `asset_documents` | `doc_type`, `file_name`, `stored_path`, `mime_type`, `size_bytes`, `deleted_at` | Files are copied to `userData/asset-documents/<assetId>/`. Removal is a soft delete |

### Chart of accounts added
`1-2100` Aset Tetap · `1-2900` Akumulasi Penyusutan (contra asset) · `2-1100` Utang Usaha ·
`3-1100` Ekuitas Saldo Awal · `6-1500` Beban Penyusutan · `7-1100` Laba Pelepasan · `8-1100` Rugi Pelepasan.

---

## 3. Depreciation engine

| Formula | Implementation |
|---|---|
| Depreciable = Cost − Residual | `depreciableAmount` |
| Annual (SL) = Depreciable × Rate | `annualStraightLine` |
| Monthly (SL) = Annual / 12 | `monthlyStraightLine` |
| Book value = Cost − Accumulated | `bookValue` |
| Declining balance: charge = round(Book × Rate / 12). The last month of the useful life takes the remainder down to residual | `chargeForPeriod` |

* **Default:** straight line at 20 %/year. For straight line, useful life = 100 % ÷ rate (20 % → 5 years).
* **Start:** the month of the depreciation start date (full-month convention). Default is the acquisition date.
* **Rounding:** charges come from the cumulative schedule `Acc(n) = round(D × rate × n / 12)`, so
  totals never drift and the last charge lands exactly on the depreciable amount.
* **Caps:** never below residual value. Stops when fully depreciated or when the asset is disposed or retired.
* **Double-posting guard:** an idempotent run (only unposted periods), the partial unique index, and
  the GL's unique live source `(source_type, source_id)`.
* **No future periods:** a run can only post up to the current month.

### Old assets (backdating)
An old asset keeps its real historical acquisition date and cost. Depreciation for every period before
**Tanggal Mulai Pembukuan** (asset setting, or per asset at registration) becomes
`opening_accumulated_depreciation` and is booked once as an opening journal. Depreciation is then posted
monthly from the opening period. The opening balance can be corrected later with a reason. The old
opening journal is reversed, a new one is posted, and the change is logged in `asset_movements` and `audit_log`.

### Verified calculation (from `depreciation.test.ts`)
| Case | Expected | Result |
|---|---|---|
| Rp10.000.000, SL 20 %, residual 0: annual | Rp2.000.000 | ✔ |
| Same: book value after 2 years (24 periods) | Rp6.000.000 | ✔ |
| 5-year total, each year exactly | Rp2.000.000 × 5, book 0 | ✔ |
| Residual Rp1.000.000 | annual Rp1.800.000, final book Rp1.000.000 | ✔ |
| Odd amount Rp1.000.003 − 7 | Σ charges = Rp999.996 exactly | ✔ |
| Old asset bought 36 months before bookkeeping start | opening accumulated Rp6.000.000 | ✔ |
| Rp5.600.000 after 57 months | book Rp280.000, remaining life 3 months | ✔ |

---

## 4. Accounting integration

| Event | Journal |
|---|---|
| New asset | Dr 1-2100 / Cr 1-1100 Kas · 1-1200 Bank · 2-1100 Utang Usaha (by funding source) |
| Old asset (opening) | Dr 1-2100 cost / Cr 1-2900 opening accumulated / Cr 3-1100 net book value |
| Monthly depreciation | Dr 6-1500 / Cr 1-2900 (one entry per asset per period) |
| Disposal / sale | Dr Kas/Bank proceeds + Dr 1-2900 accumulated [+ Dr 8-1100 loss] / Cr 1-2100 cost [+ Cr 7-1100 gain] |
| Correction | Reversal of the original entry + new entry. Entries are never edited or deleted |

**No double journals.** Purchases, supplier invoices and supplier payments do not post GL journals in
VYAPARA, so recognising an asset does not duplicate anything. Maintenance cost is informational only;
cash spent is recorded in the existing Keuangan (expense) module. Merchandise inventory valuation
posts no journal and keeps following the existing costing (HPP on the product master, snapshotted into
`transaction_items.cost` at sale).

**Purchase invoice link.** "Ambil dari Faktur Pembelian" pre-fills an asset from a supplier invoice
line and links `supplier_invoice_id` / `supplier_invoice_item_id`. A line can be registered at most
`quantity` times, which prevents double entry. Invoice lines are never converted to assets automatically.

---

## 5. Stok opname changes

* `unit_cost` is captured while counting and frozen at finalization, so later HPP changes do not change
  a finalized opname. Historical transaction costs are never modified.
* Before finalization the user can edit the header, edit counts inline, remove items, bulk-add all
  products (optionally by category), scan barcode/SKU, or cancel with a reason. After finalization
  the opname is read-only (enforced in the service and by an atomic status flip).
* **Bug fixed:** `completeStockOpname` reused one `stock_movements.id` for every item, so finalizing an
  opname with two or more differences hit a primary-key conflict and rolled back. Each item now gets
  its own movement id (regression test in `inventory-opname.test.ts`).
* Audit trail: `stock_opname.created / updated / item_updated / item_removed / bulk_added / completed / cancelled`.

---

## 6. Reports

Stock Valuation · Stock Opname (single session or history) · Old Asset Register · New Asset Register ·
Fixed Asset Register · Depreciation Schedule (posted + projected) · Accumulated Depreciation (as of date) ·
Asset Book Value (as of date) · Asset Movement · Asset Disposal.
Filters: period, category, location, status (where relevant). Export: PDF (`file:savePdf`),
Excel `.xlsx` (`file:saveXlsx`), CSV with UTF-8 BOM (`file:saveCsv`).

---

## 7. Validation evidence

| Check | Result |
|---|---|
| Type-check desktop / Electron / shared | pass |
| ESLint (desktop src + electron + shared) | 0 problems |
| Unit + integration tests (`npx vitest run`) | 36 files, 371 tests pass (51 new) |
| Migration on copies of 2 real databases (schema 016 → 020 and 013 → 020) | applied, all business rows identical, `integrity_check` ok, 0 FK problems, ledger balanced |
| UI screenshots (built app, throwaway profile) | `evidence/fixed-assets/*.png`, generated by `node evidence/shot-assets.cjs` |

New test files: `depreciation.test.ts`, `fixed-assets.test.ts`, `inventory-opname.test.ts`, `xlsx.test.ts`.
