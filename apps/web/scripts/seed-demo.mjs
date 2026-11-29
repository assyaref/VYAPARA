// Seeds a LOCAL sync server with demo sales so the Owner Dashboard has something to show.
// Development only. Usage (server must be running with the same secrets):
//   SYNC_URL=http://127.0.0.1:8787 SYNC_ENROLLMENT_SECRET=... SYNC_ADMIN_TOKEN=... node apps/web/scripts/seed-demo.mjs
// Demo owner login: username "owner-demo", password "demo-owner-2026" (local test account only).
import { randomUUID } from 'node:crypto';

const BASE = process.env.SYNC_URL ?? 'http://127.0.0.1:8787';
const ENROLL = process.env.SYNC_ENROLLMENT_SECRET;
const ADMIN = process.env.SYNC_ADMIN_TOKEN;
if (!ENROLL || !ADMIN) {
  console.error('Set SYNC_ENROLLMENT_SECRET and SYNC_ADMIN_TOKEN');
  process.exit(1);
}
const ORG = 'd3e0a7c1-5b2f-4c8e-9a1d-000000000d3a';
const DEVICES = [
  { id: 'd3e0a7c1-5b2f-4c8e-9a1d-0000000000a1', name: 'Kasir Depan' },
  { id: 'd3e0a7c1-5b2f-4c8e-9a1d-0000000000a2', name: 'Kasir Fotokopi' },
];
const PRODUCTS = [
  { id: 'p-a4', name: 'Kertas HVS A4 70gr (rim)', price: 52000, cost: 44000 },
  { id: 'p-pen', name: 'Pulpen Standard AE7', price: 3000, cost: 1800 },
  { id: 'p-map', name: 'Map Plastik Kancing', price: 4000, cost: 2300 },
  { id: 'p-tip', name: 'Tip-Ex Kertas', price: 9000, cost: 6000 },
  { id: 'p-buku', name: 'Buku Tulis 38 lbr', price: 4500, cost: 3100 },
  { id: 'p-lakban', name: 'Lakban Bening 2"', price: 12000, cost: 8500 },
  { id: 'p-spidol', name: 'Spidol Whiteboard', price: 8500, cost: 5600 },
];
const METHODS = ['cash', 'cash', 'cash', 'qris', 'qris', 'transfer', 'credit'];

async function call(path, body, token) {
  const res = await fetch(`${BASE}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}

let seed = 42;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const pick = (arr) => arr[Math.floor(rand() * arr.length)];

const tokens = {};
for (const d of DEVICES) {
  const r = await call('/v1/sync/devices/register', { deviceId: d.id, organizationId: ORG, enrollmentSecret: ENROLL, deviceName: d.name });
  if (r.status !== 201) throw new Error(`register failed: ${JSON.stringify(r.json)}`);
  tokens[d.id] = r.json.data.deviceToken;
}

const stock = Object.fromEntries(PRODUCTS.map((p) => [p.id, 40 + Math.floor(rand() * 40)]));
const byDevice = Object.fromEntries(DEVICES.map((d) => [d.id, []]));
const now = Date.now();
for (let day = 20; day >= 0; day--) {
  const count = 6 + Math.floor(rand() * 10);
  for (let i = 0; i < count; i++) {
    const at = new Date(now - day * 86_400_000 - Math.floor(rand() * 9) * 3_600_000).toISOString();
    if (Date.parse(at) > now) continue;
    const device = pick(DEVICES).id;
    const lines = Array.from({ length: 1 + Math.floor(rand() * 3) }, () => {
      const p = pick(PRODUCTS);
      const quantity = 1 + Math.floor(rand() * 4);
      return { productId: p.id, productName: p.name, quantity, unitPrice: p.price, unitCost: p.cost, subtotal: p.price * quantity };
    });
    const total = lines.reduce((s, l) => s + l.subtotal, 0);
    const method = pick(METHODS);
    const paid = method === 'cash' ? Math.ceil(total / 10000) * 10000 : total;
    const txId = randomUUID();
    byDevice[device].push({
      eventType: 'sale.created', aggregateType: 'transaction', aggregateId: txId, createdAt: at,
      payload: {
        transactionId: txId, transactionNumber: `INV-${txId.slice(0, 6).toUpperCase()}`, userId: 'kasir', customerId: null,
        subtotal: total, discountAmount: 0, taxAmount: 0, totalAmount: total, paymentAmount: paid, changeAmount: paid - total,
        paymentMethod: method, payments: [{ method, amount: paid }], items: lines, createdAt: at,
      },
    });
    for (const l of lines) {
      const before = stock[l.productId];
      stock[l.productId] = before - l.quantity;
      byDevice[device].push({
        eventType: 'inventory.movement.recorded', aggregateType: 'stock_movement', aggregateId: randomUUID(), createdAt: at,
        payload: {
          movementId: randomUUID(), productId: l.productId, productName: l.productName, minimumStock: 10, movementType: 'sale',
          quantityBefore: before, quantityChange: -l.quantity, quantityAfter: before - l.quantity,
          referenceType: 'transaction', referenceId: txId, userId: 'kasir', createdAt: at,
        },
      });
    }
  }
}

for (const d of DEVICES) {
  const events = byDevice[d.id];
  for (let i = 0; i < events.length; i += 100) {
    const batch = events.slice(i, i + 100).map((e) => {
      const eventId = randomUUID();
      return { eventId, deviceId: d.id, idempotencyKey: `demo-${eventId}`, schemaVersion: 1, ...e };
    });
    const r = await call('/v1/sync/events/upload', { deviceId: d.id, events: batch }, tokens[d.id]);
    if (r.status !== 200) throw new Error(`upload failed: ${JSON.stringify(r.json)}`);
  }
}

const owner = await call('/admin/owners', { organizationId: ORG, username: 'owner-demo', password: 'demo-owner-2026', displayName: 'Owner Demo' }, ADMIN);
console.log(owner.status === 201 ? 'owner created' : `owner: ${owner.json?.error?.code ?? owner.status}`);
console.log('seeded', Object.values(byDevice).reduce((s, e) => s + e.length, 0), 'events');
