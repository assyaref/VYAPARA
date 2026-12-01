import { describe, expect, it } from 'vitest';
import { buildXlsx, buildZip, columnLetter, crc32 } from './xlsx';

/** Reads the central directory of a STORE zip and returns { name: content }. */
function unzipStored(buf: Buffer): Record<string, string> {
  const end = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const count = buf.readUInt16LE(end + 10);
  let offset = buf.readUInt32LE(end + 16);
  const out: Record<string, string> = {};
  for (let i = 0; i < count; i += 1) {
    expect(buf.readUInt32LE(offset)).toBe(0x02014b50);
    const size = buf.readUInt32LE(offset + 20);
    const nameLen = buf.readUInt16LE(offset + 28);
    const localOffset = buf.readUInt32LE(offset + 42);
    const name = buf.subarray(offset + 46, offset + 46 + nameLen).toString('utf8');
    const localNameLen = buf.readUInt16LE(localOffset + 26);
    const dataStart = localOffset + 30 + localNameLen;
    const data = buf.subarray(dataStart, dataStart + size);
    expect(crc32(data)).toBe(buf.readUInt32LE(offset + 16));
    out[name] = data.toString('utf8');
    offset += 46 + nameLen;
  }
  return out;
}

describe('xlsx writer', () => {
  it('computes the standard CRC-32 check value', () => {
    expect(crc32(Buffer.from('123456789'))).toBe(0xcbf43926);
  });

  it('maps column indexes to spreadsheet letters', () => {
    expect([0, 25, 26, 27, 701, 702].map(columnLetter)).toEqual(['A', 'Z', 'AA', 'AB', 'ZZ', 'AAA']);
  });

  it('builds a valid zip container with verified CRCs', () => {
    const files = unzipStored(buildZip([{ name: 'a.txt', content: 'hello' }, { name: 'b/c.xml', content: '<x/>' }]));
    expect(files).toEqual({ 'a.txt': 'hello', 'b/c.xml': '<x/>' });
  });

  it('writes a workbook with headers, numbers, escaped text and totals', () => {
    const buf = buildXlsx({
      sheetName: 'Register Aset',
      title: 'Register Aset Tetap',
      headers: ['Kode', 'Nama', 'Harga Perolehan'],
      columnTypes: ['text', 'text', 'money'],
      rows: [['FA-ELK-2026-0001', `Laptop <Kasir> & Co${String.fromCharCode(1)}`, 10_000_000], ['FA-FUR-2026-0001', 'Meja', 2_000_000]],
      totals: ['Total', null, 12_000_000],
    });
    const files = unzipStored(buf);
    expect(Object.keys(files)).toEqual(expect.arrayContaining(['[Content_Types].xml', 'xl/workbook.xml', 'xl/worksheets/sheet1.xml', 'xl/styles.xml']));
    const sheet = files['xl/worksheets/sheet1.xml']!;
    expect(sheet).toContain('Laptop &lt;Kasir&gt; &amp; Co');
    expect(sheet).toContain('<v>10000000</v>');
    expect(sheet).toContain('<v>12000000</v>');
    expect(files['xl/workbook.xml']).toContain('name="Register Aset"');
  });
});
