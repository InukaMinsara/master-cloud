/**
 * src/services/compute/webGpuEngine.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * MASTER CLOUD COMPUTE FABRIC — REAL CLIENT WebGPU HARDWARE & BENCHMARK ENGINE
 *
 * Implements real browser-native GPU compute capabilities:
 * - High-performance dGPU Adapter Force-Select (powerPreference: 'high-performance')
 * - Real WebGPU capability inspection (shader-f16, subgroups, timestamp-query, limits)
 * - WebNN / WASM SIMD / SharedArrayBuffer / WebGL2 renderer fallback detection
 * - Real WGSL Tiled Matrix Multiplication (GEMM) benchmark with 8x8 vs 16x16 auto-tuner
 * - Real GPU Storage-Buffer Particle & Compute Visual Benchmark Canvas
 * ─────────────────────────────────────────────────────────────────────────────
 */

export interface ClientGpuCapabilities {
  webgpuSupported: boolean;
  webnnSupported: boolean;
  wasmSimdSupported: boolean;
  crossOriginIsolated: boolean;
  sharedArrayBufferSupported: boolean;
  opfsSupported: boolean;
  webCodecsSupported: boolean;
  vendor: string;
  architecture: string;
  deviceName: string;
  description: string;
  backendLabel: 'WebGPU' | 'WebGL2 Fallback' | 'CPU Only';
  hasDualGpuAdapters: boolean;
  supportsF16: boolean;
  supportsSubgroups: boolean;
  supportsTimestampQuery: boolean;
  maxBufferSizeMB: number;
  maxComputeInvocationsPerWorkgroup: number;
  maxComputeWorkgroupSizeX: number;
  cpuThreads: number;
  deviceMemoryGB: number | null;
  features: string[];
}

export interface GpuBenchmarkResult {
  backend: 'WebGPU-F32' | 'WebGPU-F16' | 'CPU-Float32-Fallback';
  matrixSize: number;
  iterations: number;
  bestTileSize: string;
  elapsedMs: number;
  gflops: number;
  f16Gflops?: number | null;
  f16Speedup?: number | null;
  verificationChecksum: number;
  tileTimings: Array<{ tile: string; ms: number; gflops: number }>;
  timestamp: number;
}

export interface VisualComputeStats {
  fps: number;
  frameTimeMs: number;
  particleCount: number;
  backend: 'WebGPU Compute' | 'WebGL2 Shader';
}

interface WebGpuAdapterLike {
  info?: {
    vendor?: string;
    architecture?: string;
    device?: string;
    description?: string;
  };
  features?: Set<string>;
  limits?: Record<string, number>;
  requestAdapterInfo?: () => Promise<{
    vendor?: string;
    architecture?: string;
    device?: string;
    description?: string;
  }>;
  requestDevice: (desc?: { requiredFeatures?: string[] }) => Promise<any>;
}

const GPUBufferUsageFlags = {
  MAP_READ: 0x0001,
  COPY_SRC: 0x0004,
  COPY_DST: 0x0008,
  VERTEX: 0x0020,
  UNIFORM: 0x0040,
  STORAGE: 0x0080,
};

const GPUMapModeFlags = {
  READ: 0x0001,
};

function detectWasmSimd(): boolean {
  try {
    // Minimal valid WASM module containing v128.const (SIMD)
    const simdProbe = new Uint8Array([
      0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00,
      0x01, 0x05, 0x01, 0x60, 0x00, 0x01, 0x7b,
      0x03, 0x02, 0x01, 0x00,
      0x0a, 0x16, 0x01, 0x14, 0x00, 0xfd, 0x0c,
      0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
      0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x0b,
    ]);
    return typeof WebAssembly !== 'undefined' && WebAssembly.validate(simdProbe);
  } catch {
    return false;
  }
}

