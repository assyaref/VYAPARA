# PROMPT FINAL — Manajemen Persediaan Bahan Produksi Percetakan (Tahap 0 → Production)

**Proyek:** VYAPARA POS Windows Desktop Hybrid (Electron + React + TypeScript + SQLite/Drizzle, sync ke Supabase)
**Klien:** PARKER GRAFIKA
**Tanggal:** 2026-12-24
**Bahasa:** Indonesia

---

## 0. LATAR BELAKANG DAN TUJUAN

Implementasikan modul **"Manajemen Persediaan Bahan Produksi Percetakan"** untuk PARKER GRAFIKA. Modul ini mencatat pemakaian bahan baku percetakan (kertas, vinyl, tinta, dsb.) yang dipakai saat produksi cetakan, secara manual oleh petugas — **bukan otomatis oleh POS**.

Tujuan akhir: petugas dapat mencatat pemakaian bahan baku produksi, stok dikurangi secara akurat, nilai stok dinilai dengan Moving Weighted Average, dan laporan pemakaian/terbuang dapat diekspor.

---

## 1. PRINSIP UTAMA (TIDAK BOLEH DI LANGGARKAN)

1. **Pemakaian bahan dicatat manual oleh petugas.** POS tidak boleh otomatis memotong bahan baku.
2. **Bahan baku dan produk jadi/jasa cetak adalah item berbeda.** POS hanya memotong item yang dijual; pencatatan produksi hanya memotong bahan baku.
3. **Item yang dijual langsung sekaligus dipakai produksi (misal kertas) boleh pakai satu stok**, tetapi setiap unit hanya boleh dipotong sekali: lewat penjualan **ATAU** pemakaian produksi — tidak keduanya.
4. **Tidak membuat sistem stok kedua.** `products.stock` + `stock_movements` adalah satu-satunya sumber kebenaran.
5. **Jangan mengubah perilaku POS, procurement, stock adjustment, dan stock opname yang sudah berjalan.** Jika prinsip utama menuntut perubahan POS, jelaskan dulu dan tunggu persetujuan.
6. **Setiap perubahan stok:** satu DB transaction, memakai `applyStockMovement`/`recordStockMovement`, idempotency key, outbox event `inventory.movement.recorded`, dan `audit_log`.
7. **Stok tidak boleh negatif.**
8. **Uang disimpan sebagai integer Rupiah.**
9. **Koreksi dilakukan dengan transaksi pembalik**, bukan mengedit atau menghapus pergerakan.
10. **Migrasi bersifat aditif**, memakai nomor berikutnya yang belum terpakai, didaftarkan di `apps/desktop/electron/main/db/open.ts`, dan `schema.ts` ikut diperbarui.
11. **Jangan menjalankan migrasi pada database produksi.** Uji pada salinan.

---

## 2. KONTEKS TEKNIS YANG SUDAH TERVERIFIKASI (Tahap 0)

Berikut adalah temuan Tahap 0 yang sudah diverifikasi terhadap source code. Prompt ini ditulis berdasarkan temuan ini, jangan diragukan lagi:

