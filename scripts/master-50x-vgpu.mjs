#!/usr/bin/env node
/**
 * scripts/master-50x-vgpu.mjs
 * ─────────────────────────────────────────────────────────────────────────────
 * MASTER CLOUD — REAL LOCAL COMPUTE DAEMON & NATIVE GPU RUNNER
 *
 * Provides authentic local hardware compute & orchestration on 127.0.0.1:9050:
 * - Real NVIDIA GPU probe via nvidia-smi + host CPU/RAM telemetry
 * - Real local Ollama detection & direct GPU GGUF inference proxy (if Ollama runs on 11434)
 * - Real local Python / PyTorch CUDA execution (/api/v1/exec, token-authenticated)
 * - Real local FFmpeg hardware encoder discovery (NVENC / QSV / AMF / SVT-AV1) + micro-benchmark
 * - Non-conflicting AI Horde OpenAI/Ollama fallback bridge (only binds 11434 if unused)
 * ─────────────────────────────────────────────────────────────────────────────
 */

import http from 'http';
import os from 'os';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { execFile, spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { masterNetworkShield, masterApiShield } from '../server/security/index.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT_VGPU = parseInt(process.env.VGPU_PORT, 10) || 9050;
const PORT_CUDA_BRIDGE = parseInt(process.env.CUDA_BRIDGE_PORT, 10) || 11434;

const AI_HORDE_BASE = 'https://aihorde.net/api/v2';
const CLIENT_AGENT = 'MasterCloud:2.0:inukaminsara@github.com';
const HORDE_ANON_KEY = '0000000000';

const TOKEN_DIR = path.join(os.homedir(), '.mastercloud');
const TOKEN_FILE = path.join(TOKEN_DIR, 'compute-worker-token');

function loadOrCreateWorkerToken() {
  if (process.env.MC_WORKER_TOKEN && process.env.MC_WORKER_TOKEN.trim()) {
    return process.env.MC_WORKER_TOKEN.trim();
  }
  try {
    fs.mkdirSync(TOKEN_DIR, { recursive: true });
    if (fs.existsSync(TOKEN_FILE)) {
      const existing = fs.readFileSync(TOKEN_FILE, 'utf8').trim();
      if (existing.length >= 16) return existing;
    }
    const generated = crypto.randomBytes(24).toString('base64url');
    fs.writeFileSync(TOKEN_FILE, generated, { encoding: 'utf8', mode: 0o600 });
    return generated;
  } catch {
    return crypto.randomBytes(24).toString('base64url');
  }
}

const WORKER_TOKEN = loadOrCreateWorkerToken();

function isAuthorized(req) {
  const auth = String(req.headers?.authorization || '');
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!token || token.length !== WORKER_TOKEN.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(token), Buffer.from(WORKER_TOKEN));
  } catch {
    return false;
  }
}

let currentMode = 'super_intelligence';
let celeroTurboBoost = true;
let previewCacheHits = 0;
const acceleratedFiles = new Map();

const MAX_PREVIEW_ITEMS = 500;
const previewCache = new Map();

let cachedGpuTelemetry = null;
let lastGpuProbeAt = 0;
let cachedToolsCapabilities = null;
let lastToolsProbeAt = 0;

function execFileSafe(bin, args, timeoutMs = 2000) {
  return new Promise((resolve) => {
    execFile(bin, args, { timeout: timeoutMs, windowsHide: true }, (err, stdout, stderr) => {
      resolve({
        ok: !err,
        stdout: (stdout || '').trim(),
        stderr: (stderr || '').trim(),
      });
    });
  });
}

