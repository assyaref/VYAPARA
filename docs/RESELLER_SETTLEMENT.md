# Reseller Settlement & Commission Management

Menu: **Keuangan → Komisi Reseller**. Dashboard utama: tabel **Pesanan Terbaru** menampilkan Nomor Invoice, Total POS, Total Invoice dan Komisi Reseller.

Modul ini dibangun di atas fitur Dual Value Transaction (migration 017) yang sudah ada. Nilai komisi **tidak pernah dihitung ulang** — semua angka dibaca dari `transactions.reseller_commission` / `reseller_commissions.commission_amount` yang disimpan saat transaksi kasir.

## Nilai Invoice & Reseller di kasir (modal "Periksa Pesanan")

`Nilai Bersih Toko = Nilai Invoice − Komisi Reseller`, dihitung oleh satu fungsi bersama
(`packages/shared/src/dual-value.ts` → `evaluateDualValue`) yang dipakai modal kasir **dan** backend.
Dua hubungan dengan Total POS (yang dibayar pelanggan di kasir) yang sah:

| Mode | Syarat | Contoh |
|---|---|---|
| Komisi dipotong dari invoice (default) | Nilai Invoice = Total POS | POS 475.000 · invoice 475.000 · komisi 75.000 → bersih 400.000 |
| Komisi ditambahkan ke invoice (perilaku Dual Value lama) | Nilai Invoice = Total POS + komisi | POS 400.000 · invoice 475.000 · komisi 75.000 → bersih 400.000 |

- Nilai Invoice mengikuti Total POS sampai kasir mengubahnya (tombol "= Total POS" untuk mengembalikan).
- Kasir boleh mengisi **Nilai Bersih Toko** lebih dulu; komisi dihitung `invoice − bersih` (dibatasi 0…invoice).
- Komisi > invoice, input kosong/NaN (→ 0), dan kombinasi yang tidak memenuhi salah satu mode ditolak dengan pesan jelas.
- Payload transaksi menyimpan subtotal, Total POS, nilai invoice, komisi, nama reseller dan `netStoreAmount`; backend memverifikasi `netStoreAmount = invoice − komisi`.

## Data model (migration `018-reseller-settlement`)

| Tabel | Isi |
|---|---|
| `resellers` | Master reseller (kode `RSL-0001`…). Dibackfill dari `reseller_commissions.reseller_name`; nama dicocokkan case-insensitive, nama kosong → "Reseller Umum". |
| `reseller_commissions` (+kolom) | `reseller_id`, `cancelled_at/by`, `cancel_reason`. Status lama `unpaid`/`closed` dipetakan ke `PENDING`/`NONE`. |
| `commission_settlements` | Satu pembayaran komisi: nomor `STL-YYYYMMDD-NNNNNN`, metode, tanggal, **referensi wajib**, catatan, `idempotency_key`, jurnal & jurnal pembalik. |
| `commission_settlement_items` | Alokasi pembayaran per komisi (mendukung pembayaran sebagian). |
| `chart_of_accounts` | Bagan akun minimal (sebelumnya belum ada): `1-1100` Kas, `1-1200` Bank, `2-1400` Utang Komisi Reseller, `6-1400` Beban Komisi Reseller. |
| `journal_entries`, `journal_lines` | Buku besar double-entry. CHECK debit = kredit; unique index "satu jurnal hidup per dokumen sumber". |

Migration bersifat aditif dan backward compatible; jurnal pengakuan untuk komisi yang sudah ada dibuat saat migrasi.

## Status komisi

`PENDING` → `PARTIALLY_PAID` → `PAID`; `CANCELLED` (hanya bila belum ada pembayaran aktif). `NONE` = transaksi tanpa komisi (tidak tampil di modul). Status dihitung ulang dari settlement aktif setiap kali ada perubahan.

## Akuntansi