| Item | Temuan | Lokasi |
|------|--------|--------|
| Last migration | `021-printing-products` | `apps/desktop/electron/main/db/open.ts` line 55 |
| Migration array | `MIGRATIONS` di `open.ts` lines 33-56 | `apps/desktop/electron/main/db/open.ts` |
| Schema mirror | `apps/desktop/drizzle/schema.ts` | `products`, `stock_movements`, `transaction_items`, `printing_orders` |
| Movement types (CHECK constraint SQL + JS array) | 8 types: `stock_in, stock_out, adjustment, opname, purchase, sale, return_in, return_out` | `inventory.ts` line 103 |
| Stock movement core | `applyStockMovement` / `recordStockMovement` (transactional, rejects negative stock unless adjustment) | `apps/desktop/electron/main/services/inventory.ts` |
| Outbox pattern | `sync_outbox` table, eventType `inventory.movement.recorded`, idempotency_key | `inventory.ts`, `schema.ts` |
| Audit log | `logAudit` service | `apps/desktop/electron/main/services/audit.ts` |
| POS does NOT auto-deduct raw materials | `transactions.ts` lines 523-555: hanya non-printing items yang mendapat `sale` movement | `apps/desktop/electron/main/services/transactions.ts` |
| createProduct | Printing products forced stock=0, validates cost as integer Rupiah | `apps/desktop/electron/main/services/products.ts` |
| receiveGoods | Records `purchase` movement, does NOT update product cost / moving average | `apps/desktop/electron/main/services/procurement.ts` |
| schema.ts column types | `price REAL`, `cost REAL`, `stock REAL`, `quantity REAL` | `apps/desktop/drizzle/schema.ts` |
| Money convention | Integer Rupiah di subtotal, total_amount, unit_price, production_cost, sale_amount | `transactions.ts`, `printing_orders` |
| vyapara-shared | `packages/shared/src/printing.ts` — `PrintingProductConfig`, `PrintingSpecification`, `calculatePrintingQuote`, `calculateManualPrintingQuote` | `packages/shared/src/` |
| IPC channels | `preload.ts` exposes `vyapara` API; `main.ts` handles `ipcMain.handle` | `apps/desktop/electron/preload/preload.ts`, `apps/desktop/electron/main/main.ts` |
| Permissions | `inventory:read`, `inventory:write`, `inventory:adjust`, `inventory:opname`, `inventory:approve` | `packages/shared/src/schemas.ts` PERMISSIONS |
| UI patterns | `StockOpname.tsx`, `StockAdjustments.tsx`, navigation "Inventaris & Aset", permission `inventory:*` | `apps/desktop/src/` |

---

## 3. CARA KERJA (WAJIB DI IKUTI)

- Kerja **satu fase pada satu kali** (Tahap 0 → 1 → 2 → 3 → 4 → 5).
- Setelah setiap fase selesai, laporkan:
  1. File yang diubah
  2. Hasil test yang benar-benar dijalankan (lint, typecheck, Vitest, build)
  3. Risiko yang masih ada
- **Tunggu persetujuan sebelum mulai fase berikutnya.**
- Tidak ada kode yang diubah sebelum fase disetujui.

---

## 4. SPECIFIKASI TEKNIS PER TAHAP

### TAHAP 1: DATA DASAR

**Tujuan:** Mendefinisikan item type penanda, konversi satuan, dan dukungan bahan roll.

#### 1.1 Item Type (`item_type` pada `products`)
Tambahkan kolom `item_type` ke tabel `products` dengan nilai:
- `'selling'` — barang jual (dipotong stok via POS penjualan)
- `'production'` — bahan produksi (dipotong stok via pemakaian produksi, bukan POS)
- `'both'` — keduanya (dipotong via penjualan ATAU produksi, tidak keduanya)

Default: `'selling'` untuk produk lama.

#### 1.2 Konversi Satuan per Produk
Tabel baru `product_unit_conversion`:
- `product_id` TEXT REFERENCES products(id)
- `buy_unit_id` TEXT REFERENCES units(id) — satuan beli (misal 'rim')
- `base_unit_id` TEXT REFERENCES units(id) — satuan dasar (misal 'lembar')
- `factor` REAL NOT NULL — 1 buy_unit = factor base_unit (misal 1 rim = 500 lembar)
- UNIQUE(product_id, buy_unit_id, base_unit_id)

Stok disimpan dalam **satuan dasar**. Saat barang masuk dengan satuan beli, dikonversi ke satuan dasar dengan factor.

#### 1.3 Lebar Roll untuk Bahan Roll
Tabel baru `product_roll_width`:
- `product_id` TEXT REFERENCES products(id) PRIMARY KEY
- `width_cm` REAL NOT NULL — lebar roll dalam cm
- UNIQUE: lebar berbeda = item berbeda (produk dengan lebar berbeda treated sebagai produk berbeda)

