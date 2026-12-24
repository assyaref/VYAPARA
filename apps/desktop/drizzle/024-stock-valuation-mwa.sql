-- 024-stock-valuation-mwa.sql
-- Tabel nilai stok dengan Moving Weighted Average per produk.

CREATE TABLE IF NOT EXISTS product_stock_value (
  product_id TEXT PRIMARY KEY REFERENCES products(id),
  unit_cost INTEGER NOT NULL DEFAULT 0,
  total_value INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

-- Inisialisasi nilai stok untuk produk lama dari products.cost jika tersedia
INSERT INTO product_stock_value (product_id, unit_cost, total_value, updated_at)
SELECT id,
       CAST(ROUND(COALESCE(cost, 0)) AS INTEGER),
       CAST(ROUND(COALESCE(stock, 0) * COALESCE(cost, 0)) AS INTEGER),
       CURRENT_TIMESTAMP
FROM products
WHERE NOT EXISTS (SELECT 1 FROM product_stock_value psv WHERE psv.product_id = products.id);

CREATE INDEX IF NOT EXISTS idx_product_stock_value_updated_at ON product_stock_value(updated_at);