function probeNvidiaSmi() {
  const now = Date.now();
  if (cachedGpuTelemetry && now - lastGpuProbeAt < 3000) {
    return Promise.resolve(cachedGpuTelemetry);
  }

  return new Promise((resolve) => {
    execFile(
      'nvidia-smi',
      [
        '--query-gpu=name,memory.total,memory.used,memory.free,utilization.gpu,temperature.gpu,driver_version',
        '--format=csv,noheader,nounits',
      ],
      { timeout: 1500, windowsHide: true },
      (err, stdout) => {
        lastGpuProbeAt = Date.now();
        if (err || !stdout || !stdout.trim()) {
          cachedGpuTelemetry = {
            hasNvidiaGpu: false,
            gpuName: 'No Dedicated NVIDIA GPU Detected (CPU / iGPU Host)',
            vramTotalMB: 0,
            vramUsedMB: 0,
            vramFreeMB: 0,
            gpuUtilPct: 0,
            gpuTempC: null,
            driverVersion: 'Host CPU/OS',
          };
          return resolve(cachedGpuTelemetry);
        }

        const firstLine = stdout.trim().split(/\r?\n/)[0] || '';
        const parts = firstLine.split(',').map((s) => s.trim());
        const vramTotalMB = parseFloat(parts[1]) || 0;
        const vramUsedMB = parseFloat(parts[2]) || 0;
        const vramFreeMB = parseFloat(parts[3]) || 0;
        const gpuUtilPct = parseFloat(parts[4]) || 0;
        const gpuTempC = parts[5] && !Number.isNaN(Number(parts[5])) ? Number(parts[5]) : null;

        cachedGpuTelemetry = {
          hasNvidiaGpu: true,
          gpuName: parts[0] || 'NVIDIA GPU',
          vramTotalMB,
          vramUsedMB,
          vramFreeMB,
          gpuUtilPct,
          gpuTempC,
          driverVersion: parts[6] || 'NVIDIA Driver',
        };
        resolve(cachedGpuTelemetry);
      }
    );
  });
}

async function probeOllamaLive() {
  try {
    const res = await fetch('http://127.0.0.1:11434/api/tags', {
      signal: AbortSignal.timeout(1000),
    });
    if (!res.ok) return { running: false, models: [], isMasterBridge: false };
    const data = await res.json().catch(() => ({}));
    const models = Array.isArray(data?.models)
      ? data.models.map((m) => ({
          name: m.name,
          sizeBytes: Number(m.size) || 0,
          family: m.details?.family || 'gguf',
          parameterSize: m.details?.parameter_size || '',
          quantization: m.details?.quantization_level || '',
        }))
      : [];
    const isMasterBridge = models.some((m) => String(m.digest || '').includes('aihorde'));
    return { running: !isMasterBridge, models: isMasterBridge ? [] : models, isMasterBridge };
  } catch {
    return { running: false, models: [], isMasterBridge: false };
  }
}

async function resolvePythonBinary() {
  for (const bin of process.platform === 'win32' ? ['python', 'py', 'python3'] : ['python3', 'python']) {
    const args = bin === 'py' ? ['-3', '--version'] : ['--version'];
    const res = await execFileSafe(bin, args, 1200);
    if (res.ok && (res.stdout || res.stderr).toLowerCase().includes('python')) {
      return {
        bin,
        baseArgs: bin === 'py' ? ['-3'] : [],
        version: (res.stdout || res.stderr).trim(),
      };
    }
  }
  return null;
}

