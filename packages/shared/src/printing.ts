export const PRINTING_CATEGORIES = ['banner', 'sticker', 'invoice'] as const;
export type PrintingCategory = (typeof PRINTING_CATEGORIES)[number];

type SharedPrintCosts = {
  materialType: string;
  finishingCost: number;
  additionalCost: number;
  profitPercent: number;
};

export type PrintingProductConfig =
  | (SharedPrintCosts & {
      category: 'banner';
      materialCostPerSqm: number;
      printCostPerSqm: number;
    })
  | (SharedPrintCosts & {
      category: 'sticker';
      costPerSqm: number;
      costPerSheet: number;
      costPerPiece: number;
    })
  | {
      category: 'invoice';
      materialType: string;
      paperCost: number;
      printCost: number;
      designCost: number;
      numberingCost: number;
      bindingCost: number;
      additionalCost: number;
      profitPercent: number;
    };

export type PrintingSpecification =
  | { category: 'banner'; widthCm: number; heightCm: number; quantity: number }
  | {
      category: 'sticker';
      method: 'area' | 'sheet' | 'piece';
      widthCm?: number;
      heightCm?: number;
      quantity: number;
    }
  | { category: 'invoice'; quantity: number };

export type PrintingQuote = {
  category: PrintingCategory;
  areaSqm: number | null;
  quantity: number;
  productionCost: number;
  profit: number;
  unitPrice: number;
  total: number;
};

export type ManualPrintingInput =
  | {
      category: 'banner';
      productName: string;
      widthM: number;
      heightM: number;
      quantity: number;
      pricePerSqm: number;
      finishingCost: number;
      designCost: number;
      additionalCost: number;
      salePrice: number;
      notes?: string;
    }
  | {
      category: 'sticker';
      productName: string;
      method: 'area' | 'sheet' | 'piece';
      widthM?: number;
      heightM?: number;
      quantity: number;
      materialType: string;
      printCost: number;
      laminatingCost: number;
      cuttingCost: number;
      designCost: number;
      salePrice: number;
      notes?: string;
    }
  | {
      category: 'invoice';
      productName: string;
      paperSize: string;
      plyCount: number;
      sheetCount: number;
      bookCount: number;
      paperCost: number;
      printCost: number;
      designCost: number;
      numberingCost: number;
      bindingCost: number;
      additionalCost: number;
      salePrice: number;
      notes?: string;
    };

export type ManualPrintingQuote = {
  category: PrintingCategory;
  areaSqm: number | null;
  quantity: number;
  productionCost: number;
  subtotal: number;
  profit: number;
  total: number;
};

const MAX_MONEY = 1_000_000_000_000;

function assertMoney(value: number, label: string): void {
  if (!Number.isSafeInteger(value) || value < 0 || value > MAX_MONEY) {
    throw new Error(`${label} harus berupa nominal Rupiah bulat yang tidak negatif`);
  }
}

function assertPositive(value: number, label: string, maximum = 100_000): void {
  if (!Number.isFinite(value) || value <= 0 || value > maximum) {
    throw new Error(`${label} harus lebih besar dari 0`);
  }
}

function assertConfig(config: PrintingProductConfig): void {
  if (typeof config.materialType !== 'string' || config.materialType.trim().length > 120) {
    throw new Error('Jenis bahan tidak valid');
  }
  if (config.category !== 'invoice') {
    assertMoney(config.finishingCost, 'Biaya finishing');
  }
  assertMoney(config.additionalCost, 'Biaya tambahan');
  if (!Number.isFinite(config.profitPercent) || config.profitPercent < 0 || config.profitPercent > 100_000) {
    throw new Error('Persentase keuntungan tidak valid');
  }
  if (config.category === 'banner') {
    assertMoney(config.materialCostPerSqm, 'Harga bahan per m²');
    assertMoney(config.printCostPerSqm, 'Biaya cetak per m²');
  } else if (config.category === 'sticker') {
    assertMoney(config.costPerSqm, 'Biaya per m²');
    assertMoney(config.costPerSheet, 'Biaya per lembar');
    assertMoney(config.costPerPiece, 'Biaya per pcs');
  } else {
    assertMoney(config.paperCost, 'Biaya kertas');
    assertMoney(config.printCost, 'Biaya cetak');
    assertMoney(config.designCost, 'Biaya desain');
    assertMoney(config.numberingCost, 'Biaya penomoran');
    assertMoney(config.bindingCost, 'Biaya penjilidan');
  }
}

