/**
 * server/security/MasterThreatDetection.mjs
 * -----------------------------------------------------------------------------
 * Component 6: MASTER THREAT DETECTION
 * Responsibilities:
 *  - Real-time suspicious activity correlation (WAF blocks, SSRF probes, auth bursts)
 *  - Data exfiltration threshold detection (download volume/file count bursts per actor)
 *  - Automated alert emission & automatic suspicious session containment hooks
 * Permissions: Read-only telemetry correlation + alert emission; calls containment hook on threshold breach.
 * -----------------------------------------------------------------------------
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const DEFAULT_ALERTS_FILE = path.join(os.homedir(), '.mastercloud', 'security-alerts.json');

export class MasterThreatDetection {
  constructor(options = {}) {
    this.alertsFile = options.alertsFile || DEFAULT_ALERTS_FILE;
    this.downloadTracker = new Map();
    this.suspiciousScoreByActor = new Map();
    this.exfilFileThresholdPerMin = options.exfilFileThresholdPerMin || 40;
    this.exfilBytesThresholdPerMin = options.exfilBytesThresholdPerMin || 1.5 * 1024 * 1024 * 1024; // 1.5 GB/min
    this.onContainSession = typeof options.onContainSession === 'function' ? options.onContainSession : null;
    this.onAudit = typeof options.onAudit === 'function' ? options.onAudit : null;
  }

  _loadAlerts() {
    try {
      if (!fs.existsSync(this.alertsFile)) return [];
      const data = JSON.parse(fs.readFileSync(this.alertsFile, 'utf8'));
      return Array.isArray(data) ? data : [];
    } catch {
      return [];
    }
  }

  _saveAlerts(alerts) {
    fs.mkdirSync(path.dirname(this.alertsFile), { recursive: true, mode: 0o700 });
    fs.writeFileSync(this.alertsFile, JSON.stringify(alerts.slice(0, 200), null, 2), { encoding: 'utf8', mode: 0o600 });
  }

  raiseAlert({ category, severity = 'high', title, actor = 'anonymous', ip = '127.0.0.1', sessionId = null, details = {}, autoContain = false }) {
    const alert = {
      id: `alrt_${crypto.randomUUID()}`,
      category,
      severity,
      title,
      actor,
      ip,
      sessionId,
      details,
      status: 'open',
      contained: false,
      createdAt: new Date().toISOString(),
    };

    if (autoContain && sessionId && this.onContainSession) {
      try {
        this.onContainSession(sessionId, `auto_contained:${category}`);
        alert.contained = true;
      } catch {}
    }

    const alerts = [alert, ...this._loadAlerts()];
    this._saveAlerts(alerts);
    if (this.onAudit) {
      this.onAudit({
        actor,
        module: 'threat_detection',
        action: `alert_${category}`,
        severity,
        outcome: alert.contained ? 'contained' : 'alerted',
        details: { title, ip, sessionId, ...details },
      });
    }
    return alert;
  }

  recordSecuritySignal({ signalType, actor = 'anonymous', ip = '127.0.0.1', sessionId = null, points = 25, details = {} }) {
    const key = sessionId || actor || ip;
    const now = Date.now();
    const cur = this.suspiciousScoreByActor.get(key) || { score: 0, resetAt: now + 10 * 60_000 };
    if (cur.resetAt <= now) {
      cur.score = 0;
      cur.resetAt = now + 10 * 60_000;
    }
    cur.score += points;
    this.suspiciousScoreByActor.set(key, cur);

    if (cur.score >= 80 || points >= 70) {
      return this.raiseAlert({
        category: signalType,
        severity: 'critical',
        title: `Automated threat threshold breached (${signalType})`,
        actor,
        ip,
        sessionId,
        details: { accumulatedRiskScore: cur.score, ...details },
        autoContain: true,
      });
    }
    return null;
  }

  trackDownloadActivity({ actor, sessionId = null, ip = '127.0.0.1', bytesDownloaded = 0 }) {
    const key = sessionId || actor || ip;
    const now = Date.now();
    let win = this.downloadTracker.get(key);
    if (!win || win.resetAt <= now) {
      win = { files: 0, bytes: 0, resetAt: now + 60_000 };
    }
    win.files += 1;
    win.bytes += Math.max(0, Number(bytesDownloaded) || 0);
    this.downloadTracker.set(key, win);

    if (win.files > this.exfilFileThresholdPerMin || win.bytes > this.exfilBytesThresholdPerMin) {
      const alert = this.raiseAlert({
        category: 'data_exfiltration',
        severity: 'critical',
        title: `Possible mass download/exfiltration detected (${win.files} files, ${(win.bytes / (1024 * 1024)).toFixed(1)} MB in <60s)`,
        actor,
        ip,
        sessionId,
        details: { filesInWindow: win.files, bytesInWindow: win.bytes },
        autoContain: true,
      });
      return { anomaly: true, contained: alert.contained, alert };
    }
    return { anomaly: false, contained: false };
  }

  getAlerts(limit = 50) {
    return this._loadAlerts().slice(0, limit);
  }

  acknowledgeAlert(alertId, actor = 'admin') {
    const alerts = this._loadAlerts();
    const target = alerts.find((a) => a.id === alertId);
    if (!target) return null;
    target.status = 'acknowledged';
    target.acknowledgedBy = actor;
    target.acknowledgedAt = new Date().toISOString();
    this._saveAlerts(alerts);
    return target;
  }
}

export const masterThreatDetection = new MasterThreatDetection();
export default masterThreatDetection;
