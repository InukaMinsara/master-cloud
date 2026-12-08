import type { IncomingMessage, ServerResponse } from 'node:http';

export declare function createSecurityApiMiddleware(projectRoot?: string): (
  req: IncomingMessage & { url?: string; method?: string; headers: Record<string, string | string[] | undefined>; socket?: { remoteAddress?: string } },
  res: ServerResponse,
  next: () => void
) => Promise<void> | void;

export declare const masterNetworkShield: {
  getClientIp(req: any): string;
  isOriginAllowed(origin: string): boolean;
  isHostHeaderSafe(req: any): boolean;
  applySecurityHeaders(req: any, res: any, opts?: { allowPublicCors?: boolean; methods?: string; headers?: string; frameOptions?: string; noStore?: boolean }): void;
  enforceCorsAndPreflight(req: any, res: any, opts?: { allowPublicCors?: boolean; methods?: string; headers?: string }): { handled: boolean; allowed: boolean };
  checkRateLimit(key: string, maxRequests?: number, windowMs?: number): { allowed: boolean; remaining: number; retryAfterSec: number };
  detectBotOrAbuse(req: any): { isSuspicious: boolean; reasons: string[]; score: number };
  inspectRequestWaf(req: any, bodyText?: string): { allowed: boolean; reasons: string[] };
  assertSafeExternalUrl(rawUrl: string, opts?: { allowedPorts?: number[]; skipDnsLookup?: boolean }): Promise<URL>;
  safeFetch(rawUrl: string, init?: RequestInit, opts?: { maxRedirects?: number; timeoutMs?: number; allowedPorts?: number[]; skipDnsLookup?: boolean }): Promise<Response>;
};

export declare const masterApiShield: {
  getCapabilityToken(): string;
  extractTokenFromRequest(req: any): string;
  verifyRequestAuth(req: any, opts?: { fallbackUserId?: string; supabaseUrl?: string; supabaseAnonKey?: string; verifySessionToken?: (t: string) => any }): Promise<{ authenticated: boolean; principalType: string; userId: string | null; email?: string; role: string; sessionId?: string }>;
  isLocalTrustedLoopbackOrigin(req: any): boolean;
  readBoundedBuffer(req: any, maxBytes?: number): Promise<Buffer>;
  readJsonBody(req: any, maxBytes?: number, opts?: { requireJsonContentType?: boolean }): Promise<any>;
  resolveContainedPath(baseDir: string, rawRelPath: string, opts?: { allowRoot?: boolean }): { fullPath: string; cleanRel: string };
  validateFiniteCoords(lat: unknown, lng: unknown): { lat: number; lng: number };
  parseBoundedInt(val: unknown, defaultVal: number, minVal: number, maxVal: number): number;
  sendJson(res: any, statusCode: number, payload: unknown): void;
  sendSecureError(res: any, err: unknown, fallbackCode?: number, contextTag?: string): void;
};

export declare const masterDataShield: {
  pqc: {
    nodeVersion: string;
    opensslVersion: string;
    mlKem768Supported: boolean;
    mlDsa65Supported: boolean;
    x25519Supported: boolean;
    ed25519Supported: boolean;
    hybridModeReady: boolean;
  };
  getOrCreateMasterKey(keyName?: string): Buffer;
  deriveCompartmentKey(masterKey: Buffer, tenantId: string, moduleId: string, purpose?: string): Buffer;
  encryptAes256Gcm(plaintextBuffer: Buffer, keyBuffer: Buffer, aad?: string): Buffer;
  decryptAes256Gcm(envelopeBuffer: Buffer, keyBuffer: Buffer, aad?: string): Buffer;
  sha256Hex(data: Buffer | string): string;
  verifySha256(data: Buffer | string, expectedHex: string): boolean;
};

export declare const masterStorageShield: {
  getCompartmentDir(userId: string, moduleName: string): string;
  scanBufferForThreats(buffer: Buffer | Uint8Array | string, filename?: string, declaredMime?: string, opts?: { allowExecutables?: boolean; allowedExtensions?: string[] }): { clean: boolean; findings: string[]; sha256: string; sizeBytes: number };
  getSafeDownloadHeaders(filename: string, mimeType?: string): Record<string, string>;
  createShare(ownerId: string, input: any): any;
  getSharePublic(token: string): any;
  verifyAndUnlockShare(token: string, passwordAttempt: string, clientKey?: string): { ok: boolean; lockedOut?: boolean; error?: string; share?: any };
  revokeShare(token: string, requesterId: string, isAdmin?: boolean): boolean;
};

export declare const masterSecurityAudit: {
  recordEvent(evt: { actor?: string; module?: string; action: string; severity?: string; outcome?: string; details?: Record<string, unknown> }): any;
  verifyChain(): { valid: boolean; totalEntries: number; brokenAtSeq: number | null; reason?: string; headHash?: string };
  getRecentEntries(limit?: number): any[];
};

export declare const masterThreatDetection: {
  raiseAlert(evt: any): any;
  recordSecuritySignal(sig: any): any;
  trackDownloadActivity(info: { actor: string; sessionId?: string | null; ip?: string; bytesDownloaded?: number }): { anomaly: boolean; contained: boolean; alert?: any };
};

export declare const masterIncidentResponse: {
  getLockdownState(): any;
  triggerEmergencyLockdown(opts: { actor?: string; reason?: string }): any;
  clearEmergencyLockdown(opts: { actor?: string; approvalId?: string | null; requireApproval?: boolean }): any;
};

export declare const masterRecoveryEngine: {
  createVersionedBackup(opts: any): any;
  verifySnapshotIntegrity(snapshotId: string): any;
  restoreSnapshotToDirectory(snapshotId: string, targetDir: string, opts?: { dryRun?: boolean; actor?: string }): any;
  listSnapshots(): any[];
};

export declare const masterSecurityDashboard: any;