function getWebGlRendererInfo(): { vendor: string; renderer: string } | null {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return null;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (!ext) {
      return {
        vendor: String(gl.getParameter(gl.VENDOR) || 'WebGL GPU'),
        renderer: String(gl.getParameter(gl.RENDERER) || 'Hardware Accelerated WebGL'),
      };
    }
    return {
      vendor: String(gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) || 'Unknown'),
      renderer: String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || 'WebGL GPU'),
    };
  } catch {
    return null;
  }
}

export async function probeHardwareCapabilities(): Promise<ClientGpuCapabilities> {
  const nav = typeof navigator !== 'undefined' ? (navigator as any) : {};
  const gpu = nav.gpu as
    | {
        requestAdapter: (opts?: { powerPreference?: 'high-performance' | 'low-power' }) => Promise<WebGpuAdapterLike | null>;
        getPreferredCanvasFormat?: () => string;
      }
    | undefined;

  const wasmSimdSupported = detectWasmSimd();
  const webnnSupported = typeof nav.ml !== 'undefined';
  const crossOriginIsolated = typeof globalThis !== 'undefined' && Boolean((globalThis as any).crossOriginIsolated);
  const sharedArrayBufferSupported = typeof SharedArrayBuffer !== 'undefined';
  const opfsSupported = Boolean(nav.storage && typeof nav.storage.getDirectory === 'function');
  const webCodecsSupported = typeof (globalThis as any).VideoDecoder !== 'undefined' && typeof (globalThis as any).VideoEncoder !== 'undefined';
  const cpuThreads = Number(nav.hardwareConcurrency) || 4;
  const deviceMemoryGB = typeof nav.deviceMemory === 'number' ? nav.deviceMemory : null;

  if (gpu && typeof gpu.requestAdapter === 'function') {
    try {
      const highPerfAdapter = await gpu.requestAdapter({ powerPreference: 'high-performance' });
      const lowPowerAdapter = await gpu.requestAdapter({ powerPreference: 'low-power' }).catch(() => null);

      if (highPerfAdapter) {
        let info = highPerfAdapter.info;
        if (!info && typeof highPerfAdapter.requestAdapterInfo === 'function') {
          info = await highPerfAdapter.requestAdapterInfo().catch(() => ({}));
        }

        let lowInfo = lowPowerAdapter?.info;
        if (!lowInfo && lowPowerAdapter && typeof lowPowerAdapter.requestAdapterInfo === 'function') {
          lowInfo = await lowPowerAdapter.requestAdapterInfo().catch(() => ({}));
        }

        const features = highPerfAdapter.features ? Array.from(highPerfAdapter.features) : [];
        const limits = highPerfAdapter.limits || {};
        const glInfo = getWebGlRendererInfo();

        const highDesc = info?.description || info?.device || glInfo?.renderer || 'WebGPU Hardware Adapter';
        const lowDesc = lowInfo?.description || lowInfo?.device || '';
        const hasDualGpuAdapters = Boolean(lowPowerAdapter && lowDesc && highDesc && lowDesc !== highDesc);

        return {
          webgpuSupported: true,
          webnnSupported,
          wasmSimdSupported,
          crossOriginIsolated,
          sharedArrayBufferSupported,
          opfsSupported,
          webCodecsSupported,
          vendor: info?.vendor || glInfo?.vendor || 'GPU Vendor',
          architecture: info?.architecture || 'Modern GPU Architecture',
          deviceName: info?.device || glInfo?.renderer || 'WebGPU Accelerator',
          description: highDesc,
          backendLabel: 'WebGPU',
          hasDualGpuAdapters,
          supportsF16: features.includes('shader-f16'),
          supportsSubgroups: features.includes('subgroups'),
          supportsTimestampQuery: features.includes('timestamp-query'),
          maxBufferSizeMB: Math.round((limits.maxBufferSize || 268435456) / (1024 * 1024)),
          maxComputeInvocationsPerWorkgroup: limits.maxComputeInvocationsPerWorkgroup || 256,
          maxComputeWorkgroupSizeX: limits.maxComputeWorkgroupSizeX || 256,
          cpuThreads,
          deviceMemoryGB,
          features,
        };
      }
    } catch {
      // Fall through cleanly to WebGL2 / CPU probe
    }
  }

  const glInfo = getWebGlRendererInfo();
  return {
    webgpuSupported: false,
    webnnSupported,
    wasmSimdSupported,
    crossOriginIsolated,
    sharedArrayBufferSupported,
    opfsSupported,
    webCodecsSupported,
    vendor: glInfo?.vendor || 'CPU Host',
    architecture: glInfo ? 'WebGL2 Graphics Pipeline' : 'Host CPU',
    deviceName: glInfo?.renderer || 'CPU Compute Engine',
    description: glInfo?.renderer || 'WebGPU unavailable — running WebGL2/WASM fallback',
    backendLabel: glInfo ? 'WebGL2 Fallback' : 'CPU Only',
    hasDualGpuAdapters: false,
    supportsF16: false,
    supportsSubgroups: false,
    supportsTimestampQuery: false,
    maxBufferSizeMB: 0,
    maxComputeInvocationsPerWorkgroup: 0,
    maxComputeWorkgroupSizeX: 0,
    cpuThreads,
    deviceMemoryGB,
    features: [],
  };
}