#### 1.4 Hitung Pemakaian m²
- `area_sqm = (width_cm * length_cm) / 10000`
- Untuk banner/stiker: pemakaian bahan dihitung dalam m²
- Stok dalam satuan dasar (lembar/meter) dikonversi ke m² saat diperlukan

#### 1.5 Migration Tahap 1
- Nomor migrasi: **022** (berikutnya setelah 021)
- Nama: `022-production-raw-materials.sql`
- Aditif: `ALTER TABLE products ADD COLUMN item_type TEXT DEFAULT 'selling' CHECK (item_type IN ('selling','production','both'));`
- Create tabel `product_unit_conversion` dan `product_roll_width`
- Register di `open.ts` MIGRATIONS array
- Update `schema.ts` untuk mencerminkan kolom baru dan tabel baru

#### 1.6 Update layanan produk
- `createProduct`: terima `item_type`, `unit_id`, validasi `item_type`
- `updateProduct`: dukung update `item_type`
- `listProducts`: sertakan `item_type` dalam response
- `products.ts` `ProductRecord`: tambah field `item_type`

#### 1.7 Test Tahap 1
- Jalankan migrasi 022 pada database **kopi** (bukan produksi)
- Verifikasi `item_type` tersimpan dan terbaca
- Verifikasi konversi satuan (1 rim = 500 lembar) bekerja
- Verifikasi lebar roll berbeda = item berbeda
- `npm run lint`, `npm run typecheck`, `npm run build`

---

### TAHAP 2: TRANSAKSI

**Tujuan:** Transaksi stok non-PO, barang keluar umum, pemakaian produksi, dan pembatalan via transaksi pembalik.

#### 2.1 Movement Types Baru
Tambahkan ke `MOVEMENT_TYPES` di `inventory.ts`:
- `'production_use'` — pemakaian bahan baku produksi (stock out)
- `'production_waste'` — bahan rusak/terbuang saat produksi (stock out)
- `'production_return'` — pembalikan/stok kembali dari produksi (stock in)
- `'stock_in_non_po'` — barang masuk tanpa PO (stock in)
- `'stock_out_general'` — barang keluar umum (stock out)

*Catatan:* Karena SQLite CHECK constraint pada `movement_type` di `stock_movements`, perlu migrasi untuk rebuild tabel atau gunakan pendekatan aditif. Verifikasi constraint yang ada di `021-printing-products.sql` dan migration sebelumnya.

#### 2.2 Pemakaian Produksi (Production Use)
Fungsi baru `recordProductionUsage(db, input)`:
- Input: `productId`, `quantityUsed` (satuan dasar), `quantityWaste`, `printingOrderId` (nomor order cetak), `operatorId` (user), `notes`, `idempotencyKey`
- Dalam satu DB transaction:
  1. `applyStockMovement` type `production_use`, quantityChange = -quantityUsed
  2. `applyStockMovement` type `production_waste`, quantityChange = -quantityWaste (jika > 0)
  3. Append outbox event `inventory.movement.recorded` dengan idempotency key
  4. `audit_log` untuk semua perubahan
- Validasi: stok tidak boleh negatif (lebih dari stok tersedia = error)
- Tabel baru `production_usages` untuk mencatat detail pemakaian:
  - `id`, `printing_order_id`, `product_id`, `quantity_used`, `quantity_waste`, `area_sqm`, `operator_id`, `notes`, `created_at`

#### 2.3 Barang Masuk Non-PO
Fungsi baru `recordStockInNonPO(db, input)`:
- Input: `productId`, `quantity`, `unitId` (satuan beli), `unitPrice`, `supplierId` (optional), `notes`, `idempotencyKey`
- Konversi quantity ke satuan dasar via `product_unit_conversion`
- `applyStockMovement` type `stock_in_non_po`, quantityChange = +konverted quantity
- Outbox + audit_log

#### 2.4 Barang Keluar Umum
Fungsi baru `recordStockOutGeneral(db, input)`:
- Input: `productId`, `quantity`, `notes`, `idempotencyKey`
- `applyStockMovement` type `stock_out_general`, quantityChange = -quantity
- Validasi stok tidak negatif
- Outbox + audit_log

