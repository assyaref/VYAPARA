# Naskah Demo VYAPARA — Kasir + Owner Dashboard

Durasi ±20 menit. Semua berjalan di laptop, **tidak butuh internet**.

---

## 1. Persiapan

### Malam sebelumnya
- [ ] Laptop dicas penuh, bawa charger.
- [ ] Matikan notifikasi Windows (Focus / Jangan Ganggu) dan tutup aplikasi lain.
- [ ] Gladi sekali: jalankan perintah di bawah, lalu ikuti bagian 3 sampai selesai.

### Pagi hari demo (wajib, ±1 menit)
Data "hari ini" mengikuti tanggal saat `prepare` dijalankan. Jalankan ulang **pada hari demo**:

```powershell
node scripts/demo/demo.mjs prepare --store "Toko Parker Grafika"
```

Ganti `Toko ATK Sinar Jaya` dengan **nama toko client yang sebenarnya**. Nama ini muncul di dashboard owner.

Tutup demo yang masih jalan dulu (tutup jendela kasir). `prepare` menghapus data demo lama.

Tanda berhasil, baris yang muncul di akhir:
- `Rekap shift: 28 shift (1 masih terbuka)`
- `Aset tetap: 9 aset (5 lama, 4 baru), … periode penyusutan diposting, 1 aset dijual`
- `Stok opname OP…-0001 sedang dihitung (3 produk berselisih, belum difinalisasi)`
- `Angka kasir dan dashboard sama ✓`
- `Selesai. Login tersimpan di .demo/LOGIN-DEMO.txt`

Kalau muncul `PERINGATAN: angka kasir dan dashboard belum sama`, jalankan `prepare` sekali lagi.

### 10 menit sebelum client datang
```powershell
node scripts/demo/demo.mjs start
```
Mau client membuka dashboard dari HP mereka sendiri (Wi-Fi yang sama)? Tambahkan `--lan`. Alamat untuk HP akan muncul di layar.

```powershell
node scripts/demo/demo.mjs start --lan
```

Yang terjadi:
- Aplikasi **kasir** terbuka, sudah login.
- **Owner Dashboard** terbuka di browser: http://localhost:5180.
- Username dan password ada di `.demo/LOGIN-DEMO.txt`, dan juga dicetak di jendela perintah.

Login dashboard sebelum client datang. Lalu atur dua jendela berdampingan: kasir di kiri, dashboard di kanan.

---

## 2. Data demo yang sudah tersedia

| Data | Isi |
|---|---|
| Toko | Nama dari `--store`, lisensi aktif |
| Produk | 12 barang ATK dalam 3 kategori: Kertas, Alat Tulis, Perlengkapan Kantor |
| Stok menipis | **Map Plastik Kancing, Lakban Bening, Amplop Coklat**, sengaja dibuat untuk ditunjukkan |
| Riwayat | ±330 penjualan selama 3 minggu, dibuat **lewat kasir** lalu disinkron |
| Hari ini | Penjualan dari jam 08:00 sampai ±15 menit sebelum `prepare` dijalankan |
| Rekap shift | 28 shift (27 tutup, 1 masih terbuka), saldo awal & selisih bervariasi |
| Aset tetap | 9 aset. **Inventaris lama** (5): Komputer Kasir, Meja Kasir, Sepeda Motor, AC Split (hampir habis masa manfaat), Rak Display. **Inventaris baru** (4): Laptop Admin (sudah dimutasi ke Cabang 2), Printer Label, Mesin Fotocopy A3, Scanner (sudah dijual, ada rugi pelepasan) |
| Penyusutan | Garis lurus 20%/tahun, diposting sampai **bulan lalu**. Bulan ini sengaja belum diposting untuk didemokan. Tanggal mulai pembukuan: 6 bulan lalu |
| Stok opname | 1 sesi **sedang dihitung** di Toko Utama: semua produk sudah masuk, 3 produk berselisih. Belum difinalisasi, jadi stok belum berubah |

Semua data penjualan berasal dari kasir dan terkirim lewat sinkron biasa. Data aset tetap dan opname hanya ada di kasir (tidak disinkron), jadi tidak memengaruhi angka dashboard owner. Jadi angka di aplikasi kasir dan di dashboard owner **selalu sama**, termasuk grafik 7 hari di beranda kasir. Aman ditampilkan berdampingan.