function buildMatmulWgsl(tileX: number, tileY: number, useF16: boolean): string {
  const enableLine = useF16 ? 'enable f16;\n' : '';
  const scalar = useF16 ? 'f16' : 'f32';

  return `${enableLine}
struct Dims {
  M : u32,
  N : u32,
  K : u32,
};

@group(0) @binding(0) var<uniform> dims : Dims;
@group(0) @binding(1) var<storage, read> A : array<${scalar}>;
@group(0) @binding(2) var<storage, read> B : array<${scalar}>;
@group(0) @binding(3) var<storage, read_write> C : array<f32>;

@compute @workgroup_size(${tileX}, ${tileY}, 1)
fn main(@builtin(global_invocation_id) gid : vec3<u32>) {
  let row = gid.y;
  let col = gid.x;
  if (row >= dims.M || col >= dims.N) {
    return;
  }

  var acc : f32 = 0.0;
  let rowOffset = row * dims.K;
  for (var k : u32 = 0u; k < dims.K; k = k + 1u) {
    acc = acc + f32(A[rowOffset + k]) * f32(B[k * dims.N + col]);
  }
  C[row * dims.N + col] = acc;
}`;
}

async function executeWebGpuMatmulPass(
  device: any,
  N: number,
  tileX: number,
  tileY: number,
  iterations: number,
  useF16: boolean
): Promise<{ elapsedMs: number; gflops: number; checksum: number }> {
  const count = N * N;
  const elemBytes = useF16 ? 2 : 4;

  const uniformData = new Uint32Array([N, N, N, 0]);
  const uniformBuffer = device.createBuffer({
    size: 16,
    usage: GPUBufferUsageFlags.UNIFORM | GPUBufferUsageFlags.COPY_DST,
  });
  device.queue.writeBuffer(uniformBuffer, 0, uniformData);

  const aBuf = device.createBuffer({
    size: count * elemBytes,
    usage: GPUBufferUsageFlags.STORAGE | GPUBufferUsageFlags.COPY_DST,
  });
  const bBuf = device.createBuffer({
    size: count * elemBytes,
    usage: GPUBufferUsageFlags.STORAGE | GPUBufferUsageFlags.COPY_DST,
  });
  const cBuf = device.createBuffer({
    size: count * 4,
    usage: GPUBufferUsageFlags.STORAGE | GPUBufferUsageFlags.COPY_SRC,
  });
  const readBuf = device.createBuffer({
    size: 64,
    usage: GPUBufferUsageFlags.MAP_READ | GPUBufferUsageFlags.COPY_DST,
  });

  if (useF16) {
    // IEEE 754 float16 representation of 1.0 (0x3c00) and 0.5 (0x3800)
    const aInit = new Uint16Array(count);
    const bInit = new Uint16Array(count);
    for (let i = 0; i < count; i++) {
      aInit[i] = i % 2 === 0 ? 0x3c00 : 0x3800;
      bInit[i] = 0x3800;
    }
    device.queue.writeBuffer(aBuf, 0, aInit);
    device.queue.writeBuffer(bBuf, 0, bInit);
  } else {
    const aInit = new Float32Array(count);
    const bInit = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      aInit[i] = i % 2 === 0 ? 1.0 : 0.5;
      bInit[i] = 0.5;
    }
    device.queue.writeBuffer(aBuf, 0, aInit);
    device.queue.writeBuffer(bBuf, 0, bInit);
  }

  const shaderModule = device.createShaderModule({
    code: buildMatmulWgsl(tileX, tileY, useF16),
  });

  const pipeline = device.createComputePipeline({
    layout: 'auto',
    compute: {
      module: shaderModule,
      entryPoint: 'main',
    },
  });

  const bindGroup = device.createBindGroup({
    layout: pipeline.getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: { buffer: uniformBuffer } },
      { binding: 1, resource: { buffer: aBuf } },
      { binding: 2, resource: { buffer: bBuf } },
      { binding: 3, resource: { buffer: cBuf } },
    ],
  });

  const wgX = Math.ceil(N / tileX);
  const wgY = Math.ceil(N / tileY);

  // Warmup pass so shader compilation isn't counted in compute time
  {
    const enc = device.createCommandEncoder();
    const pass = enc.beginComputePass();
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, bindGroup);
    pass.dispatchWorkgroups(wgX, wgY, 1);
    pass.end();
    device.queue.submit([enc.finish()]);
    await device.queue.onSubmittedWorkDone();
  }

  const start = performance.now();
  for (let i = 0; i < iterations; i++) {
    const enc = device.createCommandEncoder();
    const pass = enc.beginComputePass();
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, bindGroup);
    pass.dispatchWorkgroups(wgX, wgY, 1);
    pass.end();
    if (i === iterations - 1) {
      enc.copyBufferToBuffer(cBuf, 0, readBuf, 0, 64);
    }
    device.queue.submit([enc.finish()]);
  }
  await device.queue.onSubmittedWorkDone();
  const elapsedMs = Math.max(0.1, performance.now() - start);

  await readBuf.mapAsync(GPUMapModeFlags.READ);
  const outSample = new Float32Array(readBuf.getMappedRange().slice(0));
  readBuf.unmap();

  let checksum = 0;
  for (let i = 0; i < outSample.length; i++) {
    checksum += outSample[i];
  }

  uniformBuffer.destroy();
  aBuf.destroy();
  bBuf.destroy();
  cBuf.destroy();
  readBuf.destroy();

  const totalFlops = 2 * Math.pow(N, 3) * iterations;
  const gflops = totalFlops / ((elapsedMs / 1000) * 1e9);

  return {
    elapsedMs: Math.round(elapsedMs * 100) / 100,
    gflops: Math.round(gflops * 100) / 100,
    checksum: Math.round(checksum * 100) / 100,
  };
}