export function validatePrintingConfig(value: unknown): PrintingProductConfig {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Konfigurasi produk cetakan tidak valid');
  }
  const config = value as PrintingProductConfig;
  if (!PRINTING_CATEGORIES.includes(config.category)) {
    throw new Error('Kategori cetakan tidak valid');
  }
  assertConfig(config);
  return config;
}

export function calculatePrintingQuote(
  rawConfig: PrintingProductConfig,
  specification: PrintingSpecification,
): PrintingQuote {
  const config = validatePrintingConfig(rawConfig);
  if (specification.category !== config.category) {
    throw new Error('Spesifikasi pesanan tidak sesuai dengan kategori cetakan');
  }
  assertPositive(specification.quantity, 'Jumlah pesanan', 1_000_000);
  if (!Number.isInteger(specification.quantity)) {
    throw new Error('Jumlah pesanan harus berupa bilangan bulat');
  }

  let areaSqm: number | null = null;
  let rawUnitCost: number;
  if (config.category === 'banner') {
    if (specification.category !== 'banner') throw new Error('Spesifikasi banner tidak valid');
    assertPositive(specification.widthCm, 'Lebar');
    assertPositive(specification.heightCm, 'Tinggi');
    areaSqm = (specification.widthCm * specification.heightCm) / 10_000;
    rawUnitCost =
      areaSqm * (config.materialCostPerSqm + config.printCostPerSqm) +
      config.finishingCost +
      config.additionalCost;
  } else if (config.category === 'sticker') {
    if (specification.category !== 'sticker') throw new Error('Spesifikasi stiker tidak valid');
    if (specification.method === 'area') {
      assertPositive(specification.widthCm ?? 0, 'Lebar');
      assertPositive(specification.heightCm ?? 0, 'Tinggi');
      areaSqm = ((specification.widthCm ?? 0) * (specification.heightCm ?? 0)) / 10_000;
      rawUnitCost = areaSqm * config.costPerSqm + config.finishingCost + config.additionalCost;
    } else if (specification.method === 'sheet') {
      rawUnitCost = config.costPerSheet + config.finishingCost + config.additionalCost;
    } else if (specification.method === 'piece') {
      rawUnitCost = config.costPerPiece + config.finishingCost + config.additionalCost;
    } else {
      throw new Error('Metode perhitungan stiker tidak valid');
    }
  } else {
    if (specification.category !== 'invoice') throw new Error('Spesifikasi faktur tidak valid');
    rawUnitCost =
      config.paperCost +
      config.printCost +
      config.designCost +
      config.numberingCost +
      config.bindingCost +
      config.additionalCost;
  }

  if (!Number.isFinite(rawUnitCost) || rawUnitCost < 0 || rawUnitCost > MAX_MONEY) {
    throw new Error('Hasil biaya produksi tidak valid');
  }
  const productionCost = Math.round(rawUnitCost);
  const unitPrice = Math.round(productionCost * (1 + config.profitPercent / 100));
  const total = unitPrice * specification.quantity;
  const totalProductionCost = productionCost * specification.quantity;
  if (!Number.isSafeInteger(unitPrice) || !Number.isSafeInteger(total) || !Number.isSafeInteger(totalProductionCost)) {
    throw new Error('Hasil perhitungan melebihi batas nominal yang didukung');
  }
  return {
    category: config.category,
    areaSqm,
    quantity: specification.quantity,
    productionCost: totalProductionCost,
    profit: total - totalProductionCost,
    unitPrice,
    total,
  };
}

