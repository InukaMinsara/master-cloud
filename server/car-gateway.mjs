#!/usr/bin/env node
/**
 * server/car-gateway.mjs
 * ─────────────────────────────────────────────────────────────────────────────
 * MASTER CLOUD — CAR EDITION GATEWAY, REMOTE GPU & 15B CLOUD AI SERVER
 *
 * Runs on your PC, workstation, RTX 3090 / 32GB+ GPU host, or cloud server.
 * Keeps ALL API keys strictly in .env / .env.local on the server — NEVER in APK.
 *
 * Features:
 *  - Authentic NVIDIA GPU probe (nvidia-smi) + real VRAM reporting (never faked)
 *  - Real FFmpeg GPU-accelerated transcode (1024x600 H.264), enhance, thumbnails,
 *    image processing, and MP3 audio extraction with cancellation & Range output
 *  - Cloud 15B & multi-provider AI SSE chat proxy (.env.local + CLOUD_15B_ENDPOINT)
 *  - Voice transcription proxy (Groq Whisper when configured)
 *  - Radio / online audio search relay
 *  - Auth guard: verifies Gateway Pairing Token OR live Supabase User JWT
 * ─────────────────────────────────────────────────────────────────────────────
 */

import http from 'http';
import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import { execFile, spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { masterNetworkShield, masterApiShield } from './security/index.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');

const PORT = parseInt(process.env.CAR_GATEWAY_PORT, 10) || 9070;
const HOST = process.env.CAR_GATEWAY_HOST || '127.0.0.1';

function loadServerEnv() {
  const envMap = {};
  for (const fname of ['.env', '.env.local']) {
    const fpath = path.join(PROJECT_ROOT, fname);
    if (!fs.existsSync(fpath)) continue;
    try {
      for (const rawLine of fs.readFileSync(fpath, 'utf8').split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line || line.startsWith('#')) continue;
        const eq = line.indexOf('=');
        if (eq <= 0) continue;
        const k = line.slice(0, eq).trim();
        let v = line.slice(eq + 1).trim();
        if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
          v = v.slice(1, -1);
        }
        if (v) envMap[k] = v;
      }
    } catch {}
  }
  const get = (k, def = '') => (process.env[k] || envMap[k] || def).trim();
  return {
    supabaseUrl: get('VITE_SUPABASE_URL').replace(/\/+$/, ''),
    supabaseAnonKey: get('VITE_SUPABASE_ANON_KEY'),
    gatewayToken: get('CAR_GATEWAY_TOKEN'),
    cloud15bEndpoint: get('CLOUD_15B_ENDPOINT').replace(/\/+$/, ''),
    cloud15bApiKey: get('CLOUD_15B_API_KEY'),
    cloud15bModel: get('CLOUD_15B_MODEL'),
    groqEndpoint: get('GROQ_API_ENDPOINT', 'https://api.groq.com/openai/v1').replace(/\/+$/, ''),
    groqApiKey: get('GROQ_API_KEY'),
    nvidiaEndpoint: get('NVIDIA_API_ENDPOINT', 'https://integrate.api.nvidia.com/v1').replace(/\/+$/, ''),
    nvidiaApiKey: get('NVIDIA_API_KEY'),
    xkiroEndpoint: get('XKIRO_API_ENDPOINT', 'https://api.xkiro.com/v1').replace(/\/+$/, ''),
    xkiroApiKey: get('XKIRO_API_KEY'),
    openrouterEndpoint: get('OPENROUTER_API_ENDPOINT', 'https://openrouter.ai/api/v1').replace(/\/+$/, ''),
    openrouterApiKey: get('OPENROUTER_API_KEY'),
    geminiEndpoint: get('GEMINI_API_ENDPOINT', 'https://generativelanguage.googleapis.com/v1beta/openai').replace(/\/+$/, ''),
    geminiApiKey: get('GEMINI_API_KEY'),
    pollinationsEndpoint: get('POLLINATIONS_API_ENDPOINT', 'https://gen.pollinations.ai').replace(/\/+$/, ''),
    pollinationsApiKey: get('POLLINATIONS_API_KEY'),
  };
}

const CFG = loadServerEnv();
const TOKEN_FILE = path.join(os.homedir(), '.mastercloud', 'car-gateway-token');

