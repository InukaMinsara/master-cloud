/**
 * src/services/compute/localOnnxEngine.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * MASTER CLOUD COMPUTE FABRIC — LOCAL ONNX WebGPU + OPFS-CACHED ENGINE
 *
 * Executes Master Cloud's 5.16M-param bilingual English/Sinhala Transformer
 * (`public/models/master-ai-core-v1/master_ai_v1.onnx`) 100% locally in the
 * browser using `onnxruntime-web` (WebGPU JSEP / WASM SIMD) from `/ort/`:
 * - First run fetches local bundle asset and saves to OPFS persistent vault
 * - Subsequent loads stream directly from OPFS local disk with zero HTTP fetch
 * - Self-contained byte-level BPE tokenizer matching `tokenizer_v1.json`
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { computeCacheService } from './computeCacheService';

export type OnnxLoadSource = 'OPFS Local Disk' | 'Network -> Cached to OPFS' | 'Network Only';

export interface OnnxModelStatus {
  status: 'unloaded' | 'loading' | 'ready' | 'error';
  backend: string;
  loadSource: OnnxLoadSource | null;
  loadMs: number | null;
  modelName: string;
  architecture: string;
  parameterCount: number;
  sizeMB: number;
  errorMessage: string | null;
}

export interface OnnxGenerationResult {
  text: string;
  promptTokens: number;
  generatedTokens: number;
  elapsedMs: number;
  tokensPerSec: number;
  backend: string;
  loadSource: OnnxLoadSource | null;
}

const SPECIAL_TOKENS = [
  '<pad>',
  '<unk>',
  '<bos>',
  '<eos>',
  '<sep>',
  '<|system|>',
  '<|user|>',
  '<|assistant|>',
  '<|tool|>',
  '<|tool_result|>',
  '<|endturn|>',
] as const;

const TOKEN_IDS = {
  PAD: 0,
  UNK: 1,
  BOS: 2,
  EOS: 3,
  SYSTEM: 5,
  USER: 6,
  ASSISTANT: 7,
  ENDTURN: 10,
  NUM_SPECIAL: SPECIAL_TOKENS.length,
};

const PRETOKENIZE_RE =
  / ?[\u0D80-\u0DFF][\u0D80-\u0DFF\u200C\u200D]*| ?[A-Za-z]+| ?[0-9]+|\r?\n+| +| ?[^\sA-Za-z0-9\u0D80-\u0DFF]/gu;

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const SPECIAL_SPLIT_RE = new RegExp(`(${SPECIAL_TOKENS.map(escapeRegex).join('|')})`, 'g');
const utf8Encoder = new TextEncoder();
const utf8Decoder = new TextDecoder('utf-8', { fatal: false });

function decodeBase64Bytes(b64: string): Uint8Array {
  if (!b64) return new Uint8Array(0);
  const bin = globalThis.atob(b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    arr[i] = bin.charCodeAt(i);
  }
  return arr;
}

class LocalBpeTokenizer {
  private specialToId = new Map<string, number>();
  private idToSpecial = new Map<number, string>();
  private idToBytes = new Map<number, Uint8Array>();
  private mergeRanks = new Map<string, { rank: number; newId: number }>();
  private chunkCache = new Map<string, number[]>();
  public loaded = false;

  public loadFromArtifact(artifact: any): void {
    this.idToBytes.clear();
    this.mergeRanks.clear();
    this.chunkCache.clear();
    this.specialToId.clear();
    this.idToSpecial.clear();

    const specials: string[] = artifact.special_tokens?.length ? artifact.special_tokens : [...SPECIAL_TOKENS];
    specials.forEach((tok, idx) => {
      this.specialToId.set(tok, idx);
      this.idToSpecial.set(idx, tok);
    });

    const b64List: string[] = artifact.vocab_b64 || [];
    for (let i = 0; i < b64List.length; i++) {
      this.idToBytes.set(i, decodeBase64Bytes(b64List[i]));
    }

    const merges: Array<[number, number, number]> = artifact.merges || [];
    for (let rank = 0; rank < merges.length; rank++) {
      const [p0, p1, newId] = merges[rank];
      this.mergeRanks.set(`${p0}:${p1}`, { rank, newId });
    }
    this.loaded = true;
  }

  private encodeChunk(chunk: string): number[] {
    const cached = this.chunkCache.get(chunk);
    if (cached) return cached;

    const bytes = utf8Encoder.encode(chunk);
    let ids: number[] = new Array(bytes.length);
    for (let i = 0; i < bytes.length; i++) {
      ids[i] = TOKEN_IDS.NUM_SPECIAL + bytes[i];
    }

    while (ids.length >= 2 && this.mergeRanks.size > 0) {
      let bestRank = Number.MAX_SAFE_INTEGER;
      let bestA = -1;
      let bestB = -1;
      let bestNew = -1;

      for (let i = 0; i < ids.length - 1; i++) {
        const entry = this.mergeRanks.get(`${ids[i]}:${ids[i + 1]}`);
        if (entry && entry.rank < bestRank) {
          bestRank = entry.rank;
          bestA = ids[i];
          bestB = ids[i + 1];
          bestNew = entry.newId;
        }
      }

      if (bestNew === -1) break;
      const merged: number[] = [];
      let i = 0;
      while (i < ids.length) {
        if (i < ids.length - 1 && ids[i] === bestA && ids[i + 1] === bestB) {
          merged.push(bestNew);
          i += 2;
        } else {
          merged.push(ids[i]);
          i += 1;
        }
      }
      ids = merged;
    }

    if (this.chunkCache.size < 20000) this.chunkCache.set(chunk, ids);
    return ids;
  }

  public encode(text: string): number[] {
    const out: number[] = [];
    const norm = (text || '').normalize('NFC');
    const parts = norm.split(SPECIAL_SPLIT_RE);
    for (const seg of parts) {
      if (!seg) continue;
      const sp = this.specialToId.get(seg);
      if (sp !== undefined) {
        out.push(sp);
        continue;
      }
      const chunks = seg.match(PRETOKENIZE_RE);
      if (chunks) {
        for (const chunk of chunks) {
          for (const id of this.encodeChunk(chunk)) out.push(id);
        }
      }
    }
    return out;
  }

  public decode(tokenIds: number[]): string {
    const segments: string[] = [];
    let byteBuf: number[] = [];
    const flush = () => {
      if (byteBuf.length > 0) {
        segments.push(utf8Decoder.decode(new Uint8Array(byteBuf)));
        byteBuf = [];
      }
    };
    for (const tid of tokenIds) {
      if (tid < TOKEN_IDS.NUM_SPECIAL) continue;
      const bytes = this.idToBytes.get(tid);
      if (bytes) {
        for (let i = 0; i < bytes.length; i++) byteBuf.push(bytes[i]);
      }
    }
    flush();
    return segments.join('');
  }

  public formatPrompt(userPrompt: string): string {
    return `<bos>\n<|system|>\nYou are Master Cloud AI Core v1.0 running locally.\n<|endturn|>\n<|user|>\n${(userPrompt || '').normalize('NFC')}\n<|endturn|>\n<|assistant|>\n`;
  }
}

function sampleNextToken(logits: Float32Array, recentIds: number[], temperature = 0.6, topK = 40, topP = 0.9): number {
  const V = logits.length;
  const scores = new Float32Array(logits);
  scores[TOKEN_IDS.PAD] = -1e9;
  scores[TOKEN_IDS.UNK] = -1e9;

  const seen = new Set(recentIds.slice(-64));
  for (const tid of seen) {
    if (tid >= 0 && tid < V) {
      scores[tid] = scores[tid] > 0 ? scores[tid] / 1.15 : scores[tid] * 1.15;
    }
  }

  const invTemp = 1 / Math.max(0.05, temperature);
  const candidates: Array<{ id: number; score: number }> = [];
  for (let i = 0; i < V; i++) {
    if (scores[i] > -1e8) {
      candidates.push({ id: i, score: scores[i] * invTemp });
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  const top = candidates.slice(0, Math.min(topK, candidates.length));
  if (top.length === 0) return TOKEN_IDS.EOS;

  const maxScore = top[0].score;
  let sum = 0;
  const probs = new Float64Array(top.length);
  for (let i = 0; i < top.length; i++) {
    probs[i] = Math.exp(top[i].score - maxScore);
    sum += probs[i];
  }

  let cum = 0;
  let cutoff = top.length;
  for (let i = 0; i < top.length; i++) {
    probs[i] /= Math.max(1e-12, sum);
    cum += probs[i];
    if (cum >= topP) {
      cutoff = i + 1;
      break;
    }
  }

  let keptSum = 0;
  for (let i = 0; i < cutoff; i++) keptSum += probs[i];
  const r = Math.random() * keptSum;
  let acc = 0;
  for (let i = 0; i < cutoff; i++) {
    acc += probs[i];
    if (r <= acc) return top[i].id;
  }
  return top[0].id;
}

const MODEL_OPFS_KEY = 'master_ai_v1.onnx';
const TOKENIZER_OPFS_KEY = 'tokenizer_v1.json';
const MODEL_URL = '/models/master-ai-core-v1/master_ai_v1.onnx';
const TOKENIZER_URL = '/models/master-ai-core-v1/tokenizer_v1.json';
const MANIFEST_URL = '/models/master-ai-core-v1/model_manifest_v1.json';

class LocalOnnxEngine {
  private tokenizer = new LocalBpeTokenizer();
  private ort: any = null;
  private session: any = null;
  private status: OnnxModelStatus = {
    status: 'unloaded',
    backend: 'uninitialized',
    loadSource: null,
    loadMs: null,
    modelName: 'MASTER AI CORE v1.0',
    architecture: 'RMSNORM + ROPE + SWIGLU + GQA(4/2)',
    parameterCount: 5164032,
    sizeMB: 27.62,
    errorMessage: null,
  };
  private maxSeqLen = 512;
  private loadPromise: Promise<OnnxModelStatus> | null = null;

  public getStatus(): OnnxModelStatus {
    return { ...this.status };
  }

  public async ensureLoaded(): Promise<OnnxModelStatus> {
    if (this.status.status === 'ready' && this.session && this.tokenizer.loaded) {
      return this.getStatus();
    }
    if (this.loadPromise) return this.loadPromise;

    this.loadPromise = this.performLoad().finally(() => {
      this.loadPromise = null;
    });
    return this.loadPromise;
  }

  private async performLoad(): Promise<OnnxModelStatus> {
    const start = performance.now();
    this.status = { ...this.status, status: 'loading', errorMessage: null };

    try {
      // Load manifest metadata
      const manRes = await fetch(MANIFEST_URL).catch(() => null);
      if (manRes?.ok) {
        const man = await manRes.json().catch(() => null);
        if (man) {
          this.status.modelName = man.model_name || this.status.modelName;
          this.status.architecture = man.architecture || this.status.architecture;
          this.status.parameterCount = Number(man.parameter_count) || this.status.parameterCount;
          this.status.sizeMB = Number(man.onnx_size_mb) || this.status.sizeMB;
          this.maxSeqLen = Number(man.max_seq_len) || 512;
        }
      }

      // Load Tokenizer (OPFS first, then HTTP + cache to OPFS)
      if (!this.tokenizer.loaded) {
        let tokJson: any = null;
        const cachedTok = await computeCacheService.readOpfsArtifact(TOKENIZER_OPFS_KEY);
        if (cachedTok) {
          try {
            tokJson = JSON.parse(new TextDecoder().decode(cachedTok));
          } catch {}
        }
        if (!tokJson) {
          const tokRes = await fetch(TOKENIZER_URL);
          if (!tokRes.ok) throw new Error(`Tokenizer fetch failed (${tokRes.status})`);
          const tokText = await tokRes.text();
          tokJson = JSON.parse(tokText);
          await computeCacheService.writeOpfsArtifact(TOKENIZER_OPFS_KEY, tokText).catch(() => {});
        }
        this.tokenizer.loadFromArtifact(tokJson);
      }

      // Load ONNX Model Weights (OPFS first, then HTTP + cache to OPFS)
      let modelBytes = await computeCacheService.readOpfsArtifact(MODEL_OPFS_KEY);
      let loadSource: OnnxLoadSource = 'OPFS Local Disk';

      if (!modelBytes || modelBytes.byteLength < 1024 * 1024) {
        const res = await fetch(MODEL_URL);
        if (!res.ok) throw new Error(`ONNX model fetch failed (${res.status})`);
        modelBytes = new Uint8Array(await res.arrayBuffer());
        try {
          await computeCacheService.writeOpfsArtifact(MODEL_OPFS_KEY, modelBytes);
          loadSource = 'Network -> Cached to OPFS';
        } catch {
          loadSource = 'Network Only';
        }
      }

      const ortModulePath = '/ort/ort.webgpu.min.mjs';
      const ort = await import(/* @vite-ignore */ ortModulePath);
      this.ort = ort;
      if (ort.env?.wasm) {
        ort.env.wasm.wasmPaths = '/ort/';
        ort.env.wasm.numThreads = 1;
      }

      const providers: string[] = [];
      if (typeof navigator !== 'undefined' && 'gpu' in navigator) {
        providers.push('webgpu');
      }
      providers.push('wasm');

      let lastErr: unknown = null;
      for (const ep of providers) {
        try {
          this.session = await ort.InferenceSession.create(modelBytes, {
            executionProviders: [ep],
            graphOptimizationLevel: 'all',
          });
          this.status = {
            ...this.status,
            status: 'ready',
            backend: `onnxruntime-web:${ep}`,
            loadSource,
            loadMs: Math.round(performance.now() - start),
          };
          return this.getStatus();
        } catch (err) {
          lastErr = err;
        }
      }

      throw lastErr || new Error('All ONNX execution providers failed');
    } catch (err: any) {
      this.status = {
        ...this.status,
        status: 'error',
        errorMessage: err?.message || String(err),
      };
      this.session = null;
      return this.getStatus();
    }
  }

  public async generateLocal(
    prompt: string,
    maxNewTokens = 64,
    onProgress?: (partial: string, count: number) => void,
    signal?: AbortSignal
  ): Promise<OnnxGenerationResult> {
    const status = await this.ensureLoaded();
    if (status.status !== 'ready' || !this.session || !this.ort) {
      throw new Error(status.errorMessage || 'Local ONNX session is not ready.');
    }

    const formatted = this.tokenizer.formatPrompt(prompt);
    let promptIds = this.tokenizer.encode(formatted);
    const maxPrompt = Math.max(32, this.maxSeqLen - Math.min(maxNewTokens, 160));
    if (promptIds.length > maxPrompt) {
      promptIds = promptIds.slice(promptIds.length - maxPrompt);
    }

    const t0 = performance.now();
    const seq = [...promptIds];
    const generated: number[] = [];

    for (let step = 0; step < maxNewTokens; step++) {
      if (signal?.aborted || seq.length >= this.maxSeqLen) break;

      const bigIds = new BigInt64Array(seq.length);
      for (let i = 0; i < seq.length; i++) bigIds[i] = BigInt(seq[i]);

      const inputTensor = new this.ort.Tensor('int64', bigIds, [1, seq.length]);
      const outputs = await this.session.run({ input_ids: inputTensor });
      const logitsTensor = outputs.logits;
      const vocabSize = Number(logitsTensor.dims[2]);
      const lastOffset = (seq.length - 1) * vocabSize;
      const slice = (logitsTensor.data as Float32Array).subarray(lastOffset, lastOffset + vocabSize);

      const nextId = sampleNextToken(slice, seq);
      if (nextId === TOKEN_IDS.EOS || nextId === TOKEN_IDS.ENDTURN) break;

      generated.push(nextId);
      seq.push(nextId);
      onProgress?.(this.tokenizer.decode(generated), generated.length);
      await new Promise<void>((r) => setTimeout(r, 0));
    }

    const elapsedMs = Math.max(1, Math.round(performance.now() - t0));
    return {
      text: this.tokenizer.decode(generated).trim(),
      promptTokens: promptIds.length,
      generatedTokens: generated.length,
      elapsedMs,
      tokensPerSec: Math.round(((generated.length * 1000) / elapsedMs) * 10) / 10,
      backend: status.backend,
      loadSource: status.loadSource,
    };
  }
}

export const localOnnxEngine = new LocalOnnxEngine();
