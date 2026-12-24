const Database = require('better-sqlite3');
const db = new Database('vyapara-full-backup.vyapara-backup', { readonly: true });
console.log('Integrity:', db.pragma('integrity_check', { simple: true }));
console.log('Tables:');
db.prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").all().forEach(t => console.log('  -', t.name));
console.log('Users:', db.prepare('SELECT id, name, email, role_id FROM users').all());
console.log('Sample products:', db.prepare('SELECT name, price, stock FROM products LIMIT 5').all());
db.close();