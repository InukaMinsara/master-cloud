/**
 * src/security/types.ts
 * -----------------------------------------------------------------------------
 * Strict types for MASTER CLOUD GODTIER 50-LAYER SECURITY ENGINE.
 * Honest statuses only: ACTIVE | PARTIAL | DISABLED | NOT CONFIGURED | FAILED.
 * -----------------------------------------------------------------------------
 */

export type HonestControlStatus = 'ACTIVE' | 'PARTIAL' | 'DISABLED' | 'NOT CONFIGURED' | 'FAILED';

export type SecurityDomainName =
  | 'Identity & Authentication'
  | 'Network & Infrastructure'
  | 'Application & API Security'
  | 'Data & Storage Security'
  | 'Detection, Response & Recovery';

export interface SecurityControlReport {
  id: number;
  domain: SecurityDomainName;
  name: string;
  status: HonestControlStatus;
  evidence: string;
}

export interface SecurityComponentReport {
  id: string;
  name: string;
  status: HonestControlStatus;
  responsibility: string;
}

export interface SecurityAlertRecord {
  id: string;
  category: string;
  severity: 'info' | 'medium' | 'high' | 'critical';
  title: string;
  actor: string;
  ip: string;
  sessionId?: string | null;
  status: 'open' | 'acknowledged';
  contained?: boolean;
  createdAt: string;
}

export interface SecurityIncidentRecord {
  id: string;
  title: string;
  severity: string;
  status: string;
  openedBy: string;
  createdAt: string;
}

export interface SecurityAuditEntry {
  seq: number;
  timestamp: string;
  prevHash: string;
  entryHash: string;
  actor: string;
  module: string;
  action: string;
  severity: string;
  outcome: string;
  details?: Record<string, unknown>;
}

export interface BackupSnapshotRecord {
  snapshotId: string;
  label: string;
  createdAt: string;
  createdBy: string;
  encrypted: boolean;
  immutableWormLocal: boolean;
  fileCount: number;
  totalOriginalBytes: number;
  manifestSha256: string;
  signatureAlgorithm: string;
  lastVerifiedAt: string;
  lastVerificationStatus: string;
}

export interface ActiveSessionRecord {
  sessionId: string;
  userId: string;
  email: string;
  role: string;
  mfaVerified: boolean;
  deviceId: string;
  ip: string;
  active: boolean;
  anomalyFlags: string[];
  createdAt: string;
}

export interface DeviceTrustRecord {
  id: string;
  userId: string;
  deviceName: string;
  userAgent: string;
  ip: string;
  trusted: boolean;
  firstSeenAt: string;
  lastActiveAt: string;
}

export interface MultiPersonApprovalRecord {
  id: string;
  action: string;
  target: string;
  requestedBy: string;
  reason: string;
  requiredApprovals: number;
  approvers: Array<{ actor: string; approvedAt: string }>;
  status: 'pending' | 'approved' | 'expired';
  consumed: boolean;
  createdAt: string;
}

export interface PqcCapabilities {
  nodeVersion: string;
  opensslVersion: string;
  mlKem768Supported: boolean;
  mlDsa65Supported: boolean;
  x25519Supported: boolean;
  ed25519Supported: boolean;
  hybridModeReady: boolean;
}

export interface SecurityDashboardReport {
  generatedAt: string;
  honestyPolicy: string;
  backendReachable: boolean;
  counts: Record<HonestControlStatus, number>;
  controls: SecurityControlReport[];
  components: SecurityComponentReport[];
  lockdown: {
    active: boolean;
    mode: 'NORMAL' | 'EMERGENCY_LOCKDOWN';
    triggeredAt: string | null;
    triggeredBy: string | null;
    reason: string | null;
    adminSuspended: boolean;
    backupsIsolated: boolean;
    revokedSessionCount: number;
  };
  auditChain: {
    valid: boolean;
    totalEntries: number;
    brokenAtSeq: number | null;
    reason?: string;
    headHash?: string;
  };
  pqcCapabilities: PqcCapabilities;
  vulnerabilitySummary: {
    scannedAt?: string;
    total?: number;
    critical?: number;
    high?: number;
    moderate?: number;
    low?: number;
    packages?: Array<{ name: string; severity: string; fixAvailable?: unknown }>;
  } | null;
  alerts: SecurityAlertRecord[];
  incidents: SecurityIncidentRecord[];
  auditLog: SecurityAuditEntry[];
  snapshots: BackupSnapshotRecord[];
  identity: {
    registeredUsers: number;
    activeSessions: ActiveSessionRecord[];
    devices: DeviceTrustRecord[];
    passkeyCount: number;
    failedAttemptsRecent: Array<{ id: string; email: string; ip: string; reason: string; timestamp: string }>;
    approvals: MultiPersonApprovalRecord[];
  };
  envAudit: {
    leakedViteSecrets: string[];
    viteLoopbackBound: boolean;
    netlifyStrictCsp: boolean;
    capacitorCleartextDisabled: boolean;
    publicCatalogLeakRemoved: boolean;
    sbomExists: boolean;
  };
}

export type MasterModuleId =
  | 'drive'
  | 'docs'
  | 'sheets'
  | 'slides'
  | 'canvas'
  | 'maps'
  | 'play'
  | 'ai'
  | 'ram'
  | 'compute'
  | 'forms'
  | 'draw'
  | 'sites'
  | 'vids'
  | 'pics'
  | 'whiteboard'
  | 'notes'
  | 'tasks'
  | 'calendar'
  | 'pdf'
  | 'security'
  | 'admin';
