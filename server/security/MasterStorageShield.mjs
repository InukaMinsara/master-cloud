/**
 * server/security/MasterStorageShield.mjs
 * -----------------------------------------------------------------------------
 * Component 5: MASTER STORAGE SHIELD
 * Responsibilities:
 *  - Per-user & per-module storage compartment isolation
 *  - Upload validation (size, extension allow/block lists, magic-byte inspection)
 *  - Malware / script-shell / EICAR signature scanning
 *  - Safe download response headers (attachment + nosniff + sandbox CSP on active docs)
 *  - Server-side salted PBKDF2-SHA-256 Share Link store (never exposes password hashes)
 *  - Retention & secure file cleanup policies
 * Permissions: File scanning & compartment storage only; uses MasterDataShield for crypto.
 * -----------------------------------------------------------------------------
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { masterApiShield, timingSafeEqualString } from './MasterApiShield.mjs';
import { masterDataShield } from './MasterDataShield.mjs';

const BLOCKED_EXECUTABLE_EXTS = new Set([
  'exe', 'dll', 'bat', 'cmd', 'ps1', 'vbs', 'vbe', 'js', 'jse', 'wsf', 'wsh',
  'scr', 'pif', 'com', 'cpl', 'msi', 'msp', 'hta', 'jar', 'php', 'phtml', 'jsp', 'aspx', 'sh',
]);

// Standard harmless AV test signature (EICAR) split to avoid static false positives on source
const EICAR_PART_A = 'X5O!P%@AP[4\\PZX54(P^)7CC)7}';
const EICAR_PART_B = '$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*';
const EICAR_SIGNATURE = EICAR_PART_A + EICAR_PART_B;

const SHARES_FILE = path.join(os.homedir(), '.mastercloud', 'secure-shares.json');

export function hashPasswordPbkdf2(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.pbkdf2Sync(String(password), salt, 120_000, 32, 'sha256').toString('hex');
  return `pbkdf2_sha256$120000$${salt}$${hash}`;
}

export function verifyPasswordPbkdf2(password, storedHash) {
  if (!storedHash || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2_sha256') return false;
  const iters = Number.parseInt(parts[1], 10);
  if (!Number.isFinite(iters) || iters < 10_000) return false;
  const salt = parts[2];
  const expected = parts[3];
  const computed = crypto.pbkdf2Sync(String(password), salt, iters, 32, 'sha256').toString('hex');
  return timingSafeEqualString(computed, expected);
}

export class MasterStorageShield {
  constructor(options = {}) {
    this.sharesFile = options.sharesFile || SHARES_FILE;
    this.compartmentRoot = options.compartmentRoot || path.join(os.homedir(), '.mastercloud', 'compartments');
    this.shareUnlockFailures = new Map();
  }

  getCompartmentDir(userId, moduleName) {
    const cleanUser = crypto.createHash('sha256').update(String(userId || 'anonymous').toLowerCase()).digest('hex').slice(0, 24);
    const cleanMod = String(moduleName || 'drive').toLowerCase().replace(/[^a-z0-9_-]/g, '_');
    const dir = path.join(this.compartmentRoot, cleanUser, cleanMod);
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    return dir;
  }

  scanBufferForThreats(buffer, filename = '', declaredMime = '', opts = {}) {
    const buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer || '');
    const cleanName = path.basename(String(filename || 'unnamed.bin'));
    const ext = (cleanName.includes('.') ? cleanName.split('.').pop() : '').toLowerCase();
    const findings = [];

    // 1. Filename double-extension / null-byte check
    if (/\0/.test(cleanName)) findings.push('null_byte_filename');
    if (BLOCKED_EXECUTABLE_EXTS.has(ext) && opts.allowExecutables !== true) {
      findings.push(`blocked_executable_extension:.${ext}`);
    }

    // 2. EICAR standard malware signature check
    const headText = buf.subarray(0, Math.min(buf.length, 64 * 1024)).toString('utf8');
    if (headText.includes(EICAR_SIGNATURE)) {
      findings.push('eicar_malware_test_signature');
    }

    // 3. Polyglot / disguised executable binary check (PE MZ / ELF / Mach-O)
    const isDeclaredDocumentOrMedia = /^(image|video|audio|text)\/|application\/(pdf|json|vnd\.)/i.test(declaredMime) ||
      ['png', 'jpg', 'jpeg', 'gif', 'webp', 'pdf', 'txt', 'md', 'csv', 'json', 'mp4', 'mp3', 'docx', 'xlsx', 'pptx', 'mdoc'].includes(ext);

    if (isDeclaredDocumentOrMedia && buf.length >= 4) {
      if (buf[0] === 0x4d && buf[1] === 0x5a) {
        findings.push('pe_executable_magic_mismatch');
      } else if (buf[0] === 0x7f && buf[1] === 0x45 && buf[2] === 0x4c && buf[3] === 0x46) {
        findings.push('elf_executable_magic_mismatch');
      } else if (
        (buf[0] === 0xfe && buf[1] === 0xed && buf[2] === 0xfa && (buf[3] === 0xce || buf[3] === 0xcf)) ||
        (buf[0] === 0xcf && buf[1] === 0xfa && buf[2] === 0xed && buf[3] === 0xfe)
      ) {
        findings.push('macho_executable_magic_mismatch');
      }
    }

    // 4. Webshell / active script checks for uploaded SVG / HTML / text
    if (['svg', 'html', 'htm', 'xml', 'xhtml'].includes(ext) || /svg|html|xml/i.test(declaredMime)) {
      if (/(<\s*script\b|javascript:|on(?:error|load|click|mouseover)\s*=|<\s*foreignObject\b|<\?php\b|<%)/i.test(headText)) {
        findings.push('active_script_in_markup');
      }
    } else if (/<\?php\s|<%\s*eval\b|Runtime\.getRuntime\(\)\.exec/i.test(headText)) {
      findings.push('server_webshell_signature');
    }

    // 5. Strict PNG / JPEG / PDF magic check when declared
    if ((ext === 'png' || declaredMime === 'image/png') && buf.length >= 8) {
      const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      if (!buf.subarray(0, 8).equals(pngMagic)) findings.push('png_magic_mismatch');
    }
    if ((ext === 'pdf' || declaredMime === 'application/pdf') && buf.length >= 5) {
      if (buf.subarray(0, 5).toString('ascii') !== '%PDF-') findings.push('pdf_magic_mismatch');
    }

    // 6. Custom extension allowlist (e.g., FileRequest.allowed_extensions)
    if (Array.isArray(opts.allowedExtensions) && opts.allowedExtensions.length > 0) {
      const normalized = opts.allowedExtensions.map((e) => String(e).replace(/^\./, '').toLowerCase());
      if (!normalized.includes(ext)) {
        findings.push(`disallowed_extension:.${ext}`);
      }
    }

    return {
      clean: findings.length === 0,
      findings,
      sha256: masterDataShield.sha256Hex(buf),
      sizeBytes: buf.length,
    };
  }

  getSafeDownloadHeaders(filename, mimeType = 'application/octet-stream') {
    const cleanName = path.basename(String(filename || 'download.bin')).replace(/[\r\n"\\]/g, '_');
    const lowerMime = String(mimeType || 'application/octet-stream').toLowerCase();
    const isActiveDoc =
      /\.(html?|svg|xhtml|xml|mhtml|js|mjs|cjs|swf)$/i.test(cleanName) ||
      /(html|svg|xml|javascript)/i.test(lowerMime);

    const headers = {
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
    };

    if (isActiveDoc) {
      headers['Content-Disposition'] = `attachment; filename="${cleanName}"`;
      headers['Content-Security-Policy'] = "default-src 'none'; sandbox";
      headers['Content-Type'] = 'application/octet-stream';
    } else {
      headers['Content-Type'] = lowerMime;
      headers['Content-Disposition'] = `inline; filename="${cleanName}"`;
    }
    return headers;
  }

  // ── Server-Side Share Link Store ───────────────────────────────────────────
  _readShares() {
    try {
      if (!fs.existsSync(this.sharesFile)) return Object.create(null);
      const parsed = JSON.parse(fs.readFileSync(this.sharesFile, 'utf8'));
      const map = Object.create(null);
      if (parsed && typeof parsed === 'object') {
        for (const [k, v] of Object.entries(parsed)) {
          if (k !== '__proto__' && k !== 'constructor' && k !== 'prototype') map[k] = v;
        }
      }
      return map;
    } catch {
      return Object.create(null);
    }
  }

  _writeShares(sharesObj) {
    fs.mkdirSync(path.dirname(this.sharesFile), { recursive: true, mode: 0o700 });
    const plain = {};
    for (const [k, v] of Object.entries(sharesObj)) plain[k] = v;
    const tmp = `${this.sharesFile}.tmp.${process.pid}`;
    fs.writeFileSync(tmp, JSON.stringify(plain, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmp, this.sharesFile);
  }

  createShare(ownerId, input) {
    const token = crypto.randomBytes(18).toString('base64url');
    const shares = this._readShares();
    const password = input?.password ? String(input.password) : '';
    const record = {
      id: `share_${crypto.randomUUID()}`,
      token,
      creator_id: String(ownerId),
      resource_type: input?.resource_type === 'folder' ? 'folder' : 'file',
      resource_id: String(input?.resource_id || ''),
      permission: input?.permission === 'editor' ? 'editor' : 'viewer',
      allow_download: input?.allow_download !== false,
      has_password: Boolean(password),
      password_hash: password ? hashPasswordPbkdf2(password) : null,
      expires_at: input?.expires_at || null,
      max_downloads: Number.isFinite(Number(input?.max_downloads)) ? Number(input.max_downloads) : null,
      download_count: 0,
      view_count: 0,
      is_active: true,
      item_metadata: input?.item_metadata || null,
      storage_path: input?.storage_path || null,
      created_at: new Date().toISOString(),
    };
    shares[token] = record;
    this._writeShares(shares);
    return this.sanitizeShareForPublic(record, false);
  }

  sanitizeShareForPublic(record, unlocked = false) {
    const base = {
      id: record.id,
      token: record.token,
      resource_type: record.resource_type,
      resource_id: record.resource_id,
      permission: record.permission,
      allow_download: record.allow_download,
      has_password: Boolean(record.has_password),
      expires_at: record.expires_at,
      max_downloads: record.max_downloads,
      download_count: record.download_count,
      view_count: record.view_count,
      is_active: record.is_active,
      created_at: record.created_at,
      locked: Boolean(record.has_password) && !unlocked,
    };
    if (unlocked || !record.has_password) {
      base.item_metadata = record.item_metadata;
      base.storage_path = record.storage_path;
    }
    return base;
  }

  getSharePublic(token) {
    const shares = this._readShares();
    if (!Object.prototype.hasOwnProperty.call(shares, token)) return null;
    const record = shares[token];
    if (!record || !record.is_active) return null;
    if (record.expires_at && new Date(record.expires_at).getTime() <= Date.now()) return null;
    return this.sanitizeShareForPublic(record, !record.has_password);
  }

  verifyAndUnlockShare(token, passwordAttempt, clientKey = 'local') {
    const lockKey = `${token}:${clientKey}`;
    const tracker = this.shareUnlockFailures.get(lockKey);
    if (tracker && tracker.lockedUntil > Date.now()) {
      return { ok: false, lockedOut: true, error: 'Too many failed share password attempts; try later' };
    }

    const shares = this._readShares();
    if (!Object.prototype.hasOwnProperty.call(shares, token)) {
      return { ok: false, error: 'Share link not found' };
    }
    const record = shares[token];
    if (!record || !record.is_active) {
      return { ok: false, error: 'Share link revoked or inactive' };
    }
    if (record.expires_at && new Date(record.expires_at).getTime() <= Date.now()) {
      return { ok: false, error: 'Share link expired' };
    }
    if (!record.has_password) {
      return { ok: true, share: this.sanitizeShareForPublic(record, true) };
    }

    const ok = verifyPasswordPbkdf2(String(passwordAttempt || ''), record.password_hash);
    if (!ok) {
      const nextCount = (tracker?.count || 0) + 1;
      const lockMs = nextCount >= 5 ? 60_000 * Math.min(15, nextCount - 4) : 0;
      this.shareUnlockFailures.set(lockKey, { count: nextCount, lockedUntil: Date.now() + lockMs });
      return { ok: false, error: 'Incorrect password' };
    }

    this.shareUnlockFailures.delete(lockKey);
    return { ok: true, share: this.sanitizeShareForPublic(record, true) };
  }

  revokeShare(token, requesterId, isAdmin = false) {
    const shares = this._readShares();
    if (!Object.prototype.hasOwnProperty.call(shares, token)) return false;
    const record = shares[token];
    if (!isAdmin && record.creator_id !== requesterId) {
      throw Object.assign(new Error('Forbidden: share belongs to another owner'), { statusCode: 403 });
    }
    record.is_active = false;
    shares[token] = record;
    this._writeShares(shares);
    return true;
  }

  purgeExpiredFiles(targetDir, maxAgeMs = 30 * 24 * 60 * 60 * 1000) {
    if (!fs.existsSync(targetDir)) return { purgedCount: 0, reclaimedBytes: 0 };
    const now = Date.now();
    let purgedCount = 0;
    let reclaimedBytes = 0;
    for (const entry of fs.readdirSync(targetDir, { withFileTypes: true })) {
      const { fullPath } = masterApiShield.resolveContainedPath(targetDir, entry.name);
      const st = fs.statSync(fullPath);
      if (st.isFile() && now - st.mtimeMs > maxAgeMs) {
        reclaimedBytes += st.size;
        fs.unlinkSync(fullPath);
        purgedCount += 1;
      }
    }
    return { purgedCount, reclaimedBytes };
  }
}

export const masterStorageShield = new MasterStorageShield();
export default masterStorageShield;
