-- Data cetakan tersimpan pada katalog dan snapshot transaksi, tanpa mengubah baris lama.
ALTER TABLE products ADD COLUMN print_config TEXT;
ALTER TABLE products ADD COLUMN image_data TEXT;
ALTER TABLE transaction_items ADD COLUMN printing_details TEXT;

CREATE TABLE printing_orders (
  id TEXT PRIMARY KEY,
  transaction_id TEXT NOT NULL REFERENCES transactions(id),
  transaction_item_id TEXT NOT NULL UNIQUE REFERENCES transaction_items(id),
  product_id TEXT NOT NULL REFERENCES products(id),
  customer_id TEXT REFERENCES customers(id),
  category TEXT NOT NULL CHECK (category IN ('banner', 'sticker', 'invoice')),
  status TEXT NOT NULL CHECK (status IN (
    'Menunggu Pembayaran',
    'Menunggu Desain',
    'Menunggu Persetujuan Desain',
    'Dalam Proses Produksi',
    'Siap Diambil',
    'Selesai',
    'Dibatalkan'
  )),
  specification_json TEXT NOT NULL,
  production_cost INTEGER NOT NULL CHECK (production_cost >= 0),
  sale_amount INTEGER NOT NULL CHECK (sale_amount >= 0),
  initial_payment INTEGER NOT NULL DEFAULT 0 CHECK (initial_payment >= 0),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX idx_printing_orders_status_created ON printing_orders(status, created_at);
CREATE INDEX idx_printing_orders_transaction ON printing_orders(transaction_id);

INSERT OR IGNORE INTO categories (id, name, description) VALUES
  ('cat-print-banner', 'CETAKAN BANNER', 'Produk pesanan cetak banner'),
  ('cat-print-sticker', 'CETAKAN STIKER', 'Produk pesanan cetak stiker'),
  ('cat-print-invoice', 'CETAKAN FAKTUR', 'Produk pesanan cetak faktur');