async function probeLocalTools(force = false) {
  const now = Date.now();
  if (!force && cachedToolsCapabilities && now - lastToolsProbeAt < 10000) {
    return cachedToolsCapabilities;
  }

  const [pythonInfo, ffmpegVer, ffmpegEnc, ollamaStatus] = await Promise.all([
    resolvePythonBinary(),
    execFileSafe('ffmpeg', ['-version'], 1500),
    execFileSafe('ffmpeg', ['-hide_banner', '-encoders'], 2000),
    probeOllamaLive(),
  ]);

  let pythonCuda = false;
  let pythonTorchVersion = null;
  if (pythonInfo) {
    const torchCheck = await execFileSafe(
      pythonInfo.bin,
      [...pythonInfo.baseArgs, '-c', 'import torch; print(torch.__version__, torch.cuda.is_available())'],
      3000
    );
    if (torchCheck.ok && torchCheck.stdout) {
      const parts = torchCheck.stdout.split(/\s+/);
      pythonTorchVersion = parts[0] || null;
      pythonCuda = parts[1] === 'True';
    }
  }

  const encText = ffmpegEnc.ok ? ffmpegEnc.stdout : '';
  const ffmpegEncoders = ['h264_nvenc', 'hevc_nvenc', 'av1_nvenc', 'h264_qsv', 'h264_amf', 'libsvtav1', 'libx264'].filter(
    (name) => encText.includes(name)
  );

  cachedToolsCapabilities = {
    python: pythonInfo
      ? {
          installed: true,
          binary: pythonInfo.bin,
          version: pythonInfo.version,
          torchVersion: pythonTorchVersion,
          cudaAvailable: pythonCuda,
        }
      : { installed: false, binary: null, version: null, torchVersion: null, cudaAvailable: false },
    ffmpeg: {
      installed: ffmpegVer.ok,
      versionLine: ffmpegVer.ok ? ffmpegVer.stdout.split(/\r?\n/)[0] : null,
      encoders: ffmpegEncoders,
      hardwareAccelerated: ffmpegEncoders.some((e) => /_(nvenc|qsv|amf)$/.test(e)),
    },
    ollama: {
      running: ollamaStatus.running,
      modelsCount: ollamaStatus.models.length,
      models: ollamaStatus.models,
    },
  };
  lastToolsProbeAt = Date.now();
  return cachedToolsCapabilities;
}

const EXPOSED_MODELS = [
  {
    name: 'llama-3.2-3b:latest',
    id: 'llama-3.2-3b',
    description: 'Meta Llama 3.2 3B Instruct via AI Horde Community Pool',
    size: 3200000000,
    family: 'llama',
    parameter_size: '3B',
  },
  {
    name: 'qwen-2.5-coder:latest',
    id: 'qwen-2.5-coder',
    description: 'Qwen 2.5 Coder via AI Horde Community Pool',
    size: 19800000000,
    family: 'qwen',
    parameter_size: '32B',
  },
];

async function getStats() {
  const [gpu, tools] = await Promise.all([probeNvidiaSmi(), probeLocalTools(false)]);
  const mem = process.memoryUsage();
  const hostRamMB = Math.round((mem.rss / (1024 * 1024)) * 10) / 10;
  const cpus = os.cpus() || [];
  const totalRamGB = Math.round((os.totalmem() / (1024 ** 3)) * 100) / 100;
  const freeRamGB = Math.round((os.freemem() / (1024 ** 3)) * 100) / 100;

  return {
    status: 'online',
    name: gpu.hasNvidiaGpu ? gpu.gpuName : 'Master Cloud Local Compute Host',
    driverVersion: gpu.driverVersion,
    mode: currentMode,
    celeroTurboBoost,
    totalVramGB: Math.round((gpu.vramTotalMB / 1024) * 100) / 100,
    usedVramGB: Math.round((gpu.vramUsedMB / 1024) * 100) / 100,
    freeVramGB: Math.round((gpu.vramFreeMB / 1024) * 100) / 100,
    realGpuName: gpu.gpuName,
    realVramTotalMB: gpu.vramTotalMB,
    realVramUsedMB: gpu.vramUsedMB,
    realVramFreeMB: gpu.vramFreeMB,
    realGpuUtilPct: gpu.gpuUtilPct,
    realGpuTempC: gpu.gpuTempC,
    cpuModel: cpus[0]?.model || 'Host CPU',
    cpuCores: cpus.length,
    hostTotalRamGB: totalRamGB,
    hostFreeRamGB: freeRamGB,
    virtualCores: cpus.length,
    clocksMHz: cpus[0]?.speed || 0,
    bus: gpu.hasNvidiaGpu ? 'PCIe NVIDIA CUDA Host' : 'Host CPU + RAM',
    swarmNodesOnline: gpu.hasNvidiaGpu ? 1 : 0,
    hostRamUsageMB: hostRamMB,
    hostCpuPercent: 0,
    latencyMs: 1,
    previewCacheHits,
    acceleratedFilesCount: acceleratedFiles.size,
    uptimeSeconds: Math.floor(process.uptime()),
    bridgeUrl: `http://127.0.0.1:${PORT_CUDA_BRIDGE}`,
    localTools: tools,
    supportsExec: tools.python.installed,
  };
}

