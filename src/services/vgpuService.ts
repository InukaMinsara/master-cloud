/**
 * src/services/vgpuService.ts
 * ─────────────────────────────────────────────────────────────
 * Master Cloud Real Local Compute Daemon Client
 *
 * Communicates with the local compute daemon on 127.0.0.1:9050:
 * - Authentic NVIDIA GPU telemetry via nvidia-smi + host CPU/RAM
 * - Local Python / PyTorch CUDA capability & execution probe
 * - Local Ollama GGUF model listing & GPU inference proxy
 * - Local FFmpeg hardware encoder probe & micro-benchmark
 * - Gracefully reports 'offline' when daemon is not running
 * ─────────────────────────────────────────────────────────────
 */

export interface LocalOllamaModel {
  name: string;
  sizeBytes: number;
  family: string;
  parameterSize: string;
  quantization: string;
}

export interface LocalHostTools {
  python: {
    installed: boolean;
    binary: string | null;
    version: string | null;
    torchVersion: string | null;
    cudaAvailable: boolean;
  };
  ffmpeg: {
    installed: boolean;
    versionLine: string | null;
    encoders: string[];
    hardwareAccelerated: boolean;
  };
  ollama: {
    running: boolean;
    modelsCount: number;
    models: LocalOllamaModel[];
  };
}

export interface FfmpegBenchmarkResult {
  success: boolean;
  encoderUsed: string;
  hardwareAccelerated: boolean;
  framesEncoded: number;
  elapsedMs: number;
  fps: number;
  error?: string;
}

export interface LocalOllamaChatResult {
  success: boolean;
  response: string;
  model: string;
  elapsedMs: number;
  evalCount: number;
}

export interface VgpuStats {
  status: 'online' | 'offline';
  name: string;
  driverVersion: string;
  mode: 'apex_gamer' | 'super_intelligence' | 'ultra_potato';
  celeroTurboBoost: boolean;
  totalVramGB: number;
  usedVramGB: number;
  freeVramGB: number;
  realGpuName?: string;
  realVramTotalMB?: number;
  realVramUsedMB?: number;
  realVramFreeMB?: number;
  realGpuUtilPct?: number;
  realGpuTempC?: number | null;
  cpuModel?: string;
  cpuCores?: number;
  hostTotalRamGB?: number;
  hostFreeRamGB?: number;
  virtualCores: number;
  clocksMHz: number;
  bus: string;
  swarmNodesOnline: number;
  hostRamUsageMB: number;
  hostCpuPercent: number;
  latencyMs: number;
  previewCacheHits: number;
  acceleratedFilesCount: number;
  uptimeSeconds: number;
  bridgeUrl?: string;
  localTools?: LocalHostTools;
  supportsExec?: boolean;
}

export class VgpuService {
  private static vgpuBaseUrl = 'http://127.0.0.1:9050';
  private static cachedStats: VgpuStats | null = null;
  private static lastFetchTime = 0;

  static async getStats(forceRefresh = false): Promise<VgpuStats> {
    const now = Date.now();
    if (!forceRefresh && this.cachedStats && now - this.lastFetchTime < 1500) {
      return this.cachedStats;
    }

    const start = performance.now();
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 1400);

      const res = await fetch(`${this.vgpuBaseUrl}/stats`, {
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (res.ok) {
        const data = await res.json();
        const stats: VgpuStats = {
          ...data,
          status: 'online',
          latencyMs: Math.round(performance.now() - start),
        };
        this.cachedStats = stats;
        this.lastFetchTime = now;
        return stats;
      }
    } catch {
      // Daemon is not running locally; return honest offline status
    }

    const nav = typeof navigator !== 'undefined' ? (navigator as any) : {};
    const cpuCores = Number(nav.hardwareConcurrency) || 4;
    const deviceMemGB = typeof nav.deviceMemory === 'number' ? nav.deviceMemory : 0;

    const offlineStats: VgpuStats = {
      status: 'offline',
      name: 'Local Compute Daemon (Not Running)',
      driverVersion: 'Browser-Only Mode',
      mode: 'super_intelligence',
      celeroTurboBoost: false,
      totalVramGB: 0,
      usedVramGB: 0,
      freeVramGB: 0,
      cpuCores,
      hostTotalRamGB: deviceMemGB,
      virtualCores: cpuCores,
      clocksMHz: 0,
      bus: 'Browser WebGPU / WebAssembly Runtime',
      swarmNodesOnline: 0,
      hostRamUsageMB: 0,
      hostCpuPercent: 0,
      latencyMs: 0,
      previewCacheHits: 0,
      acceleratedFilesCount: 0,
      uptimeSeconds: 0,
      bridgeUrl: 'http://127.0.0.1:11434',
    };
    this.cachedStats = offlineStats;
    this.lastFetchTime = now;
    return offlineStats;
  }

  static async runFfmpegBenchmark(workerToken: string): Promise<FfmpegBenchmarkResult> {
    const res = await fetch(`${this.vgpuBaseUrl}/api/local/ffmpeg-benchmark`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${workerToken.trim()}`,
      },
      body: '{}',
      signal: AbortSignal.timeout(20000),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `FFmpeg benchmark failed (HTTP ${res.status})`);
    }
    return data as FfmpegBenchmarkResult;
  }

  static async runLocalOllamaChat(
    model: string,
    prompt: string,
    workerToken: string
  ): Promise<LocalOllamaChatResult> {
    const res = await fetch(`${this.vgpuBaseUrl}/api/local/ollama-chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${workerToken.trim()}`,
      },
      body: JSON.stringify({ model, prompt }),
      signal: AbortSignal.timeout(48000),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Local Ollama request failed (HTTP ${res.status})`);
    }
    return data as LocalOllamaChatResult;
  }

  static async setMode(
    mode: 'apex_gamer' | 'super_intelligence' | 'ultra_potato',
    celeroTurboBoost?: boolean
  ): Promise<boolean> {
    try {
      const res = await fetch(`${this.vgpuBaseUrl}/api/mode`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode, celeroTurboBoost }),
      });
      if (res.ok) {
        this.lastFetchTime = 0;
        return true;
      }
    } catch {}
    return false;
  }

  static async acceleratePreview(file: {
    id?: string;
    name: string;
    size?: number;
    mime_type?: string;
  }): Promise<void> {
    try {
      fetch(`${this.vgpuBaseUrl}/api/accelerate-preview`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: file.id || file.name,
          name: file.name,
          size: file.size,
          mime_type: file.mime_type,
        }),
      }).catch(() => {});
    } catch {}
  }
}
