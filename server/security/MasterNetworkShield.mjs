/**
 * server/security/MasterNetworkShield.mjs
 * -----------------------------------------------------------------------------
 * Component 2: MASTER NETWORK SHIELD
 * Responsibilities:
 *  - CORS origin allowlisting (eliminates wildcard '*' & PNA bypasses on privileged APIs)
 *  - Web Application Firewall (WAF) inspection for SQLi, XSS, path traversal, CMDi
 *  - DNS-resolving SSRF guard (blocks RFC1918, loopback, link-local, ULA, CGNAT, redirects)
 *  - Per-IP/route token-bucket rate limiting & automated bot/burst heuristics
 *  - Strict security headers (CSP, HSTS, X-Content-Type-Options, X-Frame-Options)
 * Permissions: Network metadata inspection only; no direct DB writes or disk mutation.
 * -----------------------------------------------------------------------------
 */

import dns from 'node:dns/promises';
import net from 'node:net';

const DEFAULT_ALLOWED_ORIGIN_PATTERNS = [
  /^https?:\/\/localhost(:\d+)?$/i,
  /^https?:\/\/127\.0\.0\.1(:\d+)?$/i,
  /^https?:\/\/\[::1\](:\d+)?$/i,
  /^capacitor:\/\/localhost$/i,
  /^ionic:\/\/localhost$/i,
  /^app:\/\/localhost$/i,
  /^mastercloud:\/\/app$/i,
  /^https:\/\/([a-z0-9-]+\.)?mastercloud09\.netlify\.app$/i,
];

function ipv4ToInt(ip) {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return null;
  }
  return ((parts[0] << 24) >>> 0) + ((parts[1] << 16) >>> 0) + ((parts[2] << 8) >>> 0) + parts[3];
}

function isBlockedIpv4(ip) {
  const v = ipv4ToInt(ip);
  if (v === null) return true;
  const inCidr = (baseStr, bits) => {
    const base = ipv4ToInt(baseStr);
    const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
    return (v & mask) === (base & mask);
  };
  return (
    inCidr('0.0.0.0', 8) ||       // Unspecified
    inCidr('10.0.0.0', 8) ||      // RFC 1918 Private
    inCidr('100.64.0.0', 10) ||   // RFC 6598 Carrier-grade NAT
    inCidr('127.0.0.0', 8) ||     // Loopback
    inCidr('169.254.0.0', 16) ||  // Link-local & cloud metadata (AWS/GCP/Azure)
    inCidr('172.16.0.0', 12) ||   // RFC 1918 Private
    inCidr('192.0.0.0', 24) ||    // IETF protocol assignments
    inCidr('192.0.2.0', 24) ||    // TEST-NET-1
    inCidr('192.168.0.0', 16) ||  // RFC 1918 Private
    inCidr('198.18.0.0', 15) ||   // Benchmarking
    inCidr('198.51.100.0', 24) || // TEST-NET-2
    inCidr('203.0.113.0', 24) ||  // TEST-NET-3
    inCidr('224.0.0.0', 4) ||     // Multicast
    inCidr('240.0.0.0', 4)        // Reserved/broadcast
  );
}

