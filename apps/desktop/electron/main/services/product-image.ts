import { AppError } from '../errors';

export function validateProductImage(value: string | null | undefined): string | null {
  if (value == null || value === '') return null;
  const match = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (match) {
    if (Buffer.from(match[2]!, 'base64').byteLength > 2_000_000) {
      throw new AppError('VALIDATION', 'Foto produk maksimal 2 MB');
    }
    return value;
  }

  const imageUrl = value.trim();
  if (imageUrl.length <= 2048) {
    try {
      const parsed = new URL(imageUrl);
      if (['http:', 'https:'].includes(parsed.protocol) && !parsed.username && !parsed.password) {
        return imageUrl;
      }
    } catch {
      // Invalid image URLs are reported through the standard validation error below.
    }
  }
  throw new AppError('VALIDATION', 'Foto produk harus berupa PNG, JPEG, WebP maksimal 2 MB, atau URL HTTP(S)');
}
