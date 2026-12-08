/**
 * server/security/MasterDataShield.mjs
 * -----------------------------------------------------------------------------
 * Component 4: MASTER DATA SHIELD
 * Responsibilities:
 *  - Proven AES-256-GCM authenticated encryption/decryption (random IV + GCM tag)
 *  - CSPRNG Key Management in OS user keystore (~/.mastercloud/keys, 0o600)
 *    with HKDF-SHA-256 per-tenant & per-module key separation
 *  - Post-Quantum Cryptography (PQC) hybrid exploration via Node OpenSSL 3.5.4
 *    NIST FIPS-203 ML-KEM-768 + X25519 KEM and NIST FIPS-204 ML-DSA-65 + Ed25519
 *  - SHA-256 integrity checksums & zeroization helpers
 * Permissions: Key management & crypto transforms only; never logs raw key material.
 * -----------------------------------------------------------------------------
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const DEFAULT_KEYS_DIR = path.join(os.homedir(), '.mastercloud', 'keys');
const ENVELOPE_MAGIC = Buffer.from('MCGCM1', 'ascii'); // 6 bytes magic

export function probePqcCapabilities() {
  const result = {
    nodeVersion: process.version,
    opensslVersion: process.versions?.openssl || 'unknown',
    mlKem768Supported: false,
    mlDsa65Supported: false,
    x25519Supported: false,
    ed25519Supported: false,
    hybridModeReady: false,
  };
  try {
    crypto.generateKeyPairSync('x25519');
    result.x25519Supported = true;
  } catch {}
  try {
    crypto.generateKeyPairSync('ed25519');
    result.ed25519Supported = true;
  } catch {}
  try {
    if (typeof crypto.encapsulate === 'function') {
      crypto.generateKeyPairSync('ml-kem-768');
      result.mlKem768Supported = true;
    }
  } catch {}
  try {
    crypto.generateKeyPairSync('ml-dsa-65');
    result.mlDsa65Supported = true;
  } catch {}
  result.hybridModeReady =
    result.mlKem768Supported &&
    result.x25519Supported &&
    result.mlDsa65Supported &&
    result.ed25519Supported;
  return result;
}

export class MasterDataShield {
  constructor(options = {}) {
    this.keysDir = options.keysDir || DEFAULT_KEYS_DIR;
    this.keyCache = new Map();
    this.pqc = probePqcCapabilities();
  }

  _hardenFilePermissions(filePath) {
    try {
      fs.chmodSync(filePath, 0o600);
    } catch {}
    if (process.platform === 'win32') {
      try {
        const user = os.userInfo().username;
        if (/^[a-zA-Z0-9._\\ -]{1,64}$/.test(user)) {
          execFileSync('icacls', [filePath, '/inheritance:r', '/grant:r', `${user}:(R,W)`], {
            stdio: 'ignore',
            windowsHide: true,
            timeout: 3000,
          });
        }
      } catch {}
    }
  }

  getOrCreateMasterKey(keyName = 'master_vault_v2') {
    const safeName = String(keyName).replace(/[^a-zA-Z0-9_-]/g, '_');
    if (this.keyCache.has(safeName)) {
      return this.keyCache.get(safeName);
    }

    const envKeyName = `MC_MASTER_KEY_${safeName.toUpperCase()}`;
    const envHex = process.env[envKeyName];
    if (envHex && /^[0-9a-fA-F]{64}$/.test(envHex.trim())) {
      const buf = Buffer.from(envHex.trim(), 'hex');
      this.keyCache.set(safeName, buf);
      return buf;
    }

    fs.mkdirSync(this.keysDir, { recursive: true, mode: 0o700 });
    const keyPath = path.join(this.keysDir, `${safeName}.key`);
    if (fs.existsSync(keyPath)) {
      const hex = fs.readFileSync(keyPath, 'utf8').trim();
      if (/^[0-9a-fA-F]{64}$/.test(hex)) {
        const buf = Buffer.from(hex, 'hex');
        this.keyCache.set(safeName, buf);
        return buf;
      }
    }

    const freshKey = crypto.randomBytes(32);
    fs.writeFileSync(keyPath, freshKey.toString('hex'), { encoding: 'utf8', mode: 0o600 });
    this._hardenFilePermissions(keyPath);
    this.keyCache.set(safeName, freshKey);
    return freshKey;
  }

  deriveCompartmentKey(masterKey, tenantId, moduleId, purpose = 'at-rest') {
    const salt = crypto.createHash('sha256').update(`mc-salt:${tenantId}:${moduleId}`).digest();
    const info = Buffer.from(`MasterCloud-v2:${tenantId}:${moduleId}:${purpose}`, 'utf8');
    const derived = crypto.hkdfSync('sha256', masterKey, salt, info, 32);
    return Buffer.from(derived);
  }

  encryptAes256Gcm(plaintextBuffer, keyBuffer, aad = '') {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', keyBuffer, iv);
    if (aad) cipher.setAAD(Buffer.from(aad, 'utf8'));
    const encrypted = Buffer.concat([cipher.update(plaintextBuffer), cipher.final()]);
    const tag = cipher.getAuthTag();
    return Buffer.concat([ENVELOPE_MAGIC, iv, tag, encrypted]);
  }

  decryptAes256Gcm(envelopeBuffer, keyBuffer, aad = '') {
    if (!Buffer.isBuffer(envelopeBuffer) || envelopeBuffer.length < ENVELOPE_MAGIC.length + 12 + 16) {
      throw new Error('Invalid AES-256-GCM ciphertext envelope');
    }
    if (!envelopeBuffer.subarray(0, ENVELOPE_MAGIC.length).equals(ENVELOPE_MAGIC)) {
      throw new Error('Unrecognized ciphertext magic header');
    }
    const ivStart = ENVELOPE_MAGIC.length;
    const tagStart = ivStart + 12;
    const dataStart = tagStart + 16;
    const iv = envelopeBuffer.subarray(ivStart, tagStart);
    const tag = envelopeBuffer.subarray(tagStart, dataStart);
    const ciphertext = envelopeBuffer.subarray(dataStart);

    const decipher = crypto.createDecipheriv('aes-256-gcm', keyBuffer, iv);
    if (aad) decipher.setAAD(Buffer.from(aad, 'utf8'));
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  }

  sha256Hex(data) {
    return crypto.createHash('sha256').update(data).digest('hex');
  }

  verifySha256(data, expectedHex) {
    if (!expectedHex || typeof expectedHex !== 'string') return false;
    const actual = this.sha256Hex(data);
    const a = Buffer.from(actual, 'hex');
    const b = Buffer.from(expectedHex.toLowerCase(), 'hex');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  // ── Hybrid Post-Quantum Cryptography (FIPS-203 ML-KEM-768 + X25519) ────────
  generateHybridKemKeyPair() {
    const x25519 = crypto.generateKeyPairSync('x25519');
    if (!this.pqc.mlKem768Supported) {
      return { hybrid: false, x25519, mlKem: null };
    }
    const mlKem = crypto.generateKeyPairSync('ml-kem-768');
    return { hybrid: true, x25519, mlKem };
  }

  hybridEncapsulate(recipientKeys) {
    // Classical ECDH ephemeral + recipient X25519
    const ephemeralX = crypto.generateKeyPairSync('x25519');
    const xShared = crypto.diffieHellman({
      privateKey: ephemeralX.privateKey,
      publicKey: recipientKeys.x25519.publicKey,
    });

    let mlKemCiphertext = null;
    let mlShared = Buffer.alloc(0);
    if (this.pqc.mlKem768Supported && recipientKeys.mlKem?.publicKey) {
      const res = crypto.encapsulate(recipientKeys.mlKem.publicKey);
      mlKemCiphertext = res.ciphertext;
      mlShared = res.sharedKey;
    }

    const combinedSecret = Buffer.from(
      crypto.hkdfSync(
        'sha256',
        Buffer.concat([xShared, mlShared]),
        Buffer.from('MasterCloud-Hybrid-KEM-v1', 'utf8'),
        Buffer.from(mlKemCiphertext ? 'X25519+ML-KEM-768' : 'X25519', 'utf8'),
        32
      )
    );
    this.secureWipeBuffer(xShared);
    this.secureWipeBuffer(mlShared);

    return {
      algorithm: mlKemCiphertext ? 'X25519+ML-KEM-768+AES-256-GCM' : 'X25519+AES-256-GCM',
      ephemeralX25519PublicPem: ephemeralX.publicKey.export({ type: 'spki', format: 'pem' }),
      mlKemCiphertextBase64: mlKemCiphertext ? mlKemCiphertext.toString('base64') : null,
      sharedAes256Key: combinedSecret,
    };
  }

  hybridDecapsulate(recipientKeys, capsule) {
    const ephPub = crypto.createPublicKey(capsule.ephemeralX25519PublicPem);
    const xShared = crypto.diffieHellman({
      privateKey: recipientKeys.x25519.privateKey,
      publicKey: ephPub,
    });

    let mlShared = Buffer.alloc(0);
    if (capsule.mlKemCiphertextBase64) {
      if (!this.pqc.mlKem768Supported || !recipientKeys.mlKem?.privateKey) {
        throw new Error('ML-KEM-768 decapsulation unavailable on this runtime');
      }
      mlShared = crypto.decapsulate(
        recipientKeys.mlKem.privateKey,
        Buffer.from(capsule.mlKemCiphertextBase64, 'base64')
      );
    }

    const combinedSecret = Buffer.from(
      crypto.hkdfSync(
        'sha256',
        Buffer.concat([xShared, mlShared]),
        Buffer.from('MasterCloud-Hybrid-KEM-v1', 'utf8'),
        Buffer.from(capsule.mlKemCiphertextBase64 ? 'X25519+ML-KEM-768' : 'X25519', 'utf8'),
        32
      )
    );
    this.secureWipeBuffer(xShared);
    this.secureWipeBuffer(mlShared);
    return combinedSecret;
  }

  // ── Hybrid Digital Signatures (Ed25519 + FIPS-204 ML-DSA-65) ───────────────
  generateHybridSigningKeyPair() {
    const ed25519 = crypto.generateKeyPairSync('ed25519');
    if (!this.pqc.mlDsa65Supported) {
      return { hybrid: false, ed25519, mlDsa: null };
    }
    const mlDsa = crypto.generateKeyPairSync('ml-dsa-65');
    return { hybrid: true, ed25519, mlDsa };
  }

  hybridSign(payloadBuffer, signingKeys) {
    const edSig = crypto.sign(null, payloadBuffer, signingKeys.ed25519.privateKey).toString('base64');
    let mlSig = null;
    if (this.pqc.mlDsa65Supported && signingKeys.mlDsa?.privateKey) {
      mlSig = crypto.sign(null, payloadBuffer, signingKeys.mlDsa.privateKey).toString('base64');
    }
    return {
      algorithm: mlSig ? 'Ed25519+ML-DSA-65' : 'Ed25519',
      ed25519Signature: edSig,
      mlDsa65Signature: mlSig,
    };
  }

  hybridVerify(payloadBuffer, sigBundle, publicKeys) {
    const edOk = crypto.verify(
      null,
      payloadBuffer,
      publicKeys.ed25519PublicKey,
      Buffer.from(sigBundle.ed25519Signature, 'base64')
    );
    if (!edOk) return false;
    if (sigBundle.mlDsa65Signature) {
      if (!this.pqc.mlDsa65Supported || !publicKeys.mlDsaPublicKey) return false;
      return crypto.verify(
        null,
        payloadBuffer,
        publicKeys.mlDsaPublicKey,
        Buffer.from(sigBundle.mlDsa65Signature, 'base64')
      );
    }
    return true;
  }

  secureWipeBuffer(buf) {
    if (Buffer.isBuffer(buf)) buf.fill(0);
  }
}

export const masterDataShield = new MasterDataShield();
export default masterDataShield;
