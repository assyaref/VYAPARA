/**
 * Centralised depreciation engine for fixed assets (pure functions, no database access).
 *
 * Conventions (documented in docs/FIXED_ASSETS_MODULE.md):
 * - Money is integer rupiah. Rates are basis points (2000 = 20 % per year).
 * - Accounting periods are calendar months 'YYYY-MM'. Depreciation starts in the month of the
 *   depreciation start date (full-month convention) and is charged once per period.
 * - Straight line: Annual = (Cost − Residual) × Rate. Monthly charges are derived from the
 *   cumulative schedule  Acc(n) = round(Depreciable × Rate × n / 12)  so rounding never drifts and
 *   the final total equals the depreciable amount exactly (never below residual value).
 * - Declining balance: Charge = round(BookValue × Rate / 12); the last month of the useful life
 *   takes the remainder down to the residual value.
 */

export const DEPRECIATION_METHODS = ['STRAIGHT_LINE', 'DECLINING_BALANCE'] as const;
export type DepreciationMethod = (typeof DEPRECIATION_METHODS)[number];

export const DEFAULT_RATE_BP = 2000; // 20 % per year
export const DEFAULT_USEFUL_LIFE_MONTHS = 60; // 5 years
export const DEFAULT_METHOD: DepreciationMethod = 'STRAIGHT_LINE';

const PERIOD = /^\d{4}-(0[1-9]|1[0-2])$/;
const DATE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const MAX_MONTHS = 1200; // hard stop for schedules (100 years)

export type DepreciationPolicy = {
  acquisitionCost: number;
  residualValue: number;
  rateBp: number;
  method: DepreciationMethod;
  usefulLifeMonths: number;
  /** First depreciation period, 'YYYY-MM'. */
  startPeriod: string;
};

export type ScheduleRow = { period: string; charge: number; accumulated: number; bookValue: number };

// ---------------------------------------------------------------------------
// period helpers
// ---------------------------------------------------------------------------

export function isValidPeriod(period: string): boolean {
  return PERIOD.test(period);
}