#### 2.5 Pembatalan via Transaksi Pembalik
- Setiap pergerakan produksi dapat dibatalkan dengan membuat transaksi pembalik (reversal movement) dengan tipe berlawanan
- Contoh: `production_use` dibatalkan dengan `production_return` (quantity positif)
- Jangan edit atau hapus pergerakan lama

#### 2.6 Migration Tahap 2
- Nomor migrasi: **023**
- Nama: `023-production-transactions.sql`
- Create tabel `production_usages`
- Tambahkan movement type values ke CHECK constraint (perlu `ALTER TABLE` atau recreate tabel dengan constraint baru — verifikasi pendekatan terbaik di SQLite)
- Register di `open.ts`, update `schema.ts`

#### 2.7 IPC Channel Baru
- `inventory:recordProductionUsage` → `inventory:recordProductionUsage` handler di `main.ts`
- `inventory:recordStockInNonPO` → handler
- `inventory:recordStockOutGeneral` → handler
- Tambahkan ke `preload.ts` dan `vyapara-shared` schemas jika diperlukan

#### 2.8 Test Tahap 2
- Verifikasi pemakaian produksi mengurangi stok bahan baku (bukan produk jual)
- Verifikasi stok tidak boleh negatif
- Verifikasi pembatalan via transaksi pembalik mengembalikan stok
- Verifikasi idempotensi (idempotency key mencegah duplikasi)
- Verifikasi outbox event dan audit_log tertulis
- `npm run lint`, `npm run typecheck`, `npm run build`

---

### TAHAP 3: VALUASI (Moving Weighted Average)

**Tujuan:** Nilai stok dihitung dengan Moving Weighted Average (MWA) per produk.

#### 3.1 Tabel Nilai Stok
Tabel baru `product_stock_value`:
- `product_id` TEXT REFERENCES products(id) PRIMARY KEY
- `unit_cost` INTEGER NOT NULL DEFAULT 0 — HPP per unit satuan dasar (integer Rupiah)
- `total_value` INTEGER NOT NULL DEFAULT 0 — total nilai stok
- `updated_at` TEXT NOT NULL

#### 3.2 Logika MWA
- Saat barang masuk (purchase / stock_in_non_po): hitung MWA baru
  - `new_total_value = old_total_value + (quantity_in * unit_price_in)`
  - `new_total_qty = old_total_qty + quantity_in`
  - `new_unit_cost = new_total_value / new_total_qty` (bulatkan ke integer)
- Saat barang keluar (sale / production_use / stock_out_general): gunakan `unit_cost` saat itu, tidak mengubah nilai historis
- Saat adjustment/opname: nilai dapat disesuaikan dengan transaksi pembalik atau adjustment

#### 3.3 Migrasi Historis
- Untuk produk yang sudah ada, inisialisasi `unit_cost` dari `products.cost` jika tersedia, atau 0
- Jangan mengubah nilai historis yang sudah ada

#### 3.4 Migration Tahap 3
- Nomor migrasi: **024**
- Nama: `024-stock-valuation-mwa.sql`
- Create tabel `product_stock_value`
- Register di `open.ts`, update `schema.ts`

#### 3.5 Test Tahap 3
- Verifikasi MWA dihitung dengan benar setelah beberapa kali barang masuk dengan harga berbeda
- Verifikasi nilai stok tidak berubah saat barang keluar (gunakan unit cost lama)
- Verifikasi sinkronisasi tidak berurutan tidak merusak nilai
- `npm run lint`, `npm run typecheck`, `npm run build`

---

### TAHAP 4: UI DAN LAPORAN

**Tujuan:** Antarmuka pengguna untuk manajemen persediaan bahan produksi dan laporan.

Ikuti pola `StockOpname.tsx` dan `StockAdjustments.tsx`, permission `inventory:*`, navigasi "Inventaris & Aset".

#### 4.1 Halaman Master Data Bahan Produksi
- Daftar produk dengan filter `item_type` (selling/production/both)
- Form tambah/edit produk: item_type, unit conversion, roll width
- Validasi: lebar berbeda = item berbeda

