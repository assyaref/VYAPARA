import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import { randomUUID } from 'node:crypto';
import { createSyncServer } from '../src/server.js';

const ENROLLMENT = 'test-enrollment-secret-123456';
const ADMIN = 'admin-secret-token';
const ORG_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ORG_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const DEV_A = '11111111-1111-4111-8111-111111111111';
const DEV_B = '33333333-3333-4333-8333-333333333333';
const ORIGIN = 'https://owner.example.test';

async function json(res: Response) {
  return res.json() as Promise<any>;
}

function sale(createdAt: string, opts: { total: number; cost: number; productId?: string; name?: string; method?: string; paid?: number; change?: number; net?: number; commission?: number }) {
  const txId = randomUUID();
  return {
    eventType: 'sale.created',
    aggregateType: 'transaction',
    aggregateId: txId,
    createdAt,
    payload: {
      transactionId: txId,
      transactionNumber: `INV-${txId.slice(0, 6)}`,
      userId: 'u1',
      customerId: null,
      subtotal: opts.total,
      discountAmount: 0,
      taxAmount: 0,
      totalAmount: opts.total,
      paymentAmount: opts.paid ?? opts.total,
      changeAmount: opts.change ?? 0,
      paymentMethod: opts.method ?? 'cash',
      payments: [{ method: opts.method ?? 'cash', amount: opts.paid ?? opts.total }],
      items: [{ productId: opts.productId ?? 'p1', productName: opts.name ?? 'Pulpen', quantity: 2, unitPrice: opts.total / 2, unitCost: opts.cost, subtotal: opts.total }],
      ...(opts.net !== undefined ? { posAmount: opts.total, invoiceAmount: opts.net + (opts.commission ?? 0), resellerCommission: opts.commission ?? 0, netAmount: opts.net } : {}),
      createdAt,
    },
  };
}

