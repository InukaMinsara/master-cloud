/**
 * src/security/MasterSecurityDashboard.ts & Core Facade
 * -----------------------------------------------------------------------------
 * Browser Component 10: MASTER SECURITY DASHBOARD
 *  - Fetches live runtime posture from /api/security/status
 *  - Never fakes backend statuses: if server security daemon is unreachable
 *    (e.g. static Netlify hosting without local proxy), returns an honest report
 *    marking server-enforced controls as NOT CONFIGURED / PARTIAL rather than ACTIVE.
 * -----------------------------------------------------------------------------
 */

import { getProtectedApiHeaders } from './MasterApiShield';
import { isWebCryptoAvailable } from './MasterDataShield';
import type { SecurityControlReport, SecurityDashboardReport } from './types';

function buildOfflineHonestFallbackReport(): SecurityDashboardReport {
  const isHttps = typeof window !== 'undefined' && window.location.protocol === 'https:';
  const hasWebAuthn = typeof window !== 'undefined' && Boolean(window.PublicKeyCredential);
  const hasWebCrypto = isWebCryptoAvailable();

  const controls: SecurityControlReport[] = [
    { id: 1, domain: 'Identity & Authentication', name: 'Zero Trust Identity Architecture', status: 'PARTIAL', evidence: 'Security API server unreachable in current static runtime; client-only protections active.' },
    { id: 2, domain: 'Identity & Authentication', name: 'Passkey Authentication (WebAuthn)', status: hasWebAuthn ? 'PARTIAL' : 'DISABLED', evidence: 'Browser WebAuthn API ready; local backend challenge server offline.' },
    { id: 3, domain: 'Identity & Authentication', name: 'Multi-Factor Authentication (TOTP)', status: 'NOT CONFIGURED', evidence: 'Requires connected security server / Supabase MFA.' },
    { id: 4, domain: 'Identity & Authentication', name: 'Secure Session Management', status: 'PARTIAL', evidence: 'Supabase Auth sessions active; local token-rotation daemon offline.' },
    { id: 31, domain: 'Data & Storage Security', name: 'AES-256 Encryption at Rest', status: hasWebCrypto ? 'ACTIVE' : 'FAILED', evidence: hasWebCrypto ? 'Web Crypto AES-256-GCM available in browser.' : 'Web Crypto API missing.' },
    { id: 32, domain: 'Data & Storage Security', name: 'TLS Encryption in Transit', status: isHttps ? 'ACTIVE' : 'PARTIAL', evidence: isHttps ? 'Connected over HTTPS/TLS.' : 'Running over non-HTTPS origin.' },
  ];

  // Fill remaining controls honestly as NOT CONFIGURED when backend is absent
  for (let id = 5; id <= 50; id++) {
    if (id === 31 || id === 32) continue;
    controls.push({
      id,
      domain: id <= 10 ? 'Identity & Authentication' : id <= 20 ? 'Network & Infrastructure' : id <= 30 ? 'Application & API Security' : id <= 40 ? 'Data & Storage Security' : 'Detection, Response & Recovery',
      name: `Control #${id}`,
      status: 'NOT CONFIGURED',
      evidence: 'Local Security Engine server (/api/security/status) offline.',
    });
  }
  controls.sort((a, b) => a.id - b.id);

  return {
    generatedAt: new Date().toISOString(),
    honestyPolicy: 'Strict live runtime probe — backend unreachable; reporting honest PARTIAL / NOT CONFIGURED states.',
    backendReachable: false,
    counts: {
      ACTIVE: controls.filter((c) => c.status === 'ACTIVE').length,
      PARTIAL: controls.filter((c) => c.status === 'PARTIAL').length,
      DISABLED: controls.filter((c) => c.status === 'DISABLED').length,
      'NOT CONFIGURED': controls.filter((c) => c.status === 'NOT CONFIGURED').length,
      FAILED: controls.filter((c) => c.status === 'FAILED').length,
    },
    controls,
    components: [
      { id: 'security-dashboard', name: 'Master Security Dashboard', status: 'ACTIVE', responsibility: 'Live browser evaluator (backend offline)' },
      { id: 'data-shield', name: 'Master Data Shield', status: hasWebCrypto ? 'ACTIVE' : 'FAILED', responsibility: 'Browser Web Crypto AES-256-GCM engine' },
    ],
    lockdown: {
      active: false,
      mode: 'NORMAL',
      triggeredAt: null,
      triggeredBy: null,
      reason: null,
      adminSuspended: false,
      backupsIsolated: false,
      revokedSessionCount: 0,
    },
    auditChain: { valid: false, totalEntries: 0, brokenAtSeq: null, reason: 'backend_offline' },
    pqcCapabilities: {
      nodeVersion: 'browser',
      opensslVersion: 'browser',
      mlKem768Supported: false,
      mlDsa65Supported: false,
      x25519Supported: false,
      ed25519Supported: false,
      hybridModeReady: false,
    },
    vulnerabilitySummary: null,
    alerts: [],
    incidents: [],
    auditLog: [],
    snapshots: [],
    identity: { registeredUsers: 0, activeSessions: [], devices: [], passkeyCount: 0, failedAttemptsRecent: [], approvals: [] },
    envAudit: {
      leakedViteSecrets: [],
      viteLoopbackBound: false,
      netlifyStrictCsp: false,
      capacitorCleartextDisabled: false,
      publicCatalogLeakRemoved: false,
      sbomExists: false,
    },
  };
}

export async function fetchLiveSecurityDashboard(): Promise<SecurityDashboardReport> {
  try {
    const headers = await getProtectedApiHeaders();
    const res = await fetch('/api/security/status', { headers });
    if (res.ok) {
      const data = await res.json();
      if (data?.dashboard) {
        return { ...data.dashboard, backendReachable: true };
      }
    }
  } catch {
    // Fallback below
  }
  return buildOfflineHonestFallbackReport();
}

export async function triggerEmergencyLockdownAction(reason: string) {
  const headers = await getProtectedApiHeaders({ 'Content-Type': 'application/json' });
  const res = await fetch('/api/security/lockdown', {
    method: 'POST',
    headers,
    body: JSON.stringify({ action: 'trigger', reason }),
  });
  return res.json();
}

export async function clearEmergencyLockdownAction(approvalId?: string) {
  const headers = await getProtectedApiHeaders({ 'Content-Type': 'application/json' });
  const res = await fetch('/api/security/lockdown', {
    method: 'POST',
    headers,
    body: JSON.stringify({ action: 'clear', approvalId }),
  });
  return res.json();
}

export async function createRecoveryBackupAction(label: string) {
  const headers = await getProtectedApiHeaders({ 'Content-Type': 'application/json' });
  const res = await fetch('/api/security/backups/create', {
    method: 'POST',
    headers,
    body: JSON.stringify({ label, encrypt: true }),
  });
  return res.json();
}

export async function verifyRecoveryBackupAction(snapshotId: string) {
  const headers = await getProtectedApiHeaders({ 'Content-Type': 'application/json' });
  const res = await fetch('/api/security/backups/verify', {
    method: 'POST',
    headers,
    body: JSON.stringify({ snapshotId, dryRun: true }),
  });
  return res.json();
}

export async function revokeActiveSessionAction(sessionId: string) {
  const headers = await getProtectedApiHeaders({ 'Content-Type': 'application/json' });
  const res = await fetch('/api/security/sessions/revoke', {
    method: 'POST',
    headers,
    body: JSON.stringify({ sessionId, reason: 'Revoked from GODTIER Security Center' }),
  });
  return res.json();
}
