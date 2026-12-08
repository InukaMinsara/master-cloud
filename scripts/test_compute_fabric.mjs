#!/usr/bin/env node
/**
 * Verification Suite for Master Cloud Real Compute Fabric (Phase 1)
 * Tests:
 * 1. Real Compute Daemon (/health, /stats, /api/mode, /api/accelerate-preview)
 * 2. Honest telemetry (no fake 4,096 GB virtual VRAM)
 * 3. 256-bit Binary Quantization (32x BQ) Hamming distance & semantic lookup invariants
 */

import { spawn } from 'child_process';
import assert from 'assert';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DAEMON_PATH = path.resolve(__dirname, 'master-50x-vgpu.mjs');

const TEST_VGPU_PORT = 19050;
const TEST_CUDA_PORT = 19434;

// Test 1: 32x Binary Quantization Signature Properties
function fnv1aHash(str, seed = 2166136261) {
  let h = seed >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function popcount32(x) {
  let n = x >>> 0;
  n = n - ((n >>> 1) & 0x55555555);
  n = (n & 0x33333333) + ((n >>> 2) & 0x33333333);
  return ((((n + (n >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24) & 0xff;
}

function computeBQ(text) {
  const tokens = text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
  const accum = new Float32Array(256);
  const feats = [...tokens];
  for (let i = 0; i < tokens.length - 1; i++) feats.push(`${tokens[i]}_${tokens[i + 1]}`);
  for (const tok of tokens) {
    if (tok.length >= 3) {
      for (let j = 0; j <= tok.length - 3; j++) feats.push(`~${tok.slice(j, j + 3)}`);
    }
  }
  for (const f of feats) {
    let s = fnv1aHash(f, 2166136261) || 1;
    const weight = f.startsWith('~') ? 0.45 : f.includes('_') ? 1.2 : 1.0;
    for (let w = 0; w < 8; w++) {
      s ^= s << 13;
      s ^= s >>> 17;
      s ^= s << 5;
      const word = s >>> 0;
      const base = w << 5;
      for (let b = 0; b < 32; b++) {
        accum[base + b] += (word & (1 << b)) !== 0 ? weight : -weight;
      }
    }
  }
  const bq = new Array(8).fill(0);
  for (let i = 0; i < 256; i++) {
    if (accum[i] >= 0) bq[i >>> 5] = (bq[i >>> 5] | (1 << (i & 31))) >>> 0;
  }
  return bq;
}

function hamming(a, b) {
  let d = 0;
  for (let i = 0; i < 8; i++) d += popcount32(((a[i] || 0) ^ (b[i] || 0)) >>> 0);
  return d;
}

const bq1 = computeBQ('explain WebGPU compute shader matrix multiplication');
const bq2 = computeBQ('explain WebGPU compute shader matrix multiplication!');
const bqSimilar = computeBQ('explain WebGPU compute shader matrix multiplication speedup');
const bq3 = computeBQ('how to cook pasta with tomato sauce');
assert.strictEqual(hamming(bq1, bq2), 0, 'Normalized identical prompts produce 0 Hamming distance');
assert.ok(hamming(bq1, bqSimilar) < 60, `Similar prompts stay close in Hamming space (got ${hamming(bq1, bqSimilar)})`);
assert.ok(hamming(bq1, bq3) > 85, `Unrelated prompts produce near-orthogonal Hamming distance (got ${hamming(bq1, bq3)})`);
console.log(`✅ [PASS] 32x SimHash BQ tests passed (similar dist=${hamming(bq1, bqSimilar)}, unrelated dist=${hamming(bq1, bq3)})`);

// Test 2: Spawn Local Compute Daemon on isolated test ports and verify real telemetry + auth guards
const TEST_TOKEN = 'mc-test-worker-token-32bytes-ok';
const child = spawn(process.execPath, [DAEMON_PATH], {
  env: {
    ...process.env,
    VGPU_PORT: String(TEST_VGPU_PORT),
    CUDA_BRIDGE_PORT: String(TEST_CUDA_PORT),
    MC_WORKER_TOKEN: TEST_TOKEN,
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});

let ready = false;
await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('Daemon startup timeout')), 10000);
  child.stdout.on('data', (chunk) => {
    const text = chunk.toString();
    if (text.includes(String(TEST_VGPU_PORT))) {
      ready = true;
      clearTimeout(timer);
      resolve();
    }
  });
  child.stderr.on('data', (chunk) => {
    // ignore informational stderr
  });
});

try {
  assert.ok(ready, 'Daemon started on test ports');

  const healthRes = await fetch(`http://127.0.0.1:${TEST_VGPU_PORT}/health`);
  assert.strictEqual(healthRes.status, 200, 'Daemon /health returns 200');
  const health = await healthRes.json();
  assert.strictEqual(health.online, true, 'Health reports online: true');

  const statsRes = await fetch(`http://127.0.0.1:${TEST_VGPU_PORT}/stats`);
  assert.strictEqual(statsRes.status, 200, 'Daemon /stats returns 200');
  const stats = await statsRes.json();
  assert.notStrictEqual(stats.totalVramGB, 4096, 'Telemetry does NOT report fake 4096 GB VRAM');
  assert.ok(stats.cpuCores >= 1, `Real CPU cores reported: ${stats.cpuCores}`);
  assert.ok(stats.hostTotalRamGB > 0, `Real Host RAM reported: ${stats.hostTotalRamGB} GB`);
  assert.ok(stats.localTools && stats.localTools.python && stats.localTools.ffmpeg && stats.localTools.ollama, '/stats includes real localTools telemetry');
  assert.strictEqual(stats.supportsExec, true, '/stats advertises supportsExec');

  const capsRes = await fetch(`http://127.0.0.1:${TEST_VGPU_PORT}/api/local/capabilities`);
  assert.strictEqual(capsRes.status, 200, 'Daemon /api/local/capabilities returns 200');
  const caps = await capsRes.json();
  assert.ok(caps.gpu && caps.tools, '/api/local/capabilities returns gpu and tools objects');

  // Security guards: unauthenticated local execution / benchmark / ollama endpoints MUST reject with 401
  const unauthExec = await fetch(`http://127.0.0.1:${TEST_VGPU_PORT}/api/v1/exec`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code: 'print(123)' }),
  });
  assert.strictEqual(unauthExec.status, 401, 'Unauthenticated /api/v1/exec is rejected with 401');

  const unauthFfmpeg = await fetch(`http://127.0.0.1:${TEST_VGPU_PORT}/api/local/ffmpeg-benchmark`, {
    method: 'POST',
  });
  assert.strictEqual(unauthFfmpeg.status, 401, 'Unauthenticated /api/local/ffmpeg-benchmark is rejected with 401');

  const unauthOllama = await fetch(`http://127.0.0.1:${TEST_VGPU_PORT}/api/local/ollama-chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: 'llama3', prompt: 'hi' }),
  });
  assert.strictEqual(unauthOllama.status, 401, 'Unauthenticated /api/local/ollama-chat is rejected with 401');

  if (caps.tools.python.installed) {
    const authExec = await fetch(`http://127.0.0.1:${TEST_VGPU_PORT}/api/v1/exec`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${TEST_TOKEN}`,
      },
      body: JSON.stringify({ code: 'print(6 * 7)', timeout_sec: 15 }),
    });
    assert.strictEqual(authExec.status, 200, 'Authenticated /api/v1/exec returns 200');
    const execData = await authExec.json();
    assert.strictEqual(execData.success, true, 'Authenticated Python exec succeeded');
    assert.strictEqual(String(execData.stdout).trim(), '42', 'Authenticated Python stdout matches 42');
  }

  const previewRes = await fetch(`http://127.0.0.1:${TEST_VGPU_PORT}/api/accelerate-preview`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: 'test-file-1', name: 'sample.mp4' }),
  });
  assert.strictEqual(previewRes.status, 200, 'Preview cache endpoint returns 200');

  const checkPreview = await fetch(`http://127.0.0.1:${TEST_VGPU_PORT}/api/preview/test-file-1`);
  const previewData = await checkPreview.json();
  assert.strictEqual(previewData.found, true, 'Preview cache stored and retrieved entry');

  console.log(
    `✅ [PASS] Local Daemon telemetry & auth guards verified (${stats.realGpuName}, Python=${caps.tools.python.installed}, FFmpeg=${caps.tools.ffmpeg.installed}, Ollama=${caps.tools.ollama.running})`
  );
} finally {
  child.kill();
}

