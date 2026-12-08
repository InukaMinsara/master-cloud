/**
 * src/security/MasterDataShield.ts
 * -----------------------------------------------------------------------------
 * Browser Component 4: MASTER DATA SHIELD
 *  - Real Web Crypto AES-256-GCM authenticated encryption & decryption
 *  - PBKDF2-SHA-256 key derivation (210,000 iterations)
 *  - SHA-256 integrity hashing
 *  - Cryptographically secure token generation (no Math.random() fallback!)
 * -----------------------------------------------------------------------------
 */

const WEB_CRYPTO_MAGIC = new Uint8Array([0x4d, 0x43, 0x57, 0x43, 0x31]); // 'MCWC1'

export function isWebCryptoAvailable(): boolean {
  return typeof crypto !== 'undefined' && typeof crypto.subtle !== 'undefined' && typeof crypto.getRandomValues === 'function';
}

export function generateCsprngHex(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  throw new Error('CSPRNG unavailable: refusing insecure token generation');
}

export async function sha256Hex(data: ArrayBuffer | Uint8Array | string): Promise<string> {
  const bytes =
    typeof data === 'string'
      ? new TextEncoder().encode(data)
      : data instanceof Uint8Array
      ? data
      : new Uint8Array(data);
  const hash = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function deriveAesKeyFromPassphrase(
  passphrase: string,
  salt: Uint8Array,
  iterations = 210_000
): Promise<CryptoKey> {
  const keyMat = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: salt as BufferSource, iterations, hash: 'SHA-256' },
    keyMat,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function generateRandomAes256Key(): Promise<{ cryptoKey: CryptoKey; rawBase64: string }> {
  const raw = new Uint8Array(32);
  crypto.getRandomValues(raw);
  const cryptoKey = await crypto.subtle.importKey('raw', raw, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  let bin = '';
  for (let i = 0; i < raw.length; i++) bin += String.fromCharCode(raw[i]);
  return { cryptoKey, rawBase64: btoa(bin) };
}

export async function importAes256KeyBase64(rawBase64: string): Promise<CryptoKey> {
  const bin = atob(rawBase64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return crypto.subtle.importKey('raw', bytes, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export async function encryptBytesAes256Gcm(
  plaintext: Uint8Array | ArrayBuffer,
  passphraseOrKey: string | CryptoKey,
  aadText = ''
): Promise<Uint8Array> {
  const ptBytes = plaintext instanceof Uint8Array ? plaintext : new Uint8Array(plaintext);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const usesPassphrase = typeof passphraseOrKey === 'string';
  const key = usesPassphrase
    ? await deriveAesKeyFromPassphrase(passphraseOrKey, salt)
    : passphraseOrKey;

  const alg: AesGcmParams = aadText
    ? { name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(aadText) }
    : { name: 'AES-GCM', iv };

  const ct = new Uint8Array(await crypto.subtle.encrypt(alg, key, ptBytes as BufferSource));
  // Format: [5B magic 'MCWC1'][1B mode: 1=passphrase, 0=rawKey][16B salt][12B iv][ciphertext+tag]
  const out = new Uint8Array(5 + 1 + 16 + 12 + ct.length);
  out.set(WEB_CRYPTO_MAGIC, 0);
  out[5] = usesPassphrase ? 1 : 0;
  out.set(salt, 6);
  out.set(iv, 22);
  out.set(ct, 34);
  return out;
}

export async function decryptBytesAes256Gcm(
  envelope: Uint8Array | ArrayBuffer,
  passphraseOrKey: string | CryptoKey,
  aadText = ''
): Promise<Uint8Array> {
  const bytes = envelope instanceof Uint8Array ? envelope : new Uint8Array(envelope);
  if (bytes.length < 34 + 16) {
    throw new Error('Encrypted payload too short');
  }
  for (let i = 0; i < WEB_CRYPTO_MAGIC.length; i++) {
    if (bytes[i] !== WEB_CRYPTO_MAGIC[i]) {
      throw new Error('Invalid MCWC1 AES-256-GCM header');
    }
  }
  const salt = bytes.slice(6, 22);
  const iv = bytes.slice(22, 34);
  const ciphertext = bytes.slice(34);
  const key =
    typeof passphraseOrKey === 'string'
      ? await deriveAesKeyFromPassphrase(passphraseOrKey, salt)
      : passphraseOrKey;

  const alg: AesGcmParams = aadText
    ? { name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(aadText) }
    : { name: 'AES-GCM', iv };

  const pt = await crypto.subtle.decrypt(alg, key, ciphertext);
  return new Uint8Array(pt);
}
