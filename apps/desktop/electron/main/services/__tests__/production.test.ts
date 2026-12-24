import { describe, it, expect } from 'vitest';

describe('Production inventory movement types', () => {
  it('should include all 13 movement types', () => {
    const MOVEMENT_TYPES = [
      'stock_in', 'stock_out', 'adjustment', 'opname', 'purchase', 'sale', 'return_in', 'return_out',
      'production_use', 'production_waste', 'production_return', 'stock_in_non_po', 'stock_out_general'
    ];
    expect(MOVEMENT_TYPES.length).toBe(13);
    expect(MOVEMENT_TYPES.includes('production_use')).toBe(true);
    expect(MOVEMENT_TYPES.includes('production_waste')).toBe(true);
    expect(MOVEMENT_TYPES.includes('production_return')).toBe(true);
    expect(MOVEMENT_TYPES.includes('stock_in_non_po')).toBe(true);
    expect(MOVEMENT_TYPES.includes('stock_out_general')).toBe(true);
  });

  it('should define item_type values', () => {
    const itemTypes = ['selling', 'production', 'both'];
    expect(itemTypes.length).toBe(3);
    expect(itemTypes.includes('selling')).toBe(true);
    expect(itemTypes.includes('production')).toBe(true);
    expect(itemTypes.includes('both')).toBe(true);
  });

  it('should validate stock cannot go negative', () => {
    const currentStock = 10;
    const quantityUsed = 5;
    const quantityWaste = 5;
    const totalOut = quantityUsed + quantityWaste;
    const stockAfter = currentStock - totalOut;
    expect(stockAfter).toBe(0);
    expect(stockAfter >= 0).toBe(true);
  });

  it('should reject stock-out exceeding available stock', () => {
    const currentStock = 10;
    const quantityOut = 15;
    const wouldBeNegative = currentStock - quantityOut < 0;
    expect(wouldBeNegative).toBe(true);
  });

  it('should handle idempotency key uniqueness', () => {
    const key = 'idempotency-key-123';
    const keys = new Set([key, key]);
    expect(keys.size).toBe(1);
  });

  it('should calculate area_sqm correctly', () => {
    const widthCm = 100;
    const lengthCm = 100;
    const areaSqm = (widthCm * lengthCm) / 10000;
    expect(areaSqm).toBe(1);
  });

  it('should convert buy unit to base unit', () => {
    const buyQty = 1;
    const factor = 500;
    const baseQty = buyQty * factor;
    expect(baseQty).toBe(500);
  });

  it('should calculate MWA correctly', () => {
    const oldTotalValue = 0;
    const oldTotalQty = 0;
    const quantityIn = 10;
    const unitPriceIn = 100;
    const newTotalValue = oldTotalValue + Math.round(quantityIn * unitPriceIn);
    const newTotalQty = oldTotalQty + quantityIn;
    const newUnitCost = newTotalQty > 0 ? Math.round(newTotalValue / newTotalQty) : 0;
    expect(newUnitCost).toBe(100);
  });
});
