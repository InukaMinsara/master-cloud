import type { Plugin } from 'vite';
import { spawn } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { masterNetworkShield } from './server/security/index.mjs';

interface AudioJob {
  id: string;
  status: 'running' | 'done' | 'error';
  percent: number;
  stage: string;
  mode: string;
  outDir: string;
  inputFile: string;
  error?: string;
  lyrics?: { startTime: number; endTime: number; text: string }[];
  createdAt: number;
}

const MAX_UPLOAD_BYTES = 90 * 1024 * 1024; // 90 MB safety cap
const JOB_TTL_MS = 20 * 60 * 1000;
const ALLOWED_MODES = new Set(['2-stems', '4-stems', '5-stems']);
const ALLOWED_EXTS = new Set(['mp3', 'wav', 'flac', 'm4a', 'ogg', 'aac', 'webm', 'mp4', 'opus', 'bin']);
const ALLOWED_STEMS = new Set(['vocals', 'drums', 'bass', 'piano', 'other']);

export function audioAiPlugin(): Plugin {
  const jobs = new Map<string, AudioJob>();

  // Periodic cleanup of expired temp directories
  const cleanupOldJobs = () => {
    const now = Date.now();
    for (const [id, job] of jobs.entries()) {
      if (now - job.createdAt > JOB_TTL_MS) {
        jobs.delete(id);
        fs.rm(job.outDir, { recursive: true, force: true }, () => {});
        fs.rm(job.inputFile, { force: true }, () => {});
      }
    }
  };

  return {
    name: 'vite-plugin-audio-ai',
    configureServer(server) {
      server.middlewares.use(async (req: any, res: any, next: any) => {
        const rawUrl = req.url || '';
        if (!rawUrl.startsWith('/api/audio/')) return next();

        const cors = masterNetworkShield.enforceCorsAndPreflight(req, res, { methods: 'GET, POST, OPTIONS' });
        if (cors.handled) return;

        const parsedUrl = new URL(rawUrl, 'http://localhost');
        const pathname = parsedUrl.pathname;

        // 1. GET /api/audio/status
        if (pathname === '/api/audio/status' && req.method === 'GET') {
          const modelDir = path.resolve(server.config.root, '.master-ai-models', 'mdx');
          const hasVocals =
            fs.existsSync(path.join(modelDir, 'UVR_MDXNET_1_9703.onnx')) ||
            fs.existsSync(path.join(modelDir, 'UVR-MDX-NET-Voc_FT.onnx'));
          const hasDrums = fs.existsSync(path.join(modelDir, 'kuielab_b_drums.onnx'));
          const hasBass = fs.existsSync(path.join(modelDir, 'kuielab_b_bass.onnx'));
          res.setHeader('Content-Type', 'application/json');
          return res.end(
            JSON.stringify({
              ok: true,
              neuralReady: hasVocals && hasDrums && hasBass,
              models: { vocals: hasVocals, drums: hasDrums, bass: hasBass },
            })
          );
        }

        // 2. POST /api/audio/separate?mode=4-stems&ext=mp3&lyrics=1
        if (pathname === '/api/audio/separate' && req.method === 'POST') {
          cleanupOldJobs();
          const modelDir = path.resolve(server.config.root, '.master-ai-models', 'mdx');
          const hasVocals =
            fs.existsSync(path.join(modelDir, 'UVR_MDXNET_1_9703.onnx')) ||
            fs.existsSync(path.join(modelDir, 'UVR-MDX-NET-Voc_FT.onnx'));
          if (!hasVocals) {
            res.statusCode = 503;
            res.setHeader('Content-Type', 'application/json');
            return res.end(JSON.stringify({ ok: false, error: 'Neural MDX models not installed' }));
          }

          const rawMode = String(parsedUrl.searchParams.get('mode') || '4-stems');
          const mode = ALLOWED_MODES.has(rawMode) ? rawMode : '4-stems';
          const rawExt = String(parsedUrl.searchParams.get('ext') || 'mp3').toLowerCase().replace(/[^a-z0-9]/g, '');
          const ext = ALLOWED_EXTS.has(rawExt) ? rawExt : 'mp3';
          const withLyrics = parsedUrl.searchParams.get('lyrics') === '1';

          const jobId = crypto.randomUUID();
          const workBase = path.join(os.tmpdir(), 'master-audio-ai');
          fs.mkdirSync(workBase, { recursive: true });
          const inputFile = path.join(workBase, `${jobId}.${ext}`);
          const outDir = path.join(workBase, jobId);

          try {
            let byteCount = 0;
            const chunks: Buffer[] = [];
            await new Promise<void>((resolve, reject) => {
              req.on('data', (chunk: Buffer) => {
                byteCount += chunk.length;
                if (byteCount > MAX_UPLOAD_BYTES) {
                  reject(new Error('Audio upload exceeds 90 MB limit'));
                  return;
                }
                chunks.push(chunk);
              });
              req.on('end', () => resolve());
              req.on('error', reject);
            });

            fs.writeFileSync(inputFile, Buffer.concat(chunks));

            const job: AudioJob = {
              id: jobId,
              status: 'running',
              percent: 2,
              stage: 'Starting UVR5 MDX-Net Neural Engine...',
              mode,
              outDir,
              inputFile,
              createdAt: Date.now(),
            };
            jobs.set(jobId, job);

            const scriptPath = path.resolve(server.config.root, 'scripts', 'audio_ai_separator.py');
            const args = [scriptPath, '--input', inputFile, '--output-dir', outDir, '--mode', mode];
            if (withLyrics) args.push('--lyrics');

            const child = spawn('python3', args, { stdio: ['ignore', 'pipe', 'pipe'] });
            let stdoutBuf = '';
            let errTail = '';

            child.stdout.on('data', (d: Buffer) => {
              stdoutBuf += d.toString('utf8');
              const lines = stdoutBuf.split(/\r?\n/);
              stdoutBuf = lines.pop() || '';
              for (const line of lines) {
                if (line.startsWith('PROGRESS:')) {
                  const parts = line.split(':');
                  const pct = Number(parts[1]);
                  const stage = parts.slice(2).join(':').trim();
                  if (!Number.isNaN(pct)) job.percent = Math.min(99, Math.max(0, pct));
                  if (stage) job.stage = stage;
                }
              }
            });

            child.stderr.on('data', (d: Buffer) => {
              errTail = (errTail + d.toString('utf8')).slice(-800);
            });

            child.on('close', (code) => {
              fs.rm(inputFile, { force: true }, () => {});
              if (code === 0) {
                const lyricsPath = path.join(outDir, 'lyrics.json');
                if (fs.existsSync(lyricsPath)) {
                  try {
                    job.lyrics = JSON.parse(fs.readFileSync(lyricsPath, 'utf8'));
                  } catch {}
                }
                job.percent = 100;
                job.stage = 'Neural Stems Ready';
                job.status = 'done';
              } else {
                job.status = 'error';
                job.error = errTail || `Neural worker exited with code ${code}`;
              }
            });

            res.setHeader('Content-Type', 'application/json');
            return res.end(JSON.stringify({ ok: true, jobId }));
          } catch (err: any) {
            fs.rm(inputFile, { force: true }, () => {});
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json');
            return res.end(JSON.stringify({ ok: false, error: err?.message || 'Upload error' }));
          }
        }

        // 3. GET /api/audio/job/:jobId
        const jobMatch = pathname.match(/^\/api\/audio\/job\/([a-f0-9-]+)$/);
        if (jobMatch && req.method === 'GET') {
          const job = jobs.get(jobMatch[1]);
          res.setHeader('Content-Type', 'application/json');
          if (!job) {
            res.statusCode = 404;
            return res.end(JSON.stringify({ ok: false, error: 'Job not found' }));
          }
          const stemsAvailable = Array.from(ALLOWED_STEMS).filter((st) =>
            fs.existsSync(path.join(job.outDir, `${st}.wav`))
          );
          return res.end(
            JSON.stringify({
              ok: true,
              status: job.status,
              percent: job.percent,
              stage: job.stage,
              mode: job.mode,
              stemsAvailable,
              lyrics: job.lyrics || [],
              error: job.error || null,
            })
          );
        }

        // 4. GET /api/audio/stem/:jobId/:stemName
        const stemMatch = pathname.match(/^\/api\/audio\/stem\/([a-f0-9-]+)\/([a-z]+)$/);
        if (stemMatch && req.method === 'GET') {
          const [, jobId, stemName] = stemMatch;
          const job = jobs.get(jobId);
          if (!job || !ALLOWED_STEMS.has(stemName)) {
            res.statusCode = 404;
            return res.end('Stem not found');
          }
          const wavPath = path.join(job.outDir, `${stemName}.wav`);
          if (!fs.existsSync(wavPath)) {
            res.statusCode = 404;
            return res.end('Stem file missing');
          }
          res.statusCode = 200;
          res.setHeader('Content-Type', 'audio/wav');
          res.setHeader('Content-Length', String(fs.statSync(wavPath).size));
          return fs.createReadStream(wavPath).pipe(res);
        }

        // 5. POST /api/audio/cleanup/:jobId
        const cleanMatch = pathname.match(/^\/api\/audio\/cleanup\/([a-f0-9-]+)$/);
        if (cleanMatch && req.method === 'POST') {
          const job = jobs.get(cleanMatch[1]);
          if (job) {
            jobs.delete(job.id);
            fs.rm(job.outDir, { recursive: true, force: true }, () => {});
            fs.rm(job.inputFile, { force: true }, () => {});
          }
          res.setHeader('Content-Type', 'application/json');
          return res.end(JSON.stringify({ ok: true }));
        }

        res.statusCode = 404;
        return res.end('Unknown /api/audio route');
      });
    },
  };
}