async function executeLocalPython(code, timeoutSec = 45) {
  const py = await resolvePythonBinary();
  if (!py) {
    throw new Error('Local Python binary not found on PATH.');
  }

  const start = performance.now();
  return new Promise((resolve) => {
    const child = spawn(py.bin, [...py.baseArgs, '-c', code], {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';
    let finished = false;

    const timer = setTimeout(() => {
      if (!finished) {
        finished = true;
        try { child.kill(); } catch {}
        resolve({
          success: false,
          stdout,
          stderr: `${stderr}\nExecution timed out after ${timeoutSec}s`.trim(),
          elapsedMs: Math.round(performance.now() - start),
          error: `Timed out after ${timeoutSec}s`,
        });
      }
    }, Math.min(90, Math.max(5, timeoutSec)) * 1000);

    child.stdout.on('data', (d) => {
      if (stdout.length < 250000) stdout += d.toString();
    });
    child.stderr.on('data', (d) => {
      if (stderr.length < 250000) stderr += d.toString();
    });

    child.on('close', (exitCode) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      resolve({
        success: exitCode === 0,
        stdout,
        stderr,
        elapsedMs: Math.round(performance.now() - start),
        error: exitCode === 0 ? undefined : `Python exited with code ${exitCode}`,
      });
    });

    child.on('error', (err) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      resolve({
        success: false,
        stdout,
        stderr: err.message,
        elapsedMs: Math.round(performance.now() - start),
        error: err.message,
      });
    });
  });
}

async function runFfmpegEncodeBenchmark() {
  const tools = await probeLocalTools(true);
  if (!tools.ffmpeg.installed) {
    throw new Error('FFmpeg is not installed on host PATH.');
  }

  const preferredEncoder =
    tools.ffmpeg.encoders.find((e) => e === 'h264_nvenc') ||
    tools.ffmpeg.encoders.find((e) => e === 'h264_qsv') ||
    tools.ffmpeg.encoders.find((e) => e === 'h264_amf') ||
    tools.ffmpeg.encoders.find((e) => e === 'libx264') ||
    'mpeg4';

  const start = performance.now();
  const res = await execFileSafe(
    'ffmpeg',
    [
      '-y',
      '-f',
      'lavfi',
      '-i',
      'testsrc=duration=1.5:size=1280x720:rate=30',
      '-c:v',
      preferredEncoder,
      '-f',
      'null',
      '-',
    ],
    15000
  );
  const elapsedMs = Math.max(1, Math.round(performance.now() - start));
  const totalFrames = 45;
  return {
    success: res.ok,
    encoderUsed: preferredEncoder,
    hardwareAccelerated: /_(nvenc|qsv|amf)$/.test(preferredEncoder),
    framesEncoded: totalFrames,
    elapsedMs,
    fps: Math.round((totalFrames / (elapsedMs / 1000)) * 10) / 10,
    error: res.ok ? undefined : res.stderr.slice(-300),
  };
}

/**
 * Dispatch text prompt to AI Horde distributed community GPUs and poll for response.
 */
