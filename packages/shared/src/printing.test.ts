import { describe, expect, it } from 'vitest';
import { calculateManualPrintingQuote, calculatePrintingQuote, type PrintingProductConfig } from './printing';

describe('perhitungan produk cetakan', () => {
  it('menghitung biaya banner per luas, keuntungan, dan jumlah cetak', () => {
    const config: PrintingProductConfig = {
      category: 'banner',
      materialType: 'Flexi',
      materialCostPerSqm: 20_000,
      printCostPerSqm: 10_000,
      finishingCost: 5_000,
      additionalCost: 2_000,
      profitPercent: 30,
    };

    expect(calculatePrintingQuote(config, { category: 'banner', widthCm: 200, heightCm: 100, quantity: 2 })).toEqual({
      category: 'banner',
      areaSqm: 2,
      quantity: 2,
      productionCost: 134_000,
      profit: 40_200,
      unitPrice: 87_100,
      total: 174_200,
    });
  });

  it('menghitung stiker per meter persegi, lembar, dan satuan', () => {
    const config: PrintingProductConfig = {
      category: 'sticker',
      materialType: 'Vinyl',
      costPerSqm: 50_000,
      costPerSheet: 12_000,
      costPerPiece: 1_000,
      finishingCost: 500,
      additionalCost: 500,
      profitPercent: 50,
    };

    expect(calculatePrintingQuote(config, { category: 'sticker', method: 'area', widthCm: 50, heightCm: 40, quantity: 2 }).productionCost).toBe(22_000);
    expect(calculatePrintingQuote(config, { category: 'sticker', method: 'sheet', quantity: 3 }).total).toBe(58_500);
    expect(calculatePrintingQuote(config, { category: 'sticker', method: 'piece', quantity: 4 }).total).toBe(12_000);
  });

  it('menghitung faktur per buku dan menolak ukuran atau jumlah tidak valid', () => {
    const config: PrintingProductConfig = {
      category: 'invoice',
      materialType: 'NCR',
      paperCost: 4_000,
      printCost: 3_000,
      designCost: 2_000,
      numberingCost: 1_000,
      bindingCost: 1_000,
      additionalCost: 1_000,
      profitPercent: 35,
    };

    expect(calculatePrintingQuote(config, { category: 'invoice', quantity: 2 }).total).toBe(32_400);
    expect(() => calculatePrintingQuote(config, { category: 'invoice', quantity: 0 })).toThrow(/jumlah/i);
    expect(() => calculatePrintingQuote({ ...config, paperCost: -1 }, { category: 'invoice', quantity: 1 })).toThrow(/kertas/i);
  });

  it('menghitung input manual banner dan menggunakan harga jual final', () => {
    const quote = calculateManualPrintingQuote({
      category: 'banner',
      productName: 'Banner Toko',
      widthM: 2,
      heightM: 1.5,
      quantity: 3,
      pricePerSqm: 40_000,
      finishingCost: 10_000,
      designCost: 25_000,
      additionalCost: 5_000,
      salePrice: 500_000,
      notes: 'Mata ayam',
    });
    expect(quote.areaSqm).toBe(3);
    expect(quote.subtotal).toBe(480_000);
    expect(quote.productionCost).toBe(480_000);
    expect(quote.total).toBe(500_000);
  });

  it('menghitung input manual stiker per m2 dan faktur per buku', () => {
    const sticker = calculateManualPrintingQuote({
      category: 'sticker',
      productName: 'Stiker Kemasan',
      method: 'area',
      widthM: 1,
      heightM: 0.5,
      quantity: 2,
      materialType: 'Vinyl',
      printCost: 50_000,
      laminatingCost: 10_000,
      cuttingCost: 5_000,
      designCost: 20_000,
      salePrice: 300_000,
    });
    expect(sticker.areaSqm).toBe(0.5);
    expect(sticker.subtotal).toBe(120_000);

    const invoice = calculateManualPrintingQuote({
      category: 'invoice',
      productName: 'Nota Rangkap',
      paperSize: 'A4',
      plyCount: 3,
      sheetCount: 50,
      bookCount: 5,
      paperCost: 20_000,
      printCost: 30_000,
      designCost: 10_000,
      numberingCost: 5_000,
      bindingCost: 15_000,
      additionalCost: 10_000,
      salePrice: 600_000,
    });
    expect(invoice.productionCost).toBe(450_000);
    expect(invoice.total).toBe(600_000);
  });
});