// Test 3: Verify local ONNX model & offline ORT WebGPU/WASM runtime assets
const rootDir = path.resolve(__dirname, '..');
const modelPath = path.join(rootDir, 'public', 'models', 'master-ai-core-v1', 'master_ai_v1.onnx');
const tokPath = path.join(rootDir, 'public', 'models', 'master-ai-core-v1', 'tokenizer_v1.json');
const manPath = path.join(rootDir, 'public', 'models', 'master-ai-core-v1', 'model_manifest_v1.json');
const ortJsepPath = path.join(rootDir, 'public', 'ort', 'ort-wasm-simd-threaded.jsep.wasm');
const ortWebGpuModulePath = path.join(rootDir, 'public', 'ort', 'ort.webgpu.min.mjs');

assert.ok(fs.existsSync(modelPath), 'master_ai_v1.onnx exists in public/models/master-ai-core-v1');
assert.ok(fs.statSync(modelPath).size > 20 * 1024 * 1024, 'master_ai_v1.onnx has expected >20MB weights');
assert.ok(fs.existsSync(tokPath), 'tokenizer_v1.json exists');
assert.ok(fs.existsSync(ortJsepPath), 'ort-wasm-simd-threaded.jsep.wasm exists for offline WebGPU/WASM');
assert.ok(fs.existsSync(ortWebGpuModulePath), 'ort.webgpu.min.mjs exists in public/ort for Vite-zero-bloat runtime loading');

