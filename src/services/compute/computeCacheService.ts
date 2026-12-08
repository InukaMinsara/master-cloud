/**
 * src/services/compute/computeCacheService.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * MASTER CLOUD COMPUTE FABRIC — OPFS PERSISTENT VAULT & 32x BQ SEMANTIC CACHE
 *
 * Implements two real client-side zero-cost layers:
 * 1. OPFS (Origin Private File System) + navigator.storage.persist() Vault
 *    for caching model shards, compiled shaders, and datasets directly on disk.
 * 2. Binary-Quantized (32x compressed 256-bit) Semantic Cache with Hamming
 *    distance pre-filtering + Jaccard/entity verification for sub-5ms hits.
 * ─────────────────────────────────────────────────────────────────────────────
 */

export interface OpfsVaultFile {
  name: string;
  sizeBytes: number;
  lastModified: number;
}

export interface OpfsVaultStatus {
  supported: boolean;
  persisted: boolean;
  quotaBytes: number;
  usageBytes: number;
  vaultBytes: number;
  files: OpfsVaultFile[];
}

export interface SemanticCacheEntry {
  id: string;
  query: string;
  normalizedQuery: string;
  modelUsed: string;
  routeTier: string;
  response: string;
  bqSignature: number[]; // 8 x 32-bit integers = 256-bit binary vector (32 bytes)
  tokens: string[];
  createdAt: number;
  lastHitAt: number;
  hits: number;
}

export interface SemanticCacheStats {
  entriesCount: number;
  maxEntries: number;
  totalHits: number;
  totalMisses: number;
  hitRatePct: number;
  lastHitLatencyMs: number | null;
  compressionRatio: string;
  estimatedSavedRequests: number;
}

export interface SemanticLookupResult {
  hit: boolean;
  entry?: SemanticCacheEntry;
  similarity: number;
  hammingDistance: number;
  latencyMs: number;
}

const VAULT_DIR_NAME = 'master_compute_vault';
const SEMANTIC_CACHE_KEY = 'mc_compute_semantic_cache_v1';
const SEMANTIC_STATS_KEY = 'mc_compute_semantic_stats_v1';
const MAX_CACHE_ENTRIES = 150;

