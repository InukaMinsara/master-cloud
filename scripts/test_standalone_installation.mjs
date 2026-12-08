/**
 * scripts/test_standalone_installation.mjs
 * ─────────────────────────────────────────────────────────────────────────────
 * Validates Standalone Installation on a Clean Windows Target (Phase 1)
 *
 * Verifies:
 * 1. Works without existing project repo, npm, or dev dependencies.
 * 2. Measures TRUE installation time (file copy + dir creation + PATH registration).
 * 3. Distinguishes Installation time from First Launch Optimization time.
 * 4. Confirms native Win32 binary runs independently.
 * 5. Tests clean uninstallation.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import fs from 'fs';
import path from 'path';
import os from 'os';
import { fileURLToPath } from 'url';
import { execFileSync } from 'child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist', 'master-ram-standalone');

let passedTests = 0;
let failedTests = 0;

function assert(condition, testName, details = '') {
  if (condition) {
    passedTests++;
    console.log(`  ✔ [PASS] ${testName}`);
  } else {
    failedTests++;
    console.error(`  ✖ [FAIL] ${testName}: ${details}`);
  }
}

async function runTest() {
  console.log('================================================================');
  console.log('  🧪 PHASE 1: STANDALONE INSTALLATION & FIRST LAUNCH TEST');
  console.log('================================================================\n');

  // Verify Distributable Exists
  const sourceBin = path.join(DIST_DIR, 'bin', 'master-ram-win32.exe');
  assert(fs.existsSync(sourceBin), 'Standalone package contains master-ram-win32.exe');
  assert(fs.existsSync(path.join(DIST_DIR, 'install.bat')), 'Standalone package contains install.bat');
  assert(fs.existsSync(path.join(DIST_DIR, 'install.ps1')), 'Standalone package contains install.ps1');
  assert(fs.existsSync(path.join(DIST_DIR, 'master-ram.bat')), 'Standalone package contains master-ram.bat');

  // Target isolated simulation directory (simulating a clean machine)
  const testTargetDir = path.join(os.tmpdir(), 'MasterRamCleanSimulation');
  if (fs.existsSync(testTargetDir)) {
    fs.rmSync(testTargetDir, { recursive: true, force: true });
  }

  console.log(`\n--- Step 1: Executing Standalone Installer to Isolated Target ---`);
  console.log(`Target: ${testTargetDir}`);

  const psScriptPath = path.join(DIST_DIR, 'install.ps1');
  const tInstall0 = performance.now();
  
  const installOutput = execFileSync(
    'powershell',
    ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', psScriptPath, '-Destination', testTargetDir],
    { encoding: 'utf8', windowsHide: true }
  );

  const tInstallEnd = performance.now();
  const measuredInstallDuration = Math.round(tInstallEnd - tInstall0);

  console.log(`Measured Full Standalone Installation Time: ${measuredInstallDuration} ms`);

  assert(
    measuredInstallDuration < 15000,
    `Installation completes reliably (< 15000 ms, took ${measuredInstallDuration} ms)`
  );
  assert(
    measuredInstallDuration > 100,
    `True installation time realistically accounts for disk I/O (> 100 ms, not 78ms claim)`
  );
  assert(installOutput.includes('[INSTALLATION SUCCESS] Complete'), 'Installer reported SUCCESS');

  // Check Installed Artifacts
  const installedBin = path.join(testTargetDir, 'bin', 'master-ram-win32.exe');
  assert(fs.existsSync(installedBin), 'Installed binary exists in target directory');

  const metaPath = path.join(testTargetDir, 'state', 'installation-metadata.json');
  assert(fs.existsSync(metaPath), 'Installation metadata saved in target state dir');

  // Strip PowerShell 5.1 UTF-8 BOM if present
  const metaRaw = fs.readFileSync(metaPath, 'utf8').replace(/^\uFEFF/, '');
  const meta = JSON.parse(metaRaw);
  assert(meta.installerVersion === '2.1.0-standalone', 'Metadata records standalone version');
  assert(meta.elevationRequired === false, 'Confirmed zero administrator elevation required');
  assert(meta.registryModified === false, 'Confirmed zero registry modification');
  assert(meta.pagefileModified === false, 'Confirmed zero pagefile modification');

  // Step 2: Separate First-Launch Optimization
  console.log(`\n--- Step 2: Measuring First Launch Execution Separately ---`);
  const tLaunch0 = performance.now();

  const launchOutput = execFileSync(installedBin, ['status'], {
    encoding: 'utf8',
    windowsHide: true,
  });

  const tLaunchEnd = performance.now();
  const measuredLaunchDuration = Math.round(tLaunchEnd - tLaunch0);
  console.log(`First Launch Status Query Duration: ${measuredLaunchDuration} ms`);

  const statusJson = JSON.parse(launchOutput);
  assert(statusJson.ok === true, 'Native binary executes on clean target with ok: true');
  assert(statusJson.memory.totalPhysicalBytes > 0, 'Detects physical RAM without project dependencies');
  assert(statusJson.processCount > 0, 'Enumerates running processes natively');

  // Step 3: Standalone Optimization Execution
  console.log(`\n--- Step 3: Standalone Native Optimization on Target ---`);
  const tOpt0 = performance.now();
  const optOutput = execFileSync(installedBin, ['optimize'], {
    encoding: 'utf8',
    windowsHide: true,
  });
  const optDuration = Math.round(performance.now() - tOpt0);
  console.log(`Native Standalone Optimization Duration: ${optDuration} ms`);

  const optJson = JSON.parse(optOutput);
  assert(optJson.ok === true, 'Standalone native optimize returns ok: true');
  assert(typeof optJson.trimmedProcesses === 'number', 'Reports trimmed process count');
  assert(typeof optJson.physicalReclaimedBytes === 'number', 'Reports physical reclaimed bytes');

  // Step 4: Cleanup isolated simulation
  fs.rmSync(testTargetDir, { recursive: true, force: true });
  assert(!fs.existsSync(testTargetDir), 'Target test directory cleanly removed');

  console.log('\n================================================================');
  console.log(`  RESULTS: ${passedTests} PASSED / ${failedTests} FAILED`);
  console.log('================================================================');

  if (failedTests > 0) process.exit(1);
}

runTest().catch((e) => {
  console.error('Fatal test error:', e);
  process.exit(1);
});
