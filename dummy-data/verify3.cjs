const Database = require('better-sqlite3');
const db = new Database('vyapara-full-backup.vyapara-backup', { readonly: true });

// Check customers table structure
const customerCols = db.prepare("PRAGMA table_info(customers)").all();
console.log('Customers columns:', customerCols.map(c => c.name));

// Check a few customers
const customers = db.prepare('SELECT id, code, name FROM customers LIMIT 5').all();
console.log('\nSample customers:', customers);

// Check the receivables query without HAVING
const receivables = db.prepare(`
  SELECT c.id, c.code, c.name, 
         SUM(CASE WHEN ct.transaction_type = 'sale' THEN ct.amount ELSE 0 END) as total_sales,
         SUM(CASE WHEN ct.transaction_type = 'payment' THEN ct.amount ELSE 0 END) as total_payments,
         SUM(ct.amount) as balance
  FROM customer_transactions ct
  JOIN customers c ON c.id = ct.customer_id
  GROUP BY c.id, c.code, c.name
`).all();
console.log('\nAll Receivables:');
receivables.forEach(r => console.log(' ', r));

db.close();