/**
 * src/services/compute/localMediaLabService.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * MASTER CLOUD COMPUTE FABRIC — ZERO-UPLOAD LOCAL MEDIA, WebCodecs & VAD LAB
 *
 * Processes local video & audio files directly on client hardware with ZERO
 * bytes uploaded to any cloud server:
 * - File System Access API (showOpenFilePicker) with clean <input> fallback
 * - Hardware VideoEncoder probe (AV1, HEVC, H.264, VP9)
 * - OffscreenCanvas + zero-copy VideoFrame + VideoEncoder keyframe pipeline
 * - Local WebAudio RMS/Zero-Crossing VAD speech vs silence segmentation
 * ─────────────────────────────────────────────────────────────────────────────
 */

export interface CodecSupportReport {
  webCodecsAvailable: boolean;
  av1Hardware: boolean;
  h264Hardware: boolean;
  vp9Hardware: boolean;
  hevcHardware: boolean;
}

export interface ExtractedKeyframe {
  timestampSec: number;
  dataUrl: string;
  width: number;
  height: number;
}

export interface LocalVideoProcessResult {
  fileName: string;
  fileSizeBytes: number;
  uploadedBytes: 0;
  durationSec: number;
  width: number;
  height: number;
  elapsedMs: number;
  encodedBitStreamBytes: number;
  encoderUsed: string;
  keyframes: ExtractedKeyframe[];
}

export interface AudioVadSegment {
  startSec: number;
  endSec: number;
  rmsDb: number;
}

export interface AudioVadResult {
  fileName: string;
  durationSec: number;
  sampleRate: number;
  speechSeconds: number;
  silenceSeconds: number;
  speechPct: number;
  silencePct: number;
  estimatedWhisperSpeedup: number;
  activeSegments: AudioVadSegment[];
  elapsedMs: number;
}

export async function probeWebCodecsSupport(): Promise<CodecSupportReport> {
  const win = typeof globalThis !== 'undefined' ? (globalThis as any) : {};
  const Encoder = win.VideoEncoder;
  if (!Encoder || typeof Encoder.isConfigSupported !== 'function') {
    return {
      webCodecsAvailable: false,
      av1Hardware: false,
      h264Hardware: false,
      vp9Hardware: false,
      hevcHardware: false,
    };
  }

  const check = async (codec: string): Promise<boolean> => {
    try {
      const res = await Encoder.isConfigSupported({
        codec,
        width: 1280,
        height: 720,
        bitrate: 2_000_000,
        framerate: 30,
        hardwareAcceleration: 'prefer-hardware',
      });
      return Boolean(res?.supported);
    } catch {
      return false;
    }
  };

  const [av1Hardware, h264Hardware, vp9Hardware, hevcHardware] = await Promise.all([
    check('av01.0.04M.08'),
    check('avc1.42001E'),
    check('vp09.00.10.08'),
    check('hvc1.1.6.L93.B0'),
  ]);

  return {
    webCodecsAvailable: true,
    av1Hardware,
    h264Hardware,
    vp9Hardware,
    hevcHardware,
  };
}

export async function pickLocalMediaFileWithPicker(): Promise<File | null> {
  const win = typeof window !== 'undefined' ? (window as any) : null;
  if (win && typeof win.showOpenFilePicker === 'function') {
    try {
      const handles = await win.showOpenFilePicker({
        multiple: false,
        types: [
          {
            description: 'Video & Audio Media',
            accept: {
              'video/*': ['.mp4', '.webm', '.mkv', '.mov', '.avi'],
              'audio/*': ['.mp3', '.wav', '.ogg', '.m4a', '.flac'],
            },
          },
        ],
      });
      if (handles && handles[0]) {
        return await handles[0].getFile();
      }
      return null;
    } catch (err: any) {
      if (err?.name === 'AbortError') return null;
      // Fall through to standard file input
    }
  }

  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'video/*,audio/*';
    input.onchange = () => {
      resolve(input.files?.[0] || null);
    };
    input.click();
  });
}

function seekVideo(video: HTMLVideoElement, timeSec: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const onSeeked = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error('Video seek error'));
    };
    const cleanup = () => {
      video.removeEventListener('seeked', onSeeked);
      video.removeEventListener('error', onError);
    };
    video.addEventListener('seeked', onSeeked);
    video.addEventListener('error', onError);
    video.currentTime = timeSec;
  });
}