export function defaultPrintingQuote(config: PrintingProductConfig): PrintingQuote {
  if (config.category === 'banner') {
    return calculatePrintingQuote(config, { category: 'banner', widthCm: 100, heightCm: 100, quantity: 1 });
  }
  if (config.category === 'sticker') {
    return calculatePrintingQuote(config, { category: 'sticker', method: 'piece', quantity: 1 });
  }
  return calculatePrintingQuote(config, { category: 'invoice', quantity: 1 });
}

export function calculateManualPrintingQuote(input: ManualPrintingInput): ManualPrintingQuote {
  if (!input.productName.trim()) throw new Error('Nama produk wajib diisi');
  if (!Number.isSafeInteger(input.salePrice) || input.salePrice < 0) {
    throw new Error('Harga jual final tidak valid');
  }

  let areaSqm: number | null = null;
  let quantity = 1;
  let productionCost = 0;
  let subtotal = 0;

  if (input.category === 'banner') {
    quantity = input.quantity;
    if (!Number.isInteger(quantity) || quantity <= 0) throw new Error('Jumlah cetakan tidak valid');
    if (!Number.isFinite(input.widthM) || input.widthM <= 0) throw new Error('Lebar banner tidak valid');
    if (!Number.isFinite(input.heightM) || input.heightM <= 0) throw new Error('Tinggi banner tidak valid');
    areaSqm = input.widthM * input.heightM;
    const costs = [input.pricePerSqm, input.finishingCost, input.designCost, input.additionalCost];
    if (costs.some((value) => !Number.isSafeInteger(value) || value < 0)) throw new Error('Biaya banner tidak valid');
    subtotal = (areaSqm * input.pricePerSqm + input.finishingCost + input.designCost + input.additionalCost) * quantity;
    productionCost = Math.round(subtotal);
  } else if (input.category === 'sticker') {
    quantity = input.quantity;
    if (!Number.isInteger(quantity) || quantity <= 0) throw new Error('Jumlah stiker tidak valid');
    if (!input.materialType.trim()) throw new Error('Jenis bahan stiker wajib diisi');
    const costs = [input.printCost, input.laminatingCost, input.cuttingCost, input.designCost];
    if (costs.some((value) => !Number.isSafeInteger(value) || value < 0)) throw new Error('Biaya stiker tidak valid');
    if (input.method === 'area') {
      if (!input.widthM || !input.heightM || input.widthM <= 0 || input.heightM <= 0) throw new Error('Ukuran stiker tidak valid');
      areaSqm = input.widthM * input.heightM;
      subtotal = (areaSqm * input.printCost + input.laminatingCost + input.cuttingCost + input.designCost) * quantity;
    } else {
      subtotal = (input.printCost + input.laminatingCost + input.cuttingCost + input.designCost) * quantity;
    }
    productionCost = Math.round(subtotal);
  } else {
    quantity = input.bookCount;
    if (!Number.isInteger(quantity) || quantity <= 0) throw new Error('Jumlah buku faktur tidak valid');
    if (!Number.isInteger(input.plyCount) || input.plyCount <= 0) throw new Error('Jumlah ply tidak valid');
    if (!Number.isInteger(input.sheetCount) || input.sheetCount <= 0) throw new Error('Jumlah lembar tidak valid');
    if (!input.paperSize.trim()) throw new Error('Ukuran kertas faktur wajib diisi');
    const costs = [input.paperCost, input.printCost, input.designCost, input.numberingCost, input.bindingCost, input.additionalCost];
    if (costs.some((value) => !Number.isSafeInteger(value) || value < 0)) throw new Error('Biaya faktur tidak valid');
    productionCost = costs.reduce((sum, value) => sum + value, 0) * quantity;
    subtotal = productionCost;
  }

  if (!Number.isSafeInteger(productionCost) || productionCost > MAX_MONEY) throw new Error('Hasil biaya cetakan tidak valid');
  const total = input.salePrice;
  return { category: input.category, areaSqm, quantity, productionCost, subtotal, profit: total - productionCost, total };
}