#### 4.2 Halaman Pemakaian Produksi
- Form catat pemakaian bahan: produk, jumlah terpakai, rusak/terbuang, nomor order cetak, operator, catatan
- Daftar riwayat pemakaian produksi
- Tampilkan stok tersedia sebelum mencatat

#### 4.3 Halaman Barang Masuk Non-PO
- Form catat barang masuk tanpa PO: produk, jumlah, satuan beli, harga satuan, supplier
- Otomatis konversi ke satuan dasar

#### 4.4 Halaman Barang Keluar Umum
- Form catat barang keluar: produk, jumlah, catatan
- Validasi stok cukup

#### 4.5 Dashboard Persediaan
- Kartu stok per bahan produksi (stok saat ini, nilainya)
- Peringatan stok rendah (low stock alerts)
- Daftar order cetak yang belum ada catatan pemakaian

#### 4.6 Laporan Pemakaian & Terbuang
- Tabel laporan pemakaian bahan per periode
- Tabel laporan bahan terbuang per periode
- Export PDF / XLSX / CSV (gunakan `file:savePdf`, `file:saveXlsx`, `file:saveCsv` yang sudah ada)
- Harga beli per supplier-bahan

#### 4.7 Kartu Stok per Bahan
- Riwayat pergerakan stok per bahan (stock_movements filter by product_id + movement_type)
- Saldo awal, masuk, keluar, saldo akhir

#### 4.8 Permission & Navigasi
- Tambahkan permission `inventory:production_use` (atau gunakan `inventory:write` yang sudah ada)
- Navigasi di "Inventaris & Aset"
- Hanya role yang punya permission yang dapat akses

#### 4.9 Test Tahap 4
- Verifikasi semua halaman render dengan benar
- Verifikasi permission melindungi halaman
- Verifikasi export PDF/XLSX/CSV berhasil
- Verifikasi data tersimpan dan terbaca dengan benar
- Build aplikasi dan jalankan secara manual

---

### TAHAP 5: PENGUJIAN

**Tujuan:** Memastikan semua aturan teknis terpenuhi dan tidak ada regresi.

#### 5.1 Daftar Pengujian WAJIB

| No | Pengujian | Kriteria Lulus |
|----|-----------|----------------|
| 1 | POS tidak memotong bahan baku | Transaksi POS dengan produk `item_type='production'` tidak mengubah `products.stock` |
| 2 | Tidak ada pemotongan ganda | Satu unit bahan tidak dipotong kedua kali (lewat penjualan DAN produksi) |
| 3 | Konversi & pembulatan | 1 rim = 500 lembar, pembulatan konsisten |
| 4 | Stok tidak cukup | Pemakaian melebihi stok ditolak (error) |
| 5 | Idempotensi | Sama idempotency key = tidak ada duplikasi pergerakan |
| 6 | Pembalikan | Transaksi pembalik mengembalikan stok dengan benar |
| 7 | Rata-rata (MWA) | Nilai stok dihitung dengan MWA yang benar |
| 8 | Sinkronisasi ulang | Outbox event tersinkronisasi tanpa duplikasi |
| 9 | Permission | Tanpa `inventory:*` tidak dapat akses halaman produksi |
| 10 | Regresi POS | Penjualan barang jual tetap memotong stok seperti sebelumnya |

#### 5.2 Perintah Pengujian
```bash
npm run lint
npm run typecheck
npm run test        # Vitest
npm run build       # Electron build
```

#### 5.3 Database Pengujian
- Selalu uji pada **database kopi**, bukan produksi
- Backup database sebelum migrasi
- Verifikasi migrasi dapat dijalankan ulang tanpa error (idempotent)

---

## 5. FILE YANG AKAN DIUBAH (Daftar Lengkap)

### Database & Migration
1. `apps/desktop/drizzle/022-production-raw-materials.sql` — BARU
2. `apps/desktop/drizzle/023-production-transactions.sql` — BARU
3. `apps/desktop/drizzle/024-stock-valuation-mwa.sql` — BARU
4. `apps/desktop/electron/main/db/open.ts` — tambah 3 import + 3 entri MIGRATIONS
5. `apps/desktop/drizzle/schema.ts` — tambah kolom `item_type`, tabel baru, update `products`

