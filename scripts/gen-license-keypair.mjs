#!/usr/bin/env node
/**
 * Generate the Ed25519 keypair that signs VYAPARA license tokens.
 * Private key  → keep secret (NEVER commit).
 * Public key   → embedded into the desktop app.
 *
 * Usage:
 *   node scripts/gen-license-keypair.mjs
 */
import { generateKeyPairSync } from 'node:crypto';
import * as fs from 'node:fs';

const { publicKey, privateKey } = generateKeyPairSync('ed25519');
const pubPem = publicKey.export({ type: 'spki', format: 'pem' });
const privPem = privateKey.export({ type: 'pkcs8', format: 'pem' });

fs.writeFileSync('deploy/license-private.pem', privPem, { mode: 0o600 });
fs.writeFileSync('deploy/license-public.pem', pubPem, { mode: 0o644 });
fs.writeFileSync('apps/desktop/src/license-public.pem', pubPem, { mode: 0o644 });

console.log('Keypair written:');
console.log('  deploy/license-private.pem  ← SECRET, keep on your issuer machine only');
console.log('  deploy/license-public.pem   ← backup of public key');
console.log('  apps/desktop/src/license-public.pem  ← embedded into the desktop build');
