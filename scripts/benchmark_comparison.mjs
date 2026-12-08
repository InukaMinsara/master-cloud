import { execSync } from 'child_process';

const DAEMON_URL = 'http://127.0.0.1:9060';

async function runComparison() {
  console.log('--- PERFORMANCE COMPARISON: MASTER RAM ENGINE ACTIVE VS PAUSED ---');
  
  // 1. Measure Engine Daemon Footprint (Port 9060)
  const statsRes = await fetch(`${DAEMON_URL}/stats`);
  const stats = await statsRes.json();
  console.log(`Daemon Footprint: RSS=${stats.host?.daemonRssMB || 0} MB | Mode=${stats.mode || 'balanced'}`);

  // 2. Measure Native Allocation & Access Latency
  const benchRes = await (await fetch(`${DAEMON_URL}/api/ram/benchmark`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  })).json();

  const bench = benchRes.benchmark;
  console.log(`L1 Read Throughput:            ${bench?.l1ReadMBps} MB/s (Latency: ${bench?.l1AvgLatencyUs} µs)`);
  console.log(`L2 Multi-Core Zstd Decompress: ${bench?.l2ParallelDecompressMBps} MB/s (${bench?.l2ParallelWorkers} threads)`);
  console.log(`L3 Local SSD Swap Read:        ${bench?.l3SsdReadMBps} MB/s`);
  console.log(`NVMe SSD Contiguous Read:      ${bench?.ioBenchmark?.seq16mReadMBps} MB/s`);
  console.log(`4K Random Read IOPS:           ${bench?.ioBenchmark?.random4kReadIOPS} IOPS (${bench?.ioBenchmark?.random4kLatencyUs} µs)`);
  console.log(`Zero-Copy Speed Advantage:     ${bench?.suite?.memcpyOverheadRatio}x faster than memcpy`);

  // 3. Application Execution Repeatability Test
  console.log('\n--- Repeatable Application Launch Times ---');
  const pyRuns = [];
  for (let i = 0; i < 3; i++) {
    const t0 = Date.now();
    execSync('python -c "import sys, json; data = {i: i*2 for i in range(10000)}; out = json.dumps(data)"', { stdio: 'ignore' });
    pyRuns.push(Date.now() - t0);
  }
  console.log(`Python AST & JSON execution times: ${pyRuns.join(', ')} ms (Avg: ${(pyRuns.reduce((a,b)=>a+b,0)/pyRuns.length).toFixed(1)} ms)`);

  const nodeRuns = [];
  for (let i = 0; i < 3; i++) {
    const t0 = Date.now();
    execSync('node -e "const data = Array.from({length: 50000}, (_, i) => i*2); JSON.stringify(data);"', { stdio: 'ignore' });
    nodeRuns.push(Date.now() - t0);
  }
  console.log(`Node.js Heap & JSON execution times: ${nodeRuns.join(', ')} ms (Avg: ${(nodeRuns.reduce((a,b)=>a+b,0)/nodeRuns.length).toFixed(1)} ms)`);
}

runComparison().catch(console.error);