async function callCloudGpu(promptText, modelHint = '') {
  const cleanPrompt = (promptText || '').trim();
  if (!cleanPrompt) return 'Please provide a valid prompt.';

  const payload = {
    prompt: cleanPrompt,
    params: {
      max_context_length: 2048,
      max_length: 300,
      temperature: 0.7,
      top_p: 0.9,
    },
    models: modelHint ? [modelHint] : [],
  };

  const submitRes = await fetch(`${AI_HORDE_BASE}/generate/text/async`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Client-Agent': CLIENT_AGENT,
      apikey: HORDE_ANON_KEY,
    },
    body: JSON.stringify(payload),
  });

  if (!submitRes.ok) {
    throw new Error(`AI Horde dispatch failed with HTTP ${submitRes.status}`);
  }

  const submitData = await submitRes.json();
  const taskId = submitData.id;
  if (!taskId) {
    throw new Error('AI Horde did not return a job ID');
  }

  const startTime = Date.now();
  while (Date.now() - startTime < 45000) {
    await new Promise((r) => setTimeout(r, 1800));

    const statusRes = await fetch(`${AI_HORDE_BASE}/generate/text/status/${taskId}`, {
      headers: { 'Client-Agent': CLIENT_AGENT },
    });

    if (!statusRes.ok) continue;
    const statusData = await statusRes.json();

    if (statusData.done && statusData.generations && statusData.generations.length > 0) {
      return statusData.generations[0].text.trim();
    }
    if (statusData.faulted) {
      throw new Error('AI Horde job faulted on remote worker');
    }
  }

  throw new Error('AI Horde community queue timed out after 45s');
}

function setCors(res, req) {
  masterNetworkShield.applySecurityHeaders(req, res, {
    methods: 'GET, POST, OPTIONS',
    headers: 'Content-Type, Authorization, X-MC-Capability, X-Requested-With',
  });
}

function readJsonBody(req) {
  return masterApiShield.readJsonBody(req, 2_000_000, { requireJsonContentType: false });
}

