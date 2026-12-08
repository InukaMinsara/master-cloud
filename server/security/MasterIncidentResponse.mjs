/**
 * server/security/MasterIncidentResponse.mjs
 * -----------------------------------------------------------------------------
 * Component 7: MASTER INCIDENT RESPONSE
 * Responsibilities:
 *  - Emergency Security Lockdown (reversible circuit breaker; NEVER destroys user data/backups)
 *  - Automated & manual session revocation + admin mutation suspension
 *  - Incident lifecycle tracking & forensic evidence bundle preservation
 * Permissions: Incident orchestration only; strictly prohibited from deleting user files or backups.
 * -----------------------------------------------------------------------------
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { masterIdentityShield } from './MasterIdentityShield.mjs';
import { masterSecurityAudit } from './MasterSecurityAudit.mjs';
import { masterDataShield } from './MasterDataShield.mjs';

const STATE_DIR = path.join(os.homedir(), '.mastercloud');
const LOCKDOWN_FILE = path.join(STATE_DIR, 'lockdown-state.json');
const INCIDENTS_FILE = path.join(STATE_DIR, 'incidents-store.json');
const EVIDENCE_DIR = path.join(STATE_DIR, 'incident-evidence');

export class MasterIncidentResponse {
  constructor(options = {}) {
    this.lockdownFile = options.lockdownFile || LOCKDOWN_FILE;
    this.incidentsFile = options.incidentsFile || INCIDENTS_FILE;
    this.evidenceDir = options.evidenceDir || EVIDENCE_DIR;
  }

  getLockdownState() {
    const normal = {
      active: false,
      mode: 'NORMAL',
      triggeredAt: null,
      triggeredBy: null,
      reason: null,
      adminSuspended: false,
      backupsIsolated: false,
      revokedSessionCount: 0,
    };
    try {
      if (!fs.existsSync(this.lockdownFile)) return normal;
      return { ...normal, ...JSON.parse(fs.readFileSync(this.lockdownFile, 'utf8')) };
    } catch {
      return normal;
    }
  }

  _saveLockdownState(state) {
    fs.mkdirSync(path.dirname(this.lockdownFile), { recursive: true, mode: 0o700 });
    fs.writeFileSync(this.lockdownFile, JSON.stringify(state, null, 2), { encoding: 'utf8', mode: 0o600 });
  }

  _loadIncidents() {
    try {
      if (!fs.existsSync(this.incidentsFile)) return [];
      const arr = JSON.parse(fs.readFileSync(this.incidentsFile, 'utf8'));
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  }

  _saveIncidents(incidents) {
    fs.mkdirSync(path.dirname(this.incidentsFile), { recursive: true, mode: 0o700 });
    fs.writeFileSync(this.incidentsFile, JSON.stringify(incidents.slice(0, 100), null, 2), { encoding: 'utf8', mode: 0o600 });
  }

  /**
   * Emergency Lockdown:
   *  1. Revokes all active sessions
   *  2. Suspends non-emergency admin mutations
   *  3. Marks backup isolation mode active
   *  4. Preserves forensic evidence bundle (never deletes user data or backups)
   */
  triggerEmergencyLockdown({ actor = 'security-operator', reason = 'Critical security incident detected' }) {
    const revokedCount = masterIdentityShield.revokeAllActiveSessions('emergency_lockdown');
    const state = {
      active: true,
      mode: 'EMERGENCY_LOCKDOWN',
      triggeredAt: new Date().toISOString(),
      triggeredBy: actor,
      reason,
      adminSuspended: true,
      backupsIsolated: true,
      revokedSessionCount: revokedCount,
    };
    this._saveLockdownState(state);

    const incident = this.createIncident({
      title: `Emergency Lockdown: ${reason}`,
      severity: 'critical',
      actor,
      details: { revokedSessionCount: revokedCount, adminSuspended: true, backupsIsolated: true },
    });

    const evidence = this.preserveIncidentEvidence(incident.id, { actor, lockdownState: state });
    masterSecurityAudit.recordEvent({
      actor,
      module: 'incident_response',
      action: 'emergency_lockdown_activated',
      severity: 'critical',
      outcome: 'locked_down',
      details: { reason, revokedCount, incidentId: incident.id, evidenceBundle: evidence.bundlePath },
    });

    return { lockdown: state, incident, evidence };
  }

  clearEmergencyLockdown({ actor = 'security-operator', approvalId = null, requireApproval = false }) {
    if (requireApproval && approvalId) {
      masterIdentityShield.consumeApprovedOperation(approvalId, 'clear_emergency_lockdown');
    }
    const nextState = {
      active: false,
      mode: 'NORMAL',
      triggeredAt: null,
      triggeredBy: null,
      reason: null,
      clearedAt: new Date().toISOString(),
      clearedBy: actor,
      adminSuspended: false,
      backupsIsolated: false,
      revokedSessionCount: 0,
    };
    this._saveLockdownState(nextState);
    masterSecurityAudit.recordEvent({
      actor,
      module: 'incident_response',
      action: 'emergency_lockdown_cleared',
      severity: 'high',
      outcome: 'restored_normal',
      details: { approvalId },
    });
    return nextState;
  }

  createIncident({ title, severity = 'high', actor = 'system', details = {} }) {
    const incident = {
      id: `inc_${crypto.randomUUID()}`,
      title: String(title),
      severity,
      status: 'investigating',
      openedBy: actor,
      details,
      timeline: [{ at: new Date().toISOString(), actor, note: 'Incident opened cleanly; user data preserved.' }],
      createdAt: new Date().toISOString(),
    };
    const all = [incident, ...this._loadIncidents()];
    this._saveIncidents(all);
    return incident;
  }

  preserveIncidentEvidence(incidentId, extra = {}) {
    fs.mkdirSync(this.evidenceDir, { recursive: true, mode: 0o700 });
    const auditChainStatus = masterSecurityAudit.verifyChain();
    const recentAudit = masterSecurityAudit.getRecentEntries(100);
    const idSummary = masterIdentityShield.getSecuritySummary();
    const bundle = {
      capturedAt: new Date().toISOString(),
      incidentId,
      auditChainStatus,
      recentAudit,
      sessionCount: idSummary.totalSessions,
      activeSessionCount: idSummary.activeSessions.length,
      failedAttemptsRecent: idSummary.failedAttemptsRecent,
      extra,
    };
    const json = JSON.stringify(bundle, null, 2);
    const sha256 = masterDataShield.sha256Hex(json);
    const bundlePath = path.join(this.evidenceDir, `${incidentId}_evidence.json`);
    fs.writeFileSync(bundlePath, json, { encoding: 'utf8', mode: 0o444 });
    return { bundlePath, sha256, capturedAt: bundle.capturedAt };
  }

  getIncidents(limit = 50) {
    return this._loadIncidents().slice(0, limit);
  }
}

export const masterIncidentResponse = new MasterIncidentResponse();
export default masterIncidentResponse;
