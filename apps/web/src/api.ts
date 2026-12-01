// Thin client for the sync server's /v1/owner API. Bearer token lives in sessionStorage
// (cleared when the browser/tab session ends).

const BASE = ((import.meta as any).env?.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') ?? '';
const TOKEN_KEY = 'vyapara.owner.token';

export type OwnerAccount = {
  ownerId: string;
  organizationId: string;
  username: string;
  displayName: string | null;
};

export type Freshness = 'fresh' | 'stale' | 'offline' | 'never';

export type OwnerSummary = {
  generatedAt: string;
  organizationName: string | null;
  range: { from: string; to: string; tzOffsetMinutes: number };
  totals: {
    grossSales: number;
    discounts: number;
    returns: number;
    netSales: number;
    grossProfit: number;
    transactions: number;
    averageTicket: number;
    itemsSold: number;
    returnCount: number;
    creditSales: number;
    receivablePayments: number;
  };
  previous: { netSales: number; grossProfit: number; transactions: number };
  daily: { date: string; netSales: number; grossProfit: number; transactions: number }[];
  payments: { method: string; amount: number; count: number }[];
  topProducts: { productId: string; name: string; quantity: number; revenue: number; profit: number }[];
  lowStock: { productId: string; name: string; stock: number; minimumStock: number; updatedAt: string }[];
  sync: {
    lastReceivedAt: string | null;
    conflicts: number;
    devices: { deviceId: string; deviceName: string | null; status: string; lastReceivedAt: string | null; lastEventAt: string | null; freshness: Freshness }[];
  };
};

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

export const tokenStore = {
  get(): string | null {
    try {
      return sessionStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  },
  set(token: string | null): void {
    try {
      if (token) sessionStorage.setItem(TOKEN_KEY, token);
      else sessionStorage.removeItem(TOKEN_KEY);
    } catch {
      /* storage unavailable: session lasts for this page only */
    }
  },
};

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = tokenStore.get();
  const headers: Record<string, string> = { accept: 'application/json' };
  if (init.body) headers['content-type'] = 'application/json';
  if (token) headers.authorization = `Bearer ${token}`;
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, { ...init, headers: { ...headers, ...(init.headers as Record<string, string>) } });
  } catch {
    throw new ApiError(0, 'NETWORK', 'Tidak dapat terhubung ke server. Periksa koneksi internet.');
  }
  let body: any = null;
  try {
    body = await res.json();
  } catch {
    /* non-JSON */
  }
  if (!res.ok || !body?.ok) {
    throw new ApiError(res.status, body?.error?.code ?? 'HTTP_ERROR', body?.error?.message ?? `Permintaan gagal (${res.status})`);
  }
  return body.data as T;
}

export const api = {
  login: (username: string, password: string) =>
    request<{ token: string; expiresAt: string; owner: OwnerAccount; organizationName: string | null }>('/v1/owner/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),
  me: () => request<{ owner: OwnerAccount; organizationName: string | null }>('/v1/owner/me'),
  logout: () => request<{ loggedOut: boolean }>('/v1/owner/logout', { method: 'POST' }),
  summary: (from: string, to: string, tzOffsetMinutes: number) =>
    request<OwnerSummary>(`/v1/owner/summary?from=${from}&to=${to}&tz=${tzOffsetMinutes}`),
};
