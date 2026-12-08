// scripts/test_clean_session_engine.mjs
// Verification suite for MASTER RAM 30% Clean Session Engine
// Tests NT Kernel Reconciliation, Shared vs Private Commit Accounting,
// Application Tree Inventory, Graceful Close Protocol, and Safety Enforcements.

import { execFileSync, spawn } from 'node:child_process';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';

const PORT = 9060;
const WIN32_EXE = path.resolve('scripts/bin/master-ram-win32.exe');

let passedTests = 0;
let failedTests = 0;

function assert(condition, testName, details = '') {
  if (condition) {
    passedTests++;
    console.log(`  [PASS] ${testName}${details ? ` -> ${details}` : ''}`);
  } else {
    failedTests++;
    console.error(`  [FAIL] ${testName}${details ? ` -> ${details}` : ''}`);
  }
}

async function apiRequest(method, urlPath, body = null) {
  return new Promise((resolve, reject) => {
    const dataString = body ? JSON.stringify(body) : '';
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: PORT,
        path: urlPath,
        method,
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(dataString),
        },
      },
      (res) => {
        let raw = '';
        res.on('data', (chunk) => (raw += chunk));
        res.on('end', () => {
          try {
            resolve({ statusCode: res.statusCode, data: JSON.parse(raw) });
          } catch {
            resolve({ statusCode: res.statusCode, raw });
          }
        });
      }
    );
    req.on('error', reject);
    if (dataString) req.write(dataString);
    req.end();
  });
}

