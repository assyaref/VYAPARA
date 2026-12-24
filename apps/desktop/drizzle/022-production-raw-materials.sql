-- 022-production-raw-materials.sql
-- Item type penanda pada produk (selling / production / both) dan dukungan bahan roll.
ALTER TABLE products ADD COLUMN item_type TEXT DEFAULT 'selling' CHECK (item_type IN ('selling','production','both'));

-- Konversi satuan per produk: 1 satuan beli = factor satuan dasar. Stok disimpan dalam satuan dasar.
CREATE TABLE IF NOT EXISTS product_unit_conversion (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id),
  buy_unit_id TEXT NOT NULL REFERENCES units(id),
  base_unit_id TEXT NOT NULL REFERENCES units(id),
  factor REAL NOT NULL,
  UNIQUE(product_id, buy_unit_id, base_unit_id)
);

-- Lebar roll untuk bahan roll (satu lebar per produk; produk dengan lebar berbeda treated sebagai produk berbeda)
CREATE TABLE IF NOT EXISTS product_roll_width (
  product_id TEXT PRIMARY KEY REFERENCES products(id),
  width_cm REAL NOT NULL
);
