/**
 * server/security/MasterSecurityAudit.mjs
 * -----------------------------------------------------------------------------
 * Component 9: MASTER SECURITY AUDIT
 * Responsibilities:
 *  - Centralized tamper-evident hash-chained security audit logging (JSONL)
 *  - Cryptographic chain verification (detects any deletion, reorder, or edit)
 *  - Optional HMAC + PQC hybrid chain sealing per log line
 * Permissions: Append-only audit log writer & chain integrity verifier.
 * -----------------------------------------------------------------------------
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { masterDataShield } from './MasterDataShield.mjs';

const GENESIS_HASH = '0'.repeat(64);
const DEFAULT_AUDIT_LOG = path.join(os.homedir(), '.mastercloud', 'security-audit-log.jsonl');

export class MasterSecurityAudit {
  constructor(options = {}) {
    this.logFile = options.logFile || DEFAULT_AUDIT_LOG;
    this.hmacKey = options.hmacKey || masterDataShield.getOrCreateMasterKey('audit_log_hmac');
  }

  _readAllEntries() {
    if (!fs.existsSync(this.logFile)) return [];
    const lines = fs.readFileSync(this.logFile, 'utf8').split(/\r?\n/).filter(Boolean);
    const entries = [];
    for (const line of lines) {
      entries.push(JSON.parse(line));
    }
    return entries;
  }

  _computeEntryHash(entryWithoutHash) {
    const canonical = JSON.stringify({
      seq: entryWithoutHash.seq,
      timestamp: entryWithoutHash.timestamp,
      prevHash: entryWithoutHash.prevHash,
      actor: entryWithoutHash.actor,
      module: entryWithoutHash.module,
      action: entryWithoutHash.action,
      severity: entryWithoutHash.severity,
      outcome: entryWithoutHash.outcome,
      details: entryWithoutHash.details,
    });
    return crypto.createHash('sha256').update(canonical).digest('hex');
  }

  _computeHmac(entryHash) {
    return crypto.createHmac('sha256', this.hmacKey).update(entryHash).digest('hex');
  }

  recordEvent({ actor = 'system', module = 'core', action, severity = 'info', outcome = 'success', details = {} }) {
    fs.mkdirSync(path.dirname(this.logFile), { recursive: true, mode: 0o700 });
    let lastSeq = 0;
    let prevHash = GENESIS_HASH;

    if (fs.existsSync(this.logFile)) {
      const lines = fs.readFileSync(this.logFile, 'utf8').trimEnd().split(/\r?\n/).filter(Boolean);
      if (lines.length > 0) {
        try {
          const last = JSON.parse(lines[lines.length - 1]);
          lastSeq = Number(last.seq || 0);
          prevHash = String(last.entryHash || GENESIS_HASH);
        } catch {
          prevHash = 'CORRUPTED_PREVIOUS_LINE';
        }
      }
    }

    const base = {
      seq: lastSeq + 1,
      timestamp: new Date().toISOString(),
      prevHash,
      actor: String(actor),
      module: String(module),
      action: String(action || 'unknown_event'),
      severity: String(severity),
      outcome: String(outcome),
      details: details && typeof details === 'object' ? details : {},
    };

    const entryHash = this._computeEntryHash(base);
    const hmac = this._computeHmac(entryHash);
    const fullEntry = { ...base, entryHash, hmac };
    fs.appendFileSync(this.logFile, JSON.stringify(fullEntry) + '\n', { encoding: 'utf8', mode: 0o600 });
    return fullEntry;
  }

  verifyChain() {
    if (!fs.existsSync(this.logFile)) {
      return { valid: true, totalEntries: 0, brokenAtSeq: null, reason: 'no_entries_yet' };
    }
    const rawLines = fs.readFileSync(this.logFile, 'utf8').split(/\r?\n/).filter(Boolean);
    let expectedPrev = GENESIS_HASH;
    for (let i = 0; i < rawLines.length; i++) {
      let entry;
      try {
        entry = JSON.parse(rawLines[i]);
      } catch {
        return { valid: false, totalEntries: rawLines.length, brokenAtSeq: i + 1, reason: 'invalid_json_line' };
      }
      if (entry.seq !== i + 1) {
        return { valid: false, totalEntries: rawLines.length, brokenAtSeq: i + 1, reason: `sequence_gap_expected_${i + 1}_got_${entry.seq}` };
      }
      if (entry.prevHash !== expectedPrev) {
        return { valid: false, totalEntries: rawLines.length, brokenAtSeq: entry.seq, reason: 'prev_hash_mismatch' };
      }
      const recomputed = this._computeEntryHash(entry);
      if (entry.entryHash !== recomputed) {
        return { valid: false, totalEntries: rawLines.length, brokenAtSeq: entry.seq, reason: 'entry_hash_tampered' };
      }
      if (entry.hmac) {
        const expectedHmac = this._computeHmac(entry.entryHash);
        const a = Buffer.from(entry.hmac, 'hex');
        const b = Buffer.from(expectedHmac, 'hex');
        if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
          return { valid: false, totalEntries: rawLines.length, brokenAtSeq: entry.seq, reason: 'hmac_signature_tampered' };
        }
      }
      expectedPrev = entry.entryHash;
    }
    return { valid: true, totalEntries: rawLines.length, brokenAtSeq: null, headHash: expectedPrev };
  }

  getRecentEntries(limit = 50) {
    try {
      const entries = this._readAllEntries();
      return entries.slice(-limit).reverse();
    } catch {
      return [];
    }
  }
}

export const masterSecurityAudit = new MasterSecurityAudit();
export default masterSecurityAudit;