function popcount32(x: number): number {
  let n = x >>> 0;
  n = n - ((n >>> 1) & 0x55555555);
  n = (n & 0x33333333) + ((n >>> 2) & 0x33333333);
  return ((((n + (n >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24) & 0xff;
}

function fnv1aHash(str: string, seed = 2166136261): number {
  let h = seed >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(norm: string): string[] {
  if (!norm) return [];
  return norm.split(' ').filter(Boolean);
}

/**
 * Generates a 256-bit Binary Quantized (BQ) embedding packed into 8 uint32 words
 * (32 bytes vs 1,024 bytes for FP32 256-dim -> 32x memory reduction).
 */
export function computeBinarySignature(text: string): { bq: number[]; tokens: string[]; normalized: string } {
  const normalized = normalizeText(text);
  const tokens = tokenize(normalized);
  const accum = new Float32Array(256);

  // Word unigrams + bigrams + character 3-grams projected via signed random hashing
  const features: string[] = [...tokens];
  for (let i = 0; i < tokens.length - 1; i++) {
    features.push(`${tokens[i]}_${tokens[i + 1]}`);
  }
  for (const tok of tokens) {
    if (tok.length >= 3) {
      for (let j = 0; j <= tok.length - 3; j++) {
        features.push(`~${tok.slice(j, j + 3)}`);
      }
    }
  }

  for (const feat of features) {
    let s = fnv1aHash(feat, 2166136261) || 1;
    const weight = feat.startsWith('~') ? 0.45 : feat.includes('_') ? 1.2 : 1.0;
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

  const bq: number[] = new Array(8).fill(0);
  for (let i = 0; i < 256; i++) {
    if (accum[i] >= 0) {
      const word = i >>> 5;
      const bit = i & 31;
      bq[word] = (bq[word] | (1 << bit)) >>> 0;
    }
  }

  return { bq, tokens, normalized };
}

function hammingDistance256(a: number[], b: number[]): number {
  let dist = 0;
  for (let i = 0; i < 8; i++) {
    dist += popcount32(((a[i] || 0) ^ (b[i] || 0)) >>> 0);
  }
  return dist;
}

function jaccardSimilarity(aTokens: string[], bTokens: string[]): number {
  if (aTokens.length === 0 && bTokens.length === 0) return 1;
  if (aTokens.length === 0 || bTokens.length === 0) return 0;
  const setA = new Set(aTokens);
  const setB = new Set(bTokens);
  let intersection = 0;
  for (const t of setA) {
    if (setB.has(t)) intersection++;
  }
  const union = setA.size + setB.size - intersection;
  return union > 0 ? intersection / union : 0;
}

function numbersMatch(aTokens: string[], bTokens: string[]): boolean {
  const numsA = aTokens.filter((t) => /^\d+$/.test(t)).join(',');
  const numsB = bTokens.filter((t) => /^\d+$/.test(t)).join(',');
  return numsA === numsB;
}

class ComputeCacheService {
  private entries: SemanticCacheEntry[] = [];
  private totalHits = 0;
  private totalMisses = 0;
  private lastHitLatencyMs: number | null = null;
  private loaded = false;
  private channel: BroadcastChannel | null = null;
  private listeners = new Set<() => void>();

  private initBroadcastChannel(): void {
    if (this.channel || typeof BroadcastChannel === 'undefined') return;
    try {
      this.channel = new BroadcastChannel('master_cloud_compute_sync');
      this.channel.onmessage = (ev) => {
        if (ev?.data?.type === 'semantic_cache_updated') {
          this.loaded = false;
          this.ensureLoaded();
          for (const cb of this.listeners) cb();
        }
      };
    } catch {}
  }

  public onSync(listener: () => void): () => void {
    this.initBroadcastChannel();
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private ensureLoaded(): void {
    if (this.loaded || typeof window === 'undefined') return;
    this.loaded = true;
    this.initBroadcastChannel();
    try {
      const raw = localStorage.getItem(SEMANTIC_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) this.entries = parsed;
      }
      const statsRaw = localStorage.getItem(SEMANTIC_STATS_KEY);
      if (statsRaw) {
        const st = JSON.parse(statsRaw);
        this.totalHits = Number(st.totalHits) || 0;
        this.totalMisses = Number(st.totalMisses) || 0;
        this.lastHitLatencyMs = typeof st.lastHitLatencyMs === 'number' ? st.lastHitLatencyMs : null;
      }
    } catch {
      this.entries = [];
    }
  }

  private persistCache(): void {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(SEMANTIC_CACHE_KEY, JSON.stringify(this.entries));
      localStorage.setItem(
        SEMANTIC_STATS_KEY,
        JSON.stringify({
          totalHits: this.totalHits,
          totalMisses: this.totalMisses,
          lastHitLatencyMs: this.lastHitLatencyMs,
        })
      );
    } catch {
      // Trim oldest half if localStorage quota is tight
      if (this.entries.length > 20) {
        this.entries = this.entries.slice(0, Math.floor(this.entries.length / 2));
        try {
          localStorage.setItem(SEMANTIC_CACHE_KEY, JSON.stringify(this.entries));
        } catch {}
      }
    }
    try {
      this.channel?.postMessage({ type: 'semantic_cache_updated', at: Date.now() });
      for (const cb of this.listeners) cb();
    } catch {}
  }

  public lookupSemanticCache(query: string, threshold = 0.88): SemanticLookupResult {
    this.ensureLoaded();
    const start = performance.now();
    const { bq, tokens, normalized } = computeBinarySignature(query);

    if (!normalized || this.entries.length === 0) {
      this.totalMisses++;
      this.persistCache();
      return { hit: false, similarity: 0, hammingDistance: 256, latencyMs: Math.round((performance.now() - start) * 100) / 100 };
    }

    let bestEntry: SemanticCacheEntry | undefined;
    let bestScore = 0;
    let bestHamming = 256;

    for (const entry of this.entries) {
      // Exact normalized match short-circuit
      if (entry.normalizedQuery === normalized) {
        bestEntry = entry;
        bestScore = 1.0;
        bestHamming = 0;
        break;
      }

      // Skip entries whose numeric constraints differ
      if (!numbersMatch(tokens, entry.tokens)) continue;

      const dist = hammingDistance256(bq, entry.bqSignature);
      const bqSim = 1 - dist / 256;
      if (bqSim < 0.72) continue;

      const jaccard = jaccardSimilarity(tokens, entry.tokens);
      const combined = bqSim * 0.45 + jaccard * 0.55;
      if (combined > bestScore) {
        bestScore = combined;
        bestEntry = entry;
        bestHamming = dist;
      }
    }

    const elapsed = Math.max(0.1, Math.round((performance.now() - start) * 100) / 100);

    if (bestEntry && bestScore >= threshold) {
      bestEntry.hits += 1;
      bestEntry.lastHitAt = Date.now();
      this.totalHits += 1;
      this.lastHitLatencyMs = elapsed;
      this.persistCache();
      return {
        hit: true,
        entry: bestEntry,
        similarity: Math.round(bestScore * 1000) / 1000,
        hammingDistance: bestHamming,
        latencyMs: elapsed,
      };
    }

    this.totalMisses += 1;
    this.persistCache();
    return {
      hit: false,
      similarity: Math.round(bestScore * 1000) / 1000,
      hammingDistance: bestHamming,
      latencyMs: elapsed,
    };
  }

  public storeSemanticCache(query: string, response: string, modelUsed: string, routeTier: string): void {
    this.ensureLoaded();
    const { bq, tokens, normalized } = computeBinarySignature(query);
    if (!normalized || !response.trim()) return;

    const existingIdx = this.entries.findIndex((e) => e.normalizedQuery === normalized);
    const now = Date.now();
    if (existingIdx >= 0) {
      this.entries[existingIdx] = {
        ...this.entries[existingIdx],
        response,
        modelUsed,
        routeTier,
        lastHitAt: now,
      };
    } else {
      this.entries.unshift({
        id: `sc_${now}_${Math.random().toString(36).slice(2, 7)}`,
        query: query.trim(),
        normalizedQuery: normalized,
        modelUsed,
        routeTier,
        response,
        bqSignature: bq,
        tokens,
        createdAt: now,
        lastHitAt: now,
        hits: 0,
      });
      if (this.entries.length > MAX_CACHE_ENTRIES) {
        this.entries = this.entries.slice(0, MAX_CACHE_ENTRIES);
      }
    }
    this.persistCache();
  }

  public getSemanticCacheStats(): SemanticCacheStats {
    this.ensureLoaded();
    const total = this.totalHits + this.totalMisses;
    return {
      entriesCount: this.entries.length,
      maxEntries: MAX_CACHE_ENTRIES,
      totalHits: this.totalHits,
      totalMisses: this.totalMisses,
      hitRatePct: total > 0 ? Math.round((this.totalHits / total) * 1000) / 10 : 0,
      lastHitLatencyMs: this.lastHitLatencyMs,
      compressionRatio: '32x (256-bit BQ)',
      estimatedSavedRequests: this.totalHits,
    };
  }

  public listSemanticEntries(): SemanticCacheEntry[] {
    this.ensureLoaded();
    return [...this.entries];
  }

  public clearSemanticCache(): void {
    this.entries = [];
    this.totalHits = 0;
    this.totalMisses = 0;
    this.lastHitLatencyMs = null;
    this.persistCache();
  }

  // ───────────────────────────────────────────────────────────────────────────
  // OPFS (Origin Private File System) Persistent Model & Shader Cache Vault
  // ───────────────────────────────────────────────────────────────────────────

  public async getOpfsVaultStatus(): Promise<OpfsVaultStatus> {
    const nav = typeof navigator !== 'undefined' ? (navigator as any) : null;
    if (!nav?.storage || typeof nav.storage.getDirectory !== 'function') {
      return {
        supported: false,
        persisted: false,
        quotaBytes: 0,
        usageBytes: 0,
        vaultBytes: 0,
        files: [],
      };
    }

    try {
      const [estimate, persisted, root] = await Promise.all([
        nav.storage.estimate().catch(() => ({ quota: 0, usage: 0 })),
        nav.storage.persisted ? nav.storage.persisted().catch(() => false) : Promise.resolve(false),
        nav.storage.getDirectory(),
      ]);

      const vaultDir = await root.getDirectoryHandle(VAULT_DIR_NAME, { create: true });
      const files: OpfsVaultFile[] = [];
      let vaultBytes = 0;

      for await (const [name, handle] of vaultDir.entries()) {
        if (handle.kind === 'file') {
          const file = await handle.getFile();
          files.push({
            name,
            sizeBytes: file.size,
            lastModified: file.lastModified,
          });
          vaultBytes += file.size;
        }
      }

      files.sort((a, b) => b.lastModified - a.lastModified);

      return {
        supported: true,
        persisted: Boolean(persisted),
        quotaBytes: Number(estimate?.quota) || 0,
        usageBytes: Number(estimate?.usage) || 0,
        vaultBytes,
        files,
      };
    } catch {
      return {
        supported: false,
        persisted: false,
        quotaBytes: 0,
        usageBytes: 0,
        vaultBytes: 0,
        files: [],
      };
    }
  }

  public async requestStoragePersistence(): Promise<boolean> {
    const nav = typeof navigator !== 'undefined' ? (navigator as any) : null;
    if (!nav?.storage || typeof nav.storage.persist !== 'function') return false;
    try {
      return Boolean(await nav.storage.persist());
    } catch {
      return false;
    }
  }

  public async writeOpfsArtifact(filename: string, data: Uint8Array | string): Promise<number> {
    const nav = typeof navigator !== 'undefined' ? (navigator as any) : null;
    if (!nav?.storage?.getDirectory) {
      throw new Error('OPFS is not supported in this browser.');
    }
    const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, '_');
    const root = await nav.storage.getDirectory();
    const vaultDir = await root.getDirectoryHandle(VAULT_DIR_NAME, { create: true });
    const fileHandle = await vaultDir.getFileHandle(safeName, { create: true });
    const writable = await fileHandle.createWritable();
    const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
    await writable.write(bytes);
    await writable.close();
    return bytes.byteLength;
  }

  public async readOpfsArtifact(filename: string): Promise<Uint8Array | null> {
    const nav = typeof navigator !== 'undefined' ? (navigator as any) : null;
    if (!nav?.storage?.getDirectory) return null;
    try {
      const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, '_');
      const root = await nav.storage.getDirectory();
      const vaultDir = await root.getDirectoryHandle(VAULT_DIR_NAME, { create: true });
      const fileHandle = await vaultDir.getFileHandle(safeName, { create: false });
      const file = await fileHandle.getFile();
      const buf = await file.arrayBuffer();
      return new Uint8Array(buf);
    } catch {
      return null;
    }
  }

  public async deleteOpfsArtifact(filename: string): Promise<void> {
    const nav = typeof navigator !== 'undefined' ? (navigator as any) : null;
    if (!nav?.storage?.getDirectory) return;
    const root = await nav.storage.getDirectory();
    const vaultDir = await root.getDirectoryHandle(VAULT_DIR_NAME, { create: true });
    await vaultDir.removeEntry(filename).catch(() => {});
  }

  public async clearOpfsVault(): Promise<void> {
    const nav = typeof navigator !== 'undefined' ? (navigator as any) : null;
    if (!nav?.storage?.getDirectory) return;
    const root = await nav.storage.getDirectory();
    const vaultDir = await root.getDirectoryHandle(VAULT_DIR_NAME, { create: true });
    const names: string[] = [];
    for await (const [name] of vaultDir.entries()) {
      names.push(name);
    }
    for (const name of names) {
      await vaultDir.removeEntry(name).catch(() => {});
    }
  }
}

export const computeCacheService = new ComputeCacheService();
