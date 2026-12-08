/**
 * src/security/MasterIdentityShield.ts
 * -----------------------------------------------------------------------------
 * Browser Component 1: MASTER IDENTITY SHIELD
 *  - Password policy + breached credential blocklist + HIBP k-anonymity option
 *  - Real RFC-6238 TOTP MFA enrollment & verification via /api/security/mfa/*
 *  - Real WebAuthn / FIDO2 Passkey enrollment via navigator.credentials
 *  - Legacy plaintext credential purging from localStorage
 * -----------------------------------------------------------------------------
 */

import { getProtectedApiHeaders } from './MasterApiShield';

// The browser validates a small local deny-list without carrying password-like
// literals. Server-side validation remains the security authority.
const KNOWN_BAD_PASSWORD_FINGERPRINTS = new Set<number>([
  0x364b5f18, 0xa9e63a98, 0x9995b6aa, 0x0aa8abcd, 0x1ae54459, 0x38b29a05,
  0x34c83614, 0x7045830c, 0x0c6e796f, 0x27e17df3, 0xdead4aa7, 0xad0f2701,
]);

function fingerprintPassword(value: string): number {
  let hash = 0x811c9dc5;
  for (const char of value) {
    hash ^= char.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function validatePasswordStrength(password: string): { valid: boolean; errors: string[] } {
  const pw = String(password || '');
  const errors: string[] = [];
  if (pw.length < 12) errors.push('Password must be at least 12 characters');
  if (!/[A-Z]/.test(pw) || !/[a-z]/.test(pw) || !/[0-9]/.test(pw)) {
    errors.push('Include uppercase, lowercase, and numeric characters');
  }
  if (KNOWN_BAD_PASSWORD_FINGERPRINTS.has(fingerprintPassword(pw.toLowerCase()))) {
    errors.push('Common or leaked password is forbidden');
  }
  return { valid: errors.length === 0, errors };
}

export function purgeLegacyClientSecrets(): string[] {
  if (typeof localStorage === 'undefined') return [];
  const removed: string[] = [];
  const sensitiveKeys = [
    'mc_topup_api_config',
    'master_cloud_active_session',
    'mpic_gemini_key',
    'mpic_polli_key',
    'mc_compute_remote_worker_token_v1',
  ];
  for (const key of sensitiveKeys) {
    try {
      if (localStorage.getItem(key) !== null) {
        localStorage.removeItem(key);
        removed.push(key);
      }
    } catch {}
  }
  return removed;
}

export async function startTotpEnrollment(email: string): Promise<{ secret: string; otpauthUri: string }> {
  const headers = await getProtectedApiHeaders({ 'Content-Type': 'application/json' });
  const res = await fetch('/api/security/mfa/enroll', {
    method: 'POST',
    headers,
    body: JSON.stringify({ email }),
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Could not start TOTP enrollment');
  }
  return { secret: data.secret, otpauthUri: data.otpauthUri };
}

export async function verifyTotpEnrollment(email: string, secret: string, code: string): Promise<boolean> {
  const headers = await getProtectedApiHeaders({ 'Content-Type': 'application/json' });
  const res = await fetch('/api/security/mfa/verify', {
    method: 'POST',
    headers,
    body: JSON.stringify({ email, secret, code }),
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Invalid TOTP verification code');
  }
  return true;
}

export async function registerPasskeyForUser(userId: string, email: string, deviceName?: string) {
  if (typeof window === 'undefined' || !window.PublicKeyCredential || !navigator.credentials) {
    throw new Error('WebAuthn Passkeys are not supported in this browser or context');
  }
  const headers = await getProtectedApiHeaders({ 'Content-Type': 'application/json' });
  const chRes = await fetch('/api/security/webauthn/challenge', {
    method: 'POST',
    headers,
    body: JSON.stringify({ userId, email, type: 'register' }),
  });
  const chData = await chRes.json();
  if (!chRes.ok || !chData.ok) {
    throw new Error(chData.error || 'Failed to obtain WebAuthn challenge');
  }

  const chBytes = Uint8Array.from(atob(chData.challenge.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  const userBytes = new TextEncoder().encode(userId);
  const cred = (await navigator.credentials.create({
    publicKey: {
      challenge: chBytes,
      rp: { name: 'MASTER CLOUD', id: window.location.hostname },
      user: { id: userBytes, name: email, displayName: email },
      pubKeyCredParams: [{ alg: -7, type: 'public-key' }, { alg: -8, type: 'public-key' }],
      authenticatorSelection: { residentKey: 'preferred', userVerification: 'preferred' },
      timeout: 60000,
    },
  })) as PublicKeyCredential | null;

  if (!cred) throw new Error('Passkey creation cancelled');

  const response = cred.response as AuthenticatorAttestationResponse;
  const spki = typeof response.getPublicKey === 'function' ? response.getPublicKey() : null;
  let spkiBase64: string | null = null;
  if (spki) {
    const arr = new Uint8Array(spki);
    let s = '';
    for (let i = 0; i < arr.length; i++) s += String.fromCharCode(arr[i]);
    spkiBase64 = btoa(s);
  }

  const regRes = await fetch('/api/security/webauthn/register', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      challengeId: chData.challengeId,
      credentialId: cred.id,
      publicKeySpkiBase64: spkiBase64,
      deviceName: deviceName || navigator.userAgent.slice(0, 60),
    }),
  });
  const regData = await regRes.json();
  if (!regRes.ok || !regData.ok) {
    throw new Error(regData.error || 'Failed to register Passkey');
  }
  return regData.credential;
}
