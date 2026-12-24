import { app, net, safeStorage } from 'electron';
import * as fs from 'node:fs';
import * as path from 'node:path';

export type SyncCredentials = {
  organizationId: string;
  deviceId: string;
  deviceToken: string;
  tokenExpiresAt: string;
  apiBaseUrl?: string;
  updatedAt: string;
};

function credsPath(): string {
  return path.join(app.getPath('userData'), 'sync-credentials.json');
}

function credsEncPath(): string {
  return path.join(app.getPath('userData'), 'sync-credentials.bin');
}

export function loadSyncCredentials(): SyncCredentials | null {
  try {
    if (safeStorage.isEncryptionAvailable() && fs.existsSync(credsEncPath())) {
      const buf = fs.readFileSync(credsEncPath());
      const raw = safeStorage.decryptString(buf);
      return JSON.parse(raw) as SyncCredentials;
    }
  } catch {
    // fall through to legacy/plain check (legacy should not exist; fail closed below)
  }
  // No plaintext storage supported. If an unencrypted file exists, treat as unusable.
  if (fs.existsSync(credsPath())) return null;
  return null;
}

export function saveSyncCredentials(creds: SyncCredentials): { ok: true } | { ok: false; reason: string } {
  if (!safeStorage.isEncryptionAvailable()) {
    return { ok: false, reason: 'secure_storage_unavailable' };
  }
  try {
    const dir = app.getPath('userData');
    fs.mkdirSync(dir, { recursive: true });
    const enc = safeStorage.encryptString(JSON.stringify(creds));
    fs.writeFileSync(credsEncPath(), enc, { mode: 0o600 });
    try { fs.rmSync(credsPath(), { force: true }); } catch (error) { void error; }
    return { ok: true };
  } catch {
    return { ok: false, reason: 'persist_failed' };
  }
}

export function clearSyncCredentials(): void {
  try { fs.rmSync(credsEncPath(), { force: true }); } catch (error) { void error; }
  try { fs.rmSync(credsPath(), { force: true }); } catch (error) { void error; }
}

export function isOnline(): boolean {
  try {
    // net.online is boolean in Electron; fallback true if unavailable.
    // @ts-ignore
    return typeof net?.online === 'boolean' ? net.online : true;
  } catch {
    return true;
  }
}
