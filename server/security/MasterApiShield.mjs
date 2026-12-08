/**
 * server/security/MasterApiShield.mjs
 * -----------------------------------------------------------------------------
 * Component 3: MASTER API SHIELD
 * Responsibilities:
 *  - Zero Trust per-request authentication (daemon capability token or verified JWT)
 *  - Constant-time secret comparisons & per-host/per-user CSPRNG capability file (0o600)
 *  - Bounded body reading (destroys request stream on overflow to prevent OOM DoS)
 *  - Strict canonical path & symlink containment (eliminates drive-root '/' wipe bugs)
 *  - Sanitized error responses & strict input/upload metadata validation
 * Permissions: Auth & validation barrier; no direct cryptographic key export.
 * -----------------------------------------------------------------------------
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { masterNetworkShield } from './MasterNetworkShield.mjs';

const DEFAULT_TOKEN_PATH = path.join(os.homedir(), '.mastercloud', 'daemon-capability-token');

export function timingSafeEqualString(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length === 0 || bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export class MasterApiShield {
  constructor(options = {}) {
    this.tokenFile = options.tokenFile || DEFAULT_TOKEN_PATH;
    this.jwtCache = new Map();
    this.maxCacheEntries = 500;
    this.capabilityToken = this.loadOrCreateCapabilityToken();
  }

  loadOrCreateCapabilityToken() {
    const envTok = (process.env.MC_DAEMON_TOKEN || process.env.MC_CAPABILITY_TOKEN || '').trim();
    if (envTok.length >= 24) return envTok;

    try {
      const dir = path.dirname(this.tokenFile);
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
      if (fs.existsSync(this.tokenFile)) {
        const existing = fs.readFileSync(this.tokenFile, 'utf8').trim();
        if (existing.length >= 24) return existing;
      }
      const generated = crypto.randomBytes(32).toString('base64url');
      fs.writeFileSync(this.tokenFile, generated, { encoding: 'utf8', mode: 0o600 });
      return generated;
    } catch {
      return crypto.randomBytes(32).toString('base64url');
    }
  }

  getCapabilityToken() {
    return this.capabilityToken;
  }

  extractTokenFromRequest(req) {
    const auth = String(req?.headers?.authorization || '');
    if (auth.startsWith('Bearer ')) {
      return auth.slice(7).trim();
    }
    const cap = req?.headers?.['x-mc-capability'] || req?.headers?.['x-master-token'];
    if (cap) return String(cap).trim();
    return '';
  }

  async verifyRequestAuth(req, opts = {}) {
    const token = this.extractTokenFromRequest(req);
    if (token && timingSafeEqualString(token, this.capabilityToken)) {
      return { authenticated: true, principalType: 'daemon_capability', userId: opts.fallbackUserId || 'local-host', role: 'admin' };
    }

    // Check internal signed session verifier if provided
    if (typeof opts.verifySessionToken === 'function' && token) {
      const session = opts.verifySessionToken(token);
      if (session?.valid) {
        return {
          authenticated: true,
          principalType: 'session_jwt',
          userId: session.userId,
          email: session.email,
          role: session.role || 'user',
          sessionId: session.sessionId,
        };
      }
    }

    // Optional Supabase user verification
    if (token && opts.supabaseUrl && opts.supabaseAnonKey) {
      const cached = this.jwtCache.get(token);
      if (cached && cached.exp > Date.now()) {
        return { authenticated: true, principalType: 'supabase_jwt', userId: cached.userId, email: cached.email, role: cached.role };
      }
      try {
        const resp = await fetch(`${opts.supabaseUrl.replace(/\/+$/, '')}/auth/v1/user`, {
          headers: { apikey: opts.supabaseAnonKey, Authorization: `Bearer ${token}` },
          signal: AbortSignal.timeout(4000),
        });
        if (resp.ok) {
          const userData = await resp.json();
          if (userData?.id) {
            if (this.jwtCache.size >= this.maxCacheEntries) {
              const oldest = this.jwtCache.keys().next().value;
              if (oldest) this.jwtCache.delete(oldest);
            }
            const role = userData?.app_metadata?.role === 'admin' ? 'admin' : 'user';
            this.jwtCache.set(token, {
              exp: Date.now() + 60_000,
              userId: userData.id,
              email: userData.email || '',
              role,
            });
            return { authenticated: true, principalType: 'supabase_jwt', userId: userData.id, email: userData.email || '', role };
          }
        }
      } catch {
        // Fall through to unauthenticated
      }
    }

    return { authenticated: false, principalType: 'anonymous', userId: null, role: 'anonymous' };
  }

  isLocalTrustedLoopbackOrigin(req) {
    const ip = masterNetworkShield.getClientIp(req);
    const isLoopback = ip === '127.0.0.1' || ip === '::1';
    if (!isLoopback) return false;
    const origin = String(req?.headers?.origin || '');
    const referer = String(req?.headers?.referer || '');
    const secFetchSite = String(req?.headers?.['sec-fetch-site'] || '');
    // Reject cross-site requests from external origins
    if (secFetchSite === 'cross-site') return false;
    if (origin && !masterNetworkShield.isOriginAllowed(origin)) return false;
    if (referer) {
      try {
        const refOrigin = new URL(referer).origin;
        if (!masterNetworkShield.isOriginAllowed(refOrigin)) return false;
      } catch {
        return false;
      }
    }
    return true;
  }

  readBoundedBuffer(req, maxBytes = 2 * 1024 * 1024) {
    return new Promise((resolve, reject) => {
      const chunks = [];
      let total = 0;
      let done = false;

      req.on('data', (chunk) => {
        if (done) return;
        total += chunk.length;
        if (total > maxBytes) {
          done = true;
          req.destroy();
          reject(Object.assign(new Error(`Payload exceeds ${maxBytes} bytes limit`), { statusCode: 413 }));
          return;
        }
        chunks.push(chunk);
      });

      req.on('end', () => {
        if (done) return;
        done = true;
        resolve(Buffer.concat(chunks));
      });

      req.on('error', (err) => {
        if (done) return;
        done = true;
        reject(err);
      });
    });
  }

  async readJsonBody(req, maxBytes = 1 * 1024 * 1024, opts = {}) {
    if (opts.requireJsonContentType !== false) {
      const ct = String(req?.headers?.['content-type'] || '').toLowerCase();
      if (ct && !ct.includes('application/json') && !ct.includes('application/csp-report')) {
        throw Object.assign(new Error('Unsupported Content-Type: JSON required'), { statusCode: 415 });
      }
    }
    const buf = await this.readBoundedBuffer(req, maxBytes);
    const raw = buf.toString('utf8').trim();
    if (!raw) return {};
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw Object.assign(new Error('Invalid JSON payload'), { statusCode: 400 });
    }
    if (parsed && typeof parsed === 'object' && ('__proto__' in parsed || 'constructor' in parsed)) {
      if (Object.prototype.hasOwnProperty.call(parsed, '__proto__')) {
        throw Object.assign(new Error('Disallowed __proto__ key in JSON payload'), { statusCode: 400 });
      }
    }
    return parsed;
  }

  /**
   * Canonical path resolution with strict containment & root-wipe prevention.
   */
  resolveContainedPath(baseDir, rawRelPath, opts = {}) {
    const resolvedBase = fs.existsSync(baseDir) ? fs.realpathSync(baseDir) : path.resolve(baseDir);
    const allowRoot = opts.allowRoot === true;

    const raw = String(rawRelPath ?? '');
    if (raw.includes('\0') || /%00/i.test(raw)) {
      throw Object.assign(new Error('Null byte rejected in path'), { statusCode: 400 });
    }

    let decoded = raw;
    try {
      decoded = decodeURIComponent(raw);
    } catch {
      throw Object.assign(new Error('Malformed URI encoding in path'), { statusCode: 400 });
    }

    // Normalize slashes and strip leading slashes BEFORE segment checks
    const stripped = decoded.replace(/\\/g, '/').replace(/^\/+/, '');
    if (!stripped) {
      if (!allowRoot) {
        throw Object.assign(new Error('Relative subpath cannot be empty or root "/"'), { statusCode: 400 });
      }
      return { fullPath: resolvedBase, cleanRel: '' };
    }

    // Reject Windows drive letters, UNC paths, or any dot-dot segment
    if (/^[a-zA-Z]:/.test(stripped)) {
      throw Object.assign(new Error('Drive-letter path rejected'), { statusCode: 400 });
    }
    const segments = stripped.split('/').filter((s) => s.length > 0);
    if (segments.length === 0) {
      if (!allowRoot) throw Object.assign(new Error('Empty relative path rejected'), { statusCode: 400 });
      return { fullPath: resolvedBase, cleanRel: '' };
    }
    for (const seg of segments) {
      if (seg === '.' || seg === '..' || seg.includes('..') || /[<>:"|?*\x00-\x1f]/.test(seg)) {
        throw Object.assign(new Error('Path traversal or invalid filename character rejected'), { statusCode: 400 });
      }
    }

    const candidate = path.resolve(resolvedBase, ...segments);
    const relCheck = path.relative(resolvedBase, candidate);
    if (relCheck.startsWith('..') || path.isAbsolute(relCheck)) {
      throw Object.assign(new Error('Path escaped base directory boundary'), { statusCode: 403 });
    }

    // Resolve symlinks on nearest existing ancestor to block symlink escapes
    let ancestor = candidate;
    while (!fs.existsSync(ancestor) && ancestor !== resolvedBase) {
      const parent = path.dirname(ancestor);
      if (parent === ancestor) break;
      ancestor = parent;
    }
    if (fs.existsSync(ancestor)) {
      const realAncestor = fs.realpathSync(ancestor);
      const ancestorRel = path.relative(resolvedBase, realAncestor);
      if (ancestorRel.startsWith('..') || path.isAbsolute(ancestorRel)) {
        throw Object.assign(new Error('Symlink escape detected outside base directory'), { statusCode: 403 });
      }
    }

    return { fullPath: candidate, cleanRel: segments.join('/') };
  }

  validateFiniteCoords(lat, lng) {
    const nLat = Number(lat);
    const nLng = Number(lng);
    if (!Number.isFinite(nLat) || !Number.isFinite(nLng) || nLat < -90 || nLat > 90 || nLng < -180 || nLng > 180) {
      throw Object.assign(new Error('Invalid geographic coordinates'), { statusCode: 400 });
    }
    return { lat: nLat, lng: nLng };
  }

  parseBoundedInt(val, defaultVal, minVal, maxVal) {
    if (val === undefined || val === null || val === '') return defaultVal;
    const parsed = Number.parseInt(String(val), 10);
    if (!Number.isFinite(parsed)) return defaultVal;
    return Math.min(maxVal, Math.max(minVal, parsed));
  }

  sendJson(res, statusCode, payload) {
    res.statusCode = statusCode;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(payload));
  }

  sendSecureError(res, err, fallbackCode = 500, contextTag = 'API') {
    const code = Number.isInteger(err?.statusCode) && err.statusCode >= 400 && err.statusCode < 600
      ? err.statusCode
      : fallbackCode;
    const safeMsg = code < 500 && err?.message
      ? String(err.message).replace(/[A-Za-z]:\\[^\s"']+/g, '[path]')
      : 'Internal security-hardened operation failure';
    if (code >= 500) {
      console.error(`[${contextTag}]`, err?.message || err);
    }
    this.sendJson(res, code, { ok: false, error: safeMsg });
  }
}

export const masterApiShield = new MasterApiShield();
export default masterApiShield;
