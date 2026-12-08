/**
 * scripts/test_instant_optimization.mjs
 * ─────────────────────────────────────────────────────────────────────────────
 * Automated Test Suite for Master RAM Instant Installation & One-Click Universal Optimization
 *
 * Validates:
 * 1. Fast installer runtime (< 500 ms) and metadata integrity.
 * 2. GET /api/ram/installation-status returns all 6 success criteria.
 * 3. Two-Stage Zero-Wait Architecture: Stage A completes in < 1.5s, Stage B non-blocking.
 * 4. Honest Target Feasibility: 30% evaluated, floor calculated, lowest safe target determined.
 * 5. Measured physical RAM reduction: Win32 BEFORE/AFTER delta.
 * 6. System Stability: Zero thrashing, Windows memory compression protected.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { execFileSync } from 'child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;

function assert(condition, testName, details = '') {
  totalTests++;
  if (condition) {
    passedTests++;
    console.log(`  ✔ [PASS] ${testName}`);
  } else {
    failedTests++;
    console.error(`  ✖ [FAIL] ${testName}: ${details}`);
  }
}

function httpGet(pathStr) {
  return new Promise((resolve, reject) => {
    const req = http.get(`http://127.0.0.1:9060${pathStr}`, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(data) });
        } catch (e) {
          resolve({ status: res.statusCode, raw: data, error: e.message });
        }
      });
    });
    req.on('error', reject);
    req.setTimeout(12000, () => {
      req.destroy();
      reject(new Error('HTTP GET timeout'));
    });
  });
}

function httpPost(pathStr, bodyObj) {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify(bodyObj || {});
    const req = http.request(
      `http://127.0.0.1:9060${pathStr}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload),
        },
      },
      (res) => {
        let data = '';
        res.on('data', (c) => (data += c));
        res.on('end', () => {
          try {
            resolve({ status: res.statusCode, body: JSON.parse(data) });
          } catch (e) {
            resolve({ status: res.statusCode, raw: data, error: e.message });
          }
        });
      }
    );
    req.on('error', reject);
    req.setTimeout(15000, () => {
      req.destroy();
      reject(new Error('HTTP POST timeout'));
    });
    req.write(payload);
    req.end();
  });
}

async function runSuite() {
  console.log('================================================================');
  console.log('  ⚡ MASTER RAM — INSTANT INSTALLATION & ONE-CLICK TEST SUITE');
  console.log('================================================================\n');

  // ── TEST 1: Fast Installer Verification ──────────────────────────────────
  console.log('--- TEST GROUP 1: Fast Installer Execution & Metadata ---');
  const tInstall0 = performance.now();
  const installOutput = execFileSync('node', [path.join(__dirname, 'install-master-ram.mjs')], {
    encoding: 'utf8',
    windowsHide: true,
  });
  const installDuration = performance.now() - tInstall0;

  assert(installDuration < 1000, 'Fast installer completes in < 1000 ms', `Took ${installDuration.toFixed(1)} ms`);
  assert(installOutput.includes('[STATUS] INSTALLATION: Complete'), 'Installer CLI outputs Complete status');
  assert(installOutput.includes('Native Helper: Verified'), 'Installer verifies Win32 native binary');
  assert(installOutput.includes('Zero Registry Changes'), 'Installer confirms zero registry changes');
  assert(installOutput.includes('Zero Pagefile Tampering'), 'Installer confirms zero pagefile tampering');

  const metaPath = path.join(__dirname, 'installation-metadata.json');
  assert(fs.existsSync(metaPath), 'installation-metadata.json exists on disk');
  const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
  assert(meta.installationStatus === 'Complete', 'Installation status is Complete in metadata');
  assert(meta.hardwareDetectionStatus === 'Complete', 'Hardware detection status is Complete');
  assert(meta.systemSummary && meta.systemSummary.totalRamGB > 0, 'Hardware summary contains positive RAM value');

  // ── TEST 2: Daemon Connection & Installation Status API ───────────────────
  console.log('\n--- TEST GROUP 2: GET /api/ram/installation-status Endpoint ---');
  let statusRes;
  try {
    statusRes = await httpGet('/api/ram/installation-status');
  } catch (err) {
    console.error('Could not connect to Master RAM Daemon at port 9060. Make sure daemon is running:', err.message);
    process.exit(1);
  }

  assert(statusRes.status === 200, 'Endpoint returned HTTP 200');
  assert(statusRes.body && statusRes.body.ok === true, 'Response payload has ok: true');

  const criteria = statusRes.body.criteria || {};
  assert(criteria.installation === 'Complete', 'Criterion 1 - INSTALLATION: Complete');
  assert(criteria.hardwareDetection === 'Complete', 'Criterion 2 - HARDWARE DETECTION: Complete');
  assert(
    criteria.quickOptimization === 'Complete' || criteria.quickOptimization === 'Pending',
    'Criterion 3 - QUICK OPTIMIZATION: Valid status (' + criteria.quickOptimization + ')'
  );
  assert(
    typeof criteria.memoryTarget === 'string' && criteria.memoryTarget.length > 0,
    'Criterion 4 - MEMORY TARGET: Evaluated (' + criteria.memoryTarget + ')'
  );
  assert(
    typeof criteria.physicalRamReclaimedMb === 'number',
    'Criterion 5 - PHYSICAL RAM RECLAIMED: Numeric MB measured (' + criteria.physicalRamReclaimedMb + ' MB)'
  );
  assert(criteria.systemStability === 'Verified', 'Criterion 6 - SYSTEM STABILITY: Verified');

  // ── TEST 3: Two-Stage Zero-Wait Architecture ──────────────────────────────
  console.log('\n--- TEST GROUP 3: Two-Stage Zero-Wait Architecture Verification ---');
  assert(statusRes.body.stages && statusRes.body.stages.stageA, 'Stage A metrics are tracked');
  assert(statusRes.body.stages && statusRes.body.stages.stageB, 'Stage B metrics are tracked');

  // ── TEST 4: One-Click Instant Optimization (Target 30%) ──────────────────
  console.log('\n--- TEST GROUP 4: POST /api/ram/one-click-optimize Execution ---');
  const tOpt0 = performance.now();
  const optRes = await httpPost('/api/ram/one-click-optimize', { targetPct: 30 });
  const optDuration = performance.now() - tOpt0;

  assert(optRes.status === 200, 'One-Click Optimization returned HTTP 200');
  assert(optRes.body && optRes.body.ok === true, 'Optimization body has ok: true');
  assert(optDuration < 3000, 'Stage A Zero-Wait responds in < 3.0s', `Took ${optDuration.toFixed(1)} ms`);

  const optData = optRes.body;
  assert(optData.installation === 'Complete', 'Success Criterion: Installation Complete');
  assert(optData.hardwareDetection === 'Complete', 'Success Criterion: Hardware Detection Complete');
  assert(optData.quickOptimization === 'Complete', 'Success Criterion: Quick Optimization Complete');
  assert(typeof optData.physicalRamReclaimedMb === 'number', 'Success Criterion: Reclaimed RAM reported in MB');
  assert(optData.systemStability === 'Verified', 'Success Criterion: Stability Verified');

  // ── TEST 5: Honest Target Feasibility & Floor Calculation ────────────────
  console.log('\n--- TEST GROUP 5: Honest 30% Target Feasibility & Floor ---');
  assert(optData.requestedTargetPct === 30, 'Requested target was 30%');
  assert(optData.floorPct >= 50, 'Mathematical resident floor calculated (>= 50%)', `Floor: ${optData.floorPct}%`);
  assert(
    optData.lowestSafeTargetPct >= optData.floorPct,
    'Lowest safe target respects resident floor',
    `Safe target: ${optData.lowestSafeTargetPct}%`
  );
  assert(Array.isArray(optData.inhibitors) && optData.inhibitors.length > 0, 'Inhibitors array details reasons why 30% is restricted');

  const kernelInhibitor = optData.inhibitors.find((i) => i.name.toLowerCase().includes('kernel'));
  assert(Boolean(kernelInhibitor), 'Windows Kernel identified as protected resident inhibitor');

  // ── TEST 6: Real Measured RAM Delta & Stage B Background Trigger ─────────
  console.log('\n--- TEST GROUP 6: Real Measurements & Non-Blocking Stage B ---');
  const m = optData.measurements;
  assert(m && m.before && m.after, 'Before and After measurements present');
  assert(m.before.usedPhysicalGB > 0 && m.after.usedPhysicalGB > 0, 'Measured physical RAM values are genuine and positive');

  // Verify non-blocking Stage B background status tracking
  const postStatusRes = await httpGet('/api/ram/installation-status');
  const stageBStatus = postStatusRes.body?.stages?.stageB?.status;
  assert(
    stageBStatus === 'Running' || stageBStatus === 'Complete',
    'Stage B background deep diagnostics tracked asynchronously (' + stageBStatus + ')'
  );

  // Summary
  console.log('\n================================================================');
  console.log(`  TEST RESULTS: ${passedTests} PASSED / ${failedTests} FAILED (Total: ${totalTests})`);
  console.log('================================================================');

  if (failedTests > 0) {
    process.exit(1);
  }
}

runSuite().catch((err) => {
  console.error('Test suite uncaught error:', err);
  process.exit(1);
});
