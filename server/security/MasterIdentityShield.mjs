/**
 * server/security/MasterIdentityShield.mjs
 * -----------------------------------------------------------------------------
 * Component 1: MASTER IDENTITY SHIELD
 * Responsibilities:
 *  - Zero Trust session & identity verification (NO hardcoded passwords, NO email-prefix admin escalation)
 *  - Short-lived signed access tokens (15m) + single-use rotating refresh tokens with reuse detection
 *  - Brute-force lockout (exponential cooldown per email/IP)
 *  - Credential-stuffing protection (breached/common password blocklist + optional HIBP k-anonymity check)
 *  - RFC-6238 TOTP MFA enrollment & verification
 *  - WebAuthn / FIDO2 Passkey challenge & assertion lifecycle
 *  - Device trust registry & login anomaly detection
 *  - Privileged account isolation & Multi-Person Admin Approval workflow
 * Permissions: Identity state & token lifecycle only; persists hashed credentials cleanly (0o600).
 * -----------------------------------------------------------------------------
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { masterDataShield } from './MasterDataShield.mjs';
import { hashPasswordPbkdf2, verifyPasswordPbkdf2 } from './MasterStorageShield.mjs';
import { timingSafeEqualString } from './MasterApiShield.mjs';

const STATE_DIR = path.join(os.homedir(), '.mastercloud');
const DEFAULT_IDENTITY_DB = path.join(STATE_DIR, 'identity-registry.json');

// Fingerprints retain the local breached-password blocklist without embedding
// password values in server source. SHA-256 is used only for comparison here;
// stored user passwords continue to use PBKDF2 below.
const COMMON_BREACHED_PASSWORD_HASHES = new Set([
  '8d969eef6ecad3c29a3a629280e686cf0c3f5d5a86aff3ca12020c923adc6c92',
  'ef797c8118f02dfb649607dd5d3f8c7623048c9c063d532cc95c5ed7a898a64f',
  '15e2b0d3c33891ebb0f1ef609ec419420c20e320ce94c65fbc8c3312448eb225',
  '5e884898da28047151d0e56f8dc6292773603d0d6aabbdd62a11ef721d1542d8',
  'ef92b778bafe771e89245b89ecbc08a44a4e166c06659911881f383d4473e94f',
  '65e84be33532fb784c48129675f9eff3a682b27168c0ea744b2cf58ee02337c5',
  '8c6976e5b5410415bde908bd4dee15dfb167a9c873fc4bb8a81f6f2ab448a918',
  '240be518fabd2724ddb6f04eeb1da5967448d7e831c08c8fa822809f74c720a9',
  '1c8bfe8f801d79745c4631d09fff36c82aa37fc4cce4fc946683d7b336b63032',
  '280d44ab1e9f79b5cce2dd4f58f5fe91f0fbacdac9f7447dffc318ceb79f2d02',
  '000c285457fc971f862a79b786476c78812c8897063c6fa9c045f579a3b2d63f',
  'a9c43be948c5cabd56ef2bacffb77cdaa5eec49dd5eb0cc4129cf3eda5f0e74c',
  'fc613b4dfd6736a7bd268c8a0e74ed0d1c04a959f59dd74ef2874983fd443fc9',
  'f10e56a7953bb7f76ac9011ae6c4e130d10437d27ea51b8efd38de8ffa05f46c',
  '08a9706cc6013d5a65912ca43ac8f13335753b9715411ec398e41618bfd43730',
  '6ca13d52ca70c883e0f0bb101e425a89e8624de51db2d2392593af6a84118090',
  'bcb15f821479b4d5772bd0ca866c00ad5f926e3580720659cc80d39c9d09802a',
  '91b4d142823f7d20c5f08df69122de43f35f057a988d9619f6d3138485c9a203',
  'e4ad93ca07acb8d908a3aa41e920ea4f4ef4f26e7f86cf8291c5db289780a5ae',
  '203b70b5ae883932161bbd0bded9357e763e63afce98b16230be33f0b94c2cc5',
  '8f0e2f76e22b43e2855189877e7dc1e1e7d98c226c95db247cd1d547928334a9',
  '057ba03d6c44104863dc7361fe4578965d1887360f90a0895882e58a6248fc86',
  '37a8eec1ce19687d132fe29051dca629d164e2c4958ba141d5f4133a33f0688f',
  '4813494d137e1631bba301d5acab6e7bb7aa74ce1185d456565ef51d737677b2',
]);

function readRequiredServerSecret(name, minBytes = 32) {
  const value = process.env[name];
  if (typeof value !== 'string' || Buffer.byteLength(value, 'utf8') < minBytes) {
    throw new Error(`${name} must be set to a random server-only secret of at least ${minBytes} bytes.`);
  }
  return value;
}

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function encodeBase32(buf) {
  let bits = 0;
  let value = 0;
  let out = '';
  for (let i = 0; i < buf.length; i++) {
    value = (value << 8) | buf[i];
    bits += 8;
    while (bits >= 5) {
      out += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

function decodeBase32(str) {
  const clean = String(str || '').toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const bytes = [];
  for (const ch of clean) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx < 0) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

export class MasterIdentityShield {
  constructor(options = {}) {
    this.dbFile = options.dbFile || DEFAULT_IDENTITY_DB;
    this.accessTtlSec = options.accessTtlSec || 15 * 60;      // 15 minutes short-lived access token
    this.refreshTtlSec = options.refreshTtlSec || 7 * 86400; // 7 days rotating refresh token
    this.signingKey = readRequiredServerSecret('MASTER_IDENTITY_SIGNING_KEY');
    this.failedLogins = new Map();
    this.pendingChallenges = new Map();
    this.onSecurityEvent = typeof options.onSecurityEvent === 'function' ? options.onSecurityEvent : null;
  }

  _emit(type, data) {
    if (this.onSecurityEvent) {
      try { this.onSecurityEvent(type, data); } catch {}
    }
  }

  _loadState() {
    const fallback = {
      users: {},
      sessions: {},
      refreshFamilies: {},
      revokedJtis: {},
      devices: {},
      passkeys: {},
      approvals: {},
      recoveryTokens: {},
      failedAttemptsRecent: [],
    };
    try {
      if (!fs.existsSync(this.dbFile)) return fallback;
      const parsed = JSON.parse(fs.readFileSync(this.dbFile, 'utf8'));
      return { ...fallback, ...parsed };
    } catch {
      return fallback;
    }
  }

  _saveState(state) {
    fs.mkdirSync(path.dirname(this.dbFile), { recursive: true, mode: 0o700 });
    const tmp = `${this.dbFile}.tmp.${process.pid}`;
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmp, this.dbFile);
  }

  // ── Password Strength & Credential Stuffing Guard ──────────────────────────
  async checkPasswordSafety(password, options = {}) {
    const pw = String(password || '');
    const reasons = [];
    if (pw.length < 12) reasons.push('Password must be at least 12 characters long');
    const passwordHash = crypto.createHash('sha256').update(pw.toLowerCase(), 'utf8').digest('hex');
    if (COMMON_BREACHED_PASSWORD_HASHES.has(passwordHash)) {
      reasons.push('Password rejected: known compromised or hardcoded password');
    }
    if (!/[A-Z]/.test(pw) || !/[a-z]/.test(pw) || !/[0-9]/.test(pw)) {
      reasons.push('Password must include uppercase, lowercase, and numeric characters');
    }

    let hibpChecked = false;
    let hibpCompromised = false;
    if (options.checkHibpOnline === true && reasons.length === 0) {
      const sha1 = crypto.createHash('sha1').update(pw).digest('hex').toUpperCase();
      const prefix = sha1.slice(0, 5);
      const suffix = sha1.slice(5);
      try {
        const res = await fetch(`https://api.pwnedpasswords.com/range/${prefix}`, {
          headers: { 'Add-Padding': 'true' },
          signal: AbortSignal.timeout(3000),
        });
        if (res.ok) {
          hibpChecked = true;
          const txt = await res.text();
          if (txt.split(/\r?\n/).some((line) => line.startsWith(`${suffix}:`))) {
            hibpCompromised = true;
            reasons.push('Password appeared in public breach corpus (HIBP k-anonymity)');
          }
        }
      } catch {
        // Offline / unreachable - fail gracefully to local policy
      }
    }

    return { safe: reasons.length === 0, reasons, hibpChecked, hibpCompromised };
  }

  // ── Brute Force Protection ─────────────────────────────────────────────────
  checkBruteForceLock(identifier) {
    const key = String(identifier || '').toLowerCase();
    const rec = this.failedLogins.get(key);
    if (!rec) return { locked: false, retryAfterSec: 0 };
    if (rec.lockedUntil > Date.now()) {
      return { locked: true, retryAfterSec: Math.ceil((rec.lockedUntil - Date.now()) / 1000), attempts: rec.count };
    }
    return { locked: false, retryAfterSec: 0, attempts: rec.count };
  }

  recordLoginFailure(email, ip, reason = 'invalid_credentials') {
    const now = Date.now();
    for (const key of [`email:${String(email).toLowerCase()}`, `ip:${String(ip || '127.0.0.1')}`]) {
      const prev = this.failedLogins.get(key) || { count: 0, lockedUntil: 0, lastAt: 0 };
      const count = now - prev.lastAt > 15 * 60_000 ? 1 : prev.count + 1;
      // Exponential lock after 5 attempts: 30s, 60s, 120s, up to 30m
      const lockMs = count >= 5 ? Math.min(30 * 60_000, 30_000 * Math.pow(2, count - 5)) : 0;
      this.failedLogins.set(key, { count, lockedUntil: now + lockMs, lastAt: now });
    }
    const state = this._loadState();
    state.failedAttemptsRecent = [
      { id: crypto.randomUUID(), email: String(email || '').toLowerCase(), ip: String(ip || '127.0.0.1'), reason, timestamp: new Date().toISOString() },
      ...(state.failedAttemptsRecent || []).slice(0, 99),
    ];
    this._saveState(state);
    this._emit('auth_failed', { email, ip, reason });
  }

  clearLoginFailures(email, ip) {
    this.failedLogins.delete(`email:${String(email).toLowerCase()}`);
    this.failedLogins.delete(`ip:${String(ip || '127.0.0.1')}`);
  }

  // ── Local User Registration / Login (Zero Backdoors) ──────────────────────
  async registerLocalUser({ email, password, displayName, role = 'user' }, opts = {}) {
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      throw Object.assign(new Error('Valid email required'), { statusCode: 400 });
    }
    // Privileged account isolation: NEVER auto-assign admin based on email prefix!
    const assignedRole = opts.allowAdminBootstrap === true && role === 'admin' ? 'admin' : 'user';
    const pwCheck = await this.checkPasswordSafety(password, { checkHibpOnline: opts.checkHibpOnline });
    if (!pwCheck.safe) {
      throw Object.assign(new Error(pwCheck.reasons.join('; ')), { statusCode: 400 });
    }
    const state = this._loadState();
    if (state.users[cleanEmail]) {
      throw Object.assign(new Error('Account already exists'), { statusCode: 409 });
    }
    const userId = `usr_${crypto.randomUUID()}`;
    state.users[cleanEmail] = {
      id: userId,
      email: cleanEmail,
      display_name: String(displayName || cleanEmail.split('@')[0]),
      role: assignedRole,
      passwordHash: hashPasswordPbkdf2(password),
      totpEnabled: false,
      totpSecretEnc: null,
      privilegedIsolated: assignedRole === 'admin',
      createdAt: new Date().toISOString(),
    };
    this._saveState(state);
    this._emit('user_registered', { userId, email: cleanEmail, role: assignedRole });
    return { id: userId, email: cleanEmail, role: assignedRole, display_name: state.users[cleanEmail].display_name };
  }

  authenticateLocalUser({ email, password, totpCode, deviceId, deviceName, userAgent, ip = '127.0.0.1' }) {
    const cleanEmail = String(email || '').trim().toLowerCase();
    const lockEmail = this.checkBruteForceLock(`email:${cleanEmail}`);
    const lockIp = this.checkBruteForceLock(`ip:${ip}`);
    if (lockEmail.locked || lockIp.locked) {
      const waitSec = Math.max(lockEmail.retryAfterSec, lockIp.retryAfterSec);
      throw Object.assign(new Error(`Account temporarily locked due to failed attempts. Retry in ${waitSec}s`), { statusCode: 429 });
    }

    const state = this._loadState();
    const user = state.users[cleanEmail];
    if (!user || !verifyPasswordPbkdf2(String(password || ''), user.passwordHash)) {
      this.recordLoginFailure(cleanEmail, ip, 'bad_credentials');
      throw Object.assign(new Error('Invalid email or password'), { statusCode: 401 });
    }

    if (user.totpEnabled) {
      const secret = this._decryptTotpSecret(user);
      if (!totpCode || !this.verifyTotpCode(secret, String(totpCode))) {
        this.recordLoginFailure(cleanEmail, ip, 'invalid_mfa');
        throw Object.assign(new Error('Valid TOTP MFA verification code required'), { statusCode: 401 });
      }
    }

    this.clearLoginFailures(cleanEmail, ip);
    return this.issueSession({
      userId: user.id,
      email: user.email,
      role: user.role,
      mfaVerified: Boolean(user.totpEnabled),
      deviceId: deviceId || this.deriveDeviceId(userAgent, ip),
      deviceName: deviceName || 'Master Cloud Client',
      userAgent: userAgent || 'unknown',
      ip,
    });
  }

  deriveDeviceId(userAgent = '', ip = '') {
    return crypto.createHash('sha256').update(`${userAgent}|${ip}`).digest('hex').slice(0, 16);
  }

  // ── Short-Lived Signed Access Token + Rotating Refresh Token ───────────────
  _signTokenPayload(payloadObj) {
    const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'MC-AT' })).toString('base64url');
    const body = Buffer.from(JSON.stringify(payloadObj)).toString('base64url');
    const sig = crypto.createHmac('sha256', this.signingKey).update(`${header}.${body}`).digest('base64url');
    return `${header}.${body}.${sig}`;
  }

  verifyAccessToken(token) {
    try {
      const parts = String(token || '').split('.');
      if (parts.length !== 3) return { valid: false, reason: 'malformed_jwt' };
      const [h, b, s] = parts;
      const expected = crypto.createHmac('sha256', this.signingKey).update(`${h}.${b}`).digest('base64url');
      if (!timingSafeEqualString(s, expected)) return { valid: false, reason: 'bad_signature' };
      const claims = JSON.parse(Buffer.from(b, 'base64url').toString('utf8'));
      const nowSec = Math.floor(Date.now() / 1000);
      if (!claims.exp || claims.exp <= nowSec) return { valid: false, reason: 'expired' };

      const state = this._loadState();
      if (state.revokedJtis[claims.jti] || (claims.sid && !state.sessions[claims.sid]?.active)) {
        return { valid: false, reason: 'revoked' };
      }
      return { valid: true, ...claims };
    } catch {
      return { valid: false, reason: 'verification_error' };
    }
  }

  issueSession({ userId, email, role = 'user', mfaVerified = false, deviceId, deviceName, userAgent, ip = '127.0.0.1' }) {
    const state = this._loadState();
    const cleanEmail = String(email || '').toLowerCase();
    const sessionId = `sid_${crypto.randomUUID()}`;
    const familyId = `fam_${crypto.randomUUID()}`;
    const jti = `jti_${crypto.randomUUID()}`;
    const devId = deviceId || this.deriveDeviceId(userAgent, ip);
    const now = Date.now();
    const nowIso = new Date(now).toISOString();

    // Anomaly Detection: Check unknown device or unusual rapid change
    const knownDevices = Object.values(state.devices || {}).filter((d) => d.userId === userId);
    const existingDevice = state.devices[`${userId}:${devId}`];
    const isNewDevice = !existingDevice;
    const anomalyFlags = [];
    if (isNewDevice && knownDevices.length > 0) anomalyFlags.push('new_unverified_device');
    if (existingDevice && existingDevice.ip && existingDevice.ip !== ip) anomalyFlags.push('ip_address_changed');

    state.devices[`${userId}:${devId}`] = {
      id: devId,
      userId,
      deviceName: deviceName || 'Unknown Device',
      userAgent: String(userAgent || '').slice(0, 180),
      ip,
      trusted: existingDevice ? Boolean(existingDevice.trusted) : knownDevices.length === 0,
      firstSeenAt: existingDevice?.firstSeenAt || nowIso,
      lastActiveAt: nowIso,
    };

    const refreshToken = crypto.randomBytes(32).toString('base64url');
    const refreshHash = masterDataShield.sha256Hex(refreshToken);

    state.sessions[sessionId] = {
      sessionId,
      familyId,
      userId,
      email: cleanEmail,
      role,
      mfaVerified,
      deviceId: devId,
      ip,
      active: true,
      anomalyFlags,
      createdAt: nowIso,
      lastRotatedAt: nowIso,
      expiresAt: new Date(now + this.refreshTtlSec * 1000).toISOString(),
    };

    state.refreshFamilies[familyId] = {
      familyId,
      sessionId,
      userId,
      currentTokenHash: refreshHash,
      usedTokenHashes: [],
      revoked: false,
      expiresAt: now + this.refreshTtlSec * 1000,
    };

    this._saveState(state);

    const accessToken = this._signTokenPayload({
      sub: userId,
      userId,
      email: cleanEmail,
      role,
      sid: sessionId,
      jti,
      mfa: mfaVerified,
      dev: devId,
      iat: Math.floor(now / 1000),
      exp: Math.floor(now / 1000) + this.accessTtlSec,
    });

    if (anomalyFlags.length > 0) {
      this._emit('login_anomaly', { userId, email: cleanEmail, sessionId, anomalyFlags, ip });
    }
    this._emit('session_issued', { userId, email: cleanEmail, sessionId, role, deviceId: devId });

    return {
      sessionId,
      accessToken,
      refreshToken,
      expiresInSec: this.accessTtlSec,
      deviceTrusted: state.devices[`${userId}:${devId}`].trusted,
      anomalyFlags,
    };
  }

  rotateRefreshToken(refreshToken, ip = '127.0.0.1') {
    const tokenHash = masterDataShield.sha256Hex(String(refreshToken || ''));
    const state = this._loadState();

    for (const fam of Object.values(state.refreshFamilies)) {
      if (fam.usedTokenHashes.includes(tokenHash)) {
        // CRITICAL: Refresh token reuse detected -> revoke entire token family & session!
        fam.revoked = true;
        if (state.sessions[fam.sessionId]) {
          state.sessions[fam.sessionId].active = false;
          state.sessions[fam.sessionId].revokedReason = 'refresh_token_reuse_suspected_theft';
        }
        this._saveState(state);
        this._emit('refresh_reuse_detected', { userId: fam.userId, sessionId: fam.sessionId, ip });
        throw Object.assign(new Error('Refresh token reuse detected: session family revoked'), { statusCode: 401 });
      }

      if (timingSafeEqualString(fam.currentTokenHash, tokenHash)) {
        const sess = state.sessions[fam.sessionId];
        if (fam.revoked || fam.expiresAt <= Date.now() || !sess || !sess.active) {
          throw Object.assign(new Error('Refresh session revoked or expired'), { statusCode: 401 });
        }
        fam.usedTokenHashes.push(tokenHash);
        const nextRefresh = crypto.randomBytes(32).toString('base64url');
        fam.currentTokenHash = masterDataShield.sha256Hex(nextRefresh);
        const now = Date.now();
        sess.lastRotatedAt = new Date(now).toISOString();
        const jti = `jti_${crypto.randomUUID()}`;
        this._saveState(state);

        const accessToken = this._signTokenPayload({
          sub: sess.userId,
          userId: sess.userId,
          email: sess.email,
          role: sess.role,
          sid: sess.sessionId,
          jti,
          mfa: Boolean(sess.mfaVerified),
          dev: sess.deviceId,
          iat: Math.floor(now / 1000),
          exp: Math.floor(now / 1000) + this.accessTtlSec,
        });
        return { accessToken, refreshToken: nextRefresh, sessionId: sess.sessionId, expiresInSec: this.accessTtlSec };
      }
    }

    throw Object.assign(new Error('Invalid refresh token'), { statusCode: 401 });
  }

  revokeSession(sessionId, reason = 'manual_revocation') {
    const state = this._loadState();
    const sess = state.sessions[sessionId];
    if (!sess) return false;
    sess.active = false;
    sess.revokedReason = reason;
    sess.revokedAt = new Date().toISOString();
    if (sess.familyId && state.refreshFamilies[sess.familyId]) {
      state.refreshFamilies[sess.familyId].revoked = true;
    }
    this._saveState(state);
    this._emit('session_revoked', { sessionId, userId: sess.userId, reason });
    return true;
  }

  revokeAllSessionsForUser(userId, reason = 'security_containment') {
    const state = this._loadState();
    let count = 0;
    for (const sess of Object.values(state.sessions)) {
      if (sess.userId === userId && sess.active) {
        sess.active = false;
        sess.revokedReason = reason;
        sess.revokedAt = new Date().toISOString();
        if (sess.familyId && state.refreshFamilies[sess.familyId]) {
          state.refreshFamilies[sess.familyId].revoked = true;
        }
        count += 1;
      }
    }
    this._saveState(state);
    this._emit('user_sessions_revoked', { userId, count, reason });
    return count;
  }

  revokeAllActiveSessions(reason = 'emergency_lockdown') {
    const state = this._loadState();
    let count = 0;
    for (const sess of Object.values(state.sessions)) {
      if (sess.active) {
        sess.active = false;
        sess.revokedReason = reason;
        sess.revokedAt = new Date().toISOString();
        if (sess.familyId && state.refreshFamilies[sess.familyId]) {
          state.refreshFamilies[sess.familyId].revoked = true;
        }
        count += 1;
      }
    }
    this._saveState(state);
    this._emit('all_sessions_revoked', { count, reason });
    return count;
  }

  // ── RFC-6238 TOTP Multi-Factor Authentication ──────────────────────────────
  generateTotpSecret(bytes = 20) {
    return encodeBase32(crypto.randomBytes(bytes));
  }

  buildOtpAuthUri(email, secretBase32, issuer = 'MASTER CLOUD') {
    return `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(email)}?secret=${secretBase32}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
  }

  computeTotpAt(secretBase32, epochMs = Date.now(), periodSec = 30) {
    const key = decodeBase32(secretBase32);
    const counter = Math.floor(epochMs / 1000 / periodSec);
    const buf = Buffer.alloc(8);
    buf.writeBigUInt64BE(BigInt(counter));
    const hmac = crypto.createHmac('sha1', key).update(buf).digest();
    const offset = hmac[hmac.length - 1] & 0x0f;
    const binCode =
      ((hmac[offset] & 0x7f) << 24) |
      ((hmac[offset + 1] & 0xff) << 16) |
      ((hmac[offset + 2] & 0xff) << 8) |
      (hmac[offset + 3] & 0xff);
    return String(binCode % 1_000_000).padStart(6, '0');
  }

  verifyTotpCode(secretBase32, userCode, windowSteps = 1) {
    const clean = String(userCode || '').replace(/\s+/g, '');
    if (!/^\d{6}$/.test(clean)) return false;
    const now = Date.now();
    for (let step = -windowSteps; step <= windowSteps; step++) {
      const expected = this.computeTotpAt(secretBase32, now + step * 30_000);
      if (timingSafeEqualString(clean, expected)) return true;
    }
    return false;
  }

  enableTotpForUser(email, secretBase32, verificationCode) {
    if (!this.verifyTotpCode(secretBase32, verificationCode)) {
      throw Object.assign(new Error('Invalid TOTP verification code'), { statusCode: 400 });
    }
    const cleanEmail = String(email || '').trim().toLowerCase();
    const state = this._loadState();
    const encSecret = masterDataShield
      .encryptAes256Gcm(Buffer.from(secretBase32, 'utf8'), this.signingKey, `totp:${cleanEmail}`)
      .toString('base64');

    if (state.users[cleanEmail]) {
      state.users[cleanEmail].totpEnabled = true;
      state.users[cleanEmail].totpSecretEnc = encSecret;
    } else {
      state.users[cleanEmail] = {
        id: `usr_ext_${crypto.randomUUID()}`,
        email: cleanEmail,
        role: 'user',
        totpEnabled: true,
        totpSecretEnc: encSecret,
        createdAt: new Date().toISOString(),
      };
    }
    this._saveState(state);
    this._emit('mfa_enabled', { email: cleanEmail });
    return true;
  }

  _decryptTotpSecret(userRecord) {
    if (!userRecord?.totpSecretEnc) return '';
    const dec = masterDataShield.decryptAes256Gcm(
      Buffer.from(userRecord.totpSecretEnc, 'base64'),
      this.signingKey,
      `totp:${userRecord.email}`
    );
    return dec.toString('utf8');
  }

  // ── WebAuthn / Passkey Challenge Lifecycle ─────────────────────────────────
  createWebAuthnChallenge(userId, email, type = 'register') {
    const challenge = crypto.randomBytes(32).toString('base64url');
    const id = crypto.randomUUID();
    this.pendingChallenges.set(id, {
      id,
      userId,
      email,
      type,
      challenge,
      expiresAt: Date.now() + 5 * 60_000,
    });
    return { challengeId: id, challenge, expiresInSec: 300 };
  }

  registerPasskeyCredential({ challengeId, credentialId, publicKeySpkiBase64, deviceName }) {
    const pending = this.pendingChallenges.get(challengeId);
    if (!pending || pending.expiresAt < Date.now() || pending.type !== 'register') {
      throw Object.assign(new Error('Expired or invalid WebAuthn registration challenge'), { statusCode: 400 });
    }
    this.pendingChallenges.delete(challengeId);
    const state = this._loadState();
    state.passkeys[credentialId] = {
      credentialId,
      userId: pending.userId,
      email: pending.email,
      publicKeySpkiBase64: publicKeySpkiBase64 || null,
      deviceName: deviceName || 'Hardware/Platform Passkey',
      signCount: 0,
      createdAt: new Date().toISOString(),
    };
    this._saveState(state);
    this._emit('passkey_registered', { userId: pending.userId, credentialId });
    return state.passkeys[credentialId];
  }

  verifyPasskeyAssertion({ challengeId, credentialId, signatureBase64, clientDataJsonBase64 }) {
    const pending = this.pendingChallenges.get(challengeId);
    if (!pending || pending.expiresAt < Date.now() || pending.type !== 'login') {
      throw Object.assign(new Error('Expired or invalid WebAuthn login challenge'), { statusCode: 400 });
    }
    this.pendingChallenges.delete(challengeId);
    const state = this._loadState();
    const cred = state.passkeys[credentialId];
    if (!cred) {
      throw Object.assign(new Error('Unknown Passkey credential'), { statusCode: 401 });
    }
    if (!cred.publicKeySpkiBase64 || !signatureBase64 || !clientDataJsonBase64) {
      throw Object.assign(new Error('Cryptographic Passkey signature & public key required'), { statusCode: 400 });
    }
    const clientDataBuf = Buffer.from(clientDataJsonBase64, 'base64url');
    const clientData = JSON.parse(clientDataBuf.toString('utf8'));
    if (clientData.challenge !== pending.challenge) {
      throw Object.assign(new Error('Passkey challenge mismatch'), { statusCode: 401 });
    }
    const pubKey = crypto.createPublicKey({
      key: Buffer.from(cred.publicKeySpkiBase64, 'base64'),
      format: 'der',
      type: 'spki',
    });
    const ok = crypto.verify(null, clientDataBuf, pubKey, Buffer.from(signatureBase64, 'base64url'));
    if (!ok) {
      throw Object.assign(new Error('Invalid Passkey cryptographic signature'), { statusCode: 401 });
    }
    cred.signCount += 1;
    cred.lastUsedAt = new Date().toISOString();
    this._saveState(state);
    this._emit('passkey_verified', { userId: cred.userId, credentialId });
    return cred;
  }

  // ── Account Recovery Protection ────────────────────────────────────────────
  issueRecoveryToken(email) {
    const cleanEmail = String(email || '').trim().toLowerCase();
    const state = this._loadState();
    const rawToken = crypto.randomBytes(24).toString('base64url');
    const tokenHash = masterDataShield.sha256Hex(rawToken);
    state.recoveryTokens[tokenHash] = {
      email: cleanEmail,
      expiresAt: Date.now() + 15 * 60_000,
      used: false,
      createdAt: new Date().toISOString(),
    };
    this._saveState(state);
    this._emit('recovery_token_issued', { email: cleanEmail });
    return { token: rawToken, expiresInSec: 900 };
  }

  async consumeRecoveryToken(rawToken, newPassword) {
    const tokenHash = masterDataShield.sha256Hex(String(rawToken || ''));
    const state = this._loadState();
    const rec = state.recoveryTokens[tokenHash];
    if (!rec || rec.used || rec.expiresAt <= Date.now()) {
      throw Object.assign(new Error('Invalid or expired account recovery token'), { statusCode: 400 });
    }
    const pwCheck = await this.checkPasswordSafety(newPassword);
    if (!pwCheck.safe) {
      throw Object.assign(new Error(pwCheck.reasons.join('; ')), { statusCode: 400 });
    }
    const user = state.users[rec.email];
    if (!user) {
      throw Object.assign(new Error('Account not found'), { statusCode: 404 });
    }
    rec.used = true;
    user.passwordHash = hashPasswordPbkdf2(newPassword);
    this._saveState(state);
    this.revokeAllSessionsForUser(user.id, 'password_recovery_reset');
    return true;
  }

  // ── Multi-Person Approval for Critical Admin Operations ────────────────────
  requestCriticalApproval({ action, target, requestedBy, reason, requiredApprovals = 2 }) {
    const state = this._loadState();
    const id = `apr_${crypto.randomUUID()}`;
    const approval = {
      id,
      action: String(action),
      target: String(target || ''),
      requestedBy: String(requestedBy),
      reason: String(reason || ''),
      requiredApprovals: Math.max(2, Number(requiredApprovals) || 2),
      approvers: [{ actor: String(requestedBy), approvedAt: new Date().toISOString() }],
      status: 'pending',
      consumed: false,
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 60 * 60_000).toISOString(),
    };
    state.approvals[id] = approval;
    this._saveState(state);
    this._emit('approval_requested', { id, action, requestedBy });
    return approval;
  }

  approveCriticalOperation(approvalId, approverActor) {
    const actor = String(approverActor || '').trim();
    if (!actor) throw Object.assign(new Error('Approver identity required'), { statusCode: 400 });
    const state = this._loadState();
    const rec = state.approvals[approvalId];
    if (!rec || rec.consumed) {
      throw Object.assign(new Error('Approval request not found or already consumed'), { statusCode: 404 });
    }
    if (new Date(rec.expiresAt).getTime() <= Date.now()) {
      rec.status = 'expired';
      this._saveState(state);
      throw Object.assign(new Error('Approval request expired'), { statusCode: 410 });
    }
    if (rec.approvers.some((a) => a.actor.toLowerCase() === actor.toLowerCase())) {
      throw Object.assign(new Error('Dual-control violation: same administrator cannot approve twice'), { statusCode: 403 });
    }
    rec.approvers.push({ actor, approvedAt: new Date().toISOString() });
    if (rec.approvers.length >= rec.requiredApprovals) {
      rec.status = 'approved';
    }
    this._saveState(state);
    this._emit('approval_signed', { id: approvalId, approver: actor, status: rec.status });
    return rec;
  }

  consumeApprovedOperation(approvalId, expectedAction) {
    const state = this._loadState();
    const rec = state.approvals[approvalId];
    if (!rec || rec.action !== expectedAction || rec.status !== 'approved' || rec.consumed) {
      throw Object.assign(new Error('Multi-person approval required before executing critical operation'), { statusCode: 403 });
    }
    rec.consumed = true;
    rec.consumedAt = new Date().toISOString();
    this._saveState(state);
    return rec;
  }

  getSecuritySummary() {
    const state = this._loadState();
    const sessions = Object.values(state.sessions || {});
    const activeSessions = sessions.filter((s) => s.active);
    const devices = Object.values(state.devices || {});
    const passkeys = Object.values(state.passkeys || {});
    const approvals = Object.values(state.approvals || {});
    return {
      registeredUsers: Object.keys(state.users || {}).length,
      activeSessions,
      totalSessions: sessions.length,
      devices,
      passkeyCount: passkeys.length,
      failedAttemptsRecent: state.failedAttemptsRecent || [],
      approvals,
    };
  }
}

export const masterIdentityShield = new MasterIdentityShield();
export default masterIdentityShield;