const manifest = JSON.parse(fs.readFileSync(manPath, 'utf-8'));
assert.strictEqual(manifest.model_name, 'MASTER AI CORE v1.0', 'Model manifest name verified');
console.log(`✅ [PASS] Local ONNX & /ort/ assets verified (${manifest.model_name}, ${manifest.onnx_size_mb} MB)`);

// Test 4: Verify Step 3 Supabase P2P Swarm SQL migration & production policy guards
const migrationPath = path.join(rootDir, 'supabase', 'migrations', '20261202000000_compute_swarm_ledger.sql');
assert.ok(fs.existsSync(migrationPath), 'Step 3 Supabase migration 20261202000000_compute_swarm_ledger.sql exists');
const sql = fs.readFileSync(migrationPath, 'utf-8');

for (const table of ['compute_credit_accounts', 'compute_credit_ledger', 'compute_swarm_workers', 'compute_swarm_jobs']) {
  assert.ok(sql.includes(`CREATE TABLE IF NOT EXISTS public.${table}`), `SQL creates table ${table}`);
  assert.ok(sql.includes(`ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY`), `SQL enables RLS on ${table}`);
}
for (const fn of ['ensure_compute_credit_account', 'submit_swarm_job', 'claim_swarm_job', 'complete_swarm_job', 'cancel_swarm_job']) {
  assert.ok(sql.includes(`CREATE OR REPLACE FUNCTION public.${fn}`), `SQL defines RPC ${fn}`);
}
assert.ok(sql.includes('FOR UPDATE SKIP LOCKED'), 'claim_swarm_job uses atomic FOR UPDATE SKIP LOCKED');
assert.ok(!/CREATE POLICY[^\n]*ON public\.compute_credit_(accounts|ledger) FOR (INSERT|UPDATE|DELETE)/i.test(sql), 'Credit tables do not allow direct client writes');

const esbuild = await import('esbuild');
const policyPath = path.join(rootDir, 'src', 'services', 'compute', 'swarmPolicy.ts');
const transformed = esbuild.transformSync(fs.readFileSync(policyPath, 'utf-8'), {
  loader: 'ts',
  format: 'esm',
});
const policyMod = await import(`data:text/javascript;base64,${Buffer.from(transformed.code).toString('base64')}`);

// Security invariant: peer Python code MUST NOT execute natively on host OS even if daemon + token exist
assert.strictEqual(
  policyMod.canExecuteNativePythonOnHost('peer-user-b', 'my-user-a', true, 'secret-token-12345'),
  false,
  'Peer Python jobs blocked from native host execution'
);
assert.strictEqual(
  policyMod.canExecuteNativePythonOnHost('my-user-a', 'my-user-a', true, 'secret-token-12345'),
  true,
  'Owner-submitted Python jobs allowed on native host CUDA daemon'
);
assert.strictEqual(
  policyMod.canExecuteNativePythonOnHost('my-user-a', 'my-user-a', true, ''),
  false,
  'Missing daemon token blocks native host execution'
);

const webGpuWorker = { supports_python: true, supports_cuda: false, supports_webgpu: true, supports_ollama: false };
assert.strictEqual(policyMod.canWorkerSatisfyJob(webGpuWorker, { required_capability: 'cuda', job_type: 'python_exec' }), false);
assert.strictEqual(policyMod.canWorkerSatisfyJob(webGpuWorker, { required_capability: 'webgpu', job_type: 'webgpu_shader' }), true);
assert.strictEqual(policyMod.estimateSwarmJobCredits('python_exec', 'cuda'), 4.0);
assert.strictEqual(policyMod.isSchemaMissingError({ code: '42P01', message: 'relation does not exist' }), true);

console.log('✅ [PASS] Step 3 P2P Swarm SQL migration & production policy guards verified');
