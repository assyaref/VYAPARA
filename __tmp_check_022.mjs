import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const drizzleDir = path.join(root, 'apps', 'desktop', 'drizzle');
const dbPath = path.join(root, '__tmp_test_022.db');
if (fs.existsSync(dbPath)) fs.unlinkSync(dbPath);

const sqlite = new Database(dbPath);
sqlite.pragma('foreign_keys = ON');

function splitSql(source) {
  return source
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n')
    .split(';')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

// Apply migrations 001..022 in order (mirrors open.ts applyMigrations)
const files = fs
  .readdirSync(drizzleDir)
  .filter((f) => f.endsWith('.sql') && /^\d+-.+\.sql$/.test(f))
  .sort();
for (const f of files) {
  const sql = fs.readFileSync(path.join(drizzleDir, f), 'utf8');
  for (const stmt of splitSql(sql)) {
    sqlite.exec(stmt);
  }
}
console.log('Migrations applied:', files.join(', '));

// Seed minimal catalog so FK refs resolve
sqlite.prepare("INSERT INTO units (id, name, symbol) VALUES ('unit-pcs','Pcs','Pcs'),('unit-ream','Rim','Rim')").run();
sqlite.prepare("INSERT INTO categories (id, name, description) VALUES ('cat-atk','ATK','ATK'),('cat-kertas','Kertas','Kertas')").run();

// 1. item_type tersimpan dan terbaca, default 'selling' untuk produk lama
const p1 = sqlite.prepare("INSERT INTO products (id,name,price,cost,stock,unit_id,created_at,updated_at) VALUES (?,?,?,?,?,?,datetime('now'),datetime('now'))").run('p-old', 'Produk Lama', 10000, 5000, 10, 'unit-pcs');
const old = sqlite.prepare("SELECT item_type FROM products WHERE id = ?").get('p-old');
console.log('1. item_type produk lama:', old.item_type, '(harap: selling)');

// 2. produk baru dengan item_type production
sqlite.prepare("INSERT INTO products (id,name,price,cost,stock,item_type,unit_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?,datetime('now'),datetime('now'))").run('p-prod', 'Kertas Produksi', 50000, 30000, 100, 'production', 'unit-ream');
const prod = sqlite.prepare("SELECT item_type FROM products WHERE id = ?").get('p-prod');
console.log('2. item_type produksi:', prod.item_type, '(harap: production)');

// 3. konversi satuan: 1 rim = 500 lembar
sqlite.prepare("INSERT INTO product_unit_conversion (id,product_id,buy_unit_id,base_unit_id,factor) VALUES (?,?,?,?,?)").run('c1','p-prod','unit-ream','unit-pcs',500);
const conv = sqlite.prepare("SELECT factor FROM product_unit_conversion WHERE product_id = ? AND buy_unit_id = ? AND base_unit_id = ?").get('p-prod','unit-ream','unit-pcs');
console.log('3. konversi 1 rim =', conv.factor, 'lembar (harap: 500)');

// 4. UNIQUE constraint mencegah duplikasi konversi sama
try {
  sqlite.prepare("INSERT INTO product_unit_conversion (id,product_id,buy_unit_id,base_unit_id,factor) VALUES (?,?,?,?,?)").run('c2','p-prod','unit-ream','unit-pcs',500);
  console.log('4. UNIQUE konversi: GAGAL (boleh duplikasi)');
} catch (e) {
  console.log('4. UNIQUE konversi: OK (duplikasi ditolak)');
}

// 5. lebar roll
sqlite.prepare("INSERT INTO product_roll_width (id,product_id,width_cm) VALUES (?,?,?)").run('rw1','p-prod',91.5);
const rw = sqlite.prepare("SELECT width_cm FROM product_roll_width WHERE product_id = ?").get('p-prod');
console.log('5. lebar roll:', rw.width_cm, 'cm (harap: 91.5)');

// 6. CHECK constraint tolak item_type invalid
try {
  sqlite.prepare("UPDATE products SET item_type = 'tidak-valid' WHERE id = 'p-prod'").run();
  console.log('6. CHECK item_type: GAGAL (terima nilai invalid)');
} catch (e) {
  console.log('6. CHECK item_type: OK (nilai invalid ditolak)');
}

// 7. item_type 'both' diterima
sqlite.prepare("UPDATE products SET item_type = 'both' WHERE id = 'p-prod'").run();
const both = sqlite.prepare("SELECT item_type FROM products WHERE id = ?").get('p-prod');
console.log('7. item_type both:', both.item_type, '(harap: both)');

sqlite.close();
fs.unlinkSync(dbPath);
console.log('Selesai. Database kopi dihapus.');
