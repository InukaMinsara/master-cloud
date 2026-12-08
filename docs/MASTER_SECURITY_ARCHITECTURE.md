# MASTER CLOUD — GODTIER 50-Layer Security Core Architecture

## Design Principles
1. **No Single Point of Failure**: Each of the 10 Master Security Core components operates independently with explicit fail-closed boundaries. If one probe or remote service fails (e.g., offline HIBP check or unreachable Supabase API), the affected control degrades honestly to `PARTIAL` or `FAILED` rather than silently succeeding or crashing sibling shields.
2. **Dual-Runtime Parity**:
   - **Server / Middleware / Daemon Core (`server/security/*.mjs`)**: Enforces network allowlisting, WAF, DNS-resolving SSRF checks, capability/JWT auth, CSPRNG key management (`0o600`), AES-256-GCM + hybrid NIST PQC (`ML-KEM-768`, `ML-DSA-65`), malware/magic-byte validation, tamper-evident hash-chained audit logs, threat/exfiltration correlation, emergency lockdown, and immutable signed recovery snapshots.
   - **Browser Client Core (`src/security/*.ts`)**: Enforces URL/HTML/SVG sanitization, Web Crypto AES-256-GCM authenticated encryption, WebAuthn Passkey & TOTP workflows, upload pre-screening, strict per-user/per-module compartment isolation, and live honest security dashboard queries.
3. **Honest Reporting**: Controls report only `ACTIVE`, `PARTIAL`, `DISABLED`, `NOT CONFIGURED`, or `FAILED` based on live inspection.

---

## Component Responsibilities, Permissions & Interfaces