---

## 3. Alur demo

### A. Pembuka (1 menit)
> "Pemilik toko biasanya baru tahu omzet setelah tutup toko, atau harus telepon kasir. Dengan VYAPARA, kasir tetap jalan walau internet mati, dan pemilik bisa lihat laporan dari mana saja."

### B. Aplikasi Kasir (6–8 menit)
1. **Dashboard kasir.** Tunjukkan omzet hari ini, grafik 7 hari, stok menipis, dan komposisi pendapatan per kategori.
2. **Kasir (POS).** Lakukan satu penjualan:
   - Cari "Kertas HVS A4", klik produknya.
   - Isi **Jumlah Bayar** `100000`, klik **Bayar**.
   - Klik **Konfirmasi & Bayar**. Kembalian dihitung otomatis dan struk muncul. Klik **Selesai**.
3. **Produk.** Tunjukkan daftar barang dan stok. Stok Kertas A4 baru saja berkurang.
4. **Produk Cetakan** (opsional, ±3 menit). Buat satu produk contoh di menu **Produk**:
   - Pilih kategori **Cetakan Banner**, masukkan jenis bahan, harga bahan dan cetak per m², biaya finishing/tambahan, serta persentase keuntungan.
   - Di **Kasir (POS)** pilih produk banner, isi lebar, tinggi, dan jumlah. Tunjukkan luas, HPP, keuntungan, dan total yang dihitung otomatis.
   - Pilih pelanggan dan nominal DP yang lebih kecil dari total. Sisa dicatat sebagai piutang; pesanan muncul di **Pesanan Cetakan** dengan status **Menunggu Pembayaran**.
   - Tunjukkan perubahan status produksi dan tab **Produk Cetakan** pada laporan.
5. **Laporan & Analisis.** Tunjukkan laporan penjualan sekilas, lalu klik tab **Rekap Shift**. Arahkan ke baris shift hari ini: kasir, saldo awal, jual tunai, perkiraan kas, dan selisih (ada yang lebih, kurang, dan satu shift masih terbuka).
6. **Offline Sync.** Status "tersambung", dengan kalimat:
   > "Kalau internet putus, transaksi tetap tersimpan di laptop kasir dan terkirim otomatis begitu online lagi."

### B2. Inventaris & Aset (opsional, 4–6 menit)
Menu di kasir, grup **Inventaris & Aset** di sidebar. Cocok untuk client yang bertanya soal modal, aset, atau stok opname.

1. **Asset Dashboard.** Tunjukkan dua angka yang dipisah: **Total Modal Persediaan** (stok × HPP) dan **Nilai Buku Aset Tetap**.
   > "Modal barang dagangan dan nilai aset toko dihitung terpisah, tidak dicampur, dan tidak pakai harga jual."

   Tunjukkan juga grafik nilai buku per kategori dan penyusutan per tahun. Di bawahnya ada daftar aset yang mendekati akhir masa manfaat (AC Split).
2. **Stok Opname.** Klik **Buka** pada sesi yang sedang dihitung. Tunjukkan kartu lebih, kurang, dan sesuai, serta kolom **Nilai Persediaan** (fisik × HPP) dan **Nilai Selisih**.
   - Ketik angka baru di kolom **Fisik** salah satu produk, lalu tekan Enter. Selisih dan nilainya langsung berubah.
   - **Jangan klik "Finalisasi"** saat demo. Finalisasi mengubah stok, sehingga dashboard owner ikut berubah.
3. **Inventaris Lama.** Tunjukkan Komputer Kasir: tanggal perolehan 2023, akumulasi penyusutan sejak dibeli, dan nilai buku sekarang.
   > "Aset yang sudah ada sebelum pakai VYAPARA tetap dihitung dari tanggal belinya yang asli."

   Klik baris untuk membuka **Detail Aset** di jendela terpisah. Tunjukkan tab **Penyusutan**, **Jurnal**, lalu **Cetak Kartu Aset** (pratinjau saja, klik Batal).
4. **Penyusutan.** Periode bulan ini sudah terpilih dan ada 8 aset yang menunggu. Klik **Posting Penyusutan**, lalu konfirmasi. Riwayat bertambah dan jurnalnya otomatis.
   > "Satu klik per bulan. Kalau diklik dua kali, tidak akan tercatat ganda."
