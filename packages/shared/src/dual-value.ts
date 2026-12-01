/**
 * Dual Value (Nilai Invoice & Reseller) — single source of truth for the POS modal and the
 * main-process transaction/invoice services.
 *
 *   nilaiBersihToko = nilaiInvoice − komisiReseller
 *
 * Two relationships with the POS total (what the customer pays at the till) are valid:
 *
 *   COMMISSION_DEDUCTED  nilaiInvoice = totalPOS          → komisi dipotong dari invoice
 *                        e.g. POS 475.000, invoice 475.000, komisi 75.000 → bersih 400.000
 *   COMMISSION_ADDED     nilaiInvoice = totalPOS + komisi → komisi ditambahkan ke invoice
 *                        e.g. POS 400.000, invoice 475.000, komisi 75.000 → bersih 400.000
 *
 * COMMISSION_ADDED is the original Dual Value behaviour and keeps every existing transaction valid.
 */

export type DualValueMode = 'COMMISSION_DEDUCTED' | 'COMMISSION_ADDED';

export type DualValueResult = {
  posTotal: number;
  invoiceAmount: number;
  commission: number;
  netStoreAmount: number;
  mode: DualValueMode | null;
  valid: boolean;
  error: string | null;
};

/** Empty, NaN, Infinity and negative input all fall back to 0; values are rounded to whole rupiah. */
export function toRupiahInt(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
}

const rp = (value: number) => `Rp ${Math.round(Math.abs(value)).toLocaleString('id-ID')}`;

export function evaluateDualValue(input: { posTotal: number; invoiceAmount: number; commission: number }): DualValueResult {
  const posTotal = toRupiahInt(input.posTotal);
  const invoiceAmount = toRupiahInt(input.invoiceAmount);
  const commission = toRupiahInt(input.commission);
  const netStoreAmount = invoiceAmount - commission;
  const base = { posTotal, invoiceAmount, commission, netStoreAmount };

  if (commission > invoiceAmount) {
    return { ...base, mode: null, valid: false, error: 'Komisi reseller tidak boleh melebihi nilai invoice' };
  }
  if (invoiceAmount === posTotal) {
    return { ...base, mode: 'COMMISSION_DEDUCTED', valid: true, error: null };
  }
  if (commission > 0 && netStoreAmount === posTotal) {
    return { ...base, mode: 'COMMISSION_ADDED', valid: true, error: null };
  }
  const diff = invoiceAmount - posTotal;
  return {
    ...base,
    mode: null,
    valid: false,
    error:
      `Nilai invoice harus sama dengan Total POS (${rp(posTotal)}, komisi dipotong dari invoice)` +
      (commission > 0 ? ` atau Total POS + komisi (${rp(posTotal + commission)}, komisi ditambahkan)` : '') +
      `. Selisih invoice terhadap Total POS: ${diff > 0 ? 'kelebihan' : 'kekurangan'} ${rp(diff)}.`,
  };
}

/** Commission that results from typing the store's net value first: komisi = invoice − bersih (clamped to 0…invoice). */
export function commissionFromNet(invoiceAmount: number, netStoreAmount: number): number {
  const invoice = toRupiahInt(invoiceAmount);
  const net = Math.min(invoice, toRupiahInt(netStoreAmount));
  return invoice - net;
}
