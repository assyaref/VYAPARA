const Database = require('better-sqlite3');
const db = new Database('vyapara-full-backup.vyapara-backup', { readonly: true });
console.log('Integrity:', db.pragma('integrity_check', { simple: true }));

// Check customer_transactions
const custTxns = db.prepare('SELECT * FROM customer_transactions').all();
console.log('\nCustomer Transactions:', custTxns.length);
custTxns.forEach(t => console.log(' ', t));

// Check transactions with customer_id
const txns = db.prepare('SELECT id, transaction_number, customer_id, total_amount, payment_amount, payment_method FROM transactions').all();
console.log('\nTransactions:', txns.length);
txns.forEach(t => console.log(' ', t));

// Calculate receivables
const receivables = db.prepare(`
  SELECT c.id, c.code, c.name, 
         SUM(CASE WHEN ct.transaction_type = 'sale' THEN ct.amount ELSE 0 END) as total_sales,
         SUM(CASE WHEN ct.transaction_type = 'payment' THEN ct.amount ELSE 0 END) as total_payments,
         SUM(ct.amount) as balance
  FROM customer_transactions ct
  JOIN customers c ON c.id = ct.customer_id
  GROUP BY c.id, c.code, c.name
  HAVING balance > 0
`).all();
console.log('\nReceivables (Outstanding):');
receivables.forEach(r => console.log(' ', r));

db.close();