5. **Laporan Aset.** Pilih **Fixed Asset Register**, klik **Tampilkan**, lalu **Excel**.

### C. Owner Dashboard (6–8 menit)
Pindah ke browser. Kalau memakai `--lan`, minta client membuka alamatnya di HP mereka.

1. **Hari ini.** Tunjukkan:
   - Penjualan bersih, laba kotor, jumlah transaksi, dan rata-rata per transaksi.
   - Panah perbandingan dengan periode sebelumnya.
   - Pagi hari panahnya bisa merah, karena hari ini baru setengah jalan sedangkan kemarin sudah sehari penuh. Sampaikan ini kalau client bertanya.
2. **30 hari.** Grafik tren harian. Arahkan kursor ke batang untuk melihat detail per hari.
3. **Metode pembayaran.** Porsi tunai, QRIS, dan transfer.
4. **Produk terlaris.** Kuantitas, penjualan, dan laba per produk.
5. **Stok menipis.** Ketiga barang tadi muncul.
   > "Pemilik tahu harus belanja apa tanpa ke toko."
6. **Perangkat kasir.** "Kasir Utama, Tersinkron".

### D. Momen utama: real-time (2 menit)
1. Kembali ke kasir dan jual 1–2 barang lagi, misalnya Spidol Whiteboard 3 buah.
2. Hitung pelan sambil bicara. Maksimal **±30 detik**.
3. Di dashboard pilih **Hari ini**, lalu klik **Muat ulang**. Transaksi dan omzet bertambah.
   > "Ini terjadi otomatis, tanpa ada yang input ulang."

### E. Penutup (2 menit)
- Ringkas tiga manfaat: kasir cepat, stok terkontrol, dan owner memantau dari jauh.
- Tanya kebutuhan khusus client. Lihat bagian 5.

---

## 4. Kalau ada masalah

| Masalah | Solusi cepat |
|---|---|
| Angka di dashboard belum bertambah | Tunggu 30 detik, lalu **Muat ulang**. Atau di kasir: **Offline Sync → Sinkronkan Sekarang** |
| Dashboard minta login lagi | Login pakai data di `.demo/LOGIN-DEMO.txt` |
| Kasir minta login | Email dan password kasir ada di `.demo/LOGIN-DEMO.txt` |
| `Port … sedang dipakai` | Masih ada demo yang jalan. Tutup jendela kasir, atau restart laptop, lalu `start` lagi |
| Data kacau setelah gladi | `prepare` lagi (±1 menit). Data dibuat ulang dari nol |
| Penyusutan bulan ini sudah terposting saat gladi | `prepare` lagi supaya bisa didemokan ulang |
| Opname terlanjur difinalisasi | `prepare` lagi. Stok di dashboard owner ikut berubah setelah finalisasi |
| Semua gagal | Tunjukkan screenshot cadangan (ambil saat gladi) |

Menutup jendela kasir otomatis mematikan server dan dashboard demo.

---

## 5. Pertanyaan yang mungkin muncul (jawab jujur)

| Pertanyaan | Jawaban |
|---|---|
| Bisa dibuka dari HP di luar toko? | Bisa, setelah server dipasang online (cloud). Demo ini berjalan lokal agar tidak tergantung internet. |
| Kalau internet mati? | Kasir tetap jalan normal. Data terkirim otomatis saat online kembali. |
| Banner, stiker, atau faktur bisa dihitung di POS? | Bisa. Atur kategori, bahan, biaya, dan keuntungan per produk; POS menghitung rincian, menyimpan spesifikasi pada transaksi, dan mendukung DP melalui piutang pelanggan. |
| Data aman? | Tersimpan di laptop kasir, ada fitur backup, dan server memakai backup otomatis. Akun owner terkunci 15 menit setelah 5 kali salah password. |
| Banyak kasir/cabang? | Satu toko bisa punya beberapa perangkat kasir. Dashboard menampilkan status tiap perangkat. |

---

## 6. Jangan didemokan (belum siap)
- Export PDF laporan: belum ada (CSV sudah ada).
- Total piutang berjalan di dashboard owner: belum ada.