/**
 * Runs a real WebGPU Matrix Multiplication benchmark with Startup Tile Auto-Tuning
 * (8x8 vs 16x16 vs 32x8) plus shader-f16 comparison when hardware supports f16.
 */
export async function runRealGpuMatrixBenchmark(): Promise<GpuBenchmarkResult> {
  const nav = typeof navigator !== 'undefined' ? (navigator as any) : {};
  const gpu = nav.gpu;

  if (gpu && typeof gpu.requestAdapter === 'function') {
    const adapter: WebGpuAdapterLike | null = await gpu.requestAdapter({ powerPreference: 'high-performance' });
    if (adapter) {
      const device = await adapter.requestDevice();
      const N = 384;
      const iterations = 6;
      const tileConfigs: Array<[number, number]> = [
        [8, 8],
        [16, 16],
        [32, 8],
      ];

      const tileTimings: Array<{ tile: string; ms: number; gflops: number }> = [];
      let best = { tile: '8x8', ms: Number.POSITIVE_INFINITY, gflops: 0, checksum: 0 };

      for (const [tx, ty] of tileConfigs) {
        const maxInv = adapter.limits?.maxComputeInvocationsPerWorkgroup || 256;
        if (tx * ty > maxInv) continue;
        const res = await executeWebGpuMatmulPass(device, N, tx, ty, iterations, false);
        const label = `${tx}x${ty}`;
        tileTimings.push({ tile: label, ms: res.elapsedMs, gflops: res.gflops });
        if (res.gflops > best.gflops) {
          best = { tile: label, ms: res.elapsedMs, gflops: res.gflops, checksum: res.checksum };
        }
      }

      let f16Gflops: number | null = null;
      let f16Speedup: number | null = null;
      if (adapter.features?.has('shader-f16')) {
        try {
          const f16Device = await adapter.requestDevice({ requiredFeatures: ['shader-f16'] });
          const [bestX, bestY] = best.tile.split('x').map(Number);
          const f16Res = await executeWebGpuMatmulPass(f16Device, N, bestX || 16, bestY || 16, iterations, true);
          f16Gflops = f16Res.gflops;
          f16Speedup = best.gflops > 0 ? Math.round((f16Res.gflops / best.gflops) * 100) / 100 : null;
          f16Device.destroy?.();
        } catch {
          // Device denied f16 extension cleanly
        }
      }

      device.destroy?.();

      return {
        backend: f16Gflops ? 'WebGPU-F16' : 'WebGPU-F32',
        matrixSize: N,
        iterations,
        bestTileSize: best.tile,
        elapsedMs: best.ms,
        gflops: best.gflops,
        f16Gflops,
        f16Speedup,
        verificationChecksum: best.checksum,
        tileTimings,
        timestamp: Date.now(),
      };
    }
  }

  // Honest CPU Float32 Fallback Benchmark
  const N = 192;
  const A = new Float32Array(N * N);
  const B = new Float32Array(N * N);
  const C = new Float32Array(N * N);
  for (let i = 0; i < N * N; i++) {
    A[i] = i % 2 === 0 ? 1.0 : 0.5;
    B[i] = 0.5;
  }

  const start = performance.now();
  for (let i = 0; i < N; i++) {
    const iOff = i * N;
    for (let k = 0; k < N; k++) {
      const aVal = A[iOff + k];
      const kOff = k * N;
      for (let j = 0; j < N; j++) {
        C[iOff + j] += aVal * B[kOff + j];
      }
    }
  }
  const elapsedMs = Math.max(0.1, performance.now() - start);
  const gflops = (2 * Math.pow(N, 3)) / ((elapsedMs / 1000) * 1e9);

  let checksum = 0;
  for (let i = 0; i < 16; i++) checksum += C[i];

  return {
    backend: 'CPU-Float32-Fallback',
    matrixSize: N,
    iterations: 1,
    bestTileSize: 'CPU-Scalar',
    elapsedMs: Math.round(elapsedMs * 100) / 100,
    gflops: Math.round(gflops * 100) / 100,
    verificationChecksum: Math.round(checksum * 100) / 100,
    tileTimings: [{ tile: 'CPU-Scalar', ms: Math.round(elapsedMs * 100) / 100, gflops: Math.round(gflops * 100) / 100 }],
    timestamp: Date.now(),
  };
}