// ─────────────────────────────────────────────────────────────────────────────
// 1. REAL HARDWARE TELEMETRY, LOCAL GPU RUNNER & PREVIEW SERVER (PORT 9050)
// ─────────────────────────────────────────────────────────────────────────────
const vgpuServer = http.createServer(async (req, res) => {
  const cors = masterNetworkShield.enforceCorsAndPreflight(req, res, {
    methods: 'GET, POST, OPTIONS',
    headers: 'Content-Type, Authorization, X-MC-Capability, X-Requested-With',
  });
  if (cors.handled) return;

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const url = new URL(req.url, `http://localhost:${PORT_VGPU}`);

  if (url.pathname === '/health') {
    const [gpu, tools] = await Promise.all([probeNvidiaSmi(), probeLocalTools(false)]);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        status: 'ok',
        online: true,
        device: gpu.hasNvidiaGpu ? 'cuda' : 'cpu',
        gpu: gpu.gpuName,
        total_vram_gb: Math.round((gpu.vramTotalMB / 1024) * 100) / 100,
        free_vram_gb: Math.round((gpu.vramFreeMB / 1024) * 100) / 100,
        supports_exec: tools.python.installed,
        auth_required: true,
        ollama_running: tools.ollama.running,
        ffmpeg_encoders: tools.ffmpeg.encoders,
      })
    );
    return;
  }

  if (url.pathname === '/stats') {
    const stats = await getStats();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(stats));
    return;
  }

  if (url.pathname === '/api/local/capabilities') {
    const force = url.searchParams.get('refresh') === 'true';
    const [gpu, tools] = await Promise.all([probeNvidiaSmi(), probeLocalTools(force)]);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ gpu, tools }));
    return;
  }

  if (url.pathname === '/api/v1/exec' && req.method === 'POST') {
    if (!isAuthorized(req)) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Invalid or missing bearer token' }));
      return;
    }
    try {
      const parsed = await readJsonBody(req);
      const code = String(parsed.code || '');
      const timeoutSec = Number(parsed.timeout_sec) || 45;
      const [gpu, execRes] = await Promise.all([probeNvidiaSmi(), executeLocalPython(code, timeoutSec)]);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          success: execRes.success,
          stdout: execRes.stdout,
          stderr: execRes.stderr,
          result: '',
          elapsed_ms: execRes.elapsedMs,
          hardware: gpu.hasNvidiaGpu ? `${gpu.gpuName} (${gpu.vramTotalMB} MB)` : 'Local Host Python',
          error: execRes.error,
        })
      );
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: err.message }));
    }
    return;
  }

  if (url.pathname === '/api/local/ffmpeg-benchmark' && req.method === 'POST') {
    if (!isAuthorized(req)) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Invalid or missing bearer token' }));
      return;
    }
    try {
      const bench = await runFfmpegEncodeBenchmark();
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(bench));
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: err.message }));
    }
    return;
  }

  if (url.pathname === '/api/local/ollama-chat' && req.method === 'POST') {
    if (!isAuthorized(req)) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Invalid or missing bearer token' }));
      return;
    }
    try {
      const parsed = await readJsonBody(req);
      const model = String(parsed.model || '').trim();
      const prompt = String(parsed.prompt || '').trim();
      if (!model || !prompt) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'model and prompt are required' }));
        return;
      }
      const start = performance.now();
      const ollamaRes = await fetch('http://127.0.0.1:11434/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          stream: false,
          messages: [{ role: 'user', content: prompt }],
        }),
        signal: AbortSignal.timeout(45000),
      });
      const data = await ollamaRes.json().catch(() => ({}));
      if (!ollamaRes.ok) {
        res.writeHead(ollamaRes.status, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: data.error || 'Local Ollama error' }));
        return;
      }
      const elapsedMs = Math.round(performance.now() - start);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          success: true,
          response: data?.message?.content || '',
          model,
          elapsedMs,
          evalCount: data?.eval_count || 0,
        })
      );
    } catch (err) {
      res.writeHead(502, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: err.message }));
    }
    return;
  }

  if (url.pathname === '/api/mode' && req.method === 'POST') {
    try {
      const parsed = await readJsonBody(req);
      if (parsed.mode && ['apex_gamer', 'super_intelligence', 'ultra_potato'].includes(parsed.mode)) {
        currentMode = parsed.mode;
      }
      if (typeof parsed.celeroTurboBoost === 'boolean') {
        celeroTurboBoost = parsed.celeroTurboBoost;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true, mode: currentMode, celeroTurboBoost }));
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: err.message }));
    }
    return;
  }

  if (url.pathname === '/api/accelerate-preview' && req.method === 'POST') {
    try {
      const fileInfo = await readJsonBody(req);
      const fileId = fileInfo.id || fileInfo.name || 'unknown';
      previewCacheHits++;

      const acceleratedPayload = {
        fileId,
        cached: true,
        timestamp: Date.now(),
      };

      if (previewCache.size >= MAX_PREVIEW_ITEMS) {
        const firstKey = previewCache.keys().next().value;
        previewCache.delete(firstKey);
      }
      previewCache.set(fileId, acceleratedPayload);
      acceleratedFiles.set(fileId, Date.now());

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true, payload: acceleratedPayload }));
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: err.message }));
    }
    return;
  }

  if (url.pathname.startsWith('/api/preview/')) {
    const fileId = decodeURIComponent(url.pathname.replace('/api/preview/', ''));
    if (previewCache.has(fileId)) {
      previewCacheHits++;
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ found: true, ...previewCache.get(fileId) }));
    } else {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ found: false, fileId }));
    }
    return;
  }

  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'Not found' }));
});