function loadOrCreateGatewayToken() {
  if (CFG.gatewayToken) return CFG.gatewayToken;
  try {
    fs.mkdirSync(path.dirname(TOKEN_FILE), { recursive: true });
    if (fs.existsSync(TOKEN_FILE)) {
      const existing = fs.readFileSync(TOKEN_FILE, 'utf8').trim();
      if (existing.length >= 16) return existing;
    }
    const gen = crypto.randomBytes(24).toString('base64url');
    fs.writeFileSync(TOKEN_FILE, gen, { encoding: 'utf8', mode: 0o600 });
    return gen;
  } catch {
    return crypto.randomBytes(24).toString('base64url');
  }
}

const GATEWAY_TOKEN = loadOrCreateGatewayToken();
const WORK_DIR = path.join(os.tmpdir(), 'mastercloud-car-gateway');
fs.mkdirSync(WORK_DIR, { recursive: true });

// Cache verified Supabase JWTs briefly (60s)
const jwtCache = new Map();

async function verifyAuth(req) {
  const auth = String(req.headers?.authorization || '');
  const tok = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!tok) return false;
  if (tok.length === GATEWAY_TOKEN.length) {
    try {
      if (crypto.timingSafeEqual(Buffer.from(tok), Buffer.from(GATEWAY_TOKEN))) return true;
    } catch {}
  }
  if (CFG.supabaseUrl && CFG.supabaseAnonKey) {
    const cached = jwtCache.get(tok);
    if (cached && cached.exp > Date.now()) return true;
    try {
      const res = await fetch(`${CFG.supabaseUrl}/auth/v1/user`, {
        headers: { apikey: CFG.supabaseAnonKey, Authorization: `Bearer ${tok}` },
        signal: AbortSignal.timeout(4000),
      });
      if (res.ok) {
        jwtCache.set(tok, { exp: Date.now() + 60_000 });
        return true;
      }
    } catch {}
  }
  return false;
}

function execSafe(bin, args, timeoutMs = 2500) {
  return new Promise((resolve) => {
    execFile(bin, args, { timeout: timeoutMs, windowsHide: true }, (err, stdout, stderr) => {
      resolve({ ok: !err, stdout: (stdout || '').trim(), stderr: (stderr || '').trim() });
    });
  });
}

let cachedGpuProbe = null;
let cachedGpuProbeAt = 0;

async function probeRealGpuAndFfmpeg() {
  if (cachedGpuProbe && Date.now() - cachedGpuProbeAt < 3000) {
    return cachedGpuProbe;
  }
  const [smi, ffv, ffe] = await Promise.all([
    execSafe('nvidia-smi', [
      '--query-gpu=name,memory.total,memory.used,memory.free,utilization.gpu,temperature.gpu,driver_version',
      '--format=csv,noheader,nounits',
    ], 4500),
    execSafe('ffmpeg', ['-version'], 2000),
    execSafe('ffmpeg', ['-hide_banner', '-encoders'], 2500),
  ]);

  let gpu = {
    hasNvidiaGpu: false,
    gpuName: 'CPU Host (No NVIDIA GPU detected)',
    vramTotalMB: 0,
    vramUsedMB: 0,
    vramFreeMB: 0,
    gpuUtilPct: 0,
    gpuTempC: null,
    driverVersion: 'Host CPU',
  };

  if (smi.ok && smi.stdout) {
    const parts = smi.stdout.split(/\r?\n/)[0].split(',').map((s) => s.trim());
    gpu = {
      hasNvidiaGpu: true,
      gpuName: parts[0] || 'NVIDIA GPU',
      vramTotalMB: parseFloat(parts[1]) || 0,
      vramUsedMB: parseFloat(parts[2]) || 0,
      vramFreeMB: parseFloat(parts[3]) || 0,
      gpuUtilPct: parseFloat(parts[4]) || 0,
      gpuTempC: parts[5] && !Number.isNaN(Number(parts[5])) ? Number(parts[5]) : null,
      driverVersion: parts[6] || 'NVIDIA Driver',
    };
  }

  const encoders = ['h264_nvenc', 'hevc_nvenc', 'av1_nvenc', 'h264_qsv', 'h264_amf', 'libx264', 'libmp3lame']
    .filter((e) => (ffe.ok ? ffe.stdout : '').includes(e));

  cachedGpuProbe = {
    ...gpu,
    ffmpegAvailable: ffv.ok,
    encoders,
  };
  cachedGpuProbeAt = Date.now();
  return cachedGpuProbe;
}

