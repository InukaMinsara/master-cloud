/**
 * server/security/index.mjs
 * -----------------------------------------------------------------------------
 * Unified entry point & independent HTTP security API router (/api/security/*)
 * for MASTER CLOUD GODTIER 50-LAYER SECURITY ENGINE.
 * -----------------------------------------------------------------------------
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { masterNetworkShield, isPrivateOrReservedIp } from './MasterNetworkShield.mjs';
import { masterApiShield, timingSafeEqualString } from './MasterApiShield.mjs';
import { masterDataShield, probePqcCapabilities } from './MasterDataShield.mjs';
import { masterStorageShield, hashPasswordPbkdf2, verifyPasswordPbkdf2 } from './MasterStorageShield.mjs';
import { masterIdentityShield } from './MasterIdentityShield.mjs';
import { masterSecurityAudit } from './MasterSecurityAudit.mjs';
import { masterThreatDetection } from './MasterThreatDetection.mjs';
import { masterIncidentResponse } from './MasterIncidentResponse.mjs';
import { masterRecoveryEngine } from './MasterRecoveryEngine.mjs';
import { MasterSecurityDashboard, masterSecurityDashboard, inspectEnvAndConfigs } from './MasterSecurityDashboard.mjs';

// Wire cross-component hooks without creating circular import failures
masterThreatDetection.onContainSession = (sessionId, reason) => {
  masterIdentityShield.revokeSession(sessionId, reason);
};
masterThreatDetection.onAudit = (evt) => {
  masterSecurityAudit.recordEvent(evt);
};
masterIdentityShield.onSecurityEvent = (eventType, data) => {
  masterSecurityAudit.recordEvent({
    actor: data?.email || data?.userId || 'system',
    module: 'identity_shield',
    action: eventType,
    severity: eventType.includes('reuse') || eventType.includes('anomaly') ? 'high' : 'info',
    outcome: eventType.includes('failed') ? 'denied' : 'success',
    details: data || {},
  });
  if (eventType === 'auth_failed') {
    masterThreatDetection.recordSecuritySignal({
      signalType: 'auth_bruteforce_signal',
      actor: data?.email || 'anonymous',
      ip: data?.ip || '127.0.0.1',
      points: 20,
      details: data || {},
    });
  } else if (eventType === 'refresh_reuse_detected') {
    masterThreatDetection.raiseAlert({
      category: 'token_reuse',
      severity: 'critical',
      title: 'Refresh token reuse detected — token family revoked',
      actor: data?.userId || 'unknown',
      ip: data?.ip || '127.0.0.1',
      sessionId: data?.sessionId || null,
      details: data || {},
      autoContain: true,
    });
  }
};

export function createSecurityApiMiddleware(projectRoot = process.cwd()) {
  const dash = new MasterSecurityDashboard({ projectRoot });

  return async (req, res, next) => {
    const rawUrl = String(req.url || '');
    if (!rawUrl.startsWith('/api/security/')) return next();

    const corsResult = masterNetworkShield.enforceCorsAndPreflight(req, res, {
      methods: 'GET, POST, DELETE, OPTIONS',
    });
    if (corsResult.handled) return;

    const waf = masterNetworkShield.inspectRequestWaf(req);
    if (!waf.allowed) {
      masterSecurityAudit.recordEvent({
        actor: masterNetworkShield.getClientIp(req),
        module: 'network_shield',
        action: 'waf_blocked',
        severity: 'high',
        outcome: 'blocked',
        details: { url: rawUrl, reasons: waf.reasons },
      });
      return masterApiShield.sendJson(res, 403, { ok: false, error: 'Blocked by Master Network Shield WAF', reasons: waf.reasons });
    }

    const parsedUrl = new URL(rawUrl, 'http://localhost');
    const pathname = parsedUrl.pathname;

    // Rate limiting
    const ip = masterNetworkShield.getClientIp(req);
    const rate = masterNetworkShield.checkRateLimit(`sec:${ip}`, 90, 60_000);
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSec));
      return masterApiShield.sendJson(res, 429, { ok: false, error: 'Security API rate limit exceeded' });
    }

    try {
      // Public-loopback bootstrap capability handshake ONLY for trusted loopback same-origin desktop/dev web app
      if (pathname === '/api/security/capability' && req.method === 'GET') {
        if (!masterApiShield.isLocalTrustedLoopbackOrigin(req)) {
          return masterApiShield.sendJson(res, 403, { ok: false, error: 'Untrusted origin for local capability bootstrap' });
        }
        return masterApiShield.sendJson(res, 200, {
          ok: true,
          capabilityToken: masterApiShield.getCapabilityToken(),
          lockdownMode: masterIncidentResponse.getLockdownState().mode,
        });
      }

      // Check auth for all sensitive /api/security/* routes
      const auth = await masterApiShield.verifyRequestAuth(req, {
        verifySessionToken: (t) => masterIdentityShield.verifyAccessToken(t),
      });
      const isTrustedLoopbackReadOnly = req.method === 'GET' && masterApiShield.isLocalTrustedLoopbackOrigin(req);

      if (pathname === '/api/security/status' && req.method === 'GET') {
        if (!auth.authenticated && !isTrustedLoopbackReadOnly) {
          return masterApiShield.sendJson(res, 401, { ok: false, error: 'Authentication required' });
        }
        return masterApiShield.sendJson(res, 200, { ok: true, dashboard: dash.assess50Controls() });
      }

      if (pathname === '/api/security/audit/verify' && req.method === 'GET') {
        if (!auth.authenticated && !isTrustedLoopbackReadOnly) {
          return masterApiShield.sendJson(res, 401, { ok: false, error: 'Authentication required' });
        }
        return masterApiShield.sendJson(res, 200, { ok: true, chain: masterSecurityAudit.verifyChain() });
      }

      // Authenticated state-changing & MFA/WebAuthn/Incident/Recovery routes
      if (!auth.authenticated && !masterApiShield.isLocalTrustedLoopbackOrigin(req)) {
        return masterApiShield.sendJson(res, 401, { ok: false, error: 'Zero Trust authentication required' });
      }

      if (pathname === '/api/security/mfa/enroll' && req.method === 'POST') {
        const body = await masterApiShield.readJsonBody(req);
        const email = String(body.email || auth.email || '').trim().toLowerCase();
        if (!email) return masterApiShield.sendJson(res, 400, { ok: false, error: 'Email required for TOTP enrollment' });
        const secret = masterIdentityShield.generateTotpSecret();
        const uri = masterIdentityShield.buildOtpAuthUri(email, secret);
        return masterApiShield.sendJson(res, 200, { ok: true, secret, otpauthUri: uri });
      }

      if (pathname === '/api/security/mfa/verify' && req.method === 'POST') {
        const body = await masterApiShield.readJsonBody(req);
        const email = String(body.email || auth.email || '').trim().toLowerCase();
        masterIdentityShield.enableTotpForUser(email, body.secret, body.code);
        return masterApiShield.sendJson(res, 200, { ok: true, totpEnabled: true });
      }

      if (pathname === '/api/security/webauthn/challenge' && req.method === 'POST') {
        const body = await masterApiShield.readJsonBody(req);
        const challenge = masterIdentityShield.createWebAuthnChallenge(
          String(body.userId || auth.userId || 'local'),
          String(body.email || auth.email || ''),
          body.type === 'login' ? 'login' : 'register'
        );
        return masterApiShield.sendJson(res, 200, { ok: true, ...challenge });
      }

      if (pathname === '/api/security/webauthn/register' && req.method === 'POST') {
        const body = await masterApiShield.readJsonBody(req);
        const cred = masterIdentityShield.registerPasskeyCredential(body);
        return masterApiShield.sendJson(res, 200, { ok: true, credential: cred });
      }

      if (pathname === '/api/security/sessions/revoke' && req.method === 'POST') {
        const body = await masterApiShield.readJsonBody(req);
        const ok = body.sessionId
          ? masterIdentityShield.revokeSession(String(body.sessionId), String(body.reason || 'admin_revoked'))
          : false;
        return masterApiShield.sendJson(res, 200, { ok });
      }

      if (pathname === '/api/security/lockdown' && req.method === 'POST') {
        const body = await masterApiShield.readJsonBody(req);
        const actor = auth.email || auth.userId || 'local-operator';
        if (body.action === 'clear') {
          const next = masterIncidentResponse.clearEmergencyLockdown({ actor, approvalId: body.approvalId || null });
          return masterApiShield.sendJson(res, 200, { ok: true, lockdown: next });
        }
        const resLock = masterIncidentResponse.triggerEmergencyLockdown({
          actor,
          reason: String(body.reason || 'Operator initiated emergency security lockdown'),
        });
        return masterApiShield.sendJson(res, 200, { ok: true, ...resLock });
      }

      if (pathname === '/api/security/approvals/request' && req.method === 'POST') {
        const body = await masterApiShield.readJsonBody(req);
        const approval = masterIdentityShield.requestCriticalApproval({
          action: body.action || 'critical_operation',
          target: body.target || '',
          requestedBy: body.requestedBy || auth.email || auth.userId || 'admin-1',
          reason: body.reason || '',
          requiredApprovals: body.requiredApprovals || 2,
        });
        return masterApiShield.sendJson(res, 200, { ok: true, approval });
      }

      if (pathname === '/api/security/approvals/approve' && req.method === 'POST') {
        const body = await masterApiShield.readJsonBody(req);
        const approval = masterIdentityShield.approveCriticalOperation(body.approvalId, body.approverActor || auth.email || 'admin-2');
        return masterApiShield.sendJson(res, 200, { ok: true, approval });
      }

      if (pathname === '/api/security/backups/create' && req.method === 'POST') {
        const body = await masterApiShield.readJsonBody(req);
        const configTargets = [
          path.join(projectRoot, 'package.json'),
          path.join(projectRoot, 'netlify.toml'),
          path.join(os.homedir(), '.mastercloud', 'secure-shares.json'),
        ].filter((p) => fs.existsSync(p));
        const snap = masterRecoveryEngine.createVersionedBackup({
          label: String(body.label || 'manual-security-restore-point'),
          sourceDir: fs.existsSync(path.join(projectRoot, 'supabase')) ? path.join(projectRoot, 'supabase') : undefined,
          includePaths: configTargets,
          encrypt: body.encrypt !== false,
          actor: auth.email || auth.userId || 'security-operator',
        });
        return masterApiShield.sendJson(res, 200, { ok: true, snapshot: snap });
      }

      if (pathname === '/api/security/backups/verify' && req.method === 'POST') {
        const body = await masterApiShield.readJsonBody(req);
        const sandboxTarget = path.join(os.tmpdir(), `mc-restore-verify-${Date.now()}`);
        const resRestore = masterRecoveryEngine.restoreSnapshotToDirectory(String(body.snapshotId || ''), sandboxTarget, {
          dryRun: body.dryRun !== false,
          actor: auth.email || auth.userId || 'security-operator',
        });
        return masterApiShield.sendJson(res, 200, resRestore);
      }

      return masterApiShield.sendJson(res, 404, { ok: false, error: 'Unknown security endpoint' });
    } catch (err) {
      return masterApiShield.sendSecureError(res, err, 500, 'SecurityAPI');
    }
  };
}

export {
  masterNetworkShield,
  masterApiShield,
  masterDataShield,
  masterStorageShield,
  masterIdentityShield,
  masterSecurityAudit,
  masterThreatDetection,
  masterIncidentResponse,
  masterRecoveryEngine,
  masterSecurityDashboard,
  isPrivateOrReservedIp,
  timingSafeEqualString,
  probePqcCapabilities,
  hashPasswordPbkdf2,
  verifyPasswordPbkdf2,
  inspectEnvAndConfigs,
};
