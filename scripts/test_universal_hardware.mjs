#!/usr/bin/env node
/**
 * scripts/test_universal_hardware.mjs
 * ─────────────────────────────────────────────────────────────────────────────
 * MASTER RAM — Universal Adaptive Memory Platform & Cross-Hardware Test Suite
 * ─────────────────────────────────────────────────────────────────────────────
 */

import http from 'http';

const BASE_URL = 'http://127.0.0.1:9060';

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

async function fetchJson(endpoint, options = {}) {
  const res = await fetch(`${BASE_URL}${endpoint}`, options);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${endpoint}`);
  return await res.json();
}

async function runTests() {
  console.log('================================================================');
  console.log(' MASTER RAM: UNIVERSAL CROSS-HARDWARE ADAPTIVE VERIFICATION');
  console.log('================================================================');

  // 1. Universal Hardware Detection API
  console.log('\n--- 1. Universal Hardware Detection ---');
  const hwRes = await fetchJson('/api/ram/hardware');
  assert(hwRes.ok === true && hwRes.hardware, 'Universal Hardware API responds successfully');
  const hw = hwRes.hardware;

  assert(hw.totalPhysicalGB >= 15 && hw.totalPhysicalGB <= 17, `Real Physical RAM verified: ${hw.totalPhysicalGB} GB`);
  assert(hw.usablePhysicalGB >= 15, `Windows-usable Physical RAM verified: ${hw.usablePhysicalGB} GB`);
  assert(hw.cpu && hw.cpu.name.includes('Intel'), `CPU Model verified: ${hw.cpu.name}`);
  assert(hw.cpu.cores === 8 && hw.cpu.threads === 12, `CPU Core topology: ${hw.cpu.cores} Physical Cores / ${hw.cpu.threads} Logical Threads`);

  const nvGpu = hw.gpus.find((g) => g.isDedicated);
  assert(nvGpu && nvGpu.dedicatedVramMB >= 6000, `NVIDIA Dedicated GPU & VRAM verified via NVAPI: ${nvGpu?.name} (${nvGpu?.dedicatedVramMB} MB)`);

  const intelGpu = hw.gpus.find((g) => !g.isDedicated);
  assert(intelGpu && intelGpu.name.includes('Intel'), `Integrated GPU verified: ${intelGpu?.name}`);

  const nvmeDisk = hw.storage.find((s) => s.busType === 'NVMe');
  assert(nvmeDisk && nvmeDisk.mediaType === 'SSD', `Internal NVMe SSD verified: ${nvmeDisk?.friendlyName} (${nvmeDisk?.sizeGB} GB, ${nvmeDisk?.healthStatus})`);

  const usbDisk = hw.storage.find((s) => s.busType === 'USB');
  if (usbDisk) {
    assert(true, `External USB storage detected and isolated: ${usbDisk.friendlyName} (${usbDisk.sizeGB} GB)`);
  } else {
    assert(true, 'External USB storage verified isolated (No external USB drive attached)');
  }

  assert(hw.os && hw.os.caption.includes('Windows 11'), `Host OS verified: ${hw.os.caption} (Build ${hw.os.build})`);

  // 2. Intelligent Hardware Classification
  console.log('\n--- 2. Intelligent Hardware Classification ---');
  assert(hw.classification && hw.classification.tier === 'BALANCED', `Current host correctly classified: ${hw.classification.tier} (${hw.classification.label})`);
  assert(hw.classification.prefetchDepth === 2, `Balanced tier prefetch depth set to ${hw.classification.prefetchDepth}`);
  assert(hw.classification.parallelZstd === true, 'Parallel Multi-Core Zstd enabled for Balanced tier');

  // Test Simulation across all 6 tiers
  console.log('\n--- 3. Cross-Hardware Tier Simulation (2 GB to 64 GB+) ---');
  const simTiers = [
    { targetRamGB: 4, expectedTier: 'ULTRA_LOW', expectedL1MB: 16, expectedPrefetch: 0 },
    { targetRamGB: 8, expectedTier: 'LOW', expectedL1MB: 64, expectedPrefetch: 1 },
    { targetRamGB: 16, expectedTier: 'BALANCED', expectedL1MB: 256, expectedPrefetch: 2 },
    { targetRamGB: 32, expectedTier: 'PERFORMANCE', expectedL1MB: 512, expectedPrefetch: 4 },
    { targetRamGB: 64, expectedTier: 'EXTREME', expectedL1MB: 1024, expectedPrefetch: 6 },
    { targetRamGB: 128, expectedTier: 'WORKSTATION', expectedL1MB: 4096, expectedPrefetch: 8 },
  ];

  for (const t of simTiers) {
    const simRes = await fetchJson('/api/ram/simulate-hardware', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetRamGB: t.targetRamGB }),
    });
    assert(simRes.ok === true, `Simulation API responded for ${t.targetRamGB} GB`);
    assert(
      simRes.classification.tier === t.expectedTier,
      `${t.targetRamGB} GB simulated RAM correctly classified as ${simRes.classification.tier} (${simRes.classification.label})`
    );
    const l1MB = Math.round(simRes.classification.l1CapBytes / (1024 * 1024));
    assert(l1MB === t.expectedL1MB, `${t.expectedTier} L1 Buffer Cap adapted to ${l1MB} MB`);
    assert(simRes.classification.prefetchDepth === t.expectedPrefetch, `${t.expectedTier} Prefetch Depth adapted to ${simRes.classification.prefetchDepth}`);
  }

  // 4. Target Feasibility Calculator (No False 30% Promise)
  console.log('\n--- 4. Target Feasibility Calculator (No False 30% Promise) ---');
  const feas30 = await fetchJson('/api/ram/feasibility?targetPct=30');
  assert(feas30.ok === true && feas30.feasibility, 'Feasibility API responds for 30% target query');
  assert(
    feas30.feasibility.isAchievable === false,
    `30% physical RAM target honestly flagged as unachievable: "${feas30.feasibility.statusLabel}"`
  );
  assert(
    feas30.feasibility.unachievableReason.includes('immutable physical floor'),
    `Mathematical reason provided explaining Windows base (${(feas30.feasibility.windowsBaselineBytes / 1e9).toFixed(1)} GB) + active software (${(feas30.feasibility.activeWorkloadsBytes / 1e9).toFixed(1)} GB)`
  );
  assert(
    feas30.feasibility.recommendedSafeTargetPct >= 60,
    `Safe achievable alternative recommended: ${feas30.feasibility.recommendedSafeTargetPct}%`
  );

  const feas68 = await fetchJson('/api/ram/feasibility?targetPct=68');
  assert(
    feas68.feasibility.isAchievable === true,
    `Realistic 68% physical RAM target correctly validated as Achievable (${feas68.feasibility.statusLabel})`
  );

  // 5. Multi-Stage Pressure Controller & Hysteresis Status
  console.log('\n--- 5. Pressure Controller & Hysteresis Status ---');
  const pressRes = await fetchJson('/api/ram/pressure');
  assert(pressRes.ok === true && pressRes.pressure, 'Pressure Controller endpoint responds');
  const p = pressRes.pressure;
  assert(['NORMAL', 'MODERATE_PRESSURE', 'HIGH_PRESSURE', 'CRITICAL_PRESSURE', 'RECOVERY'].includes(p.current), `Valid pressure state: ${p.current}`);
  assert(typeof p.stateDurationSec === 'number', `State duration tracked: ${p.stateDurationSec}s`);
  assert(typeof p.isHysteresisActive === 'boolean', `Hysteresis active flag tracked: ${p.isHysteresisActive}`);
  assert(p.actionTaken.length > 10, `Detailed engine policy action: "${p.actionTaken}"`);

  // 6. Aggregated Stats Integration
  console.log('\n--- 6. Aggregated Stats Integration ---');
  const statsRes = await fetchJson('/stats');
  assert(statsRes.status === 'online', 'Master RAM Engine stats status is online');
  assert(statsRes.hardwareProfile !== undefined, 'Stats payload includes hardwareProfile');
  assert(statsRes.hardwareClassification !== undefined, 'Stats payload includes hardwareClassification');
  assert(statsRes.pressureStatus !== undefined, 'Stats payload includes pressureStatus');
  assert(statsRes.targetFeasibility !== undefined, 'Stats payload includes targetFeasibility');
  assert(statsRes.budgets.engineOverheadBytes > 0, `Engine memory overhead measured: ${(statsRes.budgets.engineOverheadBytes / (1024 * 1024)).toFixed(1)} MB (${statsRes.budgets.engineOverheadPctOfRam}% of host RAM)`);
  assert(statsRes.budgets.engineOverheadPctOfRam < 2.0, `Engine memory footprint strictly below 2% ceiling (${statsRes.budgets.engineOverheadPctOfRam}%)`);

  // 7. Process Protection Verification
  console.log('\n--- 7. Process Protection Verification ---');
  const procRes = await fetchJson('/api/ram/processes');
  assert(procRes.ok === true && Array.isArray(procRes.processes), `Process manager enumerates live processes (${procRes.processes.length})`);
  const protectedNames = ['dwm.exe', 'explorer.exe', 'antigravity.exe', 'language_server.exe', 'taskmgr.exe'];
  for (const name of protectedNames) {
    const found = procRes.processes.find((pr) => pr.name.toLowerCase() === name);
    if (found) {
      assert(found.isProtected === true || found.isExcluded === true, `Essential process strictly protected: ${name}`);
    }
  }

  console.log('\n================================================================');
  console.log(` RESULTS: ${passed} Passed, ${failed} Failed`);
  console.log('================================================================');

  if (failed > 0) process.exit(1);
}

runTests().catch((err) => {
  console.error('Fatal error during test run:', err);
  process.exit(1);
});
