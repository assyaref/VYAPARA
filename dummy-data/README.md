# VYAPARA POS - Dummy Data Import Guide

This folder contains comprehensive dummy data for testing and demo purposes.

## Files Included

| File | Description | Import Method |
|------|-------------|---------------|
| `categories.csv` | 10 product categories | Manual SQL or CSV import |
| `units.csv` | 15 units of measurement | Manual SQL or CSV import |
| `products.csv` | 200+ products across all categories | **CSV Import (Products)** |
| `customers.csv` | 80 customers (companies + individuals) | **CSV Import (Customers)** |
| `suppliers.csv` | 50 suppliers with full details | Manual SQL (no CSV import yet) |
| `seed.sql` | Complete SQL seed (roles, users, settings, etc.) | Run in SQLite |

## Quick Start

### 1. Run SQL Seed First
Open your database and run `seed.sql` to create:
- Roles & permissions (Admin, Manager, Cashier, Inventory)
- Default users (password: `password123`)
- System settings
- Categories & Units (will also be auto-created by CSV import)

```bash
# Using sqlite3 CLI
sqlite3 data/vyapara.db < dummy-data/seed.sql
```

### 2. Import Products via CSV
In the VYAPARA POS app:
1. Go to **Products** → **Import**
2. Select `dummy-data/products.csv`
3. Click **Import**

The importer will:
- Auto-create missing categories & units
- Skip duplicates (by SKU/barcode)
- Report imported/skipped/errors

**Required CSV columns:** `name`, `price`, `cost`
**Optional columns:** `sku`, `barcode`, `category`, `unit`, `stock`

### 3. Import Customers via CSV
In the VYAPARA POS app:
1. Go to **Customers** → **Import**
2. Select `dummy-data/customers.csv`
3. Click **Import**

**Required CSV columns:** `name`
**Optional columns:** `email`, `phone`, `address`, `city`

### 4. Import Suppliers
No CSV import available yet. Use `seed.sql` or run the supplier INSERT statements manually.

## Default Login Credentials

| Role | Email | Password |
|------|-------|----------|
| Admin | admin@vyapara.com | password123 |
| Manager | manager@vyapara.com | password123 |
| Cashier | cashier@vyapara.com | password123 |
| Cashier 2 | cashier2@vyapara.com | password123 |
| Inventory | inventory@vyapara.com | password123 |

## Data Overview

### Products (200+ items)
- **Makanan & Minuman** (50+): Nasi goreng, mie ayam, snacks, minuman, mie instan, biskuit, coklat, susu, yogurt
- **Elektronik** (25+): iPhone, Samsung, Xiaomi, MacBook, iPad, headphone, speaker, keyboard, monitor, SSD, powerbank, charger, webcam, mic
- **Pakaian** (30+): Kaos, kemeja, batik, jeans, chino, rok, dress, hoodie, jaket, sweater, rompi, kaos kaki, topi, sarung tangan
- **Kecantikan & Perawatan** (30+): Skincare set, facial wash, toner, serum, moisturizer, sunscreen, masker, makeup, shampoo, body lotion, deodorant, parfum
- **Rumah Tangga** (30+): Sapu, pel, ember, gayung, sabun, deterjen, pewangi, pembersih, tissue, sampah, spon, sikat WC, pembalut, popok, tas belanja, wajan, panci, sendok, piring, gelas
- **Olahraga & Outdoor** (25+): Sepatu lari, futsal, basket, kaos olahraga, celana training, jaket, topi, tas, botol minum, handuk, skipping rope, yoga mat, dumbbell, resistance band, tenda, sleeping bag, headlamp, kompor, coolbox
- **Otomotif** (20+): Oli, ban, aki, kampas rem, filter, busi, cairan rem, coolant, shampoo mobil, wax, chamois, sikat
- **Kesehatan** (20+): Vitamin, multivitamin, omega 3, probiotic, obat bebas, termometer, tensimeter, glucometer, strip glukosa, masker medis, handsanitizer, betadine, hansaplast, koyo, salonpas, counterpain
- **Mainan & Hobi** (25+): Lego, Hotwheels, Barbie, puzzle, balok, mainan dokter/masak/musik/robot/drone/RC car/Nerf, board game, kartu, bola, raket, shuttlecock
- **Buku & Alat Tulis** (25+): Buku tulis, buku gambar, pulpen, pensil, penghapus, penggaris, gunting, lem, stabilo, spidol, map, kertas HVS/foto, tinta printer, kalkulator, stapler

### Customers (80)
- 20 Companies (PT, CV, Toko, UD) with full details
- 60 Individuals with email, phone, address

### Suppliers (50)
- Major Indonesian distributors & manufacturers
- Food & Beverage: Indofood, Mayora, Wings, Unilever, Danone, Sari Roti, Kino, Kalbe
- Retail: Indomaret, Alfamart, Hero, Transmart, Matahari, Ramayana
- Electronics: Erajaya, Digi Sarana, Trikomsel, Global Teleshop, ESI, Metrodata
- Textile & Garment: Berkah Jaya, Maju Jaya Textile, Sejahtera Garment, Bintang Garmen, Pan Brothers, Sritex, Indo-Rama, Polychem
- Footwear: Bata, Alfaria Footwear, Yasujaya
- Building Materials: Surya Toto, Akasha Wira, Inaco, Avia Avian, Propan Raya, Indocement, Semen Indonesia, Holcim
- Automotive: Berkah Otomotif, Maju Jaya Sparepart, Sejahtera Ban, Bintang Aki, Astra Otoparts, Gajah Tunggal, Indomobil, Federal International
- Pharma & Medical: Alfaria Medika, Kimia Farma, Tempo Scan

## After Import Checklist

- [ ] Verify categories & units created
- [ ] Check product stock levels
- [ ] Test POS transaction with imported products
- [ ] Test customer search/selection in POS
- [ ] Create sample purchase orders from suppliers
- [ ] Run inventory valuation report
- [ ] Test low stock alerts

## Customization

To modify data:
1. Edit CSV files directly (Excel/Google Sheets → Export CSV)
2. Adjust prices, stock, descriptions as needed
3. Re-import (duplicates will be skipped)

## Troubleshooting

**Import fails with "Header wajib":**
- Ensure CSV has header row: `name,price,cost` (products) or `name` (customers)
- Check encoding is UTF-8

**Duplicates not importing:**
- Products: SKU or barcode already exists
- Customers: Email already exists
- Delete existing or use different SKU/email

**Categories/Units not creating:**
- Check spelling in CSV matches exactly
- Or pre-create via SQL seed

## File Locations

```
dummy-data/
├── categories.csv      # 10 categories
├── units.csv           # 15 units
├── products.csv        # 200+ products
├── customers.csv       # 80 customers
├── suppliers.csv       # 50 suppliers
├── seed.sql            # Complete SQL seed
└── README.md           # This file
```

---

Generated for VYAPARA POS Windows Desktop Hybrid
Date: 2026-11-27