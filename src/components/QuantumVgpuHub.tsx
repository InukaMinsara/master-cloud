import React, { useState, useEffect, useRef } from 'react';
import {
  Zap,
  Cpu,
  HardDrive,
  Sparkles,
  Server,
  Radio,
  Play,
  Square,
  Plus,
  Trash2,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Database,
  Terminal,
  Copy,
  Check,
  ShieldCheck,
  Gauge,
  Layers,
  Lock,
  Film,
  Mic,
  FolderOpen,
  Users,
  Coins,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';
import { formatBytes } from '@/lib/utils';
import {
  FfmpegBenchmarkResult,
  LocalOllamaChatResult,
  VgpuService,
  VgpuStats,
} from '@/services/vgpuService';
import {
  ensureDesktopComputeEngine,
  getDesktopComputeToken,
  isMasterCloudDesktopApp,
} from '@/services/desktopBridge';
import {
  ClientGpuCapabilities,
  GpuBenchmarkResult,
  VisualComputeStats,
  probeHardwareCapabilities,
  runRealGpuMatrixBenchmark,
  startVisualComputeDemo,
} from '@/services/compute/webGpuEngine';
import {
  OpfsVaultStatus,
  SemanticCacheStats,
  computeCacheService,
} from '@/services/compute/computeCacheService';
import {
  NotebookExecutionResult,
  NotebookKernelTarget,
  pyodideNotebookEngine,
} from '@/services/compute/pyodideNotebookEngine';
import {
  ComputeDispatchResult,
  RemoteWorkerHealth,
  computeRouterService,
} from '@/services/compute/computeRouterService';
import {
  OnnxGenerationResult,
  OnnxModelStatus,
  localOnnxEngine,
} from '@/services/compute/localOnnxEngine';
import {
  AudioVadResult,
  CodecSupportReport,
  LocalVideoProcessResult,
  analyzeAudioVadZeroUpload,
  pickLocalMediaFileWithPicker,
  probeWebCodecsSupport,
  processLocalVideoZeroUpload,
} from '@/services/compute/localMediaLabService';
import { computeSwarmService } from '@/services/compute/computeSwarmService';
import { ComputeSwarmPanel } from '@/components/ComputeSwarmPanel';

type ComputeTab =
  | 'overview'
  | 'notebook'
  | 'ai_compute'
  | 'media_onnx'
  | 'visual_worker'
  | 'p2p_swarm';

interface NotebookCell {
  id: string;
  title: string;
  code: string;
  running: boolean;
  output: NotebookExecutionResult | null;
}

const DEFAULT_CELLS: NotebookCell[] = [
  {
    id: 'cell_1',
    title: 'Browser Python + NumPy Benchmark ($0 Cost)',
    code: `import time, math\n\nt0 = time.perf_counter()\ntotal = sum(math.sqrt(i) * math.sin(i * 0.01) for i in range(250_000))\nelapsed = (time.perf_counter() - t0) * 1000\nprint(f"Computed 250,000 trigonometric ops in {elapsed:.2f} ms")\nprint(f"Verification checksum: {total:.4f}")`,
    running: false,
    output: null,
  },
  {
    id: 'cell_2',
    title: 'Connected Cloud GPU PyTorch Probe (Colab / Kaggle / Local)',
    code: `import torch, time\n\nprint("PyTorch:", torch.__version__)\nprint("CUDA Available:", torch.cuda.is_available())\nif torch.cuda.is_available():\n    print("GPU Device:", torch.cuda.get_device_name(0))\n    a = torch.randn((2048, 2048), device="cuda", dtype=torch.float16)\n    b = torch.randn((2048, 2048), device="cuda", dtype=torch.float16)\n    torch.cuda.synchronize()\n    t0 = time.perf_counter()\n    c = a @ b\n    torch.cuda.synchronize()\n    dt = (time.perf_counter() - t0) * 1000\n    print(f"2048x2048 FP16 MatMul finished in {dt:.2f} ms")`,
    running: false,
    output: null,
  },
];

const COLAB_LAUNCHER_SNIPPET = `# Master Cloud Personal BYO GPU Worker Launcher
!pip install -q fastapi uvicorn pydantic pycloudflared
import os, secrets, subprocess, time
WORKER_TOKEN = secrets.token_urlsafe(24)

backend = '''
import io, os, time, secrets, contextlib, traceback, torch
from typing import Optional
from fastapi import FastAPI, HTTPException, Header
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

app = FastAPI()
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])
EXPECTED = os.environ.get("MC_WORKER_TOKEN", "")
GPU_NAME = torch.cuda.get_device_name(0) if torch.cuda.is_available() else "CPU"
TOTAL_VRAM = round(torch.cuda.get_device_properties(0).total_memory / (1024**3), 2) if torch.cuda.is_available() else 0
NS = {"torch": torch, "__name__": "__main__"}

@app.get("/health")
def health():
    free = round(torch.cuda.mem_get_info()[0] / (1024**3), 2) if torch.cuda.is_available() else 0
    return {"online": True, "device": "cuda" if torch.cuda.is_available() else "cpu", "gpu": GPU_NAME, "total_vram_gb": TOTAL_VRAM, "free_vram_gb": free, "supports_exec": True}

class ExecReq(BaseModel):
    code: str

@app.post("/api/v1/exec")
def exec_cell(req: ExecReq, authorization: Optional[str] = Header(default=None)):
    if EXPECTED and not secrets.compare_digest((authorization or "").replace("Bearer ", "").strip(), EXPECTED):
        raise HTTPException(status_code=401, detail="Invalid worker token")
    t0, out, err, ok, err_msg = time.perf_counter(), io.StringIO(), io.StringIO(), True, None
    try:
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            exec(compile(req.code, "<master-notebook>", "exec"), NS)
    except Exception:
        ok, err_msg = False, traceback.format_exc()
        err.write(err_msg)
    return {"success": ok, "stdout": out.getvalue(), "stderr": err.getvalue(), "elapsed_ms": round((time.perf_counter()-t0)*1000, 2), "hardware": f"{GPU_NAME} ({TOTAL_VRAM} GB)", "error": err_msg}
'''
open("mc_worker.py", "w").write(backend)
env = os.environ.copy(); env["MC_WORKER_TOKEN"] = WORKER_TOKEN
subprocess.Popen(["uvicorn", "mc_worker:app", "--host", "0.0.0.0", "--port", "8000"], env=env)
time.sleep(3)
from pycloudflared import try_cloudflare
tunnel = try_cloudflare(port=8000)
print("Worker URL:", tunnel.tunnel_url)
print("Bearer Token:", WORKER_TOKEN)`;

export function MasterComputeHub() {
  const [activeTab, setActiveTab] = useState<ComputeTab>('overview');
  const [caps, setCaps] = useState<ClientGpuCapabilities | null>(null);
  const [daemonStats, setDaemonStats] = useState<VgpuStats | null>(null);
  const [benchmark, setBenchmark] = useState<GpuBenchmarkResult | null>(null);
  const [isBenchmarking, setIsBenchmarking] = useState(false);

  // Notebook Studio state
  const [cells, setCells] = useState<NotebookCell[]>(DEFAULT_CELLS);
  const [kernelTarget, setKernelTarget] = useState<NotebookKernelTarget>('browser_pyodide');
  const [kernelStatus, setKernelStatus] = useState<string>('Idle (loads on first run)');

  // AI & Semantic Cache state
  const [computePrompt, setComputePrompt] = useState('');
  const [forceDeep, setForceDeep] = useState(false);
  const [bypassCache, setBypassCache] = useState(false);
  const [isDispatching, setIsDispatching] = useState(false);
  const [computeResult, setComputeResult] = useState<ComputeDispatchResult | null>(null);
  const [cacheStats, setCacheStats] = useState<SemanticCacheStats>(() =>
    computeCacheService.getSemanticCacheStats()
  );

  // Visual WebGPU Demo + OPFS + BYO Worker state
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const visualStopRef = useRef<(() => void) | null>(null);
  const [visualRunning, setVisualRunning] = useState(false);
  const [visualStats, setVisualStats] = useState<VisualComputeStats | null>(null);
  const [opfsStatus, setOpfsStatus] = useState<OpfsVaultStatus | null>(null);
  const [workerUrl, setWorkerUrl] = useState(() => computeRouterService.getSavedWorkerUrl());
  const [workerToken, setWorkerToken] = useState(() => computeRouterService.getSavedWorkerToken());
  const [workerHealth, setWorkerHealth] = useState<RemoteWorkerHealth | null>(null);
  const [testingWorker, setTestingWorker] = useState(false);
  const [copiedSnippet, setCopiedSnippet] = useState(false);

  // Local ONNX WebGPU + Zero-Upload Media Lab state
  const [onnxStatus, setOnnxStatus] = useState<OnnxModelStatus>(() => localOnnxEngine.getStatus());
  const [onnxPrompt, setOnnxPrompt] = useState('Hello Master AI');
  const [onnxRunning, setOnnxRunning] = useState(false);
  const [onnxResult, setOnnxResult] = useState<OnnxGenerationResult | null>(null);
  const [onnxStreamText, setOnnxStreamText] = useState('');
  const [codecSupport, setCodecSupport] = useState<CodecSupportReport | null>(null);
  const [pickedFile, setPickedFile] = useState<File | null>(null);
  const [mediaProcessing, setMediaProcessing] = useState(false);
  const [videoProcessResult, setVideoProcessResult] = useState<LocalVideoProcessResult | null>(null);
  const [audioVadResult, setAudioVadResult] = useState<AudioVadResult | null>(null);

  // Desktop Native GPU + Local Ollama + FFmpeg state
  const [isDesktopApp] = useState<boolean>(() => isMasterCloudDesktopApp());
  const [startingDesktopDaemon, setStartingDesktopDaemon] = useState(false);
  const [localDaemonToken, setLocalDaemonToken] = useState<string>('');
  const [ffmpegBench, setFfmpegBench] = useState<FfmpegBenchmarkResult | null>(null);
  const [runningFfmpegBench, setRunningFfmpegBench] = useState(false);
  const [selectedOllamaModel, setSelectedOllamaModel] = useState<string>('');
  const [ollamaPrompt, setOllamaPrompt] = useState<string>('Explain GPU tensor cores in 2 sentences.');
  const [runningOllama, setRunningOllama] = useState(false);
  const [ollamaResult, setOllamaResult] = useState<LocalOllamaChatResult | null>(null);
  const [swarmCreditsBalance, setSwarmCreditsBalance] = useState<number | null>(null);

  const refreshTelemetry = async (forceDaemon = false) => {
    let desktopToken = localDaemonToken;
    if (isDesktopApp) {
      const boot = await ensureDesktopComputeEngine();
      if (boot.token) desktopToken = boot.token;
    }

    const [hwCaps, daemon, opfs, codecs] = await Promise.all([
      probeHardwareCapabilities(),
      VgpuService.getStats(forceDaemon),
      computeCacheService.getOpfsVaultStatus(),
      probeWebCodecsSupport(),
    ]);
    setCaps(hwCaps);
    setDaemonStats(daemon);
    setOpfsStatus(opfs);
    setCodecSupport(codecs);
    setOnnxStatus(localOnnxEngine.getStatus());
    setCacheStats(computeCacheService.getSemanticCacheStats());

    if (desktopToken) {
      setLocalDaemonToken(desktopToken);
      if (!workerToken) setWorkerToken(desktopToken);
    }
    const firstOllama = daemon?.localTools?.ollama?.models?.[0]?.name;
    if (firstOllama && !selectedOllamaModel) {
      setSelectedOllamaModel(firstOllama);
    }

    computeSwarmService
      .loadDashboardSnapshot()
      .then((snap) => {
        if (snap.account) {
          setSwarmCreditsBalance(Number(snap.account.balance_credits));
        }
      })
      .catch(() => {});
  };

  useEffect(() => {
    refreshTelemetry();
    const unsubKernel = pyodideNotebookEngine.onStatus((_status, msg) => {
      setKernelStatus(msg);
    });
    const unsubSync = computeCacheService.onSync(() => {
      setCacheStats(computeCacheService.getSemanticCacheStats());
    });
    return () => {
      unsubKernel();
      unsubSync();
      if (visualStopRef.current) {
        visualStopRef.current();
        visualStopRef.current = null;
      }
    };
  }, []);

  const handleRunBenchmark = async () => {
    setIsBenchmarking(true);
    try {
      const result = await runRealGpuMatrixBenchmark();
      setBenchmark(result);
      toast.success(`Benchmark complete: ${result.gflops} GFLOPS (${result.backend})`);
    } catch (err: any) {
      toast.error(err?.message || 'GPU benchmark failed');
    } finally {
      setIsBenchmarking(false);
    }
  };

  const handleRunCell = async (cellId: string) => {
    const targetCell = cells.find((c) => c.id === cellId);
    if (!targetCell) return;

    setCells((prev) => prev.map((c) => (c.id === cellId ? { ...c, running: true } : c)));
    try {
      const result = await pyodideNotebookEngine.executeCell(
        targetCell.code,
        kernelTarget,
        workerUrl,
        workerToken
      );
      setCells((prev) =>
        prev.map((c) => (c.id === cellId ? { ...c, running: false, output: result } : c))
      );
      if (result.success) {
        setKernelStatus(`Ready (${result.hardwareLabel})`);
      }
    } catch (err: any) {
      setCells((prev) =>
        prev.map((c) =>
          c.id === cellId
            ? {
                ...c,
                running: false,
                output: {
                  success: false,
                  stdout: '',
                  stderr: err?.message || 'Execution error',
                  resultText: '',
                  elapsedMs: 0,
                  kernelUsed: kernelTarget,
                  hardwareLabel: 'Error',
                },
              }
            : c
        )
      );
    }
  };

  const handleAddCell = () => {
    setCells((prev) => [
      ...prev,
      {
        id: `cell_${Date.now()}`,
        title: `Compute Cell #${prev.length + 1}`,
        code: `print("Hello from Master Cloud Compute!")`,
        running: false,
        output: null,
      },
    ]);
  };

  const handleInterruptKernel = () => {
    if (kernelTarget === 'browser_pyodide') {
      pyodideNotebookEngine.interruptExecution();
      setCells((prev) => prev.map((c) => ({ ...c, running: false })));
      toast.info('Browser Python kernel interrupted.');
    }
  };

  const handleDispatchAiJob = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!computePrompt.trim()) return;
    setIsDispatching(true);
    try {
      const res = await computeRouterService.dispatchComputeJob({
        prompt: computePrompt,
        forceDeepReasoning: forceDeep,
        bypassSemanticCache: bypassCache,
        preferRemoteWorker: Boolean(workerHealth?.online),
      });
      setComputeResult(res);
      setCacheStats(computeCacheService.getSemanticCacheStats());
    } catch (err: any) {
      toast.error(err?.message || 'Compute dispatch failed');
    } finally {
      setIsDispatching(false);
    }
  };

  const handleToggleVisualDemo = async () => {
    if (visualRunning) {
      visualStopRef.current?.();
      visualStopRef.current = null;
      setVisualRunning(false);
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    setVisualRunning(true);
    const stop = await startVisualComputeDemo(canvas, (stats) => {
      setVisualStats(stats);
    });
    visualStopRef.current = stop;
  };

  const handleTestWorker = async () => {
    setTestingWorker(true);
    computeRouterService.setSavedWorkerUrl(workerUrl);
    computeRouterService.setSavedWorkerToken(workerToken);
    const health = await computeRouterService.testRemoteWorkerHealth(workerUrl);
    setWorkerHealth(health);
    setTestingWorker(false);
    if (health.online) {
      toast.success(`Connected to ${health.gpuName} (${health.latencyMs}ms)`);
    } else {
      toast.error(health.error || 'Worker unreachable');
    }
  };

  const handleRequestPersist = async () => {
    const granted = await computeCacheService.requestStoragePersistence();
    await refreshTelemetry();
    if (granted) {
      toast.success('OPFS persistent model storage locked.');
    } else {
      toast.info('Browser granted best-effort OPFS storage.');
    }
  };

  const handleWriteTestOpfs = async () => {
    try {
      const sample = new Uint8Array(256 * 1024);
      crypto.getRandomValues(sample.subarray(0, 1024));
      await computeCacheService.writeOpfsArtifact(`shader-cache-${Date.now()}.bin`, sample);
      await refreshTelemetry();
      toast.success('Wrote 256 KB artifact to persistent OPFS vault.');
    } catch (err: any) {
      toast.error(err?.message || 'OPFS write failed');
    }
  };

  const handleCopySnippet = async () => {
    try {
      await navigator.clipboard.writeText(COLAB_LAUNCHER_SNIPPET);
      setCopiedSnippet(true);
      toast.success('Copied Colab / Kaggle worker cell!');
      setTimeout(() => setCopiedSnippet(false), 2000);
    } catch {
      toast.error('Clipboard copy failed');
    }
  };

  const handleLoadOnnxModel = async () => {
    setOnnxStatus((prev) => ({ ...prev, status: 'loading' }));
    const next = await localOnnxEngine.ensureLoaded();
    setOnnxStatus(next);
    await refreshTelemetry();
    if (next.status === 'ready') {
      toast.success(`Loaded ${next.modelName} via ${next.backend} (${next.loadSource})`);
    } else {
      toast.error(next.errorMessage || 'Failed to load ONNX model');
    }
  };

  const handleRunOnnxPrompt = async () => {
    if (!onnxPrompt.trim()) return;
    setOnnxRunning(true);
    setOnnxStreamText('');
    try {
      const res = await localOnnxEngine.generateLocal(onnxPrompt, 48, (partial) => {
        setOnnxStreamText(partial);
      });
      setOnnxResult(res);
      setOnnxStatus(localOnnxEngine.getStatus());
      await refreshTelemetry();
    } catch (err: any) {
      toast.error(err?.message || 'ONNX inference failed');
    } finally {
      setOnnxRunning(false);
    }
  };

  const handlePickMediaFile = async () => {
    const file = await pickLocalMediaFileWithPicker();
    if (file) {
      setPickedFile(file);
      setVideoProcessResult(null);
      setAudioVadResult(null);
      toast.success(`Selected ${file.name} (${formatBytes(file.size)}) — 0 bytes uploaded`);
    }
  };

  const handleRunMediaKeyframes = async () => {
    if (!pickedFile) return;
    setMediaProcessing(true);
    try {
      const res = await processLocalVideoZeroUpload(pickedFile, 6, true);
      setVideoProcessResult(res);
      toast.success(`Extracted ${res.keyframes.length} GPU keyframes in ${res.elapsedMs}ms (0 bytes uploaded)`);
    } catch (err: any) {
      toast.error(err?.message || 'Local video processing failed');
    } finally {
      setMediaProcessing(false);
    }
  };

  const handleRunAudioVad = async () => {
    if (!pickedFile) return;
    setMediaProcessing(true);
    try {
      const res = await analyzeAudioVadZeroUpload(pickedFile);
      setAudioVadResult(res);
      toast.success(`VAD scan done: ${res.speechPct}% active speech (${res.estimatedWhisperSpeedup}x Whisper speedup)`);
    } catch (err: any) {
      toast.error(err?.message || 'Local audio VAD scan failed');
    } finally {
      setMediaProcessing(false);
    }
  };

  const resolveEffectiveLocalToken = async (): Promise<string> => {
    if (localDaemonToken) return localDaemonToken;
    if (workerToken && (!workerUrl || workerUrl.includes('127.0.0.1:9050'))) return workerToken;
    if (isDesktopApp) {
      const tok = await getDesktopComputeToken();
      if (tok) {
        setLocalDaemonToken(tok);
        return tok;
      }
    }
    return '';
  };

  const handleStartDesktopDaemon = async () => {
    setStartingDesktopDaemon(true);
    try {
      const res = await ensureDesktopComputeEngine();
      if (res.ok) {
        if (res.token) setLocalDaemonToken(res.token);
        await refreshTelemetry(true);
        toast.success('Master Cloud Desktop Compute Daemon started on port 9050!');
      } else {
        toast.error(res.error || 'Could not auto-start local compute daemon');
      }
    } finally {
      setStartingDesktopDaemon(false);
    }
  };

  const handleUseLocalHostKernel = async () => {
    const tok = await resolveEffectiveLocalToken();
    const localUrl = 'http://127.0.0.1:9050';
    setWorkerUrl(localUrl);
    computeRouterService.setSavedWorkerUrl(localUrl);
    if (tok) {
      setWorkerToken(tok);
      computeRouterService.setSavedWorkerToken(tok);
    }
    setKernelTarget('remote_gpu_worker');
    setActiveTab('notebook');
    toast.success('Switched Notebook kernel to Local Desktop Python/CUDA Host (127.0.0.1:9050)');
  };

  const handleRunFfmpegBench = async () => {
    const tok = await resolveEffectiveLocalToken();
    if (!tok) {
      toast.error('Enter the Local Worker Bearer Token (printed by npm run vgpu:start) in Tab 5 or run via Desktop App.');
      return;
    }
    setRunningFfmpegBench(true);
    try {
      const res = await VgpuService.runFfmpegBenchmark(tok);
      setFfmpegBench(res);
      toast.success(`FFmpeg benchmark: ${res.fps} FPS (${res.encoderUsed})`);
    } catch (err: any) {
      toast.error(err?.message || 'FFmpeg benchmark failed');
    } finally {
      setRunningFfmpegBench(false);
    }
  };

  const handleRunOllamaChat = async () => {
    if (!selectedOllamaModel || !ollamaPrompt.trim()) return;
    const tok = await resolveEffectiveLocalToken();
    if (!tok) {
      toast.error('Enter the Local Worker Bearer Token first.');
      return;
    }
    setRunningOllama(true);
    try {
      const res = await VgpuService.runLocalOllamaChat(selectedOllamaModel, ollamaPrompt, tok);
      setOllamaResult(res);
    } catch (err: any) {
      toast.error(err?.message || 'Local Ollama inference failed');
    } finally {
      setRunningOllama(false);
    }
  };

  return (
    <div className="w-full rounded-2xl bg-[#080d1a] border border-blue-500/20 shadow-2xl p-4 sm:p-6 text-white space-y-6 font-sans">
      {/* ── HEADER ── */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-cyan-500 via-blue-600 to-indigo-600 flex items-center justify-center shadow-[0_0_20px_rgba(6,182,212,0.35)]">
            <Zap className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base sm:text-lg font-black tracking-tight text-white">
                MASTER CLOUD COMPUTE FABRIC
              </h2>
              <Badge
                className={`text-[10px] font-bold border ${
                  caps?.webgpuSupported
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                    : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                }`}
              >
                {caps ? `${caps.backendLabel.toUpperCase()} ACTIVE` : 'PROBING GPU...'}
              </Badge>
              {caps?.supportsF16 && (
                <Badge className="bg-cyan-500/20 text-cyan-300 border-cyan-500/30 text-[10px] font-bold">
                  shader-f16
                </Badge>
              )}
              {swarmCreditsBalance !== null && (
                <button
                  type="button"
                  onClick={() => setActiveTab('p2p_swarm')}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 text-[10px] font-mono font-bold transition-colors"
                >
                  <Coins className="w-3 h-3" />
                  {swarmCreditsBalance.toFixed(2)} CR
                </button>
              )}
            </div>
            <p className="text-xs text-slate-400">
              Real Zero-Cost Client WebGPU + Pyodide Python Notebooks + 32x BQ Semantic Cache + BYO Cloud GPU + P2P Swarm
            </p>
          </div>
        </div>

        <Button
          onClick={() => refreshTelemetry(true)}
          variant="ghost"
          size="sm"
          className="h-8 gap-1.5 text-xs text-slate-300 hover:text-white hover:bg-white/10"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh Probe</span>
        </Button>
      </div>

      {/* ── SUB-NAVIGATION TABS ── */}
      <div className="flex flex-wrap gap-2 border-b border-white/10 pb-3">
        {[
          { id: 'overview' as ComputeTab, label: 'Hardware & Benchmark', icon: Gauge },
          { id: 'notebook' as ComputeTab, label: 'Python / GPU Notebook', icon: Terminal },
          { id: 'ai_compute' as ComputeTab, label: 'FrugalGPT & Semantic Cache', icon: Sparkles },
          { id: 'media_onnx' as ComputeTab, label: 'Local ONNX & Media Lab', icon: Film },
          { id: 'visual_worker' as ComputeTab, label: 'Visual WebGPU & Connect GPU', icon: Server },
          { id: 'p2p_swarm' as ComputeTab, label: 'P2P Swarm & Credits', icon: Users },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
                active
                  ? 'bg-blue-600 text-white shadow-[0_0_15px_rgba(37,99,235,0.4)]'
                  : 'bg-[#0d1629] text-slate-400 hover:text-white border border-white/10'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ── TAB 1: OVERVIEW & REAL BENCHMARK ── */}
      {activeTab === 'overview' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Browser WebGPU / Client Silicon Card */}
            <div className="p-4 rounded-xl bg-[#0c1426] border border-white/10 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-200 flex items-center gap-2">
                  <Cpu className="w-4 h-4 text-cyan-400" />
                  Client Hardware Adapter (Real Probe)
                </span>
                <span className="text-[11px] font-mono text-cyan-300">
                  {caps?.cpuThreads || '--'} CPU Threads
                </span>
              </div>

              <div className="text-sm font-bold text-white break-words">
                {caps?.description || 'Detecting GPU adapter...'}
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-300">
                <div className="p-2 rounded-lg bg-black/30 border border-white/5">
                  <span className="text-slate-400 block">Vendor / Arch</span>
                  <span className="font-mono font-semibold text-white">
                    {caps ? `${caps.vendor} (${caps.architecture})` : '--'}
                  </span>
                </div>
                <div className="p-2 rounded-lg bg-black/30 border border-white/5">
                  <span className="text-slate-400 block">Max WebGPU Buffer</span>
                  <span className="font-mono font-semibold text-cyan-300">
                    {caps?.maxBufferSizeMB ? `${caps.maxBufferSizeMB} MB` : 'N/A'}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5 pt-1">
                {[
                  { label: 'WebGPU', ok: caps?.webgpuSupported },
                  { label: 'shader-f16', ok: caps?.supportsF16 },
                  { label: 'Subgroups', ok: caps?.supportsSubgroups },
                  { label: 'WASM SIMD', ok: caps?.wasmSimdSupported },
                  { label: 'WebNN', ok: caps?.webnnSupported },
                  { label: 'WebCodecs', ok: caps?.webCodecsSupported },
                  { label: 'OPFS', ok: caps?.opfsSupported },
                  { label: 'SharedArrayBuffer', ok: caps?.sharedArrayBufferSupported },
                ].map((f) => (
                  <span
                    key={f.label}
                    className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${
                      f.ok
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                        : 'bg-white/5 text-slate-500 border-white/10'
                    }`}
                  >
                    {f.ok ? '● ' : '○ '}
                    {f.label}
                  </span>
                ))}
              </div>
            </div>

            {/* Optional Local Daemon / Remote Worker Telemetry */}
            <div className="p-4 rounded-xl bg-[#0c1426] border border-white/10 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-200 flex items-center gap-2">
                  <Server className="w-4 h-4 text-blue-400" />
                  Local Daemon &amp; Connected GPU Worker
                </span>
                <Badge
                  className={`text-[10px] font-bold ${
                    daemonStats?.status === 'online' || workerHealth?.online
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                      : 'bg-slate-700/50 text-slate-300 border-white/10'
                  }`}
                >
                  {workerHealth?.online
                    ? 'REMOTE GPU ONLINE'
                    : daemonStats?.status === 'online'
                    ? 'LOCAL DAEMON ONLINE'
                    : 'BROWSER-ONLY MODE'}
                </Badge>
              </div>

              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-400">Local Host GPU (nvidia-smi):</span>
                  <span className="font-mono text-white text-right">
                    {daemonStats?.status === 'online'
                      ? daemonStats.realGpuName || daemonStats.name
                      : 'Daemon offline (run npm run vgpu:start)'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Local Physical VRAM:</span>
                  <span className="font-mono text-cyan-300">
                    {daemonStats?.realVramTotalMB
                      ? `${daemonStats.realVramUsedMB} / ${daemonStats.realVramTotalMB} MB (${daemonStats.realGpuUtilPct || 0}% util)`
                      : 'N/A'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Connected Remote GPU:</span>
                  <span className="font-mono text-emerald-300">
                    {workerHealth?.online
                      ? `${workerHealth.gpuName} (${workerHealth.freeVramGB}/${workerHealth.totalVramGB} GB free)`
                      : 'Not linked (set in Tab 4)'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">32x Semantic Cache Hits:</span>
                  <span className="font-mono text-emerald-300">
                    {cacheStats.totalHits} hits ({cacheStats.hitRatePct}%)
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Real WGSL GEMM Benchmark & Workgroup Auto-Tuner */}
          <div className="p-4 rounded-xl bg-[#0c1426] border border-cyan-500/20 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Gauge className="w-4 h-4 text-cyan-400" />
                  Live WebGPU Matrix Compute Benchmark &amp; Tile Auto-Tuner
                </h3>
                <p className="text-xs text-slate-400">
                  Executes real WGSL GEMM kernels (8x8, 16x16, 32x8) directly on your GPU and measures authentic GFLOPS.
                </p>
              </div>
              <Button
                onClick={handleRunBenchmark}
                disabled={isBenchmarking}
                className="bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold gap-2 rounded-xl"
              >
                <Play className="w-3.5 h-3.5" />
                {isBenchmarking ? 'Benchmarking GPU...' : 'Run Real GPU Benchmark'}
              </Button>
            </div>

            {benchmark && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                <div className="p-3 rounded-lg bg-black/40 border border-white/10">
                  <span className="text-[10px] text-slate-400 uppercase block">Measured Speed</span>
                  <span className="text-lg font-black font-mono text-cyan-300">
                    {benchmark.gflops} GFLOPS
                  </span>
                  <span className="text-[10px] text-slate-400 block">{benchmark.backend}</span>
                </div>
                <div className="p-3 rounded-lg bg-black/40 border border-white/10">
                  <span className="text-[10px] text-slate-400 uppercase block">Auto-Tuned Tile</span>
                  <span className="text-lg font-black font-mono text-emerald-300">
                    {benchmark.bestTileSize}
                  </span>
                  <span className="text-[10px] text-slate-400 block">{benchmark.elapsedMs} ms</span>
                </div>
                <div className="p-3 rounded-lg bg-black/40 border border-white/10">
                  <span className="text-[10px] text-slate-400 uppercase block">shader-f16 Speed</span>
                  <span className="text-lg font-black font-mono text-blue-300">
                    {benchmark.f16Gflops ? `${benchmark.f16Gflops} GFLOPS` : 'Not Supported'}
                  </span>
                  <span className="text-[10px] text-slate-400 block">
                    {benchmark.f16Speedup ? `${benchmark.f16Speedup}x vs F32` : 'F32 Baseline'}
                  </span>
                </div>
                <div className="p-3 rounded-lg bg-black/40 border border-white/10">
                  <span className="text-[10px] text-slate-400 uppercase block">Verification Sum</span>
                  <span className="text-lg font-black font-mono text-white">
                    {benchmark.verificationChecksum}
                  </span>
                  <span className="text-[10px] text-slate-400 block">
                    {benchmark.matrixSize}×{benchmark.matrixSize} × {benchmark.iterations}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Phase 2: Desktop Auto-Worker, Local Ollama GPU & Hardware FFmpeg */}
          <div className="p-4 rounded-xl bg-[#0c1426] border border-indigo-500/25 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Server className="w-4 h-4 text-indigo-400" />
                  Desktop Auto-Worker, Local Ollama GPU &amp; Hardware FFmpeg
                </h3>
                <p className="text-xs text-slate-400">
                  Native PC CUDA/Python kernel, authentic NVENC/QSV/AMF hardware video encoders, and local Ollama GGUF models via port 9050.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {isDesktopApp && (
                  <Button
                    size="sm"
                    onClick={handleStartDesktopDaemon}
                    disabled={startingDesktopDaemon}
                    className="bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold gap-1.5 rounded-xl"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    {startingDesktopDaemon
                      ? 'Starting Daemon...'
                      : daemonStats?.status === 'online'
                      ? 'Restart / Verify Desktop Daemon'
                      : 'Start Desktop Daemon'}
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleUseLocalHostKernel}
                  disabled={daemonStats?.status !== 'online'}
                  className="border-cyan-500/40 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-200 text-xs font-bold gap-1.5 rounded-xl"
                >
                  <Terminal className="w-3.5 h-3.5" />
                  Use Local PC as Notebook Kernel
                </Button>
              </div>
            </div>

            {/* Bearer token input for browser mode (Desktop Electron reads ~/.mastercloud/compute-worker-token via IPC automatically) */}
            <div className="flex flex-wrap items-center gap-2 p-2.5 rounded-lg bg-black/30 border border-white/10">
              <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="text-[11px] font-semibold text-slate-300 shrink-0">
                Local Worker Bearer Token:
              </span>
              <Input
                type="password"
                value={localDaemonToken}
                onChange={(e) => setLocalDaemonToken(e.target.value)}
                placeholder={
                  isDesktopApp
                    ? 'Auto-loaded from Desktop IPC (~/.mastercloud/compute-worker-token)'
                    : 'Paste token printed by npm run vgpu:start'
                }
                className="h-7 text-xs bg-black/50 border-white/10 text-white flex-1 min-w-[220px] font-mono"
              />
              <Badge
                className={`text-[10px] font-bold ${
                  localDaemonToken
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                    : 'bg-slate-700/60 text-slate-300 border-white/10'
                }`}
              >
                {localDaemonToken ? 'AUTH READY' : isDesktopApp ? 'IPC PENDING' : 'TOKEN REQUIRED IN BROWSER'}
              </Badge>
            </div>

            {daemonStats?.status !== 'online' ? (
              <div className="p-3 rounded-lg bg-black/40 border border-white/10 text-xs text-slate-400 flex flex-wrap items-center justify-between gap-2">
                <span>
                  Local Compute Daemon (127.0.0.1:9050) is offline. Launch <code className="text-cyan-300">npm run vgpu:start</code> or open Master Cloud Desktop to enable host CUDA Python, Ollama, and FFmpeg NVENC/QSV.
                </span>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                {/* 1. Local Python & PyTorch CUDA Card */}
                <div className="p-3 rounded-xl bg-black/40 border border-white/10 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                      <Terminal className="w-3.5 h-3.5 text-emerald-400" />
                      Local Python &amp; PyTorch CUDA
                    </span>
                    <Badge
                      className={`text-[10px] font-bold ${
                        daemonStats.localTools?.python?.cudaAvailable
                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                          : daemonStats.localTools?.python?.installed
                          ? 'bg-blue-500/20 text-blue-300 border-blue-500/30'
                          : 'bg-slate-700/60 text-slate-300 border-white/10'
                      }`}
                    >
                      {daemonStats.localTools?.python?.cudaAvailable
                        ? 'CUDA READY'
                        : daemonStats.localTools?.python?.installed
                        ? 'CPU PYTHON'
                        : 'NOT FOUND'}
                    </Badge>
                  </div>
                  <div className="text-[11px] space-y-1 text-slate-300">
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-400">Runtime:</span>
                      <span className="font-mono text-white text-right">
                        {daemonStats.localTools?.python?.version || 'Unavailable'}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-400">PyTorch:</span>
                      <span className="font-mono text-cyan-300 text-right">
                        {daemonStats.localTools?.python?.torchVersion
                          ? `v${daemonStats.localTools.python.torchVersion}`
                          : 'Not installed'}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-400">Host Exec API:</span>
                      <span className="font-mono text-emerald-300 text-right">
                        {daemonStats.supportsExec ? 'Bearer-Protected (/api/v1/exec)' : 'Disabled'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* 2. Local Hardware FFmpeg Encoders & Benchmark Card */}
                <div className="p-3 rounded-xl bg-black/40 border border-white/10 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                      <Film className="w-3.5 h-3.5 text-amber-400" />
                      Hardware FFmpeg Encoders
                    </span>
                    <Badge
                      className={`text-[10px] font-bold ${
                        daemonStats.localTools?.ffmpeg?.hardwareAccelerated
                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                          : daemonStats.localTools?.ffmpeg?.installed
                          ? 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                          : 'bg-slate-700/60 text-slate-300 border-white/10'
                      }`}
                    >
                      {daemonStats.localTools?.ffmpeg?.hardwareAccelerated
                        ? 'HW ACCEL'
                        : daemonStats.localTools?.ffmpeg?.installed
                        ? 'CPU CODECS'
                        : 'NOT FOUND'}
                    </Badge>
                  </div>

                  <div className="flex flex-wrap gap-1">
                    {daemonStats.localTools?.ffmpeg?.encoders?.length ? (
                      daemonStats.localTools.ffmpeg.encoders.map((enc) => (
                        <span
                          key={enc}
                          className="px-1.5 py-0.5 rounded bg-white/5 border border-white/10 text-[10px] font-mono text-cyan-200"
                        >
                          {enc}
                        </span>
                      ))
                    ) : (
                      <span className="text-[11px] text-slate-400">
                        No FFmpeg hardware/AV1 encoders detected on PATH.
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <Button
                      size="sm"
                      onClick={handleRunFfmpegBench}
                      disabled={!daemonStats.localTools?.ffmpeg?.installed || runningFfmpegBench}
                      className="h-7 bg-amber-600 hover:bg-amber-500 text-white text-[11px] font-bold gap-1.5 rounded-lg"
                    >
                      <Gauge className="w-3 h-3" />
                      {runningFfmpegBench ? 'Encoding...' : 'Benchmark FFmpeg'}
                    </Button>
                    {ffmpegBench && (
                      <span className="text-[11px] font-mono text-emerald-300 text-right">
                        {ffmpegBench.fps} FPS ({ffmpegBench.encoderUsed})
                      </span>
                    )}
                  </div>
                </div>

                {/* 3. Local Ollama GGUF GPU Inference Card */}
                <div className="p-3 rounded-xl bg-black/40 border border-white/10 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-purple-400" />
                      Local Ollama GPU Models
                    </span>
                    <Badge
                      className={`text-[10px] font-bold ${
                        daemonStats.localTools?.ollama?.running
                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                          : 'bg-slate-700/60 text-slate-300 border-white/10'
                      }`}
                    >
                      {daemonStats.localTools?.ollama?.running
                        ? `${daemonStats.localTools.ollama.modelsCount} MODELS`
                        : 'OFFLINE (11434)'}
                    </Badge>
                  </div>

                  {daemonStats.localTools?.ollama?.running &&
                  daemonStats.localTools.ollama.models.length > 0 ? (
                    <div className="space-y-2">
                      <select
                        value={selectedOllamaModel}
                        onChange={(e) => setSelectedOllamaModel(e.target.value)}
                        className="w-full h-8 px-2 rounded-lg bg-[#080d1a] border border-white/15 text-xs text-white font-mono"
                      >
                        {daemonStats.localTools.ollama.models.map((m) => (
                          <option key={m.name} value={m.name}>
                            {m.name} {m.parameterSize ? `(${m.parameterSize})` : ''}
                          </option>
                        ))}
                      </select>
                      <div className="flex gap-1.5">
                        <Input
                          value={ollamaPrompt}
                          onChange={(e) => setOllamaPrompt(e.target.value)}
                          placeholder="Ask local Ollama GPU model..."
                          className="h-8 text-xs bg-black/50 border-white/10 text-white"
                        />
                        <Button
                          size="sm"
                          onClick={handleRunOllamaChat}
                          disabled={runningOllama || !selectedOllamaModel}
                          className="h-8 bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold px-3 rounded-lg shrink-0"
                        >
                          {runningOllama ? 'Running...' : 'Run'}
                        </Button>
                      </div>
                      {ollamaResult && (
                        <div className="p-2 rounded-lg bg-black/60 border border-purple-500/30 text-[11px] text-slate-200 max-h-24 overflow-y-auto space-y-1">
                          <div className="text-[10px] font-mono text-purple-300">
                            {ollamaResult.model} • {ollamaResult.elapsedMs}ms • {ollamaResult.evalCount} tokens
                          </div>
                          <div className="whitespace-pre-wrap">{ollamaResult.response}</div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-400">
                      Start Ollama locally (<code className="text-cyan-300">ollama serve</code>) to run quantized GGUF LLMs directly on your PC GPU with zero cloud quota.
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── TAB 2: PYTHON / CLOUD GPU NOTEBOOK STUDIO ── */}
      {activeTab === 'notebook' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-[#0c1426] border border-white/10">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-slate-300">Kernel Target:</span>
              <button
                onClick={() => setKernelTarget('browser_pyodide')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  kernelTarget === 'browser_pyodide'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-white/5 text-slate-400 hover:text-white'
                }`}
              >
                Browser Pyodide ($0 Unlimited)
              </button>
              <button
                onClick={() => setKernelTarget('remote_gpu_worker')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  kernelTarget === 'remote_gpu_worker'
                    ? 'bg-blue-600 text-white'
                    : 'bg-white/5 text-slate-400 hover:text-white'
                }`}
              >
                Connected Cloud GPU {workerHealth?.online ? `(${workerHealth.gpuName})` : '(BYO Tunnel)'}
              </button>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[11px] font-mono text-cyan-300">{kernelStatus}</span>
              <Button
                onClick={handleInterruptKernel}
                variant="outline"
                size="sm"
                className="h-7 text-[11px] border-red-500/30 text-red-300 hover:bg-red-500/10"
              >
                <Square className="w-3 h-3 mr-1" />
                Interrupt
              </Button>
              <Button
                onClick={handleAddCell}
                size="sm"
                className="h-7 text-[11px] bg-blue-600 hover:bg-blue-500 text-white"
              >
                <Plus className="w-3 h-3 mr-1" />
                Add Cell
              </Button>
            </div>
          </div>

          <div className="space-y-4">
            {cells.map((cell, index) => (
              <div
                key={cell.id}
                className="rounded-xl bg-[#0c1426] border border-white/10 overflow-hidden"
              >
                <div className="flex items-center justify-between px-3.5 py-2 bg-black/30 border-b border-white/10">
                  <span className="text-xs font-bold text-slate-300">
                    In [{index + 1}]: {cell.title}
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      onClick={() => handleRunCell(cell.id)}
                      disabled={cell.running}
                      size="sm"
                      className="h-7 px-3 text-[11px] font-bold bg-emerald-600 hover:bg-emerald-500 text-white gap-1"
                    >
                      <Play className="w-3 h-3" />
                      {cell.running ? 'Running...' : 'Run Cell'}
                    </Button>
                    {cells.length > 1 && (
                      <button
                        onClick={() => setCells((prev) => prev.filter((c) => c.id !== cell.id))}
                        className="p-1 text-slate-500 hover:text-red-400"
                        title="Remove cell"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <textarea
                  value={cell.code}
                  onChange={(e) =>
                    setCells((prev) =>
                      prev.map((c) => (c.id === cell.id ? { ...c, code: e.target.value } : c))
                    )
                  }
                  rows={Math.max(4, Math.min(14, cell.code.split('\n').length + 1))}
                  spellCheck={false}
                  className="w-full bg-[#060a14] text-emerald-200 font-mono text-xs p-3.5 focus:outline-none resize-y"
                />

                {cell.output && (
                  <div className="border-t border-white/10 bg-black/50 p-3 space-y-1.5 font-mono text-xs">
                    <div className="flex items-center justify-between text-[10px] text-slate-400">
                      <span>
                        {cell.output.success ? '✓ Executed on' : '✗ Error on'}{' '}
                        <strong className="text-cyan-300">{cell.output.hardwareLabel}</strong>
                      </span>
                      <span>{cell.output.elapsedMs} ms</span>
                    </div>
                    {cell.output.stdout && (
                      <pre className="whitespace-pre-wrap text-slate-200">{cell.output.stdout}</pre>
                    )}
                    {cell.output.resultText && (
                      <pre className="whitespace-pre-wrap text-cyan-300">{cell.output.resultText}</pre>
                    )}
                    {cell.output.stderr && (
                      <pre className="whitespace-pre-wrap text-red-400">{cell.output.stderr}</pre>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── TAB 3: FRUGALGPT CASCADE & 32x SEMANTIC CACHE ── */}
      {activeTab === 'ai_compute' && (
        <div className="space-y-4">
          {/* Semantic Cache Live Telemetry */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded-xl bg-[#0c1426] border border-white/10">
              <span className="text-[10px] text-slate-400 uppercase block">32x BQ Cached Entries</span>
              <span className="text-lg font-black font-mono text-cyan-300">
                {cacheStats.entriesCount} / {cacheStats.maxEntries}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-[#0c1426] border border-white/10">
              <span className="text-[10px] text-slate-400 uppercase block">Cache Hit Rate</span>
              <span className="text-lg font-black font-mono text-emerald-300">
                {cacheStats.hitRatePct}%
              </span>
            </div>
            <div className="p-3 rounded-xl bg-[#0c1426] border border-white/10">
              <span className="text-[10px] text-slate-400 uppercase block">API Calls Saved</span>
              <span className="text-lg font-black font-mono text-blue-300">
                {cacheStats.estimatedSavedRequests}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-[#0c1426] border border-white/10">
              <span className="text-[10px] text-slate-400 uppercase block">Last Cache Hit Time</span>
              <span className="text-lg font-black font-mono text-white">
                {cacheStats.lastHitLatencyMs !== null ? `${cacheStats.lastHitLatencyMs} ms` : '--'}
              </span>
            </div>
          </div>

          <form
            onSubmit={handleDispatchAiJob}
            className="p-4 rounded-xl bg-[#0c1426] border border-white/10 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-white flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-blue-400" />
                FrugalGPT Cascade &amp; Free AI Compute Dispatch
                <Badge className="bg-emerald-500/15 text-emerald-300 border-emerald-500/30 text-[10px]">
                  Synced with Master AI (/ai)
                </Badge>
              </span>
              <div className="flex items-center gap-3 text-[11px] text-slate-300">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={forceDeep}
                    onChange={(e) => setForceDeep(e.target.checked)}
                  />
                  <span>Force 70B/120B Deep Tier</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={bypassCache}
                    onChange={(e) => setBypassCache(e.target.checked)}
                  />
                  <span>Bypass Semantic Cache</span>
                </label>
                <button
                  type="button"
                  onClick={() => {
                    computeCacheService.clearSemanticCache();
                    setCacheStats(computeCacheService.getSemanticCacheStats());
                    toast.info('Semantic cache cleared.');
                  }}
                  className="text-red-400 hover:underline"
                >
                  Clear Cache
                </button>
              </div>
            </div>

            <textarea
              value={computePrompt}
              onChange={(e) => setComputePrompt(e.target.value)}
              rows={3}
              placeholder="Ask anything or submit an AI compute/coding task (re-asking a similar question tests <5ms 32x Semantic Cache hits)..."
              className="w-full rounded-xl bg-[#060a14] border border-white/10 p-3 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
            />

            <div className="flex justify-end">
              <Button
                type="submit"
                disabled={isDispatching || !computePrompt.trim()}
                className="bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded-xl gap-2"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {isDispatching ? 'Routing & Computing...' : 'Dispatch Compute Job'}
              </Button>
            </div>
          </form>

          {computeResult && (
            <div className="p-4 rounded-xl bg-black/40 border border-blue-500/20 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] border-b border-white/10 pb-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/30 text-[10px]">
                    {computeResult.routeTier}
                  </Badge>
                  <span className="font-mono text-cyan-300 font-bold">{computeResult.modelUsed}</span>
                </div>
                <span className="font-mono text-slate-300">
                  {computeResult.latencyMs} ms
                  {computeResult.tokensPerSec ? ` · ${computeResult.tokensPerSec} tok/s` : ''} · $0.00
                </span>
              </div>
              <p className="text-[11px] text-slate-400 italic">{computeResult.cascadeReason}</p>
              <div className="text-xs text-slate-100 whitespace-pre-wrap leading-relaxed">
                {computeResult.text}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── TAB 4: LOCAL ONNX WebGPU + ZERO-UPLOAD MEDIA LAB ── */}
      {activeTab === 'media_onnx' && (
        <div className="space-y-5">
          {/* Card A: Local master_ai_v1.onnx (27.6 MB OPFS + WebGPU) */}
          <div className="p-4 rounded-xl bg-[#0c1426] border border-cyan-500/20 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Cpu className="w-4 h-4 text-cyan-400" />
                  Local ONNX Transformer ({onnxStatus.modelName} · {onnxStatus.sizeMB} MB)
                </h3>
                <p className="text-xs text-slate-400">
                  {onnxStatus.architecture} · Cached automatically in OPFS local disk &amp; executed via WebGPU / WASM SIMD.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Badge
                  className={`text-[10px] font-bold ${
                    onnxStatus.status === 'ready'
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                      : 'bg-white/10 text-slate-300 border-white/15'
                  }`}
                >
                  {onnxStatus.status === 'ready'
                    ? `${onnxStatus.backend} (${onnxStatus.loadSource})`
                    : onnxStatus.status.toUpperCase()}
                </Badge>
                <Button
                  onClick={handleLoadOnnxModel}
                  disabled={onnxStatus.status === 'loading'}
                  size="sm"
                  className="bg-cyan-600 hover:bg-cyan-500 text-xs font-bold rounded-xl"
                >
                  {onnxStatus.status === 'loading'
                    ? 'Loading ONNX...'
                    : onnxStatus.status === 'ready'
                    ? 'Ready (Cached in OPFS)'
                    : 'Load & Cache in OPFS'}
                </Button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Input
                value={onnxPrompt}
                onChange={(e) => setOnnxPrompt(e.target.value)}
                placeholder="Enter a short local ONNX prompt (English or Sinhala)..."
                className="flex-1 min-w-[220px] h-9 text-xs bg-[#060a14] border-white/15 text-white"
              />
              <Button
                onClick={handleRunOnnxPrompt}
                disabled={onnxRunning || !onnxPrompt.trim()}
                size="sm"
                className="h-9 bg-blue-600 hover:bg-blue-500 text-xs font-bold gap-1.5 rounded-xl"
              >
                <Play className="w-3.5 h-3.5" />
                {onnxRunning ? 'Running ONNX...' : 'Run Local Inference'}
              </Button>
            </div>

            {(onnxStreamText || onnxResult) && (
              <div className="p-3 rounded-lg bg-black/40 border border-white/10 text-xs space-y-1">
                {onnxResult && (
                  <div className="flex flex-wrap justify-between text-[10px] font-mono text-cyan-300 border-b border-white/10 pb-1">
                    <span>
                      {onnxResult.backend} · {onnxResult.loadSource}
                    </span>
                    <span>
                      {onnxResult.generatedTokens} tok · {onnxResult.tokensPerSec} tok/s · {onnxResult.elapsedMs} ms
                    </span>
                  </div>
                )}
                <div className="text-slate-100 whitespace-pre-wrap">
                  {onnxResult ? onnxResult.text || '(empty generation)' : onnxStreamText}
                </div>
              </div>
            )}
          </div>

          {/* Card B: Zero-Upload File System Access + WebCodecs + Audio VAD Lab */}
          <div className="p-4 rounded-xl bg-[#0c1426] border border-white/10 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Film className="w-4 h-4 text-emerald-400" />
                  Zero-Upload Local Video &amp; Audio GPU Lab (File System Access + WebCodecs + VAD)
                </h3>
                <p className="text-xs text-slate-400">
                  Processes local videos &amp; audio directly on your browser GPU — 0 bytes uploaded to any server.
                </p>
              </div>
              <Button
                onClick={handlePickMediaFile}
                size="sm"
                className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold gap-1.5 rounded-xl"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                Pick Local Video / Audio
              </Button>
            </div>

            {codecSupport && (
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: 'WebCodecs API', ok: codecSupport.webCodecsAvailable },
                  { label: 'AV1 Hardware', ok: codecSupport.av1Hardware },
                  { label: 'H.264 Hardware', ok: codecSupport.h264Hardware },
                  { label: 'VP9 Hardware', ok: codecSupport.vp9Hardware },
                  { label: 'HEVC Hardware', ok: codecSupport.hevcHardware },
                ].map((c) => (
                  <span
                    key={c.label}
                    className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${
                      c.ok
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                        : 'bg-white/5 text-slate-500 border-white/10'
                    }`}
                  >
                    {c.ok ? '● ' : '○ '}
                    {c.label}
                  </span>
                ))}
              </div>
            )}

            {pickedFile && (
              <div className="p-3 rounded-xl bg-black/40 border border-white/10 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs">
                  <div className="font-bold text-white">{pickedFile.name}</div>
                  <div className="text-[11px] text-emerald-300 font-mono">
                    Local Size: {formatBytes(pickedFile.size)} · Uploaded: 0 B
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    onClick={handleRunMediaKeyframes}
                    disabled={mediaProcessing}
                    size="sm"
                    className="h-8 bg-cyan-600 hover:bg-cyan-500 text-xs font-bold gap-1.5"
                  >
                    <Film className="w-3.5 h-3.5" />
                    Extract GPU Keyframes + WebCodecs
                  </Button>
                  <Button
                    onClick={handleRunAudioVad}
                    disabled={mediaProcessing}
                    size="sm"
                    variant="outline"
                    className="h-8 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/10 text-xs font-bold gap-1.5"
                  >
                    <Mic className="w-3.5 h-3.5" />
                    Scan Speech / Silence VAD
                  </Button>
                </div>
              </div>
            )}

            {videoProcessResult && (
              <div className="space-y-3">
                <div className="flex flex-wrap justify-between text-[11px] font-mono text-cyan-300 bg-black/30 p-2.5 rounded-lg border border-white/5">
                  <span>
                    {videoProcessResult.width}×{videoProcessResult.height} ({videoProcessResult.durationSec}s) ·{' '}
                    {videoProcessResult.encoderUsed}
                  </span>
                  <span>
                    Encoded: {formatBytes(videoProcessResult.encodedBitStreamBytes)} · {videoProcessResult.elapsedMs} ms ·
                    Uploaded: 0 B
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {videoProcessResult.keyframes.map((kf, idx) => (
                    <div
                      key={idx}
                      className="rounded-lg overflow-hidden bg-black border border-white/10"
                    >
                      <img
                        src={kf.dataUrl}
                        alt={`Keyframe ${idx + 1}`}
                        className="w-full h-24 object-cover"
                      />
                      <div className="px-2 py-1 text-[10px] font-mono text-slate-300 flex justify-between">
                        <span>@ {kf.timestampSec}s</span>
                        <span>
                          {kf.width}×{kf.height}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {audioVadResult && (
              <div className="p-3 rounded-xl bg-black/40 border border-emerald-500/20 space-y-2 text-xs">
                <div className="flex flex-wrap justify-between gap-2 font-mono text-emerald-300">
                  <span>
                    Active Speech: {audioVadResult.speechSeconds}s ({audioVadResult.speechPct}%) · Silence:{' '}
                    {audioVadResult.silenceSeconds}s ({audioVadResult.silencePct}%)
                  </span>
                  <span>
                    Est. Whisper Speedup: {audioVadResult.estimatedWhisperSpeedup}x ({audioVadResult.elapsedMs}ms)
                  </span>
                </div>
                {audioVadResult.activeSegments.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                    {audioVadResult.activeSegments.map((seg, i) => (
                      <span
                        key={i}
                        className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/25 text-[10px] font-mono text-emerald-200"
                      >
                        {seg.startSec}s–{seg.endSec}s ({seg.rmsDb} dBFS)
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── TAB 5: VISUAL WebGPU CANVAS + OPFS VAULT + CONNECT PERSONAL GPU ── */}
      {activeTab === 'visual_worker' && (
        <div className="space-y-5">
          {/* 1. Live WebGPU Compute Visual Particle Canvas */}
          <div className="p-4 rounded-xl bg-[#0c1426] border border-white/10 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Zap className="w-4 h-4 text-cyan-400" />
                  Visual WebGPU Storage-Buffer Compute Simulation (16,384 GPU Particles)
                </h3>
                <p className="text-xs text-slate-400">
                  Physics runs purely in GPU compute shaders without CPU vertex re-uploads.
                </p>
              </div>
              <div className="flex items-center gap-3">
                {visualStats && visualRunning && (
                  <span className="text-xs font-mono text-emerald-300 font-bold">
                    {visualStats.fps} FPS · {visualStats.frameTimeMs} ms ({visualStats.backend})
                  </span>
                )}
                <Button
                  onClick={handleToggleVisualDemo}
                  size="sm"
                  className={`text-xs font-bold rounded-xl ${
                    visualRunning ? 'bg-red-600 hover:bg-red-500' : 'bg-cyan-600 hover:bg-cyan-500'
                  }`}
                >
                  {visualRunning ? 'Stop GPU Render' : 'Start Live GPU Render'}
                </Button>
              </div>
            </div>
            <canvas
              ref={canvasRef}
              width={720}
              height={220}
              className="w-full h-[220px] rounded-lg bg-[#050814] border border-white/10"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* 2. OPFS Persistent Model Vault */}
            <div className="p-4 rounded-xl bg-[#0c1426] border border-white/10 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-white flex items-center gap-2">
                  <Database className="w-4 h-4 text-emerald-400" />
                  OPFS Persistent Model &amp; Shader Vault
                </h3>
                <Badge className="bg-white/10 text-slate-200 border-white/10 text-[10px]">
                  {opfsStatus?.persisted ? 'LOCKED PERSISTENT' : 'BEST-EFFORT'}
                </Badge>
              </div>

              <div className="text-xs space-y-1 text-slate-300">
                <div className="flex justify-between">
                  <span className="text-slate-400">OPFS Quota Available:</span>
                  <span className="font-mono">{formatBytes(opfsStatus?.quotaBytes || 0)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Vault Cached Size:</span>
                  <span className="font-mono text-cyan-300">
                    {formatBytes(opfsStatus?.vaultBytes || 0)} ({opfsStatus?.files.length || 0} files)
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  onClick={handleRequestPersist}
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs border-white/15 text-slate-200 hover:bg-white/10 gap-1.5"
                >
                  <Lock className="w-3 h-3" />
                  Lock Persistent Storage
                </Button>
                <Button
                  onClick={handleWriteTestOpfs}
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs border-cyan-500/30 text-cyan-300 hover:bg-cyan-500/10"
                >
                  Write 256 KB Cache Test
                </Button>
                {(opfsStatus?.files.length || 0) > 0 && (
                  <Button
                    onClick={async () => {
                      await computeCacheService.clearOpfsVault();
                      await refreshTelemetry();
                      toast.info('Cleared OPFS vault.');
                    }}
                    size="sm"
                    variant="outline"
                    className="h-8 text-xs border-red-500/30 text-red-300 hover:bg-red-500/10"
                  >
                    Clear Vault
                  </Button>
                )}
              </div>
            </div>

            {/* 3. Connect Your Personal Free Cloud GPU (BYO Colab / Kaggle / Home PC) */}
            <div className="p-4 rounded-xl bg-[#0c1426] border border-white/10 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-white flex items-center gap-2">
                  <Radio className="w-4 h-4 text-blue-400" />
                  Connect Personal Free GPU (Colab / Kaggle / Local PC)
                </h3>
                {workerHealth && (
                  <Badge
                    className={`text-[10px] ${
                      workerHealth.online
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                        : 'bg-red-500/20 text-red-300 border-red-500/30'
                    }`}
                  >
                    {workerHealth.online ? `${workerHealth.gpuName}` : 'OFFLINE'}
                  </Badge>
                )}
              </div>

              <div className="space-y-2">
                <Input
                  value={workerUrl}
                  onChange={(e) => setWorkerUrl(e.target.value)}
                  placeholder="https://your-tunnel.trycloudflare.com or http://127.0.0.1:8000"
                  className="h-8 text-xs bg-[#060a14] border-white/15 text-white font-mono"
                />
                <div className="flex gap-2">
                  <Input
                    type="password"
                    value={workerToken}
                    onChange={(e) => setWorkerToken(e.target.value)}
                    placeholder="Bearer Token from launcher output"
                    className="h-8 text-xs bg-[#060a14] border-white/15 text-white font-mono flex-1"
                  />
                  <Button
                    onClick={handleTestWorker}
                    disabled={testingWorker}
                    size="sm"
                    className="h-8 bg-blue-600 hover:bg-blue-500 text-xs font-bold"
                  >
                    {testingWorker ? 'Testing...' : 'Connect & Ping'}
                  </Button>
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <span className="text-[11px] text-slate-400">
                  Run in your own Colab (T4 GPU) or Kaggle session:
                </span>
                <Button
                  onClick={handleCopySnippet}
                  size="sm"
                  variant="outline"
                  className="h-7 text-[11px] border-white/15 text-cyan-300 hover:bg-white/10 gap-1"
                >
                  {copiedSnippet ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  {copiedSnippet ? 'Copied Cell!' : 'Copy Launcher Cell'}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── TAB 6: P2P COMPUTE SWARM & MUTUAL CREDIT LEDGER ── */}
      {activeTab === 'p2p_swarm' && (
        <ComputeSwarmPanel
          daemonToken={localDaemonToken || workerToken}
          measuredGflops={benchmark?.gflops || 0}
          onBalanceChange={setSwarmCreditsBalance}
        />
      )}
    </div>
  );
}

export function QuantumVgpuHub() {
  return <MasterComputeHub />;
}