// Job Registry
const gpuJobs = new Map();

function readRawBuffer(req, maxBytes = 200 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let len = 0;
    req.on('data', (c) => {
      len += c.length;
      if (len > maxBytes) {
        reject(new Error('Upload exceeds maxBytes limit'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function parseMultipartForm(buf, contentType) {
  const m = /boundary=([^;]+)/i.exec(contentType || '');
  if (!m) return { fields: {}, file: null };
  const boundary = '--' + m[1].trim().replace(/^"|"$/g, '');
  const fields = {};
  let uploadedFile = null;

  const rawStr = buf.toString('latin1');
  const parts = rawStr.split(boundary);
  for (const part of parts) {
    if (!part || part === '--\r\n' || part === '--') continue;
    const headerEnd = part.indexOf('\r\n\r\n');
    if (headerEnd < 0) continue;
    const headersRaw = part.slice(0, headerEnd);
    let bodyLatin = part.slice(headerEnd + 4);
    if (bodyLatin.endsWith('\r\n')) bodyLatin = bodyLatin.slice(0, -2);

    const nameMatch = /name="([^"]+)"/i.exec(headersRaw);
    if (!nameMatch) continue;
    const fieldName = nameMatch[1];
    const fileMatch = /filename="([^"]*)"/i.exec(headersRaw);
    if (fileMatch && fileMatch[1]) {
      uploadedFile = {
        filename: path.basename(fileMatch[1]),
        data: Buffer.from(bodyLatin, 'latin1'),
      };
    } else {
      fields[fieldName] = Buffer.from(bodyLatin, 'latin1').toString('utf8');
    }
  }
  return { fields, file: uploadedFile };
}

async function runGpuPipelineJob(job, inputPath, options) {
  const gpuInfo = await probeRealGpuAndFfmpeg();
  job.gpuUsed = gpuInfo.hasNvidiaGpu ? `${gpuInfo.gpuName} (${Math.round(gpuInfo.vramTotalMB / 1024)}GB)` : 'Host CPU';
  job.status = 'running';
  job.progressPct = 10;

  if (job.jobType === 'ai_gpu_inference') {
    const prompt = String(options.prompt || 'Confirm GPU compute readiness.');
    const chatRes = await executeCloudChatCompletion(
      options.model || selectPrimaryModel(),
      [{ role: 'user', content: prompt }],
      false
    );
    const outFile = `inference_${job.jobId}.txt`;
    const outPath = path.join(WORK_DIR, outFile);
    fs.writeFileSync(outPath, chatRes.text || '', 'utf8');
    job.progressPct = 100;
    job.status = 'completed';
    job.outputFileName = outFile;
    job.outputUrl = `/api/car/gpu/outputs/${encodeURIComponent(outFile)}`;
    job.message = 'Remote inference complete';
    return;
  }

  if (!gpuInfo.ffmpegAvailable) {
    job.status = 'failed';
    job.error = 'FFmpeg is not installed on the gateway host.';
    return;
  }

  let actualInput = inputPath;
  if (!actualInput && options.sourceUrl) {
    job.message = 'Fetching remote source media...';
    const resp = await masterNetworkShield.safeFetch(options.sourceUrl, {}, { timeoutMs: 45000, maxRedirects: 2 });
    if (!resp.ok) throw new Error(`Source fetch failed HTTP ${resp.status}`);
    const arrBuf = Buffer.from(await resp.arrayBuffer());
    actualInput = path.join(WORK_DIR, `src_${job.jobId}.bin`);
    fs.writeFileSync(actualInput, arrBuf);
  }
  if (!actualInput || !fs.existsSync(actualInput)) {
    throw new Error('No input file or sourceUrl provided.');
  }

  const useNvenc = gpuInfo.encoders.includes('h264_nvenc');
  const vCodec = useNvenc ? 'h264_nvenc' : 'libx264';
  const tw = Number(options.targetWidth) || 1024;
  const th = Number(options.targetHeight) || 600;

  let outExt = 'mp4';
  let ffArgs = [];
  if (job.jobType === 'video_transcode_1024x600') {
    ffArgs = [
      '-y', '-i', actualInput,
      '-vf', `scale='min(${tw},iw)':'min(${th},ih)':force_original_aspect_ratio=decrease,pad=ceil(iw/2)*2:ceil(ih/2)*2`,
      '-c:v', vCodec, '-b:v', '2200k', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart',
    ];
  } else if (job.jobType === 'video_enhance') {
    ffArgs = [
      '-y', '-i', actualInput,
      '-vf', `hqdn3d=1.5:1.5:6:6,unsharp=5:5:0.8:3:3:0.4,scale='min(${tw},iw)':'min(${th},ih)':force_original_aspect_ratio=decrease,pad=ceil(iw/2)*2:ceil(ih/2)*2`,
      '-c:v', vCodec, '-b:v', '2600k', '-c:a', 'aac', '-movflags', '+faststart',
    ];
  } else if (job.jobType === 'thumbnail_extract') {
    outExt = 'jpg';
    ffArgs = ['-y', '-ss', '00:00:01', '-i', actualInput, '-vframes', '1', '-q:v', '2', '-vf', 'scale=640:-1'];
  } else if (job.jobType === 'image_process') {
    outExt = 'jpg';
    ffArgs = ['-y', '-i', actualInput, '-vf', 'scale=1024:-1,unsharp=3:3:0.7', '-q:v', '2'];
  } else if (job.jobType === 'media_convert_mp3') {
    outExt = 'mp3';
    ffArgs = ['-y', '-i', actualInput, '-vn', '-c:a', 'libmp3lame', '-b:a', '320k'];
  } else {
    throw new Error(`Unsupported jobType: ${job.jobType}`);
  }

  const outFile = `out_${job.jobId}.${outExt}`;
  const outPath = path.join(WORK_DIR, outFile);
  ffArgs.push(outPath);

  await new Promise((resolve, reject) => {
    const proc = spawn('ffmpeg', ffArgs, { windowsHide: true });
    job.process = proc;
    job.progressPct = 35;

    let stderrTail = '';
    proc.stderr.on('data', (chunk) => {
      stderrTail = (stderrTail + chunk.toString()).slice(-1000);
      if (job.progressPct < 92) job.progressPct = Math.min(92, job.progressPct + 4);
    });
    proc.on('close', (code) => {
      job.process = null;
      if (job.status === 'cancelled') return resolve();
      if (code === 0 && fs.existsSync(outPath)) {
        job.progressPct = 100;
        job.status = 'completed';
        job.outputFileName = outFile;
        job.outputUrl = `/api/car/gpu/outputs/${encodeURIComponent(outFile)}`;
        job.message = `Processed using ${vCodec}`;
        resolve();
      } else {
        reject(new Error(`FFmpeg exited ${code}: ${stderrTail.slice(-240)}`));
      }
    });
    proc.on('error', reject);
  });
}

function listAvailableModels() {
  const models = [];
  if (CFG.cloud15bEndpoint && CFG.cloud15bModel) {
    models.push({
      id: CFG.cloud15bModel,
      name: `MASTER 15B (${CFG.cloud15bModel})`,
      category: '15b-endpoint',
      parameterTier: '15B Cloud',
      contextLength: 32768,
      available: true,
      is15bTarget: true,
      provider: 'cloud15b',
    });
  }
  if (CFG.groqApiKey) {
    models.push(
      {
        id: 'openai/gpt-oss-20b',
        name: 'MASTER AI 20B Fast (Cloud Default)',
        category: 'fast',
        parameterTier: '20B Cloud',
        contextLength: 131072,
        available: true,
        is15bTarget: !CFG.cloud15bModel,
        provider: 'groq',
      },
      {
        id: 'qwen/qwen3.8-27b',
        name: 'Qwen 3.8 27B Reasoning',
        category: 'reasoning',
        parameterTier: '27B Cloud',
        contextLength: 131072,
        available: true,
        is15bTarget: false,
        provider: 'groq',
      },
      {
        id: 'openai/gpt-oss-120b',
        name: 'GPT-OSS 120B Flagship',
        category: 'reasoning',
        parameterTier: '120B Cloud',
        contextLength: 131072,
        available: true,
        is15bTarget: false,
        provider: 'groq',
      }
    );
  }
  if (CFG.geminiApiKey) {
    models.push({
      id: 'gemini-2.5-flash',
      name: 'Gemini 2.5 Flash',
      category: 'multimodal',
      parameterTier: 'Cloud',
      contextLength: 1048576,
      available: true,
      is15bTarget: false,
      provider: 'gemini',
    });
  }
  if (CFG.nvidiaApiKey) {
    models.push({
      id: 'nvidia/nemotron-3.5-bolt-e4b',
      name: 'NVIDIA Nemotron',
      category: 'fast',
      parameterTier: 'Cloud NIM',
      contextLength: 131072,
      available: true,
      is15bTarget: false,
      provider: 'nvidia',
    });
  }
  if (CFG.xkiroApiKey) {
    models.push({
      id: 'mistralai/ministral-14b',
      name: 'Ministral 14B (Custom xKiro)',
      category: 'reasoning',
      parameterTier: '14B Cloud',
      contextLength: 128000,
      available: true,
      is15bTarget: false,
      provider: 'xkiro',
    });
  }
  if (models.length > 0) {
    models.unshift({
      id: 'auto-best',
      name: 'MASTER AI Auto-Best (15B+ Smart Router)',
      category: 'auto',
      parameterTier: 'Auto 15B+ Cloud',
      contextLength: 131072,
      available: true,
      is15bTarget: true,
      provider: 'auto',
    });
  }
  return models;
}

function selectPrimaryModel() {
  const list = listAvailableModels();
  return list.find((m) => m.id !== 'auto-best' && m.is15bTarget)?.id
    || list.find((m) => m.id !== 'auto-best')?.id
    || 'openai/gpt-oss-20b';
}

function resolveUpstreamCall(modelId) {
  const resolvedId = modelId === 'auto-best' ? selectPrimaryModel() : modelId;
  if (CFG.cloud15bEndpoint && (resolvedId === CFG.cloud15bModel || resolvedId.includes('15b'))) {
    const hdrs = { 'Content-Type': 'application/json' };
    if (CFG.cloud15bApiKey) hdrs['Authorization'] = `Bearer ${CFG.cloud15bApiKey}`;
    return { url: `${CFG.cloud15bEndpoint}/chat/completions`, headers: hdrs, model: resolvedId };
  }
  if ((resolvedId.startsWith('mistralai/') || resolvedId.startsWith('cohere/')) && CFG.xkiroApiKey) {
    return {
      url: `${CFG.xkiroEndpoint}/chat/completions`,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${CFG.xkiroApiKey}` },
      model: resolvedId,
    };
  }
  if (resolvedId.startsWith('gemini') && CFG.geminiApiKey) {
    return {
      url: `${CFG.geminiEndpoint}/chat/completions`,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${CFG.geminiApiKey}` },
      model: resolvedId,
    };
  }
  if (resolvedId.startsWith('nvidia/') && CFG.nvidiaApiKey) {
    return {
      url: `${CFG.nvidiaEndpoint}/chat/completions`,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${CFG.nvidiaApiKey}` },
      model: resolvedId,
    };
  }
  if (CFG.groqApiKey) {
    return {
      url: `${CFG.groqEndpoint}/chat/completions`,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${CFG.groqApiKey}` },
      model: resolvedId,
    };
  }
  if (CFG.openrouterApiKey) {
    return {
      url: `${CFG.openrouterEndpoint}/chat/completions`,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${CFG.openrouterApiKey}` },
      model: resolvedId,
    };
  }
  return null;
}

async function executeCloudChatCompletion(modelId, messages, stream = false) {
  const candidateOrder = modelId === 'auto-best'
    ? [selectPrimaryModel(), 'openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'gemini-2.5-flash']
    : [modelId];
  let lastErr = null;
  for (const cand of [...new Set(candidateOrder)]) {
    const target = resolveUpstreamCall(cand);
    if (!target) continue;
    try {
      const res = await fetch(target.url, {
        method: 'POST',
        headers: target.headers,
        body: JSON.stringify({ model: target.model, messages, stream, max_tokens: 1024 }),
        signal: AbortSignal.timeout(45000),
      });
      if (res.ok) {
        if (stream) return res;
        const data = await res.json();
        return { text: data?.choices?.[0]?.message?.content || '' };
      }
      const errTxt = await res.text().catch(() => '');
      lastErr = new Error(`Upstream AI HTTP ${res.status}: ${errTxt.slice(0, 200)}`);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('No cloud AI API keys configured on gateway (.env.local).');
}

function sendJson(res, code, obj) {
  res.writeHead(code, {
    'Content-Type': 'application/json',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(JSON.stringify(obj));
}

const server = http.createServer(async (req, res) => {
  const cors = masterNetworkShield.enforceCorsAndPreflight(req, res, {
    methods: 'GET, POST, DELETE, OPTIONS',
    headers: 'Content-Type, Authorization',
  });
  if (cors.handled) return;

  const parsedUrl = new URL(req.url, `http://127.0.0.1:${PORT}`);
  const pathname = parsedUrl.pathname;

  if (pathname === '/api/car/health' || pathname === '/health') {
    return sendJson(res, 200, {
      ok: true,
      online: true,
      service: 'MASTER CLOUD Car Gateway',
      uptimeSec: Math.floor(process.uptime()),
      authRequired: true,
    });
  }

  if (!(await verifyAuth(req))) {
    return sendJson(res, 401, { error: 'Unauthorized: provide Bearer Gateway Token or Supabase JWT' });
  }

  if (pathname === '/api/car/gpu/status' && req.method === 'GET') {
    const gpu = await probeRealGpuAndFfmpeg();
    return sendJson(res, 200, gpu);
  }

  if (pathname === '/api/car/gpu/jobs' && req.method === 'POST') {
    try {
      const ctype = req.headers['content-type'] || '';
      const rawBuf = await readRawBuffer(req);
      let jobType = 'video_transcode_1024x600';
      let options = {};
      let inputPath = null;

      if (ctype.includes('multipart/form-data')) {
        const parsed = parseMultipartForm(rawBuf, ctype);
        jobType = parsed.fields.jobType || jobType;
        options = JSON.parse(parsed.fields.options || '{}');
        if (parsed.fields.sourceUrl) options.sourceUrl = parsed.fields.sourceUrl;
        if (parsed.file) {
          inputPath = path.join(WORK_DIR, `in_${Date.now()}_${parsed.file.filename.replace(/[^a-zA-Z0-9._-]/g, '_')}`);
          fs.writeFileSync(inputPath, parsed.file.data);
        }
      } else {
        const json = JSON.parse(rawBuf.toString('utf8') || '{}');
        jobType = json.jobType || jobType;
        options = json.options || {};
      }

      const jobId = crypto.randomBytes(6).toString('hex');
      const job = {
        jobId,
        jobType,
        status: 'queued',
        progressPct: 0,
        message: 'Queued on remote GPU gateway',
        gpuUsed: null,
        outputUrl: null,
        outputFileName: null,
        error: null,
        process: null,
      };
      gpuJobs.set(jobId, job);

      runGpuPipelineJob(job, inputPath, options).catch((err) => {
        job.status = 'failed';
        job.error = err.message;
      });

      return sendJson(res, 202, {
        jobId: job.jobId,
        jobType: job.jobType,
        status: job.status,
        progressPct: job.progressPct,
        message: job.message,
      });
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  if (pathname.startsWith('/api/car/gpu/jobs/')) {
    const jobId = decodeURIComponent(pathname.replace('/api/car/gpu/jobs/', ''));
    const job = gpuJobs.get(jobId);
    if (!job) return sendJson(res, 404, { error: 'Job not found' });

    if (req.method === 'DELETE') {
      job.status = 'cancelled';
      try { job.process?.kill('SIGKILL'); } catch {}
      return sendJson(res, 200, { ok: true, jobId, status: 'cancelled' });
    }

    return sendJson(res, 200, {
      jobId: job.jobId,
      jobType: job.jobType,
      status: job.status,
      progressPct: job.progressPct,
      message: job.message,
      gpuUsed: job.gpuUsed,
      outputUrl: job.outputUrl,
      outputFileName: job.outputFileName,
      error: job.error,
    });
  }

  if (pathname.startsWith('/api/car/gpu/outputs/') && req.method === 'GET') {
    const fname = path.basename(decodeURIComponent(pathname.replace('/api/car/gpu/outputs/', '')));
    const fpath = path.join(WORK_DIR, fname);
    if (!fs.existsSync(fpath)) return sendJson(res, 404, { error: 'Output not found' });

    const stat = fs.statSync(fpath);
    const mime = fname.endsWith('.mp4') ? 'video/mp4'
      : fname.endsWith('.mp3') ? 'audio/mpeg'
      : fname.endsWith('.jpg') ? 'image/jpeg'
      : 'text/plain; charset=utf-8';

    const range = req.headers.range;
    if (range) {
      const m = /bytes=(\d+)-(\d*)/.exec(range);
      const start = m ? parseInt(m[1], 10) : 0;
      const end = m && m[2] ? Math.min(stat.size - 1, parseInt(m[2], 10)) : stat.size - 1;
      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${stat.size}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': end - start + 1,
        'Content-Type': mime,
      });
      return fs.createReadStream(fpath, { start, end }).pipe(res);
    }
    res.writeHead(200, { 'Content-Length': stat.size, 'Content-Type': mime, 'Accept-Ranges': 'bytes' });
    return fs.createReadStream(fpath).pipe(res);
  }

  if (pathname === '/api/car/ai/models' && req.method === 'GET') {
    const models = listAvailableModels();
    return sendJson(res, 200, { models });
  }

  if (pathname === '/api/car/ai/chat' && req.method === 'POST') {
    try {
      const raw = (await readRawBuffer(req, 4 * 1024 * 1024)).toString('utf8');
      const body = JSON.parse(raw || '{}');
      const modelId = body.model || selectPrimaryModel();
      const messages = Array.isArray(body.messages) ? body.messages : [];
      const stream = body.stream !== false;

      if (!stream) {
        const out = await executeCloudChatCompletion(modelId, messages, false);
        return sendJson(res, 200, {
          choices: [{ message: { role: 'assistant', content: out.text } }],
        });
      }

      const upstream = await executeCloudChatCompletion(modelId, messages, true);
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
        'Access-Control-Allow-Origin': '*',
      });
      const reader = upstream.body.getReader();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        res.write(value);
      }
      return res.end();
    } catch (err) {
      return sendJson(res, 502, { error: err.message });
    }
  }

  if (pathname === '/api/car/ai/transcribe' && req.method === 'POST') {
    if (!CFG.groqApiKey) {
      return sendJson(res, 503, { error: 'Voice transcription requires GROQ_API_KEY on server.' });
    }
    try {
      const ctype = req.headers['content-type'] || '';
      const rawBuf = await readRawBuffer(req, 15 * 1024 * 1024);
      const parsed = parseMultipartForm(rawBuf, ctype);
      if (!parsed.file) return sendJson(res, 400, { error: 'Missing audio file' });
      const fd = new FormData();
      fd.append('file', new Blob([parsed.file.data]), parsed.file.filename || 'voice.m4a');
      fd.append('model', 'whisper-large-v3-turbo');
      const up = await fetch(`${CFG.groqEndpoint}/audio/transcriptions`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${CFG.groqApiKey}` },
        body: fd,
        signal: AbortSignal.timeout(30000),
      });
      const json = await up.json().catch(() => ({}));
      return sendJson(res, up.status, json);
    } catch (err) {
      return sendJson(res, 502, { error: err.message });
    }
  }

  if ((pathname === '/api/car/play/search' || pathname === '/api/car/play/discover') && req.method === 'GET') {
    const q = (parsedUrl.searchParams.get('q') || parsedUrl.searchParams.get('mood') || 'chill').trim();
    const audiusHost = 'https://discoveryprovider.audius.co';
    try {
      const audiusUrl = parsedUrl.searchParams.get('q')
        ? `${audiusHost}/v1/tracks/search?query=${encodeURIComponent(q)}&app_name=MasterCloud`
        : `${audiusHost}/v1/tracks/trending?genre=${encodeURIComponent(q === 'chill' || q === 'driving' ? '' : q)}&limit=10&app_name=MasterCloud`;
      const [audiusRes, somaRes, radioRes] = await Promise.allSettled([
        fetch(audiusUrl, { headers: { 'User-Agent': 'MasterCloudCarGateway/1.0' }, signal: AbortSignal.timeout(6500) })
          .then((r) => (r.ok ? r.json() : { data: [] })),
        fetch('https://somafm.com/channels.json', { signal: AbortSignal.timeout(5500) })
          .then((r) => (r.ok ? r.json() : { channels: [] })),
        fetch(
          `https://de1.api.radio-browser.info/json/stations/search?name=${encodeURIComponent(q)}&limit=12&hidebroken=true&order=votes&reverse=true`,
          { headers: { 'User-Agent': 'MasterCloudCarGateway/1.0' }, signal: AbortSignal.timeout(6500) }
        ).then((r) => (r.ok ? r.json() : [])),
      ]);

      const tracks = [];
      if (audiusRes.status === 'fulfilled' && Array.isArray(audiusRes.value?.data)) {
        for (const t of audiusRes.value.data.slice(0, 10)) {
          if (!t.id || !t.title) continue;
          tracks.push({
            id: `audius:${t.id}`,
            title: String(t.title).trim(),
            artist: String(t.user?.name || 'Audius Artist').trim(),
            album: String(t.genre || 'Master Play Audius'),
            streamUrl: `${audiusHost}/v1/tracks/${encodeURIComponent(t.id)}/stream?app_name=MasterCloud`,
            durationSec: Number(t.duration || 0),
            providerLabel: 'Audius',
          });
        }
      }

      if (somaRes.status === 'fulfilled' && Array.isArray(somaRes.value?.channels)) {
        const lowerQ = q.toLowerCase();
        const chs = somaRes.value.channels.filter((c) =>
          lowerQ === 'chill' || lowerQ === 'driving' ||
          String(c.title || '').toLowerCase().includes(lowerQ) ||
          String(c.genre || '').toLowerCase().includes(lowerQ) ||
          String(c.description || '').toLowerCase().includes(lowerQ)
        ).slice(0, 6);
        for (const c of chs) {
          const direct = `https://ice1.somafm.com/${c.id}-128-mp3`;
          tracks.push({
            id: `somafm:${c.id}`,
            title: `SomaFM: ${c.title}`,
            artist: String(c.dj || 'SomaFM Live').trim(),
            album: String(c.genre || 'Ambient / Car Radio').slice(0, 36),
            streamUrl: direct,
            durationSec: 0,
            providerLabel: 'SomaFM',
          });
        }
      }

      if (radioRes.status === 'fulfilled' && Array.isArray(radioRes.value)) {
        for (const s of radioRes.value) {
          if (!(s.url_resolved || s.url)) continue;
          tracks.push({
            id: `radio:${s.stationuuid}`,
            title: (s.name || 'Radio').trim(),
            artist: (s.country || 'Internet Radio').trim(),
            album: (s.tags || 'Live Stream').slice(0, 36),
            streamUrl: s.url_resolved || s.url,
            durationSec: 0,
            providerLabel: 'Radio Browser',
          });
        }
      }

      return sendJson(res, 200, { tracks });
    } catch (err) {
      return sendJson(res, 502, { error: err.message });
    }
  }

  if (pathname === '/api/car/play/lyrics' && req.method === 'GET') {
    const artist = (parsedUrl.searchParams.get('artist') || '').trim();
    const title = (parsedUrl.searchParams.get('title') || '').trim();
    if (!title) return sendJson(res, 400, { error: 'title required' });
    try {
      const r = await fetch(
        `https://lrclib.net/api/get?artist_name=${encodeURIComponent(artist)}&track_name=${encodeURIComponent(title)}`,
        { headers: { 'User-Agent': 'MasterCloudCarGateway/1.0' }, signal: AbortSignal.timeout(6000) }
      );
      if (!r.ok) return sendJson(res, 200, { found: false, plainLyrics: '', syncedLyrics: '' });
      const d = await r.json();
      return sendJson(res, 200, {
        found: Boolean(d.syncedLyrics || d.plainLyrics),
        plainLyrics: d.plainLyrics || '',
        syncedLyrics: d.syncedLyrics || '',
      });
    } catch {
      return sendJson(res, 200, { found: false, plainLyrics: '', syncedLyrics: '' });
    }
  }

  sendJson(res, 404, { error: 'Not found' });
});

server.listen(PORT, HOST, () => {
  console.log(`MASTER CLOUD Car Gateway listening on http://${HOST}:${PORT}`);
  console.log(`Car Gateway Pairing Token: ${GATEWAY_TOKEN}`);
  console.log(`Configured Cloud Models: ${listAvailableModels().map((m) => m.id).join(', ') || 'None (.env.local empty)'}`);
});