// ─────────────────────────────────────────────────────────────────────────────
// 2. OLLAMA / OPENAI COMPATIBILITY BRIDGE -> AI HORDE (SAFE PORT GUARD)
// ─────────────────────────────────────────────────────────────────────────────
const cudaBridgeServer = http.createServer((req, res) => {
  const cors = masterNetworkShield.enforceCorsAndPreflight(req, res, {
    methods: 'GET, POST, OPTIONS',
    headers: 'Content-Type, Authorization, X-MC-Capability, X-Requested-With',
  });
  if (cors.handled) return;

  const url = new URL(req.url, `http://localhost:${PORT_CUDA_BRIDGE}`);

  if (url.pathname === '/api/version') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ version: '0.5.4-master-cloud-bridge' }));
    return;
  }

  if (url.pathname === '/api/tags') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        models: EXPOSED_MODELS.map((m) => ({
          name: m.name,
          modified_at: new Date().toISOString(),
          size: m.size,
          digest: `sha256:${m.id}_aihorde`,
          details: {
            format: 'gguf',
            family: m.family,
            parameter_size: m.parameter_size,
            quantization_level: 'Q4_K_M',
          },
        })),
      })
    );
    return;
  }

  if (url.pathname === '/v1/models') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        object: 'list',
        data: EXPOSED_MODELS.map((m) => ({
          id: m.id,
          object: 'model',
          created: 1700000000,
          owned_by: 'ai-horde-community',
        })),
      })
    );
    return;
  }

  if (url.pathname === '/v1/chat/completions' && req.method === 'POST') {
    readJsonBody(req)
      .then(async (parsed) => {
        const messages = parsed.messages || [];
        const lastMsg = messages[messages.length - 1]?.content || '';
        const model = parsed.model || '';
        const answer = await callCloudGpu(lastMsg, model);

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            id: `chatcmpl-${Date.now()}`,
            object: 'chat.completion',
            created: Math.floor(Date.now() / 1000),
            model: model || 'ai-horde-pool',
            choices: [
              {
                index: 0,
                message: { role: 'assistant', content: answer },
                finish_reason: 'stop',
              },
            ],
            usage: {
              prompt_tokens: Math.ceil(lastMsg.length / 4),
              completion_tokens: Math.ceil(answer.length / 4),
              total_tokens: Math.ceil((lastMsg.length + answer.length) / 4),
            },
          })
        );
      })
      .catch((err) => {
        res.writeHead(502, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err.message }));
      });
    return;
  }

  if ((url.pathname === '/api/generate' || url.pathname === '/api/chat') && req.method === 'POST') {
    readJsonBody(req)
      .then(async (parsed) => {
        const prompt =
          parsed.prompt || (parsed.messages && parsed.messages[parsed.messages.length - 1]?.content) || '';
        const model = parsed.model || '';
        const answer = await callCloudGpu(prompt, model);

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            model: model || 'ai-horde-pool',
            created_at: new Date().toISOString(),
            response: answer,
            message: { role: 'assistant', content: answer },
            done: true,
          })
        );
      })
      .catch((err) => {
        res.writeHead(502, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err.message }));
      });
    return;
  }

  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(
    JSON.stringify({
      status: 'Master Cloud Compute / AI Horde Bridge Active',
      port: PORT_CUDA_BRIDGE,
    })
  );
});

cudaBridgeServer.on('error', (err) => {
  console.warn(`AI Horde Bridge notice on port ${PORT_CUDA_BRIDGE}:`, err.message);
});

if (process.argv.includes('--install') && process.platform === 'win32') {
  try {
    const startupDir = path.join(os.homedir(), 'AppData', 'Roaming', 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup');
    const vbsPath = path.join(startupDir, 'MasterCloud-vGPU-Daemon.vbs');
    const scriptPath = path.resolve(__filename);
    const vbsContent = `Set WshShell = CreateObject("WScript.Shell")\nWshShell.Run "node """ & "${scriptPath.replace(/\\/g, '\\\\')}" & """", 0, False\n`;
    fs.writeFileSync(vbsPath, vbsContent, 'utf8');
    console.log(`Master Cloud Compute Daemon startup registered at:\n   ${vbsPath}`);
  } catch (e) {
    console.warn('Startup registration warning:', e.message);
  }
}

vgpuServer.listen(PORT_VGPU, '127.0.0.1', async () => {
  console.log(`Master Cloud Telemetry & Local Runner Daemon running on http://127.0.0.1:${PORT_VGPU}`);
  console.log(`Local Worker Bearer Token: ${WORKER_TOKEN}`);

  const ollamaCheck = await probeOllamaLive();
  if (ollamaCheck.running) {
    console.log(
      `Detected active local Ollama instance on port 11434 (${ollamaCheck.models.length} models). Skipping bridge bind on 11434 to avoid conflict.`
    );
  } else {
    cudaBridgeServer.listen(PORT_CUDA_BRIDGE, '127.0.0.1', () => {
      console.log(`Master Cloud AI Horde / OpenAI Bridge running on http://127.0.0.1:${PORT_CUDA_BRIDGE}`);
    });
  }
});