| # | Component | Module Path | Primary Responsibilities | Permissions / Boundaries | Public Interface |
|---|---|---|---|---|---|
| 1 | **Master Identity Shield** | `server/security/MasterIdentityShield.mjs`, `src/security/MasterIdentityShield.ts` | Zero Trust auth, 15m JWT + rotating refresh tokens, reuse detection, brute-force lockouts, credential-stuffing checks, RFC-6238 TOTP MFA, WebAuthn Passkeys, Device Trust, Multi-Person Admin Approvals | Writes hashed creds & session metadata (`0o600`) only; cannot elevate `role` from email prefix | `authenticateLocalUser`, `issueSession`, `rotateRefreshToken`, `verifyTotpCode`, `registerPasskeyCredential`, `requestCriticalApproval`, `approveCriticalOperation` |
| 2 | **Master Network Shield** | `server/security/MasterNetworkShield.mjs` | CORS origin allowlist, Host header check, WAF request filter, DNS-resolving SSRF block + manual redirect check, token-bucket rate limiter, bot scoring | Network inspection & headers only; no filesystem or DB access | `enforceCorsAndPreflight`, `inspectRequestWaf`, `checkRateLimit`, `detectBotOrAbuse`, `assertSafeExternalUrl`, `safeFetch` |
| 3 | **Master API Shield** | `server/security/MasterApiShield.mjs`, `src/security/MasterApiShield.ts` | Daemon capability token (`timingSafeEqual`), Supabase/session JWT verification, bounded stream reader, canonical path + symlink containment, sanitized errors, HTML/SVG/URL sanitization | Auth/validation barrier; never prints host filesystem paths or raw secrets | `verifyRequestAuth`, `readBoundedBuffer`, `readJsonBody`, `resolveContainedPath`, `sendSecureError`, `sanitizeRichHtml`, `sanitizeSvg`, `sanitizeExternalUrl` |
| 4 | **Master Data Shield** | `server/security/MasterDataShield.mjs`, `src/security/MasterDataShield.ts` | Proven AES-256-GCM authenticated encryption, CSPRNG keys (`0o600`), HKDF-SHA-256 compartment keys, SHA-256 checksums, hybrid PQC (`X25519+ML-KEM-768`, `Ed25519+ML-DSA-65`), buffer zeroization | Key store (`~/.mastercloud/keys`) read/write (`0o600`); never logs raw keys or derives keys from hostname | `getOrCreateMasterKey`, `deriveCompartmentKey`, `encryptAes256Gcm`, `decryptAes256Gcm`, `hybridEncapsulate`, `hybridSign`, `probePqcCapabilities` |
| 5 | **Master Storage Shield** | `server/security/MasterStorageShield.mjs`, `src/security/MasterStorageShield.ts` | Executable blocklists, magic-byte validation, EICAR & webshell scan, safe attachment headers, PBKDF2-SHA-256 share link store, per-user/module compartments | Manages compartments & share metadata; rejects active inline HTML/SVG responses | `scanBufferForThreats`, `getSafeDownloadHeaders`, `getCompartmentDir`, `createShare`, `verifyAndUnlockShare`, `compartmentRegistry.assertAccess` |
| 6 | **Master Threat Detection** | `server/security/MasterThreatDetection.mjs` | Correlates auth failures, WAF hits, SSRF probes, refresh-token reuse, and download exfiltration bursts; auto-contains suspicious sessions | Reads event signals, writes `security-alerts.json`, triggers session revocation hook | `recordSecuritySignal`, `trackDownloadActivity`, `raiseAlert`, `getAlerts`, `acknowledgeAlert` |
| 7 | **Master Incident Response** | `server/security/MasterIncidentResponse.mjs` | Reversible Emergency Security Lockdown, mass session revocation, admin mutation freeze, backup isolation flag, forensic evidence bundle creation | Strictly prohibited from deleting user data or backups; evidence exported read-only (`0o444`) | `triggerEmergencyLockdown`, `clearEmergencyLockdown`, `createIncident`, `preserveIncidentEvidence`, `getLockdownState` |
| 8 | **Master Recovery Engine** | `server/security/MasterRecoveryEngine.mjs` | Encrypted AES-256-GCM versioned snapshots, local WORM (`0o444`) lock, SHA-256 + Ed25519/ML-DSA-65 signed manifests, isolated restore-point verification | Operates on `~/.mastercloud/recovery_vault/`; dry-run/sandbox restore verification | `createVersionedBackup`, `verifySnapshotIntegrity`, `restoreSnapshotToDirectory`, `listSnapshots` |
| 9 | **Master Security Audit** | `server/security/MasterSecurityAudit.mjs` | Hash-chained (`SHA-256` + `HMAC-SHA256`) tamper-evident JSONL security audit ledger and sequential verification engine | Append-only audit stream (`0o600`); chain tamper detection | `recordEvent`, `verifyChain`, `getRecentEntries` |
| 10 | **Master Security Dashboard** | `server/security/MasterSecurityDashboard.mjs`, `src/security/MasterSecurityDashboard.ts` | Live 50-control & 10-component status evaluator, `.env`/config inspector, vulnerability & backup reporting | Read-only evaluator exposing live probes to `/api/security/status` and UI | `assess50Controls`, `inspectEnvAndConfigs`, `fetchLiveSecurityDashboard` |

---

## Post-Quantum Cryptography (PQC) Compatibility Notes
On OpenSSL 3.5+ / Node 25+, `MasterDataShield` probes and enables NIST standardized:
- **ML-KEM-768** (FIPS-203) combined in hybrid mode with **X25519** via **HKDF-SHA-256** (`X25519+ML-KEM-768+AES-256-GCM`).
- **ML-DSA-65** (FIPS-204) combined in hybrid mode with **Ed25519** (`Ed25519+ML-DSA-65`) for signing recovery manifests.

Symmetric bulk encryption continues to use proven **AES-256-GCM** exclusively. When running inside browser Web Crypto or older runtimes where ML-KEM/ML-DSA are unavailable, the hybrid layer degrades transparently to classical ECDH/Ed25519 + AES-256-GCM and reports `hybridModeReady: false`.
