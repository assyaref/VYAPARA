import { describe, expect, it } from 'vitest';
import {
  accumulatedBefore,
  addMonths,
  annualStraightLine,
  bookValue,
  buildSchedule,
  chargeForPeriod,
  depreciableAmount,
  isValidDate,
  monthlyStraightLine,
  monthsBetween,
  periodEndDate,
  rateFromUsefulLife,
  remainingLifeMonths,
  usefulLifeFromRate,
  type DepreciationPolicy,
} from './depreciation';

const SPEC: DepreciationPolicy = {
  acquisitionCost: 10_000_000,
  residualValue: 0,
  rateBp: 2000,
  method: 'STRAIGHT_LINE',
  usefulLifeMonths: 60,
  startPeriod: '2024-01',
};

describe('depreciation engine — straight line 20%', () => {
  it('matches the spec example: Rp10.000.000, 20%/yr, residual 0', () => {
    expect(depreciableAmount(SPEC)).toBe(10_000_000);
    expect(annualStraightLine(SPEC)).toBe(2_000_000);
    expect(monthlyStraightLine(SPEC)).toBe(166_667);
    const twoYears = buildSchedule(SPEC, { toPeriod: '2025-12' });
    expect(twoYears).toHaveLength(24);
    expect(twoYears.at(-1)!.accumulated).toBe(4_000_000);
    expect(twoYears.at(-1)!.bookValue).toBe(6_000_000);
    expect(bookValue(10_000_000, 4_000_000)).toBe(6_000_000);
  });

  it('annual totals are exactly 20% each year (rounding never drifts)', () => {
    const rows = buildSchedule(SPEC);
    expect(rows).toHaveLength(60);
    for (let year = 0; year < 5; year += 1) {
      const total = rows.slice(year * 12, year * 12 + 12).reduce((s, r) => s + r.charge, 0);
      expect(total).toBe(2_000_000);
    }
    expect(rows.at(-1)!.accumulated).toBe(10_000_000);
    expect(rows.at(-1)!.bookValue).toBe(0);
  });

  it('respects the residual value and never depreciates below it', () => {
    const policy = { ...SPEC, residualValue: 1_000_000 };
    expect(annualStraightLine(policy)).toBe(1_800_000);
    const rows = buildSchedule(policy);
    expect(rows.at(-1)!.accumulated).toBe(9_000_000);
    expect(rows.at(-1)!.bookValue).toBe(1_000_000);
    expect(rows.every((r) => r.bookValue >= 1_000_000)).toBe(true);
    expect(chargeForPeriod(policy, '2040-01', 9_000_000)).toBe(0);
  });

  it('total of an odd amount equals the depreciable amount exactly', () => {
    const policy = { ...SPEC, acquisitionCost: 1_000_003, residualValue: 7 };
    const rows = buildSchedule(policy);
    expect(rows.reduce((s, r) => s + r.charge, 0)).toBe(999_996);
    expect(rows.every((r) => Number.isInteger(r.charge) && r.charge > 0)).toBe(true);
  });

  it('counts remaining useful life without rounding drift', () => {
    // Rp5.600.000 × 20% / 12 = 93.333,33 per month; after 57 months 280.000 remains = exactly 3 months
    const ac = { ...SPEC, acquisitionCost: 5_600_000 };
    const after57 = buildSchedule(ac, { toPeriod: '2028-09' }).at(-1)!;
    expect(after57.bookValue).toBe(280_000);
    expect(remainingLifeMonths(ac, after57.accumulated, '2028-09')).toBe(3);
    expect(remainingLifeMonths(SPEC, 4_000_000, '2025-12')).toBe(36);
  });

  it('stops at the end of useful life (fully depreciated asset)', () => {
    expect(chargeForPeriod(SPEC, '2029-01', 10_000_000)).toBe(0);
    expect(buildSchedule(SPEC, { toPeriod: '2035-12' })).toHaveLength(60);
    expect(remainingLifeMonths(SPEC, 10_000_000, '2029-01')).toBe(0);
  });

  it('charges nothing before the start period', () => {
    expect(chargeForPeriod(SPEC, '2023-12', 0)).toBe(0);
    expect(chargeForPeriod(SPEC, '2024-01', 0)).toBe(166_667);
  });

  it('computes historical accumulated depreciation for backdated (old) assets', () => {
    // bought Jan 2023, VYAPARA bookkeeping starts Jan 2026 → 36 months before opening
    const old = { ...SPEC, startPeriod: '2023-01' };
    expect(accumulatedBefore(old, '2026-01')).toBe(6_000_000);
    // continuing from the opening balance finishes exactly at the depreciable amount
    const rest = buildSchedule(old, { opening: { period: '2026-01', accumulated: 6_000_000 } });
    expect(rest[0]!.period).toBe('2026-01');
    expect(rest).toHaveLength(24);
    expect(rest.at(-1)!.accumulated).toBe(10_000_000);
  });

  it('keeps charging the normal monthly amount when an opening balance was corrected downwards', () => {
    const old = { ...SPEC, startPeriod: '2020-01' };
    // schedule says fully depreciated by 2025-01, but the opening was corrected to 9.000.000
    expect(chargeForPeriod(old, '2026-01', 9_000_000)).toBe(166_667);
    const rest = buildSchedule(old, { opening: { period: '2026-01', accumulated: 9_000_000 } });
    expect(rest.at(-1)!.accumulated).toBe(10_000_000);
  });
});

describe('depreciation engine — declining balance', () => {
  const db: DepreciationPolicy = { ...SPEC, method: 'DECLINING_BALANCE', rateBp: 4000, usefulLifeMonths: 60, residualValue: 500_000 };

  it('charges rate × book value / 12 and reaches residual at the end of the useful life', () => {
    expect(chargeForPeriod(db, '2024-01', 0)).toBe(333_333);
    const rows = buildSchedule(db);
    expect(rows).toHaveLength(60);
    expect(rows.at(-1)!.bookValue).toBe(500_000);
    expect(rows.every((r) => r.bookValue >= 500_000)).toBe(true);
    // charges decrease over time
    expect(rows[1]!.charge).toBeLessThan(rows[0]!.charge);
  });
});

describe('period helpers', () => {
  it('adds months across years and measures distance', () => {
    expect(addMonths('2025-11', 3)).toBe('2026-02');
    expect(addMonths('2026-01', -1)).toBe('2025-12');
    expect(monthsBetween('2024-01', '2025-12')).toBe(23);
    expect(periodEndDate('2024-02')).toBe('2024-02-29');
    expect(periodEndDate('2025-02')).toBe('2025-02-28');
  });

  it('validates calendar dates', () => {
    expect(isValidDate('2025-02-28')).toBe(true);
    expect(isValidDate('2025-02-30')).toBe(false);
    expect(isValidDate('2025-13-01')).toBe(false);
  });

  it('links rate and useful life (20% ↔ 5 years)', () => {
    expect(usefulLifeFromRate(2000)).toBe(60);
    expect(rateFromUsefulLife(60)).toBe(2000);
    expect(usefulLifeFromRate(2500)).toBe(48);
  });
});