### Layanan (Services)
6. `apps/desktop/electron/main/services/inventory.ts` — tambah movement types, fungsi produksi, MWA
7. `apps/desktop/electron/main/services/products.ts` — dukung `item_type`
8. `apps/desktop/electron/main/services/transactions.ts` — verifikasi tidak berubah (POS tidak auto-deduct)

### IPC & Preload
9. `apps/desktop/electron/main/main.ts` — tambah handler IPC baru
10. `apps/desktop/electron/preload/preload.ts` — tambah fungsi `vyapara` baru
11. `packages/shared/src/schemas.ts` — tambah permission/schema jika diperlukan

### UI (React)
12. `apps/desktop/src/ProductionUsage.tsx` — BARU (halaman pemakaian produksi)
13. `apps/desktop/src/StockInNonPO.tsx` — BARU (halaman barang masuk non-PO)
14. `apps/desktop/src/StockOutGeneral.tsx` — BARU (halaman barang keluar umum)
15. `apps/desktop/src/InventoryDashboard.tsx` — BARU (dashboard persediaan)
16. `apps/desktop/src/UsageReport.tsx` — BARU (laporan pemakaian/terbuang)
17. `apps/desktop/src/Navigation.tsx` — tambah entri navigasi "Inventaris & Aset" → produksi

### Test
18. `apps/desktop/electron/main/services/__tests__/production.test.ts` — BARU
19. `packages/shared/src/__tests__/mwa.test.ts` — BARU

---

## 6. KRITERIA PRODUCTION READY

Sebelum declare selesai (production):
- [ ] Semua migrasi (022, 023, 024) terdaftar di `open.ts` dan `schema.ts`
- [ ] Migrasi dapat dijalankan pada database kopi tanpa error
- [ ] POS tidak auto-deduct bahan baku (terverifikasi)
- [ ] Pemakaian produksi mengurangi stok bahan baku dengan benar
- [ ] Stok tidak boleh negatif dalam semua skenario
- [ ] MWA dihitung dengan benar
- [ ] Outbox event dan audit_log tertulis untuk setiap pergerakan stok
- [ ] Pembatalan via transaksi pembalik bekerja
- [ ] Idempotency key mencegah duplikasi
- [ ] UI mengikuti pola `StockOpname.tsx` / `StockAdjustments.tsx`
- [ ] Permission `inventory:*` melindungi halaman produksi
- [ ] Export PDF / XLSX / CSV bekerja
- [ ] `npm run lint` lulus tanpa error
- [ ] `npm run typecheck` lulus tanpa error
- [ ] `npm run test` (Vitest) lulus semua
- [ ] `npm run build` berhasil
- [ ] Pengujian regresi POS lulus (penjualan barang jual tetap memotong stok)

---

## 7. CATATAN PENTING UNTUK CLAUDE CODE

1. **Tidak ada sistem stok kedua.** Selalu pakai `products.stock` + `stock_movements`.
2. **POS tidak boleh diubah** untuk auto-deduct bahan baku. Jika ada kebutuhan perubahan POS, tanyakan dulu kepada user.
3. **Migrasi hanya pada database kopi.** Jangan sentuh database produksi.
4. **Stok tidak boleh negatif.** `applyStockMovement` sudah menangani ini, pastikan panggilan baru juga mematuhinya.
5. **Uang = integer Rupiah.** Jangan pakai floating point untuk uang.
6. **Pembalikan via transaksi baru**, jangan edit/hapus pergerakan lama.
7. **Setiap fase harus disetujui user sebelum lanjut ke fase berikutnya.** Laporkan file yang diubah, hasil test, dan risiko setelah setiap fase.

---

**Selesai.** Prompt ini siap disalinkan dan diberikan ke Claude Code untuk dikerjakan end-to-end dari Tahap 0 hingga production.