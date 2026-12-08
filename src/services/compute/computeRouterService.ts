/**
 * src/services/compute/computeRouterService.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * MASTER CLOUD COMPUTE FABRIC — FRUGALGPT CASCADE ROUTER & BYO WORKER BRIDGE
 *
 * Orchestrates AI & Compute tasks across 4 zero-cost tiers:
 * - Tier 0: 32x Binary-Quantized Semantic Cache (sub-5ms instant hits)
 * - Tier 1: FrugalGPT Cascade — classifies query complexity and dispatches
 *           fast/lightweight free models before escalating to heavy 70B/120B
 * - Tier 2: Connected Local Daemon (127.0.0.1:9050 / 11434)
 * - Tier 3: User-Authorized BYO Remote Cloud GPU Worker (Colab/Kaggle/PC Tunnel)
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { computeCacheService } from './computeCacheService';

export type ComputeRouteTier =
  | 'L0_SEMANTIC_CACHE'
  | 'L2_FAST_CASCADE'
  | 'L2_DEEP_REASONING'
  | 'L3_REMOTE_GPU_WORKER'
  | 'L3_LOCAL_GPU_DAEMON';

export interface RemoteWorkerHealth {
  online: boolean;
  url: string;
  device: string;
  gpuName: string;
  totalVramGB: number;
  freeVramGB: number;
  latencyMs: number;
  supportsExec: boolean;
  error?: string;
}

export interface ComputeDispatchOptions {
  prompt: string;
  systemPrompt?: string;
  preferRemoteWorker?: boolean;
  bypassSemanticCache?: boolean;
  forceDeepReasoning?: boolean;
  onTokenChunk?: (accumulated: string) => void;
}

export interface ComputeDispatchResult {
  text: string;
  routeTier: ComputeRouteTier;
  modelUsed: string;
  latencyMs: number;
  cacheSimilarity?: number;
  estimatedCostUsd: number;
  tokensPerSec?: number;
  cascadeReason: string;
}

const REMOTE_WORKER_URL_KEY = 'mc_compute_remote_worker_url_v1';
const REMOTE_WORKER_TOKEN_KEY = 'mc_compute_remote_worker_token_v1';
const FAIR_QUOTA_WINDOW_KEY = 'mc_compute_fair_quota_v1';

const FAST_CASCADE_MODELS = [
  'openai/gpt-5.4-nano',
  'llama-3.1-8b-instant',
  'google/gemini-2.0-flash-lite-001',
];

const DEEP_CASCADE_MODELS = [
  'openai/gpt-oss-120b',
  'llama-3.3-70b-versatile',
  'mistralai/codestral-2508',
];

function classifyPromptComplexity(prompt: string, forceDeep?: boolean): {
  isComplex: boolean;
  reason: string;
} {
  if (forceDeep) {
    return { isComplex: true, reason: 'User forced deep-reasoning tier' };
  }
  const clean = prompt.trim();
  const lower = clean.toLowerCase();
  const wordCount = clean.split(/\s+/).filter(Boolean).length;

  const complexKeywords = [
    'architecture',
    'algorithm',
    'refactor',
    'optimize',
    'debug',
    'cuda',
    'pytorch',
    'shader',
    'wgsl',
    'typescript',
    'implement',
    'step by step',
    'prove',
    'compare',
    'benchmark',
    'distributed',
    'security',
  ];

  const hasComplexSignal =
    wordCount > 45 ||
    clean.includes('```') ||
    complexKeywords.some((kw) => lower.includes(kw));

  if (hasComplexSignal) {
    return {
      isComplex: true,
      reason: 'FrugalGPT detected technical/multi-step complexity -> escalated to large reasoning tier',
    };
  }

  return {
    isComplex: false,
    reason: 'FrugalGPT classified as concise/direct task -> routed to ultra-fast low-cost tier',
  };
}

class ComputeRouterService {
  public getSavedWorkerUrl(): string {
    if (typeof window === 'undefined') return '';
    try {
      return localStorage.getItem(REMOTE_WORKER_URL_KEY) || '';
    } catch {
      return '';
    }
  }

  public setSavedWorkerUrl(url: string): void {
    if (typeof window === 'undefined') return;
    try {
      const clean = url.trim().replace(/\/+$/, '');
      if (clean) {
        localStorage.setItem(REMOTE_WORKER_URL_KEY, clean);
      } else {
        localStorage.removeItem(REMOTE_WORKER_URL_KEY);
      }
    } catch {}
  }

  public getSavedWorkerToken(): string {
    if (typeof window === 'undefined') return '';
    try {
      return localStorage.getItem(REMOTE_WORKER_TOKEN_KEY) || '';
    } catch {
      return '';
    }
  }

  public setSavedWorkerToken(token: string): void {
    if (typeof window === 'undefined') return;
    try {
      const clean = token.trim();
      if (clean) {
        localStorage.setItem(REMOTE_WORKER_TOKEN_KEY, clean);
      } else {
        localStorage.removeItem(REMOTE_WORKER_TOKEN_KEY);
      }
    } catch {}
  }

  public getSessionRequestCount(): number {
    if (typeof window === 'undefined') return 0;
    try {
      const raw = sessionStorage.getItem(FAIR_QUOTA_WINDOW_KEY);
      return raw ? Number(raw) || 0 : 0;
    } catch {
      return 0;
    }
  }

  private incrementSessionRequestCount(): void {
    if (typeof window === 'undefined') return;
    try {
      const next = this.getSessionRequestCount() + 1;
      sessionStorage.setItem(FAIR_QUOTA_WINDOW_KEY, String(next));
    } catch {}
  }

  public async testRemoteWorkerHealth(url: string): Promise<RemoteWorkerHealth> {
    const clean = url.trim().replace(/\/+$/, '');
    if (!clean) {
      return {
        online: false,
        url: '',
        device: 'none',
        gpuName: 'Not configured',
        totalVramGB: 0,
        freeVramGB: 0,
        latencyMs: 0,
        supportsExec: false,
        error: 'Enter a worker URL (e.g. https://xxxx.trycloudflare.com or http://127.0.0.1:8000)',
      };
    }

    const start = performance.now();
    try {
      const res = await fetch(`${clean}/health`, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(6000),
      });
      const latencyMs = Math.round(performance.now() - start);
      if (!res.ok) {
        return {
          online: false,
          url: clean,
          device: 'unknown',
          gpuName: 'Offline',
          totalVramGB: 0,
          freeVramGB: 0,
          latencyMs,
          supportsExec: false,
          error: `Worker responded with HTTP ${res.status}`,
        };
      }
      const data = await res.json().catch(() => ({}));
      return {
        online: Boolean(data.online !== false),
        url: clean,
        device: String(data.device || 'cuda'),
        gpuName: String(data.gpu || data.gpu_name || data.vgpu || 'Remote Compute Node'),
        totalVramGB: Number(data.total_vram_gb || 0),
        freeVramGB: Number(data.free_vram_gb || 0),
        latencyMs,
        supportsExec: Boolean(data.supports_exec !== false),
      };
    } catch (err: any) {
      return {
        online: false,
        url: clean,
        device: 'offline',
        gpuName: 'Unreachable',
        totalVramGB: 0,
        freeVramGB: 0,
        latencyMs: Math.round(performance.now() - start),
        supportsExec: false,
        error: err?.message || 'Connection failed or timed out',
      };
    }
  }

  public async dispatchComputeJob(options: ComputeDispatchOptions): Promise<ComputeDispatchResult> {
    const prompt = options.prompt.trim();
    if (!prompt) {
      throw new Error('Prompt cannot be empty.');
    }

    // Tier 0: Binary-Quantized Semantic Cache
    if (!options.bypassSemanticCache) {
      const cacheHit = computeCacheService.lookupSemanticCache(prompt);
      if (cacheHit.hit && cacheHit.entry) {
        options.onTokenChunk?.(cacheHit.entry.response);
        return {
          text: cacheHit.entry.response,
          routeTier: 'L0_SEMANTIC_CACHE',
          modelUsed: `${cacheHit.entry.modelUsed} (Semantic Cache)`,
          latencyMs: cacheHit.latencyMs,
          cacheSimilarity: cacheHit.similarity,
          estimatedCostUsd: 0,
          cascadeReason: `32x Binary-Quantized Semantic Cache hit (similarity ${(cacheHit.similarity * 100).toFixed(1)}%, Hamming ${cacheHit.hammingDistance}/256) — zero external API compute used`,
        };
      }
    }

    const start = performance.now();

    // Optional Tier 3: Remote BYO Cloud GPU Worker
    const workerUrl = this.getSavedWorkerUrl();
    const workerToken = this.getSavedWorkerToken();
    if (options.preferRemoteWorker && workerUrl) {
      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (workerToken) headers['Authorization'] = `Bearer ${workerToken}`;
        const res = await fetch(`${workerUrl}/api/v1/chat`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            prompt,
            system_prompt: options.systemPrompt || 'You are Master Cloud Compute Assistant.',
          }),
          signal: AbortSignal.timeout(30000),
        });
        if (res.ok) {
          const data = await res.json();
          const text = String(data.response || '');
          const latencyMs = Math.round(performance.now() - start);
          if (text) {
            options.onTokenChunk?.(text);
            computeCacheService.storeSemanticCache(prompt, text, data.hardware || 'BYO Cloud GPU', 'L3_REMOTE_GPU_WORKER');
            this.incrementSessionRequestCount();
            return {
              text,
              routeTier: 'L3_REMOTE_GPU_WORKER',
              modelUsed: String(data.hardware || 'Remote BYO GPU Worker'),
              latencyMs,
              estimatedCostUsd: 0,
              cascadeReason: 'Executed directly on user-connected Remote Cloud GPU Worker',
            };
          }
        }
      } catch {
        // Gracefully fall back to Free API Cascade below
      }
    }

    // Tier 1/2: FrugalGPT Complexity Cascade via Master Cloud AI Proxy (/api/ai/chat)
    const { isComplex, reason } = classifyPromptComplexity(prompt, options.forceDeepReasoning);
    const candidateModels = isComplex ? DEEP_CASCADE_MODELS : FAST_CASCADE_MODELS;
    const routeTier: ComputeRouteTier = isComplex ? 'L2_DEEP_REASONING' : 'L2_FAST_CASCADE';

    let lastError = 'All free compute providers are currently busy.';
    for (const modelId of candidateModels) {
      try {
        const res = await fetch('/api/ai/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: modelId,
            failover: true,
            stream: false,
            max_tokens: isComplex ? 1600 : 800,
            temperature: 0.4,
            messages: [
              {
                role: 'system',
                content:
                  options.systemPrompt ||
                  'You are Master Cloud Compute Engine. Provide accurate, concise, engineering-grade answers.',
              },
              { role: 'user', content: prompt },
            ],
          }),
          signal: AbortSignal.timeout(30000),
        });

        if (!res.ok) {
          lastError = `HTTP ${res.status} from ${modelId}`;
          continue;
        }

        const data = await res.json().catch(() => ({}));
        const text =
          data?.choices?.[0]?.message?.content ||
          data?.message?.content ||
          data?.response ||
          '';

        if (!text.trim()) continue;

        const latencyMs = Math.max(1, Math.round(performance.now() - start));
        const approxTokens = Math.max(1, Math.ceil(text.length / 4));
        const tokensPerSec = Math.round((approxTokens / (latencyMs / 1000)) * 10) / 10;

        options.onTokenChunk?.(text);
        computeCacheService.storeSemanticCache(prompt, text, modelId, routeTier);
        this.incrementSessionRequestCount();

        return {
          text,
          routeTier,
          modelUsed: modelId,
          latencyMs,
          tokensPerSec,
          estimatedCostUsd: 0,
          cascadeReason: reason,
        };
      } catch (err: any) {
        lastError = err?.message || lastError;
      }
    }

    // Final Local GPU Daemon fallback (127.0.0.1:11434) if running locally
    try {
      const localRes = await fetch('http://127.0.0.1:11434/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'qwen-2.5-coder',
          messages: [{ role: 'user', content: prompt }],
        }),
        signal: AbortSignal.timeout(25000),
      });
      if (localRes.ok) {
        const localData = await localRes.json();
        const text = localData?.choices?.[0]?.message?.content || '';
        if (text) {
          const latencyMs = Math.round(performance.now() - start);
          options.onTokenChunk?.(text);
          return {
            text,
            routeTier: 'L3_LOCAL_GPU_DAEMON',
            modelUsed: 'Local Compute Daemon (Port 11434)',
            latencyMs,
            estimatedCostUsd: 0,
            cascadeReason: 'Cloud API fallback exhausted -> executed via local Compute Daemon bridge',
          };
        }
      }
    } catch {}

    throw new Error(lastError);
  }
}

export const computeRouterService = new ComputeRouterService();