/**
 * Extracts keyframes locally using OffscreenCanvas + zero-copy VideoFrame
 * and encodes a compressed sample stream via WebCodecs VideoEncoder.
 */
export async function processLocalVideoZeroUpload(
  file: File,
  keyframeCount = 6,
  applyGpuEnhance = true
): Promise<LocalVideoProcessResult> {
  const start = performance.now();
  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'metadata';

  try {
    video.src = objectUrl;
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Timed out reading local video metadata')), 12000);
      video.onloadedmetadata = () => {
        clearTimeout(timer);
        resolve();
      };
      video.onerror = () => {
        clearTimeout(timer);
        reject(new Error('Browser cannot decode this video container/codec locally'));
      };
    });

    const durationSec = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 1;
    const srcW = video.videoWidth || 640;
    const srcH = video.videoHeight || 360;

    // Even dimensions required by hardware video encoders
    const targetW = Math.max(160, Math.min(960, srcW) & ~1);
    const targetH = Math.max(90, Math.round((targetW * srcH) / Math.max(1, srcW)) & ~1);

    const hasOffscreen = typeof OffscreenCanvas !== 'undefined';
    const canvas: any = hasOffscreen ? new OffscreenCanvas(targetW, targetH) : document.createElement('canvas');
    if (!hasOffscreen) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    const ctx = canvas.getContext('2d', { willReadFrequently: false });
    if (!ctx) throw new Error('Canvas 2D context unavailable');

    let encodedBytes = 0;
    let encoderUsed = 'OffscreenCanvas Only';
    let encoder: any = null;
    const win = globalThis as any;

    if (typeof win.VideoEncoder === 'function' && typeof win.VideoFrame === 'function') {
      const candidateCodecs = ['avc1.42001E', 'vp8', 'vp09.00.10.08'];
      for (const codec of candidateCodecs) {
        try {
          const sup = await win.VideoEncoder.isConfigSupported({
            codec,
            width: targetW,
            height: targetH,
            bitrate: 1_500_000,
            framerate: 30,
          });
          if (sup?.supported) {
            encoder = new win.VideoEncoder({
              output: (chunk: any) => {
                encodedBytes += Number(chunk?.byteLength) || 0;
              },
              error: () => {},
            });
            encoder.configure({
              codec,
              width: targetW,
              height: targetH,
              bitrate: 1_500_000,
              framerate: 30,
            });
            encoderUsed = `WebCodecs (${codec})`;
            break;
          }
        } catch {}
      }
    }

    const keyframes: ExtractedKeyframe[] = [];
    const safeCount = Math.max(1, Math.min(10, keyframeCount));

    for (let i = 0; i < safeCount; i++) {
      const ts = Math.min(durationSec - 0.05, Math.max(0.05, ((i + 0.5) / safeCount) * durationSec));
      await seekVideo(video, ts);

      if (applyGpuEnhance && 'filter' in ctx) {
        ctx.filter = 'contrast(1.08) saturate(1.08) brightness(1.02)';
      }
      ctx.drawImage(video, 0, 0, targetW, targetH);
      if ('filter' in ctx) ctx.filter = 'none';

      if (encoder && typeof win.VideoFrame === 'function') {
        try {
          const vf = new win.VideoFrame(canvas, { timestamp: Math.round(ts * 1_000_000) });
          encoder.encode(vf, { keyFrame: true });
          vf.close();
        } catch {}
      }

      let dataUrl = '';
      if (hasOffscreen && typeof canvas.convertToBlob === 'function') {
        const blob: Blob = await canvas.convertToBlob({ type: 'image/webp', quality: 0.86 });
        dataUrl = await new Promise<string>((res) => {
          const reader = new FileReader();
          reader.onloadend = () => res(String(reader.result || ''));
          reader.readAsDataURL(blob);
        });
      } else if (typeof canvas.toDataURL === 'function') {
        dataUrl = canvas.toDataURL('image/webp', 0.86);
      }

      keyframes.push({
        timestampSec: Math.round(ts * 100) / 100,
        dataUrl,
        width: targetW,
        height: targetH,
      });
    }

    if (encoder) {
      try {
        await encoder.flush();
        encoder.close();
      } catch {}
    }

    return {
      fileName: file.name,
      fileSizeBytes: file.size,
      uploadedBytes: 0,
      durationSec: Math.round(durationSec * 100) / 100,
      width: srcW,
      height: srcH,
      elapsedMs: Math.round(performance.now() - start),
      encodedBitStreamBytes: encodedBytes,
      encoderUsed,
      keyframes,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Performs local WebAudio PCM energy + zero-crossing Voice Activity Detection
 * to quantify silence vs speech without uploading media anywhere.
 */
export async function analyzeAudioVadZeroUpload(file: File): Promise<AudioVadResult> {
  const MAX_DECODE_BYTES = 160 * 1024 * 1024;
  if (file.size > MAX_DECODE_BYTES) {
    throw new Error('Local WebAudio full-PCM decode is capped at 160 MB to protect browser RAM.');
  }

  const start = performance.now();
  const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
  if (!AudioCtx) throw new Error('WebAudio API is unavailable in this browser.');

  const ctx = new AudioCtx();
  try {
    const buf = await file.arrayBuffer();
    const audioBuffer = await ctx.decodeAudioData(buf);
    const channelData = audioBuffer.getChannelData(0);
    const sampleRate = audioBuffer.sampleRate;
    const durationSec = audioBuffer.duration;

    // 50ms analysis windows
    const windowSize = Math.max(256, Math.floor(sampleRate * 0.05));
    const numWindows = Math.floor(channelData.length / windowSize);

    let activeWindows = 0;
    const rawSegments: AudioVadSegment[] = [];
    let currentSegStart: number | null = null;
    let currentSegDbSum = 0;
    let currentSegCount = 0;

    // RMS threshold ~ -38 dBFS + voice-band ZCR sanity check
    const RMS_THRESHOLD = 0.0125;

    for (let w = 0; w < numWindows; w++) {
      const offset = w * windowSize;
      let sumSq = 0;
      let zcr = 0;
      let prev = channelData[offset];
      for (let i = 0; i < windowSize; i++) {
        const s = channelData[offset + i];
        sumSq += s * s;
        if ((s >= 0 && prev < 0) || (s < 0 && prev >= 0)) zcr++;
        prev = s;
      }
      const rms = Math.sqrt(sumSq / windowSize);
      const zcrRatio = zcr / windowSize;
      const isVoice = rms >= RMS_THRESHOLD && zcrRatio < 0.45;
      const tSec = (offset / sampleRate);

      if (isVoice) {
        activeWindows++;
        const db = 20 * Math.log10(Math.max(1e-6, rms));
        if (currentSegStart === null) {
          currentSegStart = tSec;
          currentSegDbSum = db;
          currentSegCount = 1;
        } else {
          currentSegDbSum += db;
          currentSegCount++;
        }
      } else if (currentSegStart !== null) {
        if (tSec - currentSegStart >= 0.15) {
          rawSegments.push({
            startSec: Math.round(currentSegStart * 100) / 100,
            endSec: Math.round(tSec * 100) / 100,
            rmsDb: Math.round((currentSegDbSum / currentSegCount) * 10) / 10,
          });
        }
        currentSegStart = null;
      }
    }

    if (currentSegStart !== null) {
      rawSegments.push({
        startSec: Math.round(currentSegStart * 100) / 100,
        endSec: Math.round(durationSec * 100) / 100,
        rmsDb: Math.round((currentSegDbSum / Math.max(1, currentSegCount)) * 10) / 10,
      });
    }

    const speechPct = numWindows > 0 ? Math.round((activeWindows / numWindows) * 1000) / 10 : 0;
    const silencePct = Math.round((100 - speechPct) * 10) / 10;
    const speechSeconds = Math.round(((speechPct / 100) * durationSec) * 100) / 100;
    const silenceSeconds = Math.round((durationSec - speechSeconds) * 100) / 100;
    const estimatedWhisperSpeedup =
      speechPct > 5 ? Math.round((100 / speechPct) * 100) / 100 : 1;

    return {
      fileName: file.name,
      durationSec: Math.round(durationSec * 100) / 100,
      sampleRate,
      speechSeconds,
      silenceSeconds,
      speechPct,
      silencePct,
      estimatedWhisperSpeedup,
      activeSegments: rawSegments.slice(0, 40),
      elapsedMs: Math.round(performance.now() - start),
    };
  } finally {
    await ctx.close().catch(() => {});
  }
}
