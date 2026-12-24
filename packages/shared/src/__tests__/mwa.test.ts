import { describe, it, expect } from 'vitest';

describe('MWA calculation', () => {
  it('should calculate weighted average correctly', () => {
    // Initial: 0 stock, 0 value
    // Stock in: 10 units @ 100 = 1000
    // MWA = 1000 / 10 = 100
    const oldTotalValue = 0;
    const oldTotalQty = 0;
    const quantityIn = 10;
    const unitPriceIn = 100;
    const newTotalValue = oldTotalValue + Math.round(quantityIn * unitPriceIn);
    const newTotalQty = oldTotalQty + quantityIn;
    const newUnitCost = newTotalQty > 0 ? Math.round(newTotalValue / newTotalQty) : 0;
    expect(newTotalValue).toBe(1000);
    expect(newTotalQty).toBe(10);
    expect(newUnitCost).toBe(100);
  });

  it('should recalculate MWA on second stock-in with different price', () => {
    // After first: 10 units @ 100 = 1000, avg = 100
    // Stock in: 5 units @ 200 = 1000
    // New total: 2000, new qty: 15, new avg = 133
    const oldTotalValue = 1000;
    const oldTotalQty = 10;
    const quantityIn = 5;
    const unitPriceIn = 200;
    const newTotalValue = oldTotalValue + Math.round(quantityIn * unitPriceIn);
    const newTotalQty = oldTotalQty + quantityIn;
    const newUnitCost = newTotalQty > 0 ? Math.round(newTotalValue / newTotalQty) : 0;
    expect(newTotalValue).toBe(2000);
    expect(newTotalQty).toBe(15);
    expect(newUnitCost).toBe(133);
  });

  it('should handle stock-out without changing unit_cost', () => {
    // After stock-in: 15 units @ 133 = 2000
    // Stock out: 5 units @ 133 = 665
    // Remaining: 10 units, total_value = 1335, unit_cost still 133
    const unitCost = 133;
    const oldTotalValue = 2000;
    const quantityOut = 5;
    const newTotalValue = Math.max(0, oldTotalValue - Math.round(quantityOut * unitCost));
    expect(newTotalValue).toBe(1335);
  });

  it('should handle zero division', () => {
    const newTotalQty = 0;
    const newUnitCost = newTotalQty > 0 ? Math.round(0 / newTotalQty) : 0;
    expect(newUnitCost).toBe(0);
  });
});
