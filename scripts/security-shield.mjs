#!/usr/bin/env node
/**
 * MASTER CLOUD ZERO-LEAK SECURITY SHIELD
 * ─────────────────────────────────────────────────────────────────────────────
 * Uncompromising Pre-Commit & Codebase Security Firewall
 * Blocks accidental credential, secret, or private key commits before they
 * ever reach Git or the remote repository.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

// Regex rules for high-risk credentials
const SECRET_PATTERNS = [
  {
    id: 'TELEGRAM_BOT_TOKEN',
    name: 'Telegram Bot API Token',
    regex: /\b\d{8,11}:[A-Za-z0-9_-]{35}\b/g,
    description: 'Direct bot access credential from @BotFather'
  },
  {
    id: 'GOOGLE_API_KEY',
    name: 'Google / Gemini API Key',
    regex: /\bAIza[0-9A-Za-z\-_]{35}\b/g,
    description: 'Exposed Google Cloud / Gemini API key'
  },
  {
    id: 'GITHUB_PAT',
    name: 'GitHub Personal Access Token',
    regex: /\b(ghp_[a-zA-Z0-9]{36}|github_pat_[a-zA-Z0-9]{82})\b/g,
    description: 'GitHub Personal Access Token'
  },
  {
    id: 'AWS_ACCESS_KEY',
    name: 'AWS Access Key ID',
    regex: /\bAKIA[0-9A-Z]{16}\b/g,
    description: 'Amazon Web Services programmatic access key'
  },
  {
    id: 'PRIVATE_KEY',
    name: 'RSA / EC / OPENSSH Private Key',
    regex: /-----BEGIN (?:[A-Z ]+)?PRIVATE KEY-----/g,
    description: 'Cryptographic private key block'
  },
  {
    id: 'GENERIC_SECRET_ASSIGNMENT',
    name: 'Hardcoded Secret Assignment',
    regex: /(?:botToken|apiSecret|secretKey|serviceRoleKey)\s*[:=]\s*['"][a-zA-Z0-9_\-]{32,}['"]/gi,
    description: 'Direct variable assignment of high-entropy secrets'
  },
  {
    id: 'HARDCODED_PASSWORD_LITERAL',
    name: 'Hardcoded Backdoor Credential',
    regex: /(?:arduino2024|mastercloud10tb)/gi,
    description: 'Hardcoded default/admin password literal prohibited by Zero Trust policy'
  }
];

// Files and paths explicitly ignored by scanner
const IGNORED_PATHS = [
  '.git',
  'node_modules',
  'dist',
  'build',
  'backups',
  'backups_master_ram_pre_redesign',
  '.env.example',
  'package-lock.json',
  'expressions.txt',
  'scripts/security-shield.mjs',
  'docs/MASTER_SECURITY_ARCHITECTURE.md',
  'tests/security',
];

function isIgnored(filePath) {
  const norm = filePath.replace(/\\/g, '/');
  return IGNORED_PATHS.some(ignored => norm.includes(ignored) || norm.endsWith(ignored));
}

function getFilesToScan(scanAll = false) {
  try {
    if (scanAll) {
      const output = execSync('git ls-files', { cwd: REPO_ROOT, encoding: 'utf-8' });
      return output.split(/\r?\n/).filter(Boolean);
    } else {
      // Staged files only
      const output = execSync('git diff --cached --name-only --diff-filter=ACM', { cwd: REPO_ROOT, encoding: 'utf-8' });
      const staged = output.split(/\r?\n/).filter(Boolean);
      if (staged.length === 0) {
        // If nothing staged, scan files modified in working tree
        const wtOutput = execSync('git diff --name-only --diff-filter=ACM', { cwd: REPO_ROOT, encoding: 'utf-8' });
        return wtOutput.split(/\r?\n/).filter(Boolean);
      }
      return staged;
    }
  } catch {
    return [];
  }
}

export function runSecurityShieldAudit(scanAll = false) {
  console.log('\n\x1b[36m╔══════════════════════════════════════════════════════════════════╗\x1b[0m');
  console.log('\x1b[36m║     🛡️  MASTER CLOUD ZERO-LEAK SECURITY FIREWALL ACTIVE 🛡️        ║\x1b[0m');
  console.log('\x1b[36m╚══════════════════════════════════════════════════════════════════╝\x1b[0m\n');

  const files = getFilesToScan(scanAll);
  if (files.length === 0) {
    console.log('\x1b[32m✔ No relevant staged/tracked files to scan.\x1b[0m\n');
    return { ok: true, violations: [] };
  }

  const violations = [];

  for (const relPath of files) {
    if (isIgnored(relPath)) continue;

    // Check if committing raw .env file
    const baseName = path.basename(relPath);
    if (/^\.env(\.[a-zA-Z0-9]+)?$/.test(baseName) && baseName !== '.env.example') {
      violations.push({
        file: relPath,
        line: 1,
        rule: 'BLOCKED_ENV_FILE',
        name: 'Prohibited Environment File',
        preview: baseName,
        description: 'Raw .env files MUST NEVER be committed to Git. Put secrets in local uncommitted .env.'
      });
      continue;
    }

    const fullPath = path.resolve(REPO_ROOT, relPath);
    if (!fs.existsSync(fullPath)) continue;

    try {
      const stat = fs.statSync(fullPath);
      if (stat.size > 2 * 1024 * 1024) continue; // Skip huge binaries
      const content = fs.readFileSync(fullPath, 'utf-8');
      const lines = content.split(/\r?\n/);

      lines.forEach((lineText, idx) => {
        for (const pattern of SECRET_PATTERNS) {
          pattern.regex.lastIndex = 0;
          const match = pattern.regex.exec(lineText);
          if (match) {
            // Mask middle of match for secure logging
            const raw = match[0];
            const masked = raw.length > 8
              ? `${raw.slice(0, 4)}••••••••${raw.slice(-4)}`
              : '••••••••';

            violations.push({
              file: relPath,
              line: idx + 1,
              rule: pattern.id,
              name: pattern.name,
              preview: masked,
              description: pattern.description
            });
          }
        }
      });
    } catch {
      // binary or unreadable file
    }
  }

  if (violations.length > 0) {
    console.log('\x1b[31m⛔ CRITICAL SECURITY BREACH PREVENTED BY MASTER CLOUD SHIELD! ⛔\x1b[0m\n');
    console.log(`Found \x1b[31m${violations.length} exposed credential(s)\x1b[0m in files scheduled for commit:\n`);

    violations.forEach((v, i) => {
      console.log(` \x1b[31m[${i + 1}]\x1b[0m \x1b[33m${v.file}:${v.line}\x1b[0m — \x1b[1m${v.name}\x1b[0m`);
      console.log(`     Secret Preview: \x1b[35m${v.preview}\x1b[0m`);
      console.log(`     Reason: ${v.description}`);
      console.log('');
    });

    console.log('\x1b[31mCOMMIT ABORTED. Git will not allow secrets to be pushed.\x1b[0m');
    console.log('\x1b[36m👉 HOW TO RESOLVE:\x1b[0m');
    console.log('   1. Move sensitive credentials into your local .env file.');
    console.log('   2. Reference them via import.meta.env.VITE_* or process.env.*');
    console.log('   3. Re-run git commit.\n');
    return { ok: false, violations };
  }

  console.log(`\x1b[32m✔ ZERO LEAKS DETECTED across ${files.length} inspected file(s).\x1b[0m`);
  console.log('\x1b[32m✔ Codebase is completely clean and audit-ready.\x1b[0m\n');
  return { ok: true, violations: [] };
}

export function checkEnvViteSecretKeys() {
  const warnings = [];
  for (const fname of ['.env', '.env.local']) {
    const fpath = path.join(REPO_ROOT, fname);
    if (!fs.existsSync(fpath)) continue;
    try {
      const lines = fs.readFileSync(fpath, 'utf8').split(/\r?\n/);
      lines.forEach((raw, idx) => {
        const t = raw.trim();
        if (!t || t.startsWith('#') || !t.includes('=')) return;
        const eq = t.indexOf('=');
        const k = t.slice(0, eq).trim();
        const v = t.slice(eq + 1).trim();
        if (v && /^VITE_.*(SECRET|TOKEN|PRIVATE_KEY|PASSWORD)/i.test(k)) {
          warnings.push({ file: fname, line: idx + 1, key: k });
        }
      });
    } catch {}
  }
  return warnings;
}

export function generateCycloneDxSbom() {
  const lockPath = path.join(REPO_ROOT, 'package-lock.json');
  const pkgPath = path.join(REPO_ROOT, 'package.json');
  if (!fs.existsSync(pkgPath)) return null;
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  const lock = fs.existsSync(lockPath) ? JSON.parse(fs.readFileSync(lockPath, 'utf8')) : { packages: {} };
  const components = [];
  for (const [pkgKey, meta] of Object.entries(lock.packages || {})) {
    if (!pkgKey || !pkgKey.startsWith('node_modules/')) continue;
    const name = pkgKey.replace(/^.*node_modules\//, '');
    components.push({
      type: 'library',
      name,
      version: meta.version || 'unknown',
      purl: `pkg:npm/${encodeURIComponent(name)}@${meta.version || 'unknown'}`,
      scope: meta.dev ? 'optional' : 'required',
    });
  }
  const sbom = {
    bomFormat: 'CycloneDX',
    specVersion: '1.5',
    version: 1,
    metadata: {
      timestamp: new Date().toISOString(),
      component: { type: 'application', name: pkg.name || 'master-cloud', version: pkg.version || '1.0.0' },
    },
    components,
  };
  const outPath = path.join(REPO_ROOT, 'docs', 'security-sbom.cdx.json');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(sbom, null, 2), 'utf8');
  return { outPath, count: components.length };
}

// CLI entry point
const isAll = process.argv.includes('--all');
const wantSbom = process.argv.includes('--sbom');
const result = runSecurityShieldAudit(isAll);
const envWarnings = checkEnvViteSecretKeys();
if (envWarnings.length > 0) {
  console.log('\x1b[33m⚠️  LOCAL .env HYGIENE WARNINGS (Server-only secret keys must not carry VITE_ prefix):\x1b[0m');
  for (const w of envWarnings) {
    console.log(`   - ${w.file}:${w.line} (${w.key}) — rename off VITE_ prefix & rotate secret.`);
  }
  console.log('');
}
if (wantSbom) {
  const sbomInfo = generateCycloneDxSbom();
  if (sbomInfo) console.log(`\x1b[32m✔ Generated CycloneDX SBOM (${sbomInfo.count} packages) -> ${sbomInfo.outPath}\x1b[0m`);
}
if (!result.ok) {
  process.exit(1);
} else {
  process.exit(0);
}
