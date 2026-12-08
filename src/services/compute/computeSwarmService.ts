/**
 * src/services/compute/computeSwarmService.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * MASTER CLOUD COMPUTE FABRIC — P2P COMPUTE SWARM & MUTUAL CREDIT LEDGER
 *
 * Connects authenticated Master Cloud users into a mutual compute swarm backed
 * by Supabase PostgreSQL + Row-Level Security + Realtime:
 * - Tamper-resistant mutual credits (atomic SECURITY DEFINER RPC escrow/settle)
 * - Live peer worker registry using ONLY authentic measured hardware capabilities
 * - Pull-based relay execution across NAT/firewalls (no port-forwarding needed)
 * - Security boundary: untrusted peer `python_exec` jobs ONLY execute inside
 *   the sandboxed Browser Pyodide WebAssembly Worker; native Host Python/CUDA
 *   (/api/v1/exec) runs strictly for jobs owned by the same signed-in user.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import type {
  ComputeCreditAccountRecord,
  ComputeCreditLedgerRecord,
  ComputeRequiredCapability,
  ComputeSwarmJobRecord,
  ComputeSwarmJobType,
  ComputeSwarmWorkerRecord,
  ComputeWorkerKind,
} from '@/types/database';
import { VgpuService } from '@/services/vgpuService';
import { probeHardwareCapabilities, runRealGpuMatrixBenchmark } from './webGpuEngine';
import { pyodideNotebookEngine } from './pyodideNotebookEngine';
import { computeRouterService } from './computeRouterService';
import {
  canExecuteNativePythonOnHost,
  canWorkerSatisfyJob,
  estimateSwarmJobCredits,
  isSchemaMissingError,
} from './swarmPolicy';

export {
  canExecuteNativePythonOnHost,
  canWorkerSatisfyJob,
  estimateSwarmJobCredits,
  isSchemaMissingError,
} from './swarmPolicy';

const SWARM_NODE_NAME_KEY = 'mc_compute_swarm_node_name_v1';

export interface SwarmSessionInfo {
  supabaseConfigured: boolean;
  authenticated: boolean;
  userId: string | null;
  displayLabel: string;
}

export interface SwarmDashboardSnapshot {
  session: SwarmSessionInfo;
  schemaMissing: boolean;
  schemaErrorMessage?: string;
  account: ComputeCreditAccountRecord | null;
  ledger: ComputeCreditLedgerRecord[];
  workers: ComputeSwarmWorkerRecord[];
  jobs: ComputeSwarmJobRecord[];
}

export interface SwarmClaimExecutionOutcome {
  job: ComputeSwarmJobRecord;
  success: boolean;
  hardwareUsed: string;
  elapsedMs: number;
}

export interface LocalExecutionReadiness {
  daemonOnline: boolean;
  hasToken: boolean;
  supportsPython: boolean;
  supportsCuda: boolean;
  supportsWebGpu: boolean;
  supportsOllama: boolean;
  supportsFfmpeg: boolean;
  gpuName: string;
  vramTotalMB: number;
  vramFreeMB: number;
  firstOllamaModel: string | null;
}

function getOrCreateLocalNodeName(): string {
  if (typeof window === 'undefined') return 'mc-worker-node';
  try {
    const existing = localStorage.getItem(SWARM_NODE_NAME_KEY);
    if (existing && existing.trim()) return existing.trim();
    const isDesktop = Boolean((window as any).masterCloudDesktop?.isElectron);
    const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
    const generated = `${isDesktop ? 'Desktop' : 'Browser'}-Node-${suffix}`;
    localStorage.setItem(SWARM_NODE_NAME_KEY, generated);
    return generated;
  } catch {
    return `Node-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  }
}

class ComputeSwarmService {
  public async getSessionInfo(): Promise<SwarmSessionInfo> {
    if (!isSupabaseConfigured) {
      return {
        supabaseConfigured: false,
        authenticated: false,
        userId: null,
        displayLabel: 'Guest',
      };
    }
    try {
      const { data } = await supabase.auth.getSession();
      const user = data?.session?.user;
      if (!user) {
        return {
          supabaseConfigured: true,
          authenticated: false,
          userId: null,
          displayLabel: 'Signed Out',
        };
      }
      const meta = user.user_metadata || {};
      const emailPrefix = user.email ? user.email.split('@')[0] : 'Peer';
      const label = String(meta.display_name || meta.full_name || meta.name || emailPrefix).slice(0, 40);
      return {
        supabaseConfigured: true,
        authenticated: true,
        userId: user.id,
        displayLabel: label,
      };
    } catch {
      return {
        supabaseConfigured: isSupabaseConfigured,
        authenticated: false,
        userId: null,
        displayLabel: 'Offline',
      };
    }
  }

  public async probeLocalReadiness(daemonToken = ''): Promise<LocalExecutionReadiness> {
    const [caps, daemon] = await Promise.all([
      probeHardwareCapabilities(),
      VgpuService.getStats(false),
    ]);
    const daemonOnline = daemon.status === 'online';
    const hasToken = daemonToken.trim().length >= 8;
    const ollamaRunning = Boolean(daemonOnline && daemon.localTools?.ollama?.running);
    const cudaAvailable = Boolean(daemonOnline && daemon.localTools?.python?.cudaAvailable);
    const ffmpegInstalled = Boolean(daemonOnline && daemon.localTools?.ffmpeg?.installed);

    return {
      daemonOnline,
      hasToken,
      supportsPython: true, // Browser Pyodide WASM is always available
      supportsCuda: Boolean(cudaAvailable && hasToken),
      supportsWebGpu: caps.webgpuSupported,
      supportsOllama: Boolean(ollamaRunning && hasToken),
      supportsFfmpeg: Boolean(ffmpegInstalled && hasToken),
      gpuName: daemonOnline
        ? daemon.realGpuName || daemon.name
        : caps.description || 'Browser CPU/WASM Node',
      vramTotalMB: daemonOnline ? Number(daemon.realVramTotalMB || 0) : 0,
      vramFreeMB: daemonOnline ? Number(daemon.realVramFreeMB || 0) : 0,
      firstOllamaModel: daemon.localTools?.ollama?.models?.[0]?.name || null,
    };
  }

  public async loadDashboardSnapshot(): Promise<SwarmDashboardSnapshot> {
    const session = await this.getSessionInfo();
    if (!session.supabaseConfigured || !session.authenticated || !session.userId) {
      return {
        session,
        schemaMissing: false,
        account: null,
        ledger: [],
        workers: [],
        jobs: [],
      };
    }

    const { data: accData, error: accErr } = await supabase.rpc('ensure_compute_credit_account');
    if (accErr) {
      if (isSchemaMissingError(accErr)) {
        return {
          session,
          schemaMissing: true,
          schemaErrorMessage: accErr.message,
          account: null,
          ledger: [],
          workers: [],
          jobs: [],
        };
      }
      throw new Error(accErr.message);
    }

    const [ledgerRes, workersRes, jobsRes] = await Promise.all([
      supabase
        .from('compute_credit_ledger')
        .select('*')
        .eq('user_id', session.userId)
        .order('created_at', { ascending: false })
        .limit(20),
      supabase
        .from('compute_swarm_workers')
        .select('*')
        .order('last_heartbeat_at', { ascending: false })
        .limit(30),
      supabase
        .from('compute_swarm_jobs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(30),
    ]);

    const firstErr = ledgerRes.error || workersRes.error || jobsRes.error;
    if (firstErr) {
      if (isSchemaMissingError(firstErr)) {
        return {
          session,
          schemaMissing: true,
          schemaErrorMessage: firstErr.message,
          account: null,
          ledger: [],
          workers: [],
          jobs: [],
        };
      }
      throw new Error(firstErr.message);
    }

    return {
      session,
      schemaMissing: false,
      account: accData as ComputeCreditAccountRecord,
      ledger: (ledgerRes.data || []) as ComputeCreditLedgerRecord[],
      workers: (workersRes.data || []) as ComputeSwarmWorkerRecord[],
      jobs: (jobsRes.data || []) as ComputeSwarmJobRecord[],
    };
  }

  public async registerWorkerNode(options: {
    daemonToken?: string;
    measuredGflops?: number;
    nodeNameOverride?: string;
  }): Promise<ComputeSwarmWorkerRecord> {
    const session = await this.getSessionInfo();
    if (!session.authenticated || !session.userId) {
      throw new Error('Sign in with a live Supabase account before registering a Swarm Worker.');
    }

    const readiness = await this.probeLocalReadiness(options.daemonToken || '');
    const nodeName = (options.nodeNameOverride || getOrCreateLocalNodeName()).slice(0, 64);

    let workerKind: ComputeWorkerKind = 'browser_webgpu';
    if (readiness.daemonOnline && readiness.supportsCuda) {
      workerKind = 'desktop_daemon';
    } else if (readiness.supportsOllama) {
      workerKind = 'ollama_host';
    }

    const payload = {
      owner_id: session.userId,
      owner_label: session.displayLabel,
      node_name: nodeName,
      worker_kind: workerKind,
      gpu_name: readiness.gpuName,
      vram_total_mb: Math.max(0, Math.round(readiness.vramTotalMB)),
      vram_free_mb: Math.max(0, Math.round(readiness.vramFreeMB)),
      supports_python: readiness.supportsPython,
      supports_cuda: readiness.supportsCuda,
      supports_webgpu: readiness.supportsWebGpu,
      supports_ollama: readiness.supportsOllama,
      measured_gflops: Number((options.measuredGflops || 0).toFixed(2)),
      status: 'online' as const,
      last_heartbeat_at: new Date().toISOString(),
    };

    const { data, error } = await supabase
      .from('compute_swarm_workers')
      .upsert(payload, { onConflict: 'owner_id,node_name' })
      .select('*')
      .single();

    if (error) {
      throw new Error(error.message);
    }
    return data as ComputeSwarmWorkerRecord;
  }

  public async setWorkerOffline(workerId: string): Promise<void> {
    if (!workerId) return;
    await supabase
      .from('compute_swarm_workers')
      .update({ status: 'offline', last_heartbeat_at: new Date().toISOString() })
      .eq('id', workerId);
  }

  public async submitSwarmJob(params: {
    jobType: ComputeSwarmJobType;
    title: string;
    payload: Record<string, any>;
    requiredCapability: ComputeRequiredCapability;
    maxCredits?: number;
  }): Promise<ComputeSwarmJobRecord> {
    const credits =
      typeof params.maxCredits === 'number'
        ? params.maxCredits
        : estimateSwarmJobCredits(params.jobType, params.requiredCapability);

    const { data, error } = await supabase.rpc('submit_swarm_job', {
      p_job_type: params.jobType,
      p_title: params.title,
      p_payload: params.payload,
      p_required_capability: params.requiredCapability,
      p_max_credits: credits,
    });

    if (error) {
      throw new Error(error.message);
    }
    return data as ComputeSwarmJobRecord;
  }

  public async cancelSwarmJob(jobId: string): Promise<ComputeSwarmJobRecord> {
    const { data, error } = await supabase.rpc('cancel_swarm_job', {
      p_job_id: jobId,
    });
    if (error) {
      throw new Error(error.message);
    }
    return data as ComputeSwarmJobRecord;
  }

  public async claimAndExecuteJob(
    worker: ComputeSwarmWorkerRecord,
    options: {
      daemonToken?: string;
      targetJobId?: string;
    } = {}
  ): Promise<SwarmClaimExecutionOutcome | null> {
    const session = await this.getSessionInfo();
    if (!session.authenticated || !session.userId) return null;

    const { data: claimedData, error: claimErr } = await supabase.rpc('claim_swarm_job', {
      p_worker_id: worker.id,
      p_job_id: options.targetJobId || null,
    });

    if (claimErr) {
      throw new Error(claimErr.message);
    }
    if (!claimedData) {
      return null;
    }

    const job = claimedData as ComputeSwarmJobRecord;
    const daemonToken = options.daemonToken || '';
    const readiness = await this.probeLocalReadiness(daemonToken);

    const startedAt = performance.now();
    let success = false;
    let stdout = '';
    let stderr = '';
    let hardwareUsed = worker.gpu_name;
    let errorMessage: string | null = null;

    try {
      if (job.job_type === 'python_exec') {
        const code = String(job.payload?.code || '');
        if (!code.trim()) {
          throw new Error('Empty Python payload.');
        }

        const allowNativeHost = canExecuteNativePythonOnHost(
          job.requester_id,
          session.userId,
          readiness.daemonOnline,
          daemonToken
        );

        const useNativeCudaKernel =
          job.required_capability === 'cuda' || (allowNativeHost && readiness.supportsCuda);

        if (useNativeCudaKernel && !allowNativeHost) {
          throw new Error(
            'Security policy: native host Python/CUDA only runs jobs from your own signed-in account; untrusted peer Python runs in sandboxed Pyodide.'
          );
        }

        const execRes = await pyodideNotebookEngine.executeCell(
          code,
          useNativeCudaKernel ? 'remote_gpu_worker' : 'browser_pyodide',
          useNativeCudaKernel ? 'http://127.0.0.1:9050' : undefined,
          useNativeCudaKernel ? daemonToken : undefined
        );
        success = execRes.success;
        stdout = execRes.stdout || execRes.resultText || '';
        stderr = execRes.stderr || '';
        hardwareUsed = execRes.hardwareLabel;
        errorMessage = execRes.error || null;
      } else if (job.job_type === 'webgpu_shader') {
        const bench = await runRealGpuMatrixBenchmark();
        success = true;
        hardwareUsed = `${readiness.gpuName} (${bench.backend})`;
        stdout = `WebGPU GEMM ${bench.matrixSize}x${bench.matrixSize}x${bench.iterations}: ${bench.gflops} GFLOPS | bestTile=${bench.bestTileSize} | f16=${bench.f16Gflops ?? 'N/A'} GFLOPS | checksum=${bench.verificationChecksum}`;
      } else if (job.job_type === 'llm_prompt') {
        const prompt = String(job.payload?.prompt || '').trim();
        if (!prompt) {
          throw new Error('Empty LLM prompt.');
        }
        if (readiness.supportsOllama && readiness.firstOllamaModel) {
          const ollamaRes = await VgpuService.runLocalOllamaChat(
            readiness.firstOllamaModel,
            prompt,
            daemonToken
          );
          success = Boolean(ollamaRes.success && ollamaRes.response);
          stdout = ollamaRes.response;
          hardwareUsed = `Ollama Local GPU (${ollamaRes.model})`;
        } else {
          const aiRes = await computeRouterService.dispatchComputeJob({
            prompt,
            bypassSemanticCache: true,
          });
          success = Boolean(aiRes.text);
          stdout = aiRes.text;
          hardwareUsed = `${aiRes.routeTier} · ${aiRes.modelUsed}`;
        }
      } else if (job.job_type === 'ffmpeg_probe') {
        if (!readiness.supportsFfmpeg) {
          throw new Error('Local FFmpeg daemon + Bearer token required to run hardware FFmpeg probe.');
        }
        const ffRes = await VgpuService.runFfmpegBenchmark(daemonToken);
        success = ffRes.success;
        hardwareUsed = `Host FFmpeg (${ffRes.encoderUsed})`;
        stdout = `FFmpeg 720p benchmark: ${ffRes.fps} FPS (${ffRes.framesEncoded} frames in ${ffRes.elapsedMs} ms, hwAccel=${ffRes.hardwareAccelerated})`;
        if (!ffRes.success) {
          errorMessage = ffRes.error || 'FFmpeg encode failed';
        }
      } else {
        throw new Error(`Unsupported swarm job type: ${job.job_type}`);
      }
    } catch (err: any) {
      success = false;
      errorMessage = err?.message || 'Worker execution failed';
      stderr = stderr || errorMessage || '';
    }

    const elapsedMs = Math.max(1, Math.round(performance.now() - startedAt));

    const { data: settledData, error: settleErr } = await supabase.rpc('complete_swarm_job', {
      p_job_id: job.id,
      p_success: success,
      p_result_stdout: stdout,
      p_result_stderr: stderr,
      p_hardware_used: hardwareUsed,
      p_elapsed_ms: elapsedMs,
      p_error_message: errorMessage,
    });

    if (settleErr) {
      throw new Error(settleErr.message);
    }

    return {
      job: settledData as ComputeSwarmJobRecord,
      success,
      hardwareUsed,
      elapsedMs,
    };
  }

  public subscribeToSwarmUpdates(onUpdate: () => void): () => void {
    if (!isSupabaseConfigured) return () => {};
    const channel = supabase
      .channel(`mc-compute-swarm-${Date.now()}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'compute_swarm_workers' },
        () => onUpdate()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'compute_swarm_jobs' },
        () => onUpdate()
      )
      .subscribe();

    return () => {
      try {
        supabase.removeChannel(channel);
      } catch {}
    };
  }
}

export const computeSwarmService = new ComputeSwarmService();
