import http from 'http';

function get(path) {
  return new Promise((resolve, reject) => {
    http.get(`http://127.0.0.1:9060${path}`, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => {
        try {
          resolve(JSON.parse(data));
        } catch (e) {
          reject(new Error(`Failed to parse: ${data.slice(0, 100)}`));
        }
      });
    }).on('error', reject);
  });
}

function post(path, body = {}) {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify(body);
    const req = http.request(
      `http://127.0.0.1:9060${path}`,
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
            resolve(JSON.parse(data));
          } catch (e) {
            reject(new Error(`Failed to parse: ${data.slice(0, 100)}`));
          }
        });
      }
    );
    req.on('error', reject);
    req.write(payload);
    req.end();
  });
}

async function runTests() {
  console.log('================================================================');
  console.log(' MASTER RAM: REAL PHYSICAL RAM REDUCTION VERIFICATION SUITE');
  console.log('================================================================\n');

  let passed = 0;
  let failed = 0;

  function assert(condition, message) {
    if (condition) {
      console.log(`✅ [PASS] ${message}`);
      passed++;
    } else {
      console.error(`❌ [FAIL] ${message}`);
      failed++;
    }
  }

  // 1. Real Memory Analysis
  console.log('--- 1. Real Memory Analysis & Process Categorization ---');
  const analysis = await get('/api/ram/real-analysis');
  assert(analysis.ok === true, 'Real Memory Analysis endpoint responds ok');
  assert(analysis.system && analysis.system.totalPhysicalGB > 0, `Total physical RAM detected: ${analysis.system.totalPhysicalGB} GB`);
  assert(analysis.system.usedPhysicalGB > 0, `Used physical RAM: ${analysis.system.usedPhysicalGB} GB (${analysis.system.memoryLoadPercent}%)`);
  assert(analysis.categoryBreakdownMB && analysis.categoryBreakdownMB.Essential > 0, `Essential Windows memory measured: ${analysis.categoryBreakdownMB.Essential} MB`);
  assert(analysis.categoryBreakdownMB.ActiveUser > 0, `Active user applications memory measured: ${analysis.categoryBreakdownMB.ActiveUser} MB`);
  assert(Array.isArray(analysis.topProcesses) && analysis.topProcesses.length > 0, `Top processes enumerated: ${analysis.topProcesses.length}`);
  const top1 = analysis.topProcesses[0];
  assert(top1.workingSetBytes > 0 && top1.sharedWorkingSetBytes !== undefined, `Top process (${top1.name}) includes workingSet (${top1.workingSetMB} MB) and sharedWorkingSet (${top1.sharedWorkingSetMB} MB)`);
  assert(Array.isArray(analysis.candidateBloat), `Candidate bloat/duplicate processes identified: ${analysis.candidateBloat.length}`);

  // 2. Master RAM Self-Optimization
  console.log('\n--- 2. Master RAM Self-Optimization ---');
  const selfOpt = await post('/api/ram/self-optimize');
  assert(selfOpt.ok === true, 'Self-optimization endpoint responds ok');
  assert(selfOpt.daemonRssBeforeMB > 0, `Engine daemon RSS before: ${selfOpt.daemonRssBeforeMB} MB`);
  assert(selfOpt.daemonRssAfterMB > 0, `Engine daemon RSS after: ${selfOpt.daemonRssAfterMB} MB`);
  assert(selfOpt.daemonRssAfterMB < 30, `Engine daemon RSS strictly reduced below 30 MB ceiling: got ${selfOpt.daemonRssAfterMB} MB`);
  assert(selfOpt.ownTrimResult && selfOpt.ownTrimResult.ok === true, 'Win32 native working set trim executed on Master RAM daemon PID');

  // 3. Real Memory Savings Execution (Before and After Verified)
  console.log('\n--- 3. Real Physical Memory Savings Execution (Verified Before & After) ---');
  const savings = await post('/api/ram/real-savings', { targetPct: 60, aggressive: false });
  assert(savings.ok === true, 'Real savings endpoint responds ok');
  assert(savings.measurements && savings.measurements.before && savings.measurements.after, 'Before and after synchronized measurements captured');
  assert(savings.measurements.reclaimed.physicalReclaimedMB >= 0, `Physical RAM reclaimed: ${savings.measurements.reclaimed.physicalReclaimedMB} MB`);
  assert(savings.measurements.breakdown.masterRamSavedMB >= 0, `Master RAM engine memory released: ${savings.measurements.breakdown.masterRamSavedMB} MB`);
  assert(savings.measurements.breakdown.backgroundAppsTrimmedMB >= 0, `Background apps working set trimmed: ${savings.measurements.breakdown.backgroundAppsTrimmedMB} MB`);
  assert(Array.isArray(savings.measurements.processDeltas), `Process deltas tracked: ${savings.measurements.processDeltas.length} processes`);

  // 4. User-Confirmed Process Termination Safety Checks
  console.log('\n--- 4. Process Termination Safety Guards ---');
  const unconfirmed = await post('/api/ram/process/terminate', { pid: 9999, userConfirmed: false });
  assert(unconfirmed.ok === false, 'Rejects termination when userConfirmed is false');
  
  const sysProc = await post('/api/ram/process/terminate', { pid: 4, userConfirmed: true });
  assert(sysProc.ok === false, 'Rejects termination of PID 4 (System)');

  // 5. Adaptive Targets & Inhibitors
  console.log('\n--- 5. Adaptive Targets & Inhibitor Breakdown (30% vs 68%) ---');
  const feas30 = await get('/api/ram/feasibility?targetPct=30');
  assert(feas30.feasibility.isAchievable === false, 'Target 30% correctly flagged as Unachievable');
  assert(Array.isArray(feas30.feasibility.inhibitors) && feas30.feasibility.inhibitors.length > 0, `Inhibitors list returned: ${feas30.feasibility.inhibitors.length} items`);
  assert(feas30.feasibility.inhibitors[0].name.includes('Windows 11 Kernel'), 'First inhibitor identifies immutable Windows 11 Kernel');

  const feas68 = await get('/api/ram/feasibility?targetPct=68');
  assert(feas68.feasibility.isAchievable === true, 'Target 68% correctly validated as Achievable');

  // 6. Stats Integration
  console.log('\n--- 6. Aggregated Stats Integration ---');
  const stats = await get('/stats');
  assert(stats.status === 'online', 'Master RAM daemon status is online');
  assert(stats.lastRealSavingsResult !== undefined, 'Stats includes lastRealSavingsResult');
  assert(stats.lastSelfOptimizationResult !== undefined, 'Stats includes lastSelfOptimizationResult');

  console.log('\n================================================================');
  console.log(` RESULTS: ${passed} Passed, ${failed} Failed`);
  console.log('================================================================');

  if (failed > 0) process.exit(1);
}

runTests().catch((err) => {
  console.error('Test Suite Exception:', err);
  process.exit(1);
});