| Peristiwa | Jurnal |
|---|---|
| Komisi diakui (transaksi kasir / edit invoice) | Dr 6-1400 Beban Komisi Reseller / Cr 2-1400 Utang Komisi Reseller |
| Komisi dibayar | Dr 2-1400 Utang Komisi Reseller / Cr 1-1100 Kas (tunai) atau 1-1200 Bank (lainnya) |
| Settlement / komisi dibatalkan | Jurnal pembalik (entri asli ditandai `REVERSED`, tidak pernah diedit/dihapus) |
| Nilai komisi pada invoice diubah | Jurnal pengakuan lama dibalik, jurnal baru diposting |

## Validasi & keamanan

- Pembayaran tidak boleh melebihi outstanding (dicek di dalam transaksi `BEGIN IMMEDIATE`).
- Anti pembayaran ganda: `idempotency_key` unik (double-click mengembalikan settlement yang sama), referensi pembayaran unik di antara settlement aktif, komisi lunas ditolak, baris duplikat ditolak.
- Settlement + item + status + jurnal + audit disimpan atomik.
- Edit invoice Dual Value yang sudah dibayar: komisi tidak boleh turun di bawah yang sudah dibayar dan reseller tidak boleh diganti.
- Akses: baca = `finance:read`; bayar/batalkan = `finance:write` (admin). Semua input IPC divalidasi zod.
- Audit log: `reseller.created`, `commission_settlement.created/cancelled`, `reseller_commission.cancelled`.

## Rekonsiliasi

Pembayaran perusahaan (customer) per invoice memakai aturan yang sama dengan jendela Piutang Pelanggan: pembayaran non-kredit di kasir + pembayaran piutang pelanggan yang dialokasikan. Pembayaran komisi **tidak pernah** dicatat sebagai pembayaran invoice perusahaan.

- `MATCHED` — invoice perusahaan lunas dan komisi tidak ada outstanding.
- `PARTIALLY_MATCHED` — sudah ada pembayaran di salah satu sisi, belum tuntas.
- `UNMATCHED` — belum ada pembayaran sama sekali.

Layar rekonsiliasi juga menampilkan saldo Utang Komisi di buku besar dan status keseimbangan jurnal.

## Profitabilitas

HPP = `transaction_items.cost × quantity` (biaya historis yang direkam saat penjualan). Bila ada item tanpa HPP, laba dan margin ditampilkan **N/A**.

- Laba Kotor Sebelum Komisi = Gross Invoice Sales − HPP
- Laba Kotor Setelah Komisi = Gross Invoice Sales − HPP − Komisi Reseller
- Margin = Laba Setelah Komisi ÷ Gross Invoice Sales

## Batasan yang diketahui

- Export memakai CSV (UTF-8 BOM, terbuka di Excel); belum ada file `.xlsx` native.
- Settlement belum disinkronkan ke sync server / Owner Dashboard (event outbox belum ditambahkan).
- Pembayaran komisi tunai tidak mengurangi saldo Dompet Kas (cash drawer) secara otomatis.
- Retur penjualan tidak otomatis membatalkan komisi; batalkan komisi secara manual bila perlu.
- Filter tanggal memakai batas hari UTC, sama dengan modul Laporan yang sudah ada.

## File

- `apps/desktop/drizzle/018-reseller-settlement.sql`
- `apps/desktop/electron/main/services/reseller-commission.ts` (+ `.test.ts`)
- `apps/desktop/electron/main/services/sales-invoices.ts` (hook)
- `apps/desktop/electron/main/services/printer.ts` (bukti pembayaran A4)
- `apps/desktop/electron/main/main.ts`, `apps/desktop/electron/preload/preload.ts` (IPC & jendela detail)
- `apps/desktop/src/ResellerCommission.tsx`, `ResellerDetailWindow.tsx`, `commissionUi.tsx`, `Finance.tsx`, `App.tsx`
- `evidence/e2e-reseller-commission.cjs` (E2E terhadap aplikasi hasil build)
