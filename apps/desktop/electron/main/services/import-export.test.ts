import { describe, expect, it } from 'vitest';
import { AppDatabase } from '../db/open';
import { importProductsCsv } from './import-export';

function createDb(): AppDatabase {
  return new AppDatabase(':memory:');
}

describe('product CSV image import', () => {
  it('imports an image URL from the optional image_url column', () => {
    const db = createDb();
    const result = importProductsCsv(
      db,
      'name,price,cost,image_url\r\nProduk Contoh,10000,5000,https://example.com/product.jpg',
      'user-1',
    );

    expect(result.imported).toBe(1);
    expect(result.errors).toHaveLength(0);
    expect(db.sqlite.prepare('SELECT image_data FROM products').get()).toEqual({
      image_data: 'https://example.com/product.jpg',
    });
  });

  it('reports an invalid image URL and leaves the product out', () => {
    const db = createDb();
    const result = importProductsCsv(
      db,
      'name,price,cost,image_url\r\nProduk Contoh,10000,5000,javascript:alert(1)',
      'user-1',
    );

    expect(result.imported).toBe(0);
    expect(result.errors).toEqual([{ line: 2, message: 'URL gambar harus menggunakan HTTP atau HTTPS' }]);
  });

  it('keeps importing legacy templates without an image_url column', () => {
    const db = createDb();
    const result = importProductsCsv(db, 'name,price,cost\r\nProduk Lama,10000,5000', 'user-1');

    expect(result.imported).toBe(1);
    expect(db.sqlite.prepare('SELECT image_data FROM products').get()).toEqual({ image_data: null });
  });
});