describe('Owner Dashboard API', () => {
  let app: ReturnType<typeof createSyncServer>;
  let base: string;

  beforeEach(async () => {
    app = createSyncServer({
      dbPath: ':memory:',
      config: { enrollmentSecret: ENROLLMENT, adminToken: ADMIN, ownerDashboardOrigins: [ORIGIN] },
    });
    const addr = await app.listen(0);
    base = `http://127.0.0.1:${addr.port}`;
  });
  afterEach(async () => {
    await app.close();
  });

  async function register(deviceId: string, organizationId: string) {
    const res = await fetch(`${base}/v1/sync/devices/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ deviceId, organizationId, enrollmentSecret: ENROLLMENT, deviceName: `Kasir ${deviceId.slice(0, 4)}` }),
    });
    return (await json(res)).data.deviceToken as string;
  }

  async function upload(deviceId: string, token: string, events: Record<string, any>[]) {
    const res = await fetch(`${base}/v1/sync/events/upload`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({
        deviceId,
        events: events.map((e) => {
          const eventId = randomUUID();
          return { eventId, deviceId, idempotencyKey: `k-${eventId}`, schemaVersion: 1, ...e };
        }),
      }),
    });
    expect(res.status).toBe(200);
  }

  async function createOwner(organizationId: string, username: string, password = 'rahasia-owner-1') {
    return fetch(`${base}/admin/owners`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${ADMIN}` },
      body: JSON.stringify({ organizationId, username, password, displayName: 'Pak Owner' }),
    });
  }

  async function login(username: string, password = 'rahasia-owner-1') {
    return fetch(`${base}/v1/owner/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: ORIGIN },
      body: JSON.stringify({ username, password }),
    });
  }

  it('requires the admin token to create owners and an existing organization', async () => {
    const noAuth = await fetch(`${base}/admin/owners`, { method: 'POST', body: '{}' });
    expect(noAuth.status).toBe(401);
    const missingOrg = await createOwner(ORG_A, 'owner-a');
    expect(missingOrg.status).toBe(404);
    await register(DEV_A, ORG_A);
    const ok = await createOwner(ORG_A, 'owner-a');
    expect(ok.status).toBe(201);
    const body = await json(ok);
    expect(body.data).not.toHaveProperty('passwordHash');
    expect((await createOwner(ORG_A, 'OWNER-A')).status).toBe(409);
    const weak = await createOwner(ORG_A, 'owner-x', 'short');
    expect(weak.status).toBe(400);
  });

  it('logs in, applies CORS for allowed origins only, and logs out', async () => {
    await register(DEV_A, ORG_A);
    await createOwner(ORG_A, 'owner-a');
    const res = await login('owner-a');
    expect(res.status).toBe(200);
    expect(res.headers.get('access-control-allow-origin')).toBe(ORIGIN);
    const { token } = (await json(res)).data;

    const me = await fetch(`${base}/v1/owner/me`, { headers: { authorization: `Bearer ${token}`, origin: 'https://evil.test' } });
    expect(me.status).toBe(200);
    expect(me.headers.get('access-control-allow-origin')).toBeNull();
    expect((await json(me)).data.owner.organizationId).toBe(ORG_A);

    const pre = await fetch(`${base}/v1/owner/summary`, { method: 'OPTIONS', headers: { origin: ORIGIN } });
    expect(pre.status).toBe(204);

    await fetch(`${base}/v1/owner/logout`, { method: 'POST', headers: { authorization: `Bearer ${token}` } });
    const after = await fetch(`${base}/v1/owner/me`, { headers: { authorization: `Bearer ${token}` } });
    expect(after.status).toBe(401);
  });

  it('locks the account after repeated wrong passwords', async () => {
    await register(DEV_A, ORG_A);
    await createOwner(ORG_A, 'owner-a');
    for (let i = 0; i < 5; i++) expect((await login('owner-a', 'salah-password')).status).toBe(401);
    expect((await login('owner-a')).status).toBe(429);
    expect((await login('nobody')).status).toBe(401);
  });

  it('disabling an owner revokes its sessions', async () => {
    await register(DEV_A, ORG_A);
    const created = (await json(await createOwner(ORG_A, 'owner-a'))).data;
    const { token } = (await json(await login('owner-a'))).data;
    await fetch(`${base}/admin/owners/status`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${ADMIN}` },
      body: JSON.stringify({ ownerId: created.ownerId, status: 'disabled' }),
    });
    expect((await fetch(`${base}/v1/owner/me`, { headers: { authorization: `Bearer ${token}` } })).status).toBe(401);
    expect((await login('owner-a')).status).toBe(403);
  });

  it('summarizes only the owner organization, by local (WIB) date', async () => {
    const tokA = await register(DEV_A, ORG_A);
    const tokB = await register(DEV_B, ORG_B);
    const returnTx = randomUUID();
    await upload(DEV_A, tokA, [
      // 2026-11-10 23:30 WIB → still the 10th locally (16:30Z)
      sale('2026-11-10T16:30:00.000Z', { total: 20000, cost: 6000 }),
      // 2026-11-11 00:30 WIB → the 11th locally even though UTC says the 10th
      sale('2026-11-10T17:30:00.000Z', { total: 10000, cost: 2000, method: 'cash', paid: 50000, change: 40000 }),
      sale('2026-11-11T03:00:00.000Z', { total: 30000, cost: 10000, productId: 'p2', name: 'Kertas A4', method: 'qris' }),
      {
        eventType: 'sales_return.created',
        aggregateType: 'sales_return',
        aggregateId: returnTx,
        createdAt: '2026-11-11T04:00:00.000Z',
        payload: {
          returnId: returnTx, returnNumber: 'RET-1', transactionId: 't', userId: 'u1', returnDate: '2026-11-11T04:00:00.000Z', notes: null,
          items: [{ productId: 'p1', quantity: 1, unitCost: 2000, subtotal: 5000 }],
        },
      },
      {
        eventType: 'customer.payment.recorded',
        aggregateType: 'customer_transaction',
        aggregateId: randomUUID(),
        createdAt: '2026-11-11T05:00:00.000Z',
        payload: { customerTransactionId: 'ct', customerId: 'c1', amount: -15000, balanceAfter: 0, referenceType: null, referenceId: null, description: null, transactionDate: 1, userId: 'u1' },
      },
      {
        eventType: 'inventory.movement.recorded',
        aggregateType: 'stock_movement',
        aggregateId: randomUUID(),
        createdAt: '2026-11-11T03:00:00.000Z',
        payload: { movementId: 'm1', productId: 'p2', productName: 'Kertas A4', minimumStock: 10, movementType: 'sale', quantityBefore: 5, quantityChange: -2, quantityAfter: 3, referenceType: null, referenceId: null, userId: 'u1', createdAt: '2026-11-11T03:00:00.000Z' },
      },
      {
        eventType: 'inventory.movement.recorded',
        aggregateType: 'stock_movement',
        aggregateId: randomUUID(),
        createdAt: '2026-11-11T03:00:00.000Z',
        payload: { movementId: 'm2', productId: 'p1', productName: 'Pulpen', minimumStock: 10, movementType: 'purchase', quantityBefore: 5, quantityChange: 50, quantityAfter: 55, referenceType: null, referenceId: null, userId: 'u1', createdAt: '2026-11-11T03:00:00.000Z' },
      },
    ]);
    await upload(DEV_B, tokB, [sale('2026-11-11T03:00:00.000Z', { total: 999000, cost: 1 })]);

    await createOwner(ORG_A, 'owner-a');
    const { token } = (await json(await login('owner-a'))).data;
    const get = (q: string) => fetch(`${base}/v1/owner/summary?${q}`, { headers: { authorization: `Bearer ${token}` } });

    const day11 = (await json(await get('from=2026-11-11&to=2026-11-11&tz=420'))).data;
    expect(day11.totals.transactions).toBe(2);
    expect(day11.totals.grossSales).toBe(40000);
    expect(day11.totals.returns).toBe(5000);
    expect(day11.totals.netSales).toBe(35000);
    // profit: (10000-4000) + (30000-20000) - (5000-2000) = 13000
    expect(day11.totals.grossProfit).toBe(13000);
    expect(day11.totals.receivablePayments).toBe(15000);
    expect(day11.payments).toEqual([
      { method: 'qris', amount: 30000, count: 1 },
      { method: 'cash', amount: 10000, count: 1 },
    ]);
    expect(day11.topProducts[0]).toMatchObject({ productId: 'p2', name: 'Kertas A4', revenue: 30000 });
    expect(day11.lowStock).toEqual([expect.objectContaining({ productId: 'p2', stock: 3, minimumStock: 10 })]);
    expect(day11.previous.transactions).toBe(1);
    expect(day11.previous.netSales).toBe(20000);
    expect(day11.sync.devices).toHaveLength(1);
    expect(day11.sync.devices[0].freshness).toBe('fresh');

    const both = (await json(await get('from=2026-11-10&to=2026-11-11'))).data;
    expect(both.daily.map((d: any) => d.transactions)).toEqual([1, 2]);
    expect(both.totals.grossSales).toBe(60000);
  });

  it('counts sales at Nilai Bersih (invoice − reseller commission), like the desktop dashboard', async () => {
    const tok = await register(DEV_A, ORG_A);
    await upload(DEV_A, tok, [
      // reseller sale: POS 475.000, invoice 475.000, commission 75.000 → Nilai Bersih 400.000
      sale('2026-11-11T03:00:00.000Z', { total: 475000, cost: 100000, net: 400000, commission: 75000 }),
      // regular sale from a current build: net = POS total
      sale('2026-11-11T04:00:00.000Z', { total: 20000, cost: 5000, net: 20000 }),
      // netAmount 0 (not set) and events from older builds without netAmount fall back to the POS total
      sale('2026-11-11T05:00:00.000Z', { total: 15000, cost: 5000, net: 0 }),
      sale('2026-11-10T05:00:00.000Z', { total: 30000, cost: 10000 }),
    ]);
    await createOwner(ORG_A, 'owner-a');
    const { token } = (await json(await login('owner-a'))).data;
    const get = (q: string) => fetch(`${base}/v1/owner/summary?${q}`, { headers: { authorization: `Bearer ${token}` } });

    const day = (await json(await get('from=2026-11-11&to=2026-11-11&tz=420'))).data;
    expect(day.totals.grossSales).toBe(435000);
    expect(day.totals.netSales).toBe(435000);
    expect(day.totals.averageTicket).toBe(145000);
    expect(day.daily).toEqual([expect.objectContaining({ date: '2026-11-11', netSales: 435000, transactions: 3 })]);
    expect(day.previous.netSales).toBe(30000);
    // gross profit stays item-based (POS revenue − HPP), as in the desktop profit report
    expect(day.totals.grossProfit).toBe(475000 - 200000 + 20000 - 10000 + 15000 - 10000);
  });

  it('validates the date range and requires a session', async () => {
    expect((await fetch(`${base}/v1/owner/summary?from=2026-11-01&to=2026-11-02`)).status).toBe(401);
    await register(DEV_A, ORG_A);
    await createOwner(ORG_A, 'owner-a');
    const { token } = (await json(await login('owner-a'))).data;
    const h = { headers: { authorization: `Bearer ${token}` } };
    expect((await fetch(`${base}/v1/owner/summary?from=bad&to=2026-11-02`, h)).status).toBe(400);
    expect((await fetch(`${base}/v1/owner/summary?from=2026-11-05&to=2026-11-02`, h)).status).toBe(400);
    expect((await fetch(`${base}/v1/owner/summary?from=2024-01-01&to=2026-11-02`, h)).status).toBe(400);
  });
});