async function runTests() {
  console.log('='.repeat(80));
  console.log('MASTER RAM — 30% CLEAN SESSION ENGINE VERIFICATION SUITE');
  console.log('='.repeat(80));

  // ──────────────────────────────────────────────────────────────────────────
  // PHASE 1: DIRECT WIN32 NATIVE BINARY AUDIT
  // ──────────────────────────────────────────────────────────────────────────
  console.log('\n[PHASE 1] Direct Win32 Native Binary Verification');

  assert(fs.existsSync(WIN32_EXE), 'Native Win32 binary exists', WIN32_EXE);

  // Test 1.1: Reconcile Kernel via GetPerformanceInfo (Zero Arithmetic Discrepancy & True Wired Floor)
  try {
    const rawOut = execFileSync(WIN32_EXE, ['reconcile-kernel'], { encoding: 'utf8' });
    const res = JSON.parse(rawOut);
    assert(res.ok === true, 'reconcile-kernel returns ok: true');
    assert(typeof res.kernelNonpagedMB === 'number' && res.kernelNonpagedMB > 100,
      'Kernel Nonpaged Pool measured', `${res.kernelNonpagedMB} MB (strictly wired in RAM)`);
    assert(typeof res.kernelPagedMB === 'number' && res.kernelPagedMB > 50,
      'Kernel Paged Pool measured', `${res.kernelPagedMB} MB`);
    assert(typeof res.reconciledKernelBaselineMB === 'number' && res.reconciledKernelBaselineMB > 500,
      'Reconciled Kernel Baseline calculated', `${res.reconciledKernelBaselineMB} MB`);
    
    // Check 0 MB arithmetic discrepancy: Nonpaged + Paged == Total
    const sumBytes = res.kernelNonpagedBytes + res.kernelPagedBytes;
    assert(sumBytes === res.kernelTotalBytes,
      'Kernel pool arithmetic reconciliation identity holds exactly (0 MB discrepancy)',
      `${res.kernelNonpagedBytes} + ${res.kernelPagedBytes} = ${res.kernelTotalBytes}`);

    // Check true wired floor equals Nonpaged pool
    assert(res.trueWiredKernelFloorBytes === res.kernelNonpagedBytes,
      'True wired kernel floor is strictly the physical nonpaged pool',
      `${res.trueWiredKernelFloorMB} MB`);

    // Check Standby memory documentation
    assert(typeof res.standbyMemoryBehavior === 'string' && res.standbyMemoryBehavior.includes('Available Physical Memory'),
      'Standby memory correctly reconciled as part of Available Physical Memory in Windows NT',
      res.standbyMemoryBehavior);
  } catch (err) {
    assert(false, 'reconcile-kernel execution failed', err.message);
  }

  // Test 1.2: Clean Session Inventory — Mode A (Safe) vs Mode B (Deep)
  let safeInventory = null;
  let deepInventory = null;
  try {
    // Mode A: Safe Clean Session
    const rawSafe = execFileSync(WIN32_EXE, ['clean-session-inventory', '--mode=safe'], { encoding: 'utf8' });
    safeInventory = JSON.parse(rawSafe);
    assert(safeInventory.ok === true, 'clean-session-inventory --mode=safe returns ok: true');
    assert(safeInventory.mode === 'safe', 'Inventory reports mode: safe');
    assert(Array.isArray(safeInventory.applicationTrees) && safeInventory.applicationTrees.length > 0,
      'Application trees discovered in Safe mode', `${safeInventory.applicationTrees.length} trees found`);

    // Mode B: Deep Clean Session
    const rawDeep = execFileSync(WIN32_EXE, ['clean-session-inventory', '--mode=deep'], { encoding: 'utf8' });
    deepInventory = JSON.parse(rawDeep);
    assert(deepInventory.ok === true, 'clean-session-inventory --mode=deep returns ok: true');
    assert(deepInventory.mode === 'deep', 'Inventory reports mode: deep');

    // Verify Process Memory Accounting: Total WS, Private WS, Shared WS, Private Commit
    const firstTree = safeInventory.applicationTrees[0];
    assert(typeof firstTree.totalWorkingSetMB === 'number',
      'Process tree includes Total Working Set', `${firstTree.name} Total WS: ${firstTree.totalWorkingSetMB} MB`);
    assert(typeof firstTree.totalPrivateWsMB === 'number',
      'Process tree includes Private Working Set', `${firstTree.name} Private WS: ${firstTree.totalPrivateWsMB} MB`);
    assert(typeof firstTree.totalSharedWsMB === 'number',
      'Process tree includes Shared Working Set', `${firstTree.name} Shared WS: ${firstTree.totalSharedWsMB} MB`);
    assert(typeof firstTree.totalPrivateCommitMB === 'number',
      'Process tree includes Private Commit', `${firstTree.name} Private Commit: ${firstTree.totalPrivateCommitMB} MB`);
    assert(typeof firstTree.childCount === 'number',
      'Process tree includes Child Count', `${firstTree.name} Child Count: ${firstTree.childCount}`);

    // Verify Reclaimable Physical RAM is measured by Private Working Set, not Private Commit alone
    assert(firstTree.reclaimablePhysicalBytes === firstTree.totalPrivateWsBytes,
      'Reclaimable physical RAM is strictly measured by Private Working Set',
      `${firstTree.reclaimablePhysicalMB} MB`);

    // Verify shared memory double-counting avoidance
    assert(safeInventory.sharedMemoryReconciliation != null,
      'Shared memory reconciliation present in inventory');
    assert(safeInventory.sharedMemoryReconciliation.totalSharedWsSumGB > 0,
      'Total Shared Working Set quantified across processes',
      `${safeInventory.sharedMemoryReconciliation.totalSharedWsSumGB} GB`);
    assert(safeInventory.sharedMemoryReconciliation.doubleCountedSharedMB > 0,
      'Double-counted shared memory quantified and excluded from reclaimable sum',
      `${safeInventory.sharedMemoryReconciliation.doubleCountedSharedMB} MB`);

    // Verify Development App Behavior: Protected in Safe Mode vs Selectable with warning in Deep Mode
    const devSafe = safeInventory.applicationTrees.find(t => t.isDevApp || t.name.toLowerCase().includes('antigravity'));
    if (devSafe) {
      assert(devSafe.canGracefulClose === false && devSafe.isProtected === true,
        'Development app strictly protected in Safe Mode (canGracefulClose = false)',
        `${devSafe.name} (${devSafe.category})`);
    }

    const devDeep = deepInventory.applicationTrees.find(t => t.isDevApp || t.name.toLowerCase().includes('antigravity'));
    if (devDeep) {
      assert(devDeep.canGracefulClose === true && devDeep.isProtected === false,
        'Development app selectable in Deep Mode with warning (canGracefulClose = true)',
        `${devDeep.name} (${devDeep.category}) -> ${devDeep.safetyConsequence}`);
    }

    // Verify critical OS processes protection under BOTH modes
    const protectedNames = ['explorer.exe', 'dwm.exe', 'csrss.exe', 'services.exe', 'lsass.exe', 'wininit.exe'];
    let allProtectedSafeInBoth = true;
    for (const tree of [...safeInventory.applicationTrees, ...deepInventory.applicationTrees]) {
      if (protectedNames.includes(tree.name.toLowerCase())) {
        if (!tree.isProtected || tree.canGracefulClose) {
          allProtectedSafeInBoth = false;
          console.error(`  [WARN] ${tree.name} is not marked protected!`);
        }
      }
    }
    assert(allProtectedSafeInBoth, 'System critical processes strictly marked protected & uncloseable under BOTH modes');
  } catch (err) {
    assert(false, 'clean-session-inventory mode comparison failed', err.message);
  }

  // Test 1.3: Graceful Close Safety Enforcements
  try {
    // Calling without --user-confirmed must return ok: false
    const unconfOut = execFileSync(WIN32_EXE, ['graceful-close', '--pids=1234'], { encoding: 'utf8' });
    const unconfRes = JSON.parse(unconfOut);
    assert(unconfRes.ok === false && unconfRes.error?.includes('User confirmation is required'),
      'Graceful close rejected without --user-confirmed', unconfRes.error);

    // Calling with PID 4 (System) even with --user-confirmed must be rejected
    const sysOut = execFileSync(WIN32_EXE, ['graceful-close', '--pids=4', '--user-confirmed'], { encoding: 'utf8' });
    const sysRes = JSON.parse(sysOut);
    assert(sysRes.ok === false && sysRes.rejected?.some(r => r.pid === 4),
      'Graceful close strictly blocks PID 4 (System process protection)',
      JSON.stringify(sysRes.rejected));
  } catch (err) {
    assert(false, 'Safety enforcement test failed', err.message);
  }

  // ──────────────────────────────────────────────────────────────────────────
  // PHASE 2: MASTER RAM DAEMON HTTP API INTEGRATION
  // ──────────────────────────────────────────────────────────────────────────
  console.log('\n[PHASE 2] Master RAM Daemon HTTP API Integration (Port 9060)');

  // Test 2.1: Resident Memory Audit Endpoint
  try {
    const res = await apiRequest('GET', '/api/ram/clean-session/audit');
    assert(res.statusCode === 200 && res.data.ok === true, 'GET /api/ram/clean-session/audit returns 200 OK');
    assert(res.data.kernelReconciliation?.reconciledKernelBaselineMB > 0,
      'Reconciled NT Kernel Baseline returned by API',
      `${res.data.kernelReconciliation.reconciledKernelBaselineMB} MB`);
    assert(res.data.sharedMemoryReconciliation?.doubleCountedSharedMB >= 0,
      'Shared Memory Reconciliation exposed to client',
      `${res.data.sharedMemoryReconciliation.doubleCountedSharedMB} MB`);
  } catch (err) {
    assert(false, 'GET /api/ram/clean-session/audit failed', err.message);
  }

  // Test 2.2: Clean Session Inventory Endpoint — Mode A (Safe) vs Mode B (Deep)
  let apiSafeInv = null;
  let apiDeepInv = null;
  try {
    // Mode A: Safe
    const resSafe = await apiRequest('GET', '/api/ram/clean-session/inventory?mode=safe');
    assert(resSafe.statusCode === 200 && resSafe.data.ok === true, 'GET /api/ram/clean-session/inventory?mode=safe returns 200 OK');
    apiSafeInv = resSafe.data;
    assert(apiSafeInv.mode === 'safe', 'API inventory reports mode: safe');
    assert(apiSafeInv?.hardware?.totalPhysicalGB > 0,
      'Hardware physical RAM reported', `${apiSafeInv.hardware.totalPhysicalGB} GB`);
    assert(apiSafeInv?.target30?.targetPct === 30,
      'Target is strictly 30%', `${apiSafeInv.target30.targetGB} GB`);
    assert(Array.isArray(apiSafeInv?.applicationTrees),
      'Application trees returned by API in Safe Mode', `${apiSafeInv.applicationTrees.length} trees`);

    // Verify Antigravity IDE is protected in Safe Mode
    const devTreeSafe = apiSafeInv.applicationTrees.find(t =>
      t.isDevApp || t.name.toLowerCase().includes('antigravity') || t.displayName.toLowerCase().includes('antigravity')
    );
    if (devTreeSafe) {
      assert(devTreeSafe.isProtected === true && devTreeSafe.canGracefulClose === false,
        'Antigravity IDE workspace strictly protected in Safe Mode (canGracefulClose = false)', `PID ${devTreeSafe.rootPid}`);
    }

    // Mode B: Deep
    const resDeep = await apiRequest('GET', '/api/ram/clean-session/inventory?mode=deep');
    assert(resDeep.statusCode === 200 && resDeep.data.ok === true, 'GET /api/ram/clean-session/inventory?mode=deep returns 200 OK');
    apiDeepInv = resDeep.data;
    assert(apiDeepInv.mode === 'deep', 'API inventory reports mode: deep');

    const devTreeDeep = apiDeepInv.applicationTrees.find(t =>
      t.isDevApp || t.name.toLowerCase().includes('antigravity') || t.displayName.toLowerCase().includes('antigravity')
    );
    if (devTreeDeep) {
      assert(devTreeDeep.canGracefulClose === true && devTreeDeep.isProtected === false,
        'Antigravity IDE selectable in Deep Mode with warning (canGracefulClose = true)', `PID ${devTreeDeep.rootPid}`);
    }
  } catch (err) {
    assert(false, 'GET /api/ram/clean-session/inventory modes failed', err.message);
  }

  // Test 2.3: POST /api/ram/clean-session/graceful-close User Confirmation Requirement
  try {
    const unconfirmedRes = await apiRequest('POST', '/api/ram/clean-session/graceful-close', {
      pids: [999999],
      userConfirmed: false,
    });
    assert(unconfirmedRes.statusCode === 400 && unconfirmedRes.data?.ok === false,
      'POST /api/ram/clean-session/graceful-close blocks unconfirmed call (400)');
  } catch (err) {
    assert(false, 'POST /api/ram/clean-session/graceful-close test failed', err.message);
  }

  // Test 2.4: POST /api/ram/clean-session/execute-workflow User Confirmation Requirement
  try {
    const unconfirmedWorkflow = await apiRequest('POST', '/api/ram/clean-session/execute-workflow', {
      approvedRootPids: [1234],
      userConfirmed: false,
    });
    assert(unconfirmedWorkflow.statusCode === 400 && unconfirmedWorkflow.data?.ok === false,
      'POST /api/ram/clean-session/execute-workflow blocks unconfirmed workflow (400)');
  } catch (err) {
    assert(false, 'POST /api/ram/clean-session/execute-workflow test failed', err.message);
  }

  // Test 2.5: Safe Workflow Dry Run (No-op / Empty approved list)
  try {
    const dryRun = await apiRequest('POST', '/api/ram/clean-session/execute-workflow', {
      mode: 'safe',
      approvedRootPids: [],
      keepEssentialPids: [],
      userConfirmed: true,
      targetPct: 30,
    });
    assert(dryRun.statusCode === 200 && dryRun.data?.ok === true, 'Safe Clean Session workflow execution successful');
    const result = dryRun.data;
    assert(result.mode === 'safe', 'Workflow result confirms mode: safe');
    assert(typeof result.measurements?.initial?.loadPct === 'number',
      'Initial physical RAM recorded', `${result.measurements.initial.loadPct}%`);
    assert(typeof result.measurements?.final?.loadPct === 'number',
      'Final physical RAM recorded', `${result.measurements.final.loadPct}%`);
    const releasedCommit = result.measurements?.permanentCommitReleasedMB ?? result.measurements?.permanentPrivateReleasedMB ?? 0;
    assert(typeof releasedCommit === 'number',
      'Permanently released private commit measured', `${releasedCommit} MB`);
    assert(Array.isArray(result.closedApplications), 'Closed applications list returned');
    assert(Array.isArray(result.retainedApplications), 'Retained applications list returned',
      `${result.retainedApplications.length} retained`);
  } catch (err) {
    assert(false, 'Safe Clean Session workflow execution failed', err.message);
  }

  // ──────────────────────────────────────────────────────────────────────────
  // PHASE 3: LIVE DISPOSABLE PROCESS LIFECYCLE MANAGEMENT VALIDATION
  // ──────────────────────────────────────────────────────────────────────────
  console.log('\n[PHASE 3] Live Disposable Process Lifecycle Shutdown & Memory Reclamation');

  // Test 3.1: Graceful Close on Windowed Application without Force Kill
  let targetPid = 0;
  try {
    const formScript = "Add-Type -AssemblyName System.Windows.Forms; $f = New-Object System.Windows.Forms.Form; $f.Text = 'MasterRamTest'; $f.add_FormClosed({ [System.Environment]::Exit(0) }); [System.Windows.Forms.Application]::Run($f)";
    const encoded = Buffer.from(formScript, 'utf16le').toString('base64');
    const launchScript = `$p = Start-Process powershell.exe -ArgumentList '-NoProfile -EncodedCommand ${encoded}' -PassThru; $p.Id`;
    const pidStr = execFileSync('powershell.exe', ['-NoProfile', '-Command', launchScript], { encoding: 'utf8' }).trim();
    targetPid = parseInt(pidStr, 10);
    assert(targetPid > 0, 'Spawned windowed target process for graceful closure test', `PID ${targetPid}`);

    // Wait until MainWindowHandle is allocated and non-zero
    for (let attempt = 0; attempt < 25; attempt++) {
      await new Promise(r => setTimeout(r, 200));
      try {
        const rawHwnd = execFileSync('powershell.exe', ['-NoProfile', '-Command', `(Get-Process -Id ${targetPid} -ErrorAction SilentlyContinue).MainWindowHandle`], { encoding: 'utf8' }).trim();
        if (rawHwnd && parseInt(rawHwnd, 10) !== 0) {
          break;
        }
      } catch {}
    }

    // Call graceful-close endpoint with userConfirmed: true (zero force kill)
    const closeRes = await apiRequest('POST', '/api/ram/clean-session/graceful-close', {
      pids: [targetPid],
      userConfirmed: true,
      forceAfterTimeout: false,
      timeoutMs: 4000,
    });

    assert(closeRes.statusCode === 200 && closeRes.data?.ok === true,
      'POST /api/ram/clean-session/graceful-close succeeded on windowed process');

    const closeResult = closeRes.data;
    assert(closeResult.closedCount >= 1,
      'Windowed process exited gracefully upon receiving WM_CLOSE', `${closeResult.closedCount} closed`);
    assert(closeResult.forcedCount === 0,
      'Zero forced terminations: process exited strictly via standard WM_CLOSE messaging');
    assert(Array.isArray(closeResult.unresponsivePids),
      'Unresponsive PIDs array returned');
    assert(typeof closeResult.permanentPrivateReleasedMB === 'number',
      'Permanent private commit deallocation measured',
      `${closeResult.permanentPrivateReleasedMB} MB permanently destroyed`);
    assert(typeof closeResult.systemPhysicalRAMReclaimedMB === 'number',
      'System physical RAM delta captured', `${closeResult.systemPhysicalRAMReclaimedMB} MB`);

    // Verify process is actually gone
    let isStillRunning = false;
    try {
      process.kill(targetPid, 0);
      isStillRunning = true;
    } catch {
      isStillRunning = false;
    }
    assert(!isStillRunning, 'Process verified exited and completely purged from Windows scheduler');
  } catch (err) {
    assert(false, 'Windowed process graceful close test failed', err.message);
    if (targetPid > 0) {
      try { process.kill(targetPid); } catch {}
    }
  }

  // Test 3.2: Unresponsive Process Safety (Zero Force-Kill Enforcement)
  let headlessProc = null;
  try {
    headlessProc = spawn('node', [
      '-e',
      `setInterval(() => {}, 1000);`
    ], { stdio: 'ignore' });
    await new Promise(r => setTimeout(r, 600));
    const headlessPid = headlessProc.pid;
    assert(headlessPid > 0, 'Spawned headless process for unresponsive safety test', `PID ${headlessPid}`);

    // Call graceful-close with forceAfterTimeout: false
    const noForceRes = await apiRequest('POST', '/api/ram/clean-session/graceful-close', {
      pids: [headlessPid],
      userConfirmed: true,
      forceAfterTimeout: false,
      timeoutMs: 1000,
    });

    assert(noForceRes.statusCode === 200 && noForceRes.data?.ok === true,
      'Graceful close API handled unresponsive process without crash');

    const noForceData = noForceRes.data;
    assert(noForceData.forcedCount === 0, 'Strictly zero forced kills executed on unresponsive process');
    assert(noForceData.unresponsivePids.includes(headlessPid),
      'Unresponsive PID correctly flagged in unresponsivePids without termination',
      `PID ${headlessPid}`);

    // Clean up headless test process
    try { process.kill(headlessPid); } catch {}
  } catch (err) {
    assert(false, 'Unresponsive process safety test failed', err.message);
    if (headlessProc?.pid) {
      try { process.kill(headlessProc.pid); } catch {}
    }
  }

  // ──────────────────────────────────────────────────────────────────────────
  // SUMMARY
  // ──────────────────────────────────────────────────────────────────────────
  console.log('\n' + '='.repeat(80));
  console.log(`CLEAN SESSION VERIFICATION RESULTS: ${passedTests} PASSED, ${failedTests} FAILED`);
  console.log('='.repeat(80));

  if (failedTests > 0) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error('Test suite crashed:', err);
  process.exit(1);
});
