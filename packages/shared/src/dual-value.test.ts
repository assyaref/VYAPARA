import { describe, expect, it } from 'vitest';
import { commissionFromNet, evaluateDualValue, toRupiahInt } from './dual-value';

describe('evaluateDualValue', () => {
  it('commission deducted from invoice: invoice 475k (= POS), komisi 75k → bersih 400k', () => {
    expect(evaluateDualValue({ posTotal: 475_000, invoiceAmount: 475_000, commission: 75_000 })).toMatchObject({
      netStoreAmount: 400_000, mode: 'COMMISSION_DEDUCTED', valid: true, error: null,
    });
  });

  it('commission added on top (original Dual Value): POS 400k, invoice 475k, komisi 75k → bersih 400k', () => {
    expect(evaluateDualValue({ posTotal: 400_000, invoiceAmount: 475_000, commission: 75_000 })).toMatchObject({
      netStoreAmount: 400_000, mode: 'COMMISSION_ADDED', valid: true,
    });
  });

  it('no reseller: invoice equals POS, commission 0', () => {
    expect(evaluateDualValue({ posTotal: 50_000, invoiceAmount: 50_000, commission: 0 })).toMatchObject({ netStoreAmount: 50_000, mode: 'COMMISSION_DEDUCTED', valid: true });
  });

  it('rejects commission above invoice and invoices that match neither rule', () => {
    expect(evaluateDualValue({ posTotal: 100_000, invoiceAmount: 100_000, commission: 100_001 })).toMatchObject({ valid: false, error: 'Komisi reseller tidak boleh melebihi nilai invoice' });
    const bad = evaluateDualValue({ posTotal: 600_000, invoiceAmount: 750_000, commission: 100_000 });
    expect(bad.valid).toBe(false);
    expect(bad.error).toMatch(/Total POS \(Rp 600\.000.*Total POS \+ komisi \(Rp 700\.000/);
    expect(evaluateDualValue({ posTotal: 100_000, invoiceAmount: 90_000, commission: 0 }).valid).toBe(false);
  });

  it('empty, NaN, negative and fractional input fall back safely', () => {
    expect(toRupiahInt(undefined)).toBe(0);
    expect(toRupiahInt('')).toBe(0);
    expect(toRupiahInt(Number.NaN)).toBe(0);
    expect(toRupiahInt(-5)).toBe(0);
    expect(toRupiahInt(1234.6)).toBe(1235);
    expect(evaluateDualValue({ posTotal: 10_000, invoiceAmount: Number.NaN, commission: Number.NaN })).toMatchObject({ invoiceAmount: 0, commission: 0, valid: false });
  });

  it('commissionFromNet derives komisi = invoice − bersih, clamped to 0…invoice', () => {
    expect(commissionFromNet(475_000, 400_000)).toBe(75_000);
    expect(commissionFromNet(475_000, 500_000)).toBe(0);
    expect(commissionFromNet(475_000, 0)).toBe(475_000);
    expect(commissionFromNet(475_000, Number.NaN)).toBe(475_000);
  });
});
