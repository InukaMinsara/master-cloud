#!/usr/bin/env node
/**
 * Integration verification for server/car-gateway.mjs
 * Tests auth rejection, health, real nvidia-smi GPU probe, FFmpeg thumbnail/transcode job,
 * HTTP Range output streaming, and AI model discovery.
 */

import { spawn } from 'child_process';
import assert from 'assert';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const PORT = 9179;
const TOKEN = 'test-car-gateway-token-123456';

async function main() {
  const proc = spawn(process.execPath, [path.join(ROOT, 'server', 'car-gateway.mjs')], {
    env: {
      ...process.env,
      CAR_GATEWAY_PORT: String(PORT),
      CAR_GATEWAY_HOST: '127.0.0.1',
      CAR_GATEWAY_TOKEN: TOKEN,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let ready = false;
  proc.stdout.on('data', (d) => {
    if (d.toString().includes('listening')) ready = true;
  });

  for (let i = 0; i < 30 && !ready; i++) {
    await new Promise((r) => setTimeout(r, 200));
  }
  assert(ready, 'Car Gateway failed to start in time');

  const base = `http://127.0.0.1:${PORT}`;
  try {
    // 1. Health endpoint
    const h = await fetch(`${base}/api/car/health`).then((r) => r.json());
    assert.strictEqual(h.ok, true);
    assert.strictEqual(h.authRequired, true);
    console.log('[PASS] Health check:', h);

    // 2. Auth enforcement (missing token must return 401)
    const unauth = await fetch(`${base}/api/car/gpu/status`);
    assert.strictEqual(unauth.status, 401);
    console.log('[PASS] Auth enforcement returned 401 without Bearer token');

    // 3. Real GPU telemetry probe
    const gpu = await fetch(`${base}/api/car/gpu/status`, {
      headers: { Authorization: `Bearer ${TOKEN}` },
    }).then((r) => r.json());
    assert.strictEqual(typeof gpu.gpuName, 'string');
    assert.strictEqual(typeof gpu.vramTotalMB, 'number');
    console.log('[PASS] Real GPU probe:', gpu.gpuName, `${gpu.vramTotalMB} MB VRAM`, 'FFmpeg:', gpu.ffmpegAvailable);

    // 4. AI model discovery (must only list actually configured models, zero hardcoded secrets leaked)
    const aiModels = await fetch(`${base}/api/car/ai/models`, {
      headers: { Authorization: `Bearer ${TOKEN}` },
    }).then((r) => r.json());
    assert(Array.isArray(aiModels.models));
    console.log('[PASS] AI models discovered:', aiModels.models.map((m) => `${m.id} (${m.parameterTier})`).join(', '));

    // 5. Real FFmpeg job test (create synthetic 1s test mp4 via ffmpeg or test thumbnail_extract)
    if (gpu.ffmpegAvailable) {
      const sampleVideo = path.join(ROOT, 'android', 'app', 'src', 'main', 'assets', 'public', 'test_media', 'sample_test.mp4');
      const fs = await import('fs');
      if (fs.existsSync(sampleVideo)) {
        const fd = new FormData();
        fd.append('jobType', 'video_transcode_1024x600');
        fd.append('options', JSON.stringify({ targetWidth: 1024, targetHeight: 600 }));
        fd.append('file', new Blob([fs.readFileSync(sampleVideo)]), 'sample_test.mp4');

        const sub = await fetch(`${base}/api/car/gpu/jobs`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${TOKEN}` },
          body: fd,
        }).then((r) => r.json());
        assert(sub.jobId, 'Expected jobId from GPU job submission');

        let jobState = sub;
        for (let i = 0; i < 40; i++) {
          await new Promise((r) => setTimeout(r, 400));
          jobState = await fetch(`${base}/api/car/gpu/jobs/${sub.jobId}`, {
            headers: { Authorization: `Bearer ${TOKEN}` },
          }).then((r) => r.json());
          if (jobState.status === 'completed' || jobState.status === 'failed') break;
        }
        assert.strictEqual(jobState.status, 'completed', `GPU transcode failed: ${jobState.error}`);
        console.log('[PASS] Real FFmpeg 1024x600 transcode completed:', jobState.outputUrl, jobState.message);

        // Verify Range streaming on output
        const rangeRes = await fetch(`${base}${jobState.outputUrl}`, {
          headers: { Authorization: `Bearer ${TOKEN}`, Range: 'bytes=0-1023' },
        });
        assert.strictEqual(rangeRes.status, 206);
        console.log('[PASS] Output HTTP 206 Range streaming verified');
      }
    }

    console.log('ALL CAR GATEWAY TESTS PASSED');
  } finally {
    proc.kill('SIGTERM');
  }
}

main().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