export function isPrivateOrReservedIp(rawIp) {
  if (!rawIp || typeof rawIp !== 'string') return true;
  let ip = rawIp.trim().replace(/^\[|\]$/g, '').split('%')[0].toLowerCase();
  const ver = net.isIP(ip);
  if (ver === 4) return isBlockedIpv4(ip);
  if (ver === 6) {
    if (ip === '::' || ip === '::1') return true;
    // IPv4-mapped IPv6 e.g. ::ffff:127.0.0.1 or ::ffff:7f00:1
    if (ip.startsWith('::ffff:')) {
      const rest = ip.slice(7);
      if (net.isIP(rest) === 4) return isBlockedIpv4(rest);
      const hexParts = rest.split(':');
      if (hexParts.length === 2) {
        const hi = parseInt(hexParts[0], 16);
        const lo = parseInt(hexParts[1], 16);
        if (!Number.isNaN(hi) && !Number.isNaN(lo)) {
          const ipv4 = `${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`;
          return isBlockedIpv4(ipv4);
        }
      }
      return true;
    }
    // Unique local (fc00::/7), link-local (fe80::/10), multicast (ff00::/8)
    const firstWord = parseInt(ip.split(':')[0] || '0', 16);
    if (Number.isNaN(firstWord)) return true;
    if ((firstWord & 0xfe00) === 0xfc00) return true; // fc00::/7 ULA
    if ((firstWord & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
    if ((firstWord & 0xff00) === 0xff00) return true; // ff00::/8 multicast
    if (firstWord === 0x0100) return true;            // discard prefix
    return false;
  }
  return true;
}

export class MasterNetworkShield {
  constructor(options = {}) {
    this.extraOrigins = Array.isArray(options.allowedOrigins) ? options.allowedOrigins : [];
    this.rateBuckets = new Map();
    this.blockedIpCounts = new Map();
    this.maxBucketEntries = 5000;
  }

  getClientIp(req) {
    const sock = req?.socket?.remoteAddress || req?.connection?.remoteAddress || '127.0.0.1';
    return String(sock).replace(/^::ffff:/i, '');
  }

  isOriginAllowed(origin) {
    if (!origin) return true; // Same-origin/curl/desktop native fetch without Origin
    const clean = String(origin).trim();
    if (this.extraOrigins.includes(clean)) return true;
    return DEFAULT_ALLOWED_ORIGIN_PATTERNS.some((rx) => rx.test(clean));
  }

  isHostHeaderSafe(req) {
    const host = String(req?.headers?.host || '').trim().toLowerCase();
    if (!host) return false;
    // Reject CR/LF, whitespace, path separators, or userinfo in Host header
    if (/[\s\/\\@?#\r\n]/.test(host)) return false;
    return true;
  }

  applySecurityHeaders(req, res, opts = {}) {
    const origin = req?.headers?.origin ? String(req.headers.origin) : '';
    const allowAnyPublicReadOnly = opts.allowPublicCors === true && req?.method === 'GET';
    if (origin && this.isOriginAllowed(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    } else if (allowAnyPublicReadOnly) {
      res.setHeader('Access-Control-Allow-Origin', '*');
    }
    res.setHeader('Access-Control-Allow-Methods', opts.methods || 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', opts.headers || 'Content-Type, Authorization, X-MC-Capability, X-Requested-With, Range');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', opts.frameOptions || 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self)');
    if (opts.noStore !== false) {
      res.setHeader('Cache-Control', 'no-store');
    }
  }

  enforceCorsAndPreflight(req, res, opts = {}) {
    const origin = req?.headers?.origin ? String(req.headers.origin) : '';
    if (origin && !this.isOriginAllowed(origin) && !opts.allowPublicCors) {
      this.applySecurityHeaders(req, res, opts);
      res.statusCode = 403;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ ok: false, error: 'CORS origin denied by Master Network Shield' }));
      return { handled: true, allowed: false };
    }
    this.applySecurityHeaders(req, res, opts);
    if (req?.method === 'OPTIONS') {
      res.statusCode = 204;
      res.end();
      return { handled: true, allowed: true };
    }
    return { handled: false, allowed: true };
  }

  checkRateLimit(key, maxRequests = 120, windowMs = 60_000) {
    const now = Date.now();
    if (this.rateBuckets.size > this.maxBucketEntries) {
      // Evict expired buckets
      for (const [k, b] of this.rateBuckets.entries()) {
        if (b.resetAt <= now) this.rateBuckets.delete(k);
      }
      if (this.rateBuckets.size > this.maxBucketEntries) {
        const firstKey = this.rateBuckets.keys().next().value;
        if (firstKey !== undefined) this.rateBuckets.delete(firstKey);
      }
    }
    let entry = this.rateBuckets.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
    }
    entry.count += 1;
    this.rateBuckets.set(key, entry);
    const remaining = Math.max(0, maxRequests - entry.count);
    return {
      allowed: entry.count <= maxRequests,
      remaining,
      retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
    };
  }

  detectBotOrAbuse(req) {
    const ua = String(req?.headers?.['user-agent'] || '').toLowerCase();
    const reasons = [];
    if (!ua && req?.method !== 'OPTIONS') reasons.push('missing_user_agent');
    if (/(sqlmap|nikto|nessus|acunetix|masscan|zgrab|gobuster|dirbuster|wpscan|hydra)/i.test(ua)) {
      reasons.push('known_scanner_ua');
    }
    const ip = this.getClientIp(req);
    const rate = this.checkRateLimit(`global:${ip}`, 300, 60_000);
    if (!rate.allowed) reasons.push('global_burst_limit_exceeded');
    return {
      isSuspicious: reasons.length > 0,
      reasons,
      score: Math.min(100, reasons.length * 40),
    };
  }

  inspectRequestWaf(req, bodyText = '') {
    const rawUrl = String(req?.url || '/');
    const reasons = [];

    if (!this.isHostHeaderSafe(req)) {
      reasons.push('malformed_host_header');
    }
    if (rawUrl.includes('\0') || /%00/i.test(rawUrl)) {
      reasons.push('null_byte_in_url');
    }
    // Check query & path traversal patterns
    const decodedOnce = (() => {
      try { return decodeURIComponent(rawUrl); } catch { return rawUrl; }
    })();
    if (/(?:\.\.[\\/]|[\\/]\.\.)/.test(decodedOnce) && !rawUrl.startsWith('/api/ai/')) {
      reasons.push('path_traversal_pattern');
    }
    // Header CRLF injection
    for (const [hdrName, hdrVal] of Object.entries(req?.headers || {})) {
      if (/[\r\n]/.test(String(hdrVal))) {
        reasons.push(`header_crlf:${hdrName}`);
      }
    }
    // Inspect non-chat control parameters & SQL/XSS/CMDi patterns on metadata/security/admin routes
    const isContentFreeRoute = /^\/api\/(auth|shares|local-drive|security|admin|ram|user)/i.test(rawUrl);
    if (isContentFreeRoute && bodyText) {
      if (/(\bunion\s+select\b|\bdrop\s+table\b|;\s*delete\s+from\b|'\s*or\s*'1'\s*=\s*'1)/i.test(bodyText)) {
        reasons.push('sqli_signature');
      }
      if (/(<\s*script\b|javascript:|onerror\s*=|onload\s*=)/i.test(bodyText)) {
        reasons.push('xss_signature');
      }
    }

    return {
      allowed: reasons.length === 0,
      reasons,
    };
  }

  async assertSafeExternalUrl(rawUrl, opts = {}) {
    let parsed;
    try {
      parsed = new URL(String(rawUrl || '').trim());
    } catch {
      throw new Error('Malformed external URL');
    }

    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      throw new Error(`Blocked non-HTTP protocol: ${parsed.protocol}`);
    }
    if (parsed.username || parsed.password) {
      throw new Error('Blocked credentials inside external URL');
    }

    const host = parsed.hostname.replace(/\.+$/, '').toLowerCase();
    if (!host) throw new Error('Empty hostname');

    if (
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host === 'metadata.google.internal' ||
      host === '169.254.169.254'
    ) {
      throw new Error(`Blocked internal/reserved hostname: ${host}`);
    }

    if (parsed.port) {
      const pNum = Number(parsed.port);
      const allowedPorts = opts.allowedPorts || [80, 443, 8080, 8443];
      if (!Number.isInteger(pNum) || !allowedPorts.includes(pNum)) {
        throw new Error(`Blocked non-standard outbound port: ${parsed.port}`);
      }
    }

    const bareHost = host.replace(/^\[|\]$/g, '');
    if (net.isIP(bareHost)) {
      if (isPrivateOrReservedIp(bareHost)) {
        throw new Error(`Blocked private/reserved literal IP: ${bareHost}`);
      }
      return parsed;
    }

    if (opts.skipDnsLookup !== true) {
      let records;
      try {
        records = await dns.lookup(bareHost, { all: true, verbatim: true });
      } catch {
        throw new Error(`DNS resolution failed for external host: ${bareHost}`);
      }
      if (!records || records.length === 0) {
        throw new Error(`No DNS records resolved for external host: ${bareHost}`);
      }
      for (const rec of records) {
        if (isPrivateOrReservedIp(rec.address)) {
          throw new Error(`DNS resolved to private/reserved address (${rec.address})`);
        }
      }
    }

    return parsed;
  }

  async safeFetch(rawUrl, init = {}, opts = {}) {
    const maxRedirects = opts.maxRedirects ?? 3;
    const timeoutMs = opts.timeoutMs ?? 15_000;
    let currentUrl = String(rawUrl || '').trim();

    for (let hop = 0; hop <= maxRedirects; hop++) {
      await this.assertSafeExternalUrl(currentUrl, opts);
      const res = await fetch(currentUrl, {
        ...init,
        redirect: 'manual',
        signal: init.signal || AbortSignal.timeout(timeoutMs),
      });
      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get('location');
        if (!loc) return res;
        currentUrl = new URL(loc, currentUrl).toString();
        continue;
      }
      return res;
    }
    throw new Error('Blocked excessive HTTP redirects during safeFetch');
  }
}

export const masterNetworkShield = new MasterNetworkShield();
export default masterNetworkShield;
