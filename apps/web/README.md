# VYAPARA Owner Dashboard (`apps/web`)

Read-only web dashboard for store owners (Roadmap Phase 14). It reads reports from the
central sync server (`apps/sync-server`). Data only includes events that cashier devices
have already synced; sales still held offline on a device are not counted yet.

Built with Vite + React + Tailwind (same stack as the desktop app), not Next.js: there are
no server-rendered pages, and the sync server already provides the API.

## What it shows

- Net sales, gross profit, transaction count and average ticket, each compared with the previous period of the same length
- Returns, discounts, credit sales (new receivables) and receivable payments
- Daily net-sales trend, with a table view; payment-method breakdown; top 10 products
- Low stock: the latest stock movement per product, compared with the minimum stock
- Sync status per cashier device: fresh within 15 minutes, delayed within 24 hours, then offline

Date filters: today, yesterday, 7 days, 30 days, this month, or a custom range (max 366 days).
Dates follow the browser's time zone. Data refreshes every minute.

## Metric definitions

| Metric | Formula |
|---|---|
| Gross sales | Σ `sale.created.totalAmount` |
| Returns | Σ `sales_return.created` item `subtotal` |
| Net sales | gross sales − returns |
| Gross profit | Σ (item subtotal − unitCost × qty) − discount − returned (subtotal − unitCost × qty) |

## API (on the sync server)

| Method | Path | Auth |
|---|---|---|
| POST | `/v1/owner/login` | username + password → bearer token (12 hours) |
| POST | `/v1/owner/logout` | bearer |
| GET | `/v1/owner/me` | bearer |
| GET | `/v1/owner/summary?from=YYYY-MM-DD&to=YYYY-MM-DD&tz=<minutes>` | bearer; scoped to the owner's organization |
| POST/GET | `/admin/owners`, POST `/admin/owners/status` | `SYNC_ADMIN_TOKEN` |

- Passwords are hashed with scrypt.
- 5 wrong passwords lock the account for 15 minutes.
- Disabling an owner deletes that owner's sessions.

## Creating an owner account

The organization must already exist on the server: a device has registered or a license was issued.

```bash
curl -X POST https://SYNC_HOST/admin/owners \
  -H "authorization: Bearer $SYNC_ADMIN_TOKEN" -H "content-type: application/json" \
  -d '{"organizationId":"<org uuid>","username":"owner-toko","password":"<min 10 chars>","displayName":"Nama Owner"}'
```

## Local development

1. Run the sync server on `127.0.0.1:8787`.
2. Optional: seed demo data with `node apps/web/scripts/seed-demo.mjs`. Test login: `owner-demo` / `demo-owner-2026`.
3. Start the dashboard. From the repo root: `node node_modules/vite/bin/vite.js apps/web` → http://localhost:5180. `/v1` is proxied to the server; change the target with `SYNC_SERVER_URL`.

## Deployment

- **Recommended:** serve `apps/web/dist` from the same domain as the sync server (nginx: static `/`, proxy `/v1`). No CORS needed.
- **Separate domain:** build with `VITE_API_BASE_URL=https://sync.example.com`, and set `OWNER_DASHBOARD_ORIGINS=https://owner.example.com` on the server (comma-separated).

## Known limits

- Products sold before the cashier update that sends `productName` show as "Produk xxxx".
- Low stock covers only products with a stock movement synced from the new version, since that is the version that sends `minimumStock`.
- Total outstanding receivables are not computed yet, because credit sales do not send a per-customer balance.
- Light theme only (same as the desktop app).