export function isValidDate(date: string): boolean {
  if (!DATE.test(date)) return false;
  const parsed = new Date(`${date}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
}

export function periodOf(date: string): string {
  return date.slice(0, 7);
}

export function addMonths(period: string, months: number): string {
  const [y, m] = period.split('-').map(Number) as [number, number];
  const index = y * 12 + (m - 1) + months;
  const year = Math.floor(index / 12);
  const month = (index % 12) + 1;
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}`;
}

/** Number of months from `from` to `to` (to − from). */
export function monthsBetween(from: string, to: string): number {
  const [fy, fm] = from.split('-').map(Number) as [number, number];
  const [ty, tm] = to.split('-').map(Number) as [number, number];
  return (ty * 12 + tm) - (fy * 12 + fm);
}

export function periodStartDate(period: string): string {
  return `${period}-01`;
}

export function periodEndDate(period: string): string {
  const [y, m] = period.split('-').map(Number) as [number, number];
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${period}-${String(last).padStart(2, '0')}`;
}

/** Epoch ms at 12:00 UTC of a 'YYYY-MM-DD' date (noon avoids any timezone day shift). */
export function dateToMillis(date: string): number {
  return new Date(`${date}T12:00:00.000Z`).getTime();
}

export function currentPeriod(now: Date = new Date()): string {
  return now.toISOString().slice(0, 7);
}

// ---------------------------------------------------------------------------
// policy helpers
// ---------------------------------------------------------------------------

export function depreciableAmount(policy: Pick<DepreciationPolicy, 'acquisitionCost' | 'residualValue'>): number {
  return Math.max(0, Math.round(policy.acquisitionCost) - Math.round(policy.residualValue));
}

/** Straight-line annual depreciation: (Cost − Residual) × Rate. */
export function annualStraightLine(policy: Pick<DepreciationPolicy, 'acquisitionCost' | 'residualValue' | 'rateBp'>): number {
  return Math.round((depreciableAmount(policy) * policy.rateBp) / 10_000);
}

/** Straight-line monthly depreciation: Annual / 12 (rounded, for display). */
export function monthlyStraightLine(policy: Pick<DepreciationPolicy, 'acquisitionCost' | 'residualValue' | 'rateBp'>): number {
  return Math.round((depreciableAmount(policy) * policy.rateBp) / 120_000);
}

/** Useful life implied by a straight-line rate: 20 % → 60 months. */
export function usefulLifeFromRate(rateBp: number): number {
  return Math.ceil(120_000 / rateBp);
}

/** Rate implied by a useful life: 60 months → 2000 bp (20 %). */
export function rateFromUsefulLife(months: number): number {
  return Math.round(120_000 / months);
}

export function percentToBp(percent: number): number {
  return Math.round(percent * 100);
}

function straightLineCumulative(depreciable: number, rateBp: number, months: number): number {
  if (months <= 0) return 0;
  return Math.min(depreciable, Math.round((depreciable * rateBp * months) / 120_000));
}

/**
 * Depreciation to charge for `period`, given the accumulated depreciation before it.
 * Returns 0 before the start period or once the asset is fully depreciated (never below residual).
 */
export function chargeForPeriod(policy: DepreciationPolicy, period: string, accumulatedBefore: number): number {
  if (period < policy.startPeriod) return 0;
  const depreciable = depreciableAmount(policy);
  const remaining = depreciable - Math.round(accumulatedBefore);
  if (remaining <= 0) return 0;
  const n = monthsBetween(policy.startPeriod, period) + 1; // 1-based month index

  if (policy.method === 'DECLINING_BALANCE') {
    if (n >= policy.usefulLifeMonths) return remaining; // last month of useful life: take remainder
    const bookValue = Math.round(policy.acquisitionCost) - Math.round(accumulatedBefore);
    return Math.min(remaining, Math.max(1, Math.round((bookValue * policy.rateBp) / 120_000)));
  }

  const standard = straightLineCumulative(depreciable, policy.rateBp, n) - straightLineCumulative(depreciable, policy.rateBp, n - 1);
  // After the planned schedule (e.g. an opening balance was corrected downwards) keep charging the
  // normal monthly amount until the depreciable amount is reached.
  const charge = standard > 0 ? standard : Math.max(1, monthlyStraightLine(policy));
  return Math.min(remaining, charge);
}

/**
 * Builds the schedule from the start period. When `opening` is given, periods before
 * `opening.period` are replaced by the opening accumulated balance (old assets / corrections).
 */
export function buildSchedule(
  policy: DepreciationPolicy,
  options: { toPeriod?: string; opening?: { period: string; accumulated: number } } = {},
): ScheduleRow[] {
  const rows: ScheduleRow[] = [];
  const depreciable = depreciableAmount(policy);
  let accumulated = 0;
  let period = policy.startPeriod;
  if (options.opening && options.opening.period > policy.startPeriod) {
    accumulated = Math.min(depreciable, Math.round(options.opening.accumulated));
    period = options.opening.period;
  }
  for (let i = 0; i < MAX_MONTHS; i += 1) {
    if (options.toPeriod && period > options.toPeriod) break;
    if (accumulated >= depreciable) break;
    const charge = chargeForPeriod(policy, period, accumulated);
    if (charge <= 0) break;
    accumulated += charge;
    rows.push({ period, charge, accumulated, bookValue: Math.round(policy.acquisitionCost) - accumulated });
    period = addMonths(period, 1);
  }
  return rows;
}

/** Accumulated depreciation for all periods strictly before `period` (historical / opening balance). */
export function accumulatedBefore(policy: DepreciationPolicy, period: string): number {
  if (period <= policy.startPeriod) return 0;
  const rows = buildSchedule(policy, { toPeriod: addMonths(period, -1) });
  return rows.length ? rows[rows.length - 1]!.accumulated : 0;
}

/** Book value = Cost − Accumulated depreciation. */
export function bookValue(acquisitionCost: number, accumulated: number): number {
  return Math.round(acquisitionCost) - Math.round(accumulated);
}

/** Months of useful life left after `period` (0 once the asset is fully depreciated). */
export function remainingLifeMonths(policy: DepreciationPolicy, accumulated: number, period: string): number {
  if (accumulated >= depreciableAmount(policy)) return 0;
  if (policy.method === 'STRAIGHT_LINE') {
    // unrounded monthly rate: dividing by the rounded amount overstates the remaining months
    const monthly = (depreciableAmount(policy) * policy.rateBp) / 120_000;
    if (monthly <= 0) return 0;
    return Math.ceil((depreciableAmount(policy) - accumulated) / monthly - 1e-9);
  }
  const elapsed = Math.max(0, monthsBetween(policy.startPeriod, period) + 1);
  return Math.max(0, policy.usefulLifeMonths - elapsed);
}
