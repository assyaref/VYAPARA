import { afterEach, describe, expect, it, vi } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { AppDatabase } from '../db/open';
import { activateLicense, getLicenseStatus } from './license';

describe('license persistence', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('restores an activation and stable device identity after the app database is recreated', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vyapara-license-'));
    const licensePath = path.join(dir, 'VYAPARA-License', 'activation.json');
    const identityPath = path.join(dir, 'VYAPARA-License', 'device-identity.json');
    const firstDb = new AppDatabase(':memory:', identityPath);
    try {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
        text: async () => JSON.stringify({
          ok: true,
          data: { organizationId: 'org-1', organizationName: 'Toko Contoh' },
        }),
      }));

      const activation = await activateLicense(firstDb, {
        licenseKey: 'VYPR-AAAA-BBBB-CCCC',
        serverUrl: 'https://license.example.com',
      }, licensePath);

      expect(activation).toEqual({
        ok: true,
        organizationId: 'org-1',
        organizationName: 'Toko Contoh',
      });
      expect(fs.existsSync(licensePath)).toBe(true);

      const reinstalledDb = new AppDatabase(':memory:', identityPath);
      try {
        expect(getLicenseStatus(reinstalledDb, licensePath)).toMatchObject({
          state: 'licensed',
          organizationId: 'org-1',
          organizationName: 'Toko Contoh',
          serverUrl: 'https://license.example.com',
        });
      } finally {
        reinstalledDb.close();
      }
    } finally {
      firstDb.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('menolak server lisensi HTTP non-local', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vyapara-license-http-'));
    const db = new AppDatabase(':memory:', path.join(dir, 'device-identity.json'));
    try {
      const result = await activateLicense(db, {
        licenseKey: 'VYPR-AAAA-BBBB-CCCC',
        serverUrl: 'http://license.example.com',
      }, path.join(dir, 'activation.json'));

      expect(result).toEqual({ ok: false, error: 'Server lisensi harus menggunakan HTTPS' });
    } finally {
      db.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