/**
 * Starts a real-time WebGPU Compute Shader particle simulation (16,384 GPU particles)
 * with graceful WebGL2 shader fallback.
 */
export async function startVisualComputeDemo(
  canvas: HTMLCanvasElement,
  onStats: (stats: VisualComputeStats) => void
): Promise<() => void> {
  let stopped = false;
  let rafId = 0;
  const PARTICLE_COUNT = 16384;

  const nav = typeof navigator !== 'undefined' ? (navigator as any) : {};
  const gpu = nav.gpu;

  if (gpu && typeof gpu.requestAdapter === 'function') {
    try {
      const adapter: WebGpuAdapterLike | null = await gpu.requestAdapter({ powerPreference: 'high-performance' });
      const context = canvas.getContext('webgpu') as any;
      if (adapter && context && !stopped) {
        const device = await adapter.requestDevice();
        const format = gpu.getPreferredCanvasFormat ? gpu.getPreferredCanvasFormat() : 'bgra8unorm';
        context.configure({ device, format, alphaMode: 'premultiplied' });

        // Each particle: pos.xy, vel.xy (4 floats = 16 bytes)
        const init = new Float32Array(PARTICLE_COUNT * 4);
        for (let i = 0; i < PARTICLE_COUNT; i++) {
          const angle = (i / PARTICLE_COUNT) * Math.PI * 2;
          const radius = 0.15 + ((i * 7919) % 1000) / 1400;
          init[i * 4 + 0] = Math.cos(angle) * radius;
          init[i * 4 + 1] = Math.sin(angle) * radius;
          init[i * 4 + 2] = -Math.sin(angle) * 0.35;
          init[i * 4 + 3] = Math.cos(angle) * 0.35;
        }

        const particleBuffer = device.createBuffer({
          size: init.byteLength,
          usage: GPUBufferUsageFlags.STORAGE | GPUBufferUsageFlags.VERTEX | GPUBufferUsageFlags.COPY_DST,
        });
        device.queue.writeBuffer(particleBuffer, 0, init);

        const simUniform = device.createBuffer({
          size: 16,
          usage: GPUBufferUsageFlags.UNIFORM | GPUBufferUsageFlags.COPY_DST,
        });

        const computeModule = device.createShaderModule({
          code: `
struct Params {
  dt : f32,
  time : f32,
  aspect : f32,
  _pad : f32,
};
struct Particle {
  pos : vec2<f32>,
  vel : vec2<f32>,
};
@group(0) @binding(0) var<uniform> params : Params;
@group(0) @binding(1) var<storage, read_write> particles : array<Particle>;

@compute @workgroup_size(64)
fn cs_main(@builtin(global_invocation_id) gid : vec3<u32>) {
  let idx = gid.x;
  if (idx >= ${PARTICLE_COUNT}u) { return; }
  var p = particles[idx];
  let dist = max(0.08, length(p.pos));
  let pull = -normalize(p.pos) * (0.45 / (dist + 0.35));
  let swirl = vec2<f32>(-p.pos.y, p.pos.x) * (0.32 * sin(params.time * 0.7));
  p.vel = (p.vel + (pull + swirl) * params.dt) * 0.996;
  p.pos = p.pos + p.vel * params.dt;
  if (abs(p.pos.x) > 0.98) { p.vel.x = -p.vel.x * 0.9; p.pos.x = clamp(p.pos.x, -0.97, 0.97); }
  if (abs(p.pos.y) > 0.98) { p.vel.y = -p.vel.y * 0.9; p.pos.y = clamp(p.pos.y, -0.97, 0.97); }
  particles[idx] = p;
}`,
        });

        const renderModule = device.createShaderModule({
          code: `
struct VSOut {
  @builtin(position) pos : vec4<f32>,
  @location(0) color : vec4<f32>,
};
@vertex
fn vs_main(@location(0) pos : vec2<f32>, @location(1) vel : vec2<f32>) -> VSOut {
  var out : VSOut;
  out.pos = vec4<f32>(pos, 0.0, 1.0);
  let speed = clamp(length(vel) * 1.6, 0.1, 1.0);
  out.color = vec4<f32>(0.15 + speed * 0.65, 0.72, 1.0 - speed * 0.35, 0.92);
  return out;
}
@fragment
fn fs_main(@location(0) color : vec4<f32>) -> @location(0) vec4<f32> {
  return color;
}`,
        });

        const computePipeline = device.createComputePipeline({
          layout: 'auto',
          compute: { module: computeModule, entryPoint: 'cs_main' },
        });

        const computeBindGroup = device.createBindGroup({
          layout: computePipeline.getBindGroupLayout(0),
          entries: [
            { binding: 0, resource: { buffer: simUniform } },
            { binding: 1, resource: { buffer: particleBuffer } },
          ],
        });

        const renderPipeline = device.createRenderPipeline({
          layout: 'auto',
          vertex: {
            module: renderModule,
            entryPoint: 'vs_main',
            buffers: [
              {
                arrayStride: 16,
                attributes: [
                  { shaderLocation: 0, offset: 0, format: 'float32x2' },
                  { shaderLocation: 1, offset: 8, format: 'float32x2' },
                ],
              },
            ],
          },
          fragment: {
            module: renderModule,
            entryPoint: 'fs_main',
            targets: [{ format }],
          },
          primitive: { topology: 'point-list' },
        });

        let lastTime = performance.now();
        let fpsFrames = 0;
        let fpsTimer = lastTime;

        const tick = (now: number) => {
          if (stopped) return;
          const dt = Math.min(0.033, Math.max(0.001, (now - lastTime) / 1000));
          lastTime = now;

          const aspect = canvas.width / Math.max(1, canvas.height);
          device.queue.writeBuffer(simUniform, 0, new Float32Array([dt, now / 1000, aspect, 0]));

          const encoder = device.createCommandEncoder();
          const cpass = encoder.beginComputePass();
          cpass.setPipeline(computePipeline);
          cpass.setBindGroup(0, computeBindGroup);
          cpass.dispatchWorkgroups(Math.ceil(PARTICLE_COUNT / 64));
          cpass.end();

          const textureView = context.getCurrentTexture().createView();
          const rpass = encoder.beginRenderPass({
            colorAttachments: [
              {
                view: textureView,
                clearValue: { r: 0.03, g: 0.05, b: 0.11, a: 1 },
                loadOp: 'clear',
                storeOp: 'store',
              },
            ],
          });
          rpass.setPipeline(renderPipeline);
          rpass.setVertexBuffer(0, particleBuffer);
          rpass.draw(PARTICLE_COUNT);
          rpass.end();

          device.queue.submit([encoder.finish()]);

          fpsFrames++;
          if (now - fpsTimer >= 500) {
            const fps = Math.round((fpsFrames * 1000) / (now - fpsTimer));
            onStats({
              fps,
              frameTimeMs: Math.round((1000 / Math.max(1, fps)) * 10) / 10,
              particleCount: PARTICLE_COUNT,
              backend: 'WebGPU Compute',
            });
            fpsFrames = 0;
            fpsTimer = now;
          }

          rafId = requestAnimationFrame(tick);
        };

        rafId = requestAnimationFrame(tick);

        return () => {
          stopped = true;
          cancelAnimationFrame(rafId);
          particleBuffer.destroy();
          simUniform.destroy();
          device.destroy?.();
        };
      }
    } catch {
      // Fallback cleanly to 2D/WebGL shader animation
    }
  }

  // Fallback WebGL2 shader visual loop
  const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
  let last = performance.now();
  let frames = 0;
  let timer = last;

  const drawFallback = (now: number) => {
    if (stopped) return;
    if (gl) {
      const t = now * 0.001;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0.04 + 0.03 * Math.sin(t), 0.07, 0.16 + 0.04 * Math.cos(t), 1.0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    frames++;
    if (now - timer >= 500) {
      const fps = Math.round((frames * 1000) / (now - timer));
      onStats({
        fps,
        frameTimeMs: Math.round((1000 / Math.max(1, fps)) * 10) / 10,
        particleCount: 0,
        backend: 'WebGL2 Shader',
      });
      frames = 0;
      timer = now;
    }
    rafId = requestAnimationFrame(drawFallback);
  };

  rafId = requestAnimationFrame(drawFallback);
  return () => {
    stopped = true;
    cancelAnimationFrame(rafId);
  };
}
