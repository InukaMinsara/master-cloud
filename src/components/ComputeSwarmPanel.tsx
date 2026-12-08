import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  Coins,
  Copy,
  Cpu,
  Play,
  Plus,
  Power,
  RefreshCw,
  Server,
  ShieldCheck,
  Sparkles,
  Terminal,
  Trash2,
  Users,
  Zap,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import type {
  ComputeRequiredCapability,
  ComputeSwarmJobRecord,
  ComputeSwarmJobType,
  ComputeSwarmWorkerRecord,
} from '@/types/database';
import {
  LocalExecutionReadiness,
  SwarmDashboardSnapshot,
  canWorkerSatisfyJob,
  computeSwarmService,
  estimateSwarmJobCredits,
} from '@/services/compute/computeSwarmService';
import swarmMigrationSql from '../../supabase/migrations/20261202000000_compute_swarm_ledger.sql?raw';

interface ComputeSwarmPanelProps {
  daemonToken: string;
  measuredGflops?: number;
  onBalanceChange?: (balance: number | null) => void;
}

export function ComputeSwarmPanel({
  daemonToken,
  measuredGflops = 0,
  onBalanceChange,
}: ComputeSwarmPanelProps) {
  const [snapshot, setSnapshot] = useState<SwarmDashboardSnapshot | null>(null);
  const [readiness, setReadiness] = useState<LocalExecutionReadiness | null>(null);
  const [loading, setLoading] = useState(true);
  const [copiedSql, setCopiedSql] = useState(false);

  // Worker state
  const [myWorker, setMyWorker] = useState<ComputeSwarmWorkerRecord | null>(null);
  const [autoAcceptJobs, setAutoAcceptJobs] = useState(false);
  const [busyExecuting, setBusyExecuting] = useState(false);
  const [registeringWorker, setRegisteringWorker] = useState(false);

  // Submit job form state
  const [jobType, setJobType] = useState<ComputeSwarmJobType>('python_exec');
  const [requiredCap, setRequiredCap] = useState<ComputeRequiredCapability>('any');
  const [jobTitle, setJobTitle] = useState('Distributed Python Prime Checksum');
  const [jobPayloadText, setJobPayloadText] = useState(
    `import math\ns = sum(math.isqrt(i) for i in range(1, 50_000))\nprint(f"Swarm worker computed checksum: {s}")`
  );
  const [bountyCredits, setBountyCredits] = useState('1.5');
  const [submittingJob, setSubmittingJob] = useState(false);

  const workerRef = useRef<ComputeSwarmWorkerRecord | null>(null);
  const busyRef = useRef(false);
  workerRef.current = myWorker;
  busyRef.current = busyExecuting;

  const refreshSwarm = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const [snap, ready] = await Promise.all([
          computeSwarmService.loadDashboardSnapshot(),
          computeSwarmService.probeLocalReadiness(daemonToken),
        ]);
        setSnapshot(snap);
        setReadiness(ready);
        onBalanceChange?.(
          snap.account ? Number(snap.account.balance_credits) : null
        );
      } catch (err: any) {
        if (!silent) {
          toast.error(err?.message || 'Failed to load P2P Swarm dashboard');
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [daemonToken, onBalanceChange]
  );

  useEffect(() => {
    refreshSwarm(false);
    const unsub = computeSwarmService.subscribeToSwarmUpdates(() => {
      refreshSwarm(true);
    });
    return () => {
      unsub();
    };
  }, [refreshSwarm]);

  // Worker heartbeat + auto-claim loop when online
  useEffect(() => {
    if (!myWorker) return;

    const heartbeatTimer = setInterval(async () => {
      try {
        const updated = await computeSwarmService.registerWorkerNode({
          daemonToken,
          measuredGflops,
        });
        setMyWorker(updated);
      } catch {
        // non-fatal heartbeat retry on next interval
      }
    }, 20000);

    return () => {
      clearInterval(heartbeatTimer);
    };
  }, [myWorker?.id, daemonToken, measuredGflops]);

  // Auto-claim queued jobs matching local worker capabilities
  useEffect(() => {
    if (!myWorker || !autoAcceptJobs || busyExecuting || !snapshot) return;
    const queuedCompatible = snapshot.jobs.find(
      (j) => j.status === 'queued' && canWorkerSatisfyJob(myWorker, j)
    );
    if (!queuedCompatible) return;

    void handleClaimAndRun(queuedCompatible.id);
  }, [myWorker, autoAcceptJobs, busyExecuting, snapshot]);

  // Mark node offline if component unmounts while worker was online
  useEffect(() => {
    return () => {
      if (workerRef.current?.id) {
        void computeSwarmService.setWorkerOffline(workerRef.current.id);
      }
    };
  }, []);

  const handleToggleWorker = async () => {
    if (myWorker) {
      await computeSwarmService.setWorkerOffline(myWorker.id);
      setMyWorker(null);
      setAutoAcceptJobs(false);
      await refreshSwarm(true);
      toast.info('Your worker node went offline cleanly.');
      return;
    }

    setRegisteringWorker(true);
    try {
      const reg = await computeSwarmService.registerWorkerNode({
        daemonToken,
        measuredGflops,
      });
      setMyWorker(reg);
      await refreshSwarm(true);
      toast.success(`Joined P2P Swarm as ${reg.node_name} (${reg.gpu_name})`);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to register swarm worker');
    } finally {
      setRegisteringWorker(false);
    }
  };

  const handleClaimAndRun = async (targetJobId?: string) => {
    if (!workerRef.current || busyRef.current) return;
    setBusyExecuting(true);
    try {
      const outcome = await computeSwarmService.claimAndExecuteJob(workerRef.current, {
        daemonToken,
        targetJobId,
      });
      if (!outcome) {
        if (targetJobId) {
          toast.info('Job was already claimed by another peer.');
        } else {
          toast.info('No matching queued jobs available right now.');
        }
        await refreshSwarm(true);
        return;
      }

      if (outcome.success) {
        toast.success(
          `Job completed on ${outcome.hardwareUsed} (${outcome.elapsedMs} ms) — earned +${Number(
            outcome.job.settled_credits
          )} credits!`
        );
      } else {
        toast.error(
          `Job execution failed (${outcome.job.error_message || 'runtime error'}) — requester refunded.`
        );
      }
      await refreshSwarm(true);
    } catch (err: any) {
      toast.error(err?.message || 'Worker execution error');
    } finally {
      setBusyExecuting(false);
    }
  };

  const handleJobTypeChange = (nextType: ComputeSwarmJobType) => {
    setJobType(nextType);
    const defaultCap: ComputeRequiredCapability =
      nextType === 'webgpu_shader'
        ? 'webgpu'
        : nextType === 'ffmpeg_probe'
        ? 'any'
        : nextType === 'llm_prompt'
        ? 'any'
        : 'any';
    setRequiredCap(defaultCap);
    setBountyCredits(String(estimateSwarmJobCredits(nextType, defaultCap)));

    if (nextType === 'python_exec') {
      setJobTitle('Distributed Python Prime Checksum');
      setJobPayloadText(
        `import math\ns = sum(math.isqrt(i) for i in range(1, 50_000))\nprint(f"Swarm worker computed checksum: {s}")`
      );
    } else if (nextType === 'webgpu_shader') {
      setJobTitle('Peer WebGPU GEMM Shader Verification');
      setJobPayloadText('Matrix GEMM auto-tune shader verification across peer GPU');
    } else if (nextType === 'llm_prompt') {
      setJobTitle('Distributed Peer LLM Inference');
      setJobPayloadText('Summarize 3 key benefits of cooperative P2P GPU inference in concise bullet points.');
    } else {
      setJobTitle('Host Hardware FFmpeg Encode Probe');
      setJobPayloadText('Run built-in 720p NVENC / QSV / AMF / libx264 encode benchmark');
    }
  };

  const handleSubmitJob = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericCredits = Math.max(0.5, Math.min(100, Number(bountyCredits) || 1.5));
    const payload =
      jobType === 'python_exec'
        ? { code: jobPayloadText }
        : jobType === 'llm_prompt'
        ? { prompt: jobPayloadText }
        : { note: jobPayloadText };

    setSubmittingJob(true);
    try {
      const created = await computeSwarmService.submitSwarmJob({
        jobType,
        title: jobTitle.trim() || 'Compute Task',
        payload,
        requiredCapability: requiredCap,
        maxCredits: numericCredits,
      });
      toast.success(
        `Queued swarm job "${created.title}" (${numericCredits} credits escrowed)`
      );
      await refreshSwarm(true);
    } catch (err: any) {
      toast.error(err?.message || 'Could not submit swarm job');
    } finally {
      setSubmittingJob(false);
    }
  };

  const handleCancelJob = async (job: ComputeSwarmJobRecord) => {
    try {
      await computeSwarmService.cancelSwarmJob(job.id);
      toast.success(`Cancelled "${job.title}" and refunded ${Number(job.max_credits)} credits.`);
      await refreshSwarm(true);
    } catch (err: any) {
      toast.error(err?.message || 'Cancel failed');
    }
  };

  const handleCopySql = async () => {
    await navigator.clipboard.writeText(swarmMigrationSql);
    setCopiedSql(true);
    toast.success('Copied Supabase Swarm SQL migration to clipboard!');
    setTimeout(() => setCopiedSql(false), 2500);
  };

  if (loading && !snapshot) {
    return (
      <div className="p-6 rounded-xl bg-[#0c1426] border border-white/10 text-xs text-slate-300 flex items-center gap-2">
        <RefreshCw className="w-4 h-4 animate-spin text-cyan-400" />
        Connecting to Master Cloud P2P Swarm &amp; Supabase Ledger...
      </div>
    );
  }

  // Unauthenticated / unconfigured state
  if (!snapshot?.session.supabaseConfigured || !snapshot?.session.authenticated) {
    return (
      <div className="p-6 rounded-xl bg-[#0c1426] border border-amber-500/30 space-y-4">
        <div className="flex items-start gap-3">
          <Users className="w-6 h-6 text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1.5">
            <h3 className="text-sm font-bold text-white">
              Sign In to Join the P2P Compute Swarm &amp; Credit Ledger
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              Every peer compute job, escrow deduction, and worker credit reward is cryptographically isolated inside your Supabase PostgreSQL account via Row-Level Security. Sign in with your Master Cloud Supabase account to receive your <strong>25.00 starter credits</strong> and connect desktop/browser GPUs.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            onClick={() => refreshSwarm(false)}
            className="bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold gap-1.5 rounded-xl"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Re-check Supabase Session
          </Button>
          <a
            href="#/login"
            onClick={(e) => {
              e.preventDefault();
              window.location.assign('/login');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-cyan-200 border border-white/10"
          >
            Go to Sign In
          </a>
        </div>
      </div>
    );
  }

  // Schema not yet applied to target Supabase project
  if (snapshot.schemaMissing) {
    return (
      <div className="p-6 rounded-xl bg-[#0c1426] border border-cyan-500/30 space-y-4">
        <div className="flex items-start gap-3">
          <AlertTriangle className="w-6 h-6 text-cyan-400 shrink-0 mt-0.5" />
          <div className="space-y-1.5">
            <h3 className="text-sm font-bold text-white">
              One-Time Supabase Migration Required (`20261202000000_compute_swarm_ledger.sql`)
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              Your Supabase session is active ({snapshot.session.displayLabel}), but the Swarm tables (`compute_credit_accounts`, `compute_credit_ledger`, `compute_swarm_workers`, `compute_swarm_jobs`) have not been applied to your Supabase project yet. Copy and run the SQL migration in Supabase SQL Editor, then click Re-check Schema.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            onClick={handleCopySql}
            className="bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold gap-1.5 rounded-xl"
          >
            {copiedSql ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedSql ? 'Copied Migration SQL!' : 'Copy Swarm Migration SQL'}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => refreshSwarm(false)}
            className="border-white/15 text-slate-200 hover:bg-white/10 text-xs font-bold gap-1.5 rounded-xl"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Re-check Schema
          </Button>
        </div>
      </div>
    );
  }

  const acc = snapshot.account;
  const activeWorkers = snapshot.workers.filter((w) => w.status !== 'offline');

  return (
    <div className="space-y-5">
      {/* 1. Mutual Credit Account Balance Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-xl bg-[#0c1426] border border-emerald-500/25">
          <span className="text-[10px] text-slate-400 uppercase flex items-center gap-1">
            <Coins className="w-3 h-3 text-emerald-400" />
            Available Swarm Credits
          </span>
          <span className="text-xl font-black font-mono text-emerald-300 mt-1 block">
            {Number(acc?.balance_credits || 0).toFixed(2)} CR
          </span>
        </div>
        <div className="p-3.5 rounded-xl bg-[#0c1426] border border-white/10">
          <span className="text-[10px] text-slate-400 uppercase block">Lifetime Earned</span>
          <span className="text-xl font-black font-mono text-cyan-300 mt-1 block">
            +{Number(acc?.lifetime_earned || 0).toFixed(2)} CR
          </span>
        </div>
        <div className="p-3.5 rounded-xl bg-[#0c1426] border border-white/10">
          <span className="text-[10px] text-slate-400 uppercase block">Escrowed / Spent</span>
          <span className="text-xl font-black font-mono text-amber-300 mt-1 block">
            {Number(acc?.lifetime_spent || 0).toFixed(2)} CR
          </span>
        </div>
        <div className="p-3.5 rounded-xl bg-[#0c1426] border border-white/10">
          <span className="text-[10px] text-slate-400 uppercase block">Worker Tasks Solved</span>
          <span className="text-xl font-black font-mono text-white mt-1 block">
            {acc?.jobs_completed_as_worker || 0} jobs · {activeWorkers.length} peers online
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* 2. Contribute Compute Card (Join Swarm as Worker) */}
        <div className="p-4 rounded-xl bg-[#0c1426] border border-indigo-500/25 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Server className="w-4 h-4 text-indigo-400" />
                Contribute My Hardware (Earn Swarm Credits)
              </h3>
              <p className="text-[11px] text-slate-400">
                Pull-relay worker works through NAT/firewalls — no public IP or port forwarding needed.
              </p>
            </div>
            <Badge
              className={`text-[10px] font-bold ${
                myWorker
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                  : 'bg-slate-700/60 text-slate-300 border-white/10'
              }`}
            >
              {myWorker ? `ONLINE · ${myWorker.node_name}` : 'WORKER IDLE'}
            </Badge>
          </div>

          {readiness && (
            <div className="p-3 rounded-lg bg-black/40 border border-white/10 space-y-2 text-xs">
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Detected Compute Silicon:</span>
                <span className="font-mono text-white text-right">{readiness.gpuName}</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: 'Pyodide WASM Sandbox', ok: readiness.supportsPython },
                  { label: 'WebGPU Shaders', ok: readiness.supportsWebGpu },
                  { label: 'Local CUDA Python', ok: readiness.supportsCuda },
                  { label: 'Local Ollama GPU', ok: readiness.supportsOllama },
                  { label: 'FFmpeg HW Probe', ok: readiness.supportsFfmpeg },
                ].map((cap) => (
                  <span
                    key={cap.label}
                    className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${
                      cap.ok
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                        : 'bg-white/5 text-slate-500 border-white/10'
                    }`}
                  >
                    {cap.ok ? '● ' : '○ '}
                    {cap.label}
                  </span>
                ))}
              </div>
              <div className="flex items-start gap-1.5 text-[10px] text-cyan-200/80 pt-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                <span>
                  Security Sandbox: Peer Python jobs run inside isolated Pyodide WebAssembly; host native Python/CUDA executes strictly for your own signed-in jobs.
                </span>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Button
              size="sm"
              onClick={handleToggleWorker}
              disabled={registeringWorker}
              className={`text-xs font-bold gap-1.5 rounded-xl ${
                myWorker
                  ? 'bg-red-600 hover:bg-red-500 text-white'
                  : 'bg-indigo-600 hover:bg-indigo-500 text-white'
              }`}
            >
              <Power className="w-3.5 h-3.5" />
              {registeringWorker
                ? 'Registering...'
                : myWorker
                ? 'Go Offline'
                : 'Join P2P Swarm as Worker'}
            </Button>

            {myWorker && (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busyExecuting}
                  onClick={() => handleClaimAndRun()}
                  className="border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-200 text-xs font-bold gap-1.5 rounded-xl"
                >
                  <Play className="w-3.5 h-3.5" />
                  {busyExecuting ? 'Running Job...' : 'Claim & Run 1 Job'}
                </Button>

                <label className="flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer ml-1">
                  <input
                    type="checkbox"
                    checked={autoAcceptJobs}
                    onChange={(e) => setAutoAcceptJobs(e.target.checked)}
                  />
                  <span>Auto-run queue</span>
                </label>
              </>
            )}
          </div>
        </div>

        {/* 3. Submit Distributed Swarm Job Card */}
        <form
          onSubmit={handleSubmitJob}
          className="p-4 rounded-xl bg-[#0c1426] border border-cyan-500/20 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Zap className="w-4 h-4 text-cyan-400" />
              Dispatch Job to P2P Compute Swarm
            </h3>
            <span className="text-[11px] font-mono text-emerald-300">
              Atomic Escrow Settlement
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <select
              value={jobType}
              onChange={(e) => handleJobTypeChange(e.target.value as ComputeSwarmJobType)}
              className="h-8 px-2 rounded-lg bg-[#080d1a] border border-white/15 text-xs text-white font-semibold"
            >
              <option value="python_exec">Python Compute</option>
              <option value="webgpu_shader">WebGPU Shader Bench</option>
              <option value="llm_prompt">LLM Inference Prompt</option>
              <option value="ffmpeg_probe">FFmpeg HW Probe</option>
            </select>

            <select
              value={requiredCap}
              onChange={(e) => setRequiredCap(e.target.value as ComputeRequiredCapability)}
              className="h-8 px-2 rounded-lg bg-[#080d1a] border border-white/15 text-xs text-white font-semibold"
            >
              <option value="any">Capability: Any Compatible</option>
              <option value="python">Requires Python</option>
              <option value="cuda">Requires CUDA GPU (Own Node)</option>
              <option value="webgpu">Requires WebGPU</option>
              <option value="ollama">Requires Local Ollama GPU</option>
            </select>

            <div className="flex items-center gap-1.5">
              <span className="text-[11px] text-slate-400 shrink-0">Bounty:</span>
              <Input
                type="number"
                step="0.5"
                min="0.5"
                max="100"
                value={bountyCredits}
                onChange={(e) => setBountyCredits(e.target.value)}
                className="h-8 text-xs bg-[#080d1a] border-white/15 text-white font-mono"
              />
            </div>
          </div>

          <Input
            value={jobTitle}
            onChange={(e) => setJobTitle(e.target.value)}
            placeholder="Job title..."
            className="h-8 text-xs bg-[#060a14] border-white/10 text-white"
          />

          <textarea
            value={jobPayloadText}
            onChange={(e) => setJobPayloadText(e.target.value)}
            rows={3}
            placeholder={
              jobType === 'python_exec'
                ? 'Python script to dispatch...'
                : 'Prompt or parameters...'
            }
            className="w-full rounded-xl bg-[#060a14] border border-white/10 p-2.5 text-xs text-emerald-200 font-mono focus:outline-none focus:border-cyan-500"
          />

          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-slate-400">
              Refunded 100% automatically if cancelled or failed.
            </span>
            <Button
              type="submit"
              size="sm"
              disabled={submittingJob || !jobTitle.trim()}
              className="bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold gap-1.5 rounded-xl"
            >
              <Plus className="w-3.5 h-3.5" />
              {submittingJob ? 'Escrowing...' : `Queue Job (${bountyCredits} CR)`}
            </Button>
          </div>
        </form>
      </div>

      {/* 4. Live Swarm Workers & Distributed Job Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Live Peer Workers */}
        <div className="p-4 rounded-xl bg-[#0c1426] border border-white/10 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-cyan-400" />
              Live Swarm Peer Nodes ({activeWorkers.length} online)
            </h3>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => refreshSwarm(false)}
              className="h-7 px-2 text-[11px] text-slate-300 hover:text-white"
            >
              <RefreshCw className="w-3 h-3 mr-1" />
              Sync
            </Button>
          </div>

          {snapshot.workers.length === 0 ? (
            <p className="text-xs text-slate-400 py-3">
              No active worker nodes yet. Click <strong>Join P2P Swarm as Worker</strong> to bring your node online.
            </p>
          ) : (
            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {snapshot.workers.map((w) => (
                <div
                  key={w.id}
                  className="p-2.5 rounded-lg bg-black/40 border border-white/10 space-y-1 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-white flex items-center gap-1.5">
                      <Cpu className="w-3.5 h-3.5 text-cyan-400" />
                      {w.node_name}
                      <span className="text-[10px] font-normal text-slate-400">
                        ({w.owner_label})
                      </span>
                    </span>
                    <Badge
                      className={`text-[10px] ${
                        w.status === 'online'
                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                          : w.status === 'busy'
                          ? 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                          : 'bg-slate-700/50 text-slate-400 border-white/10'
                      }`}
                    >
                      {w.status.toUpperCase()} · {w.jobs_completed} solved
                    </Badge>
                  </div>
                  <div className="flex flex-wrap justify-between gap-2 text-[11px] text-slate-300 font-mono">
                    <span>{w.gpu_name}</span>
                    <span>
                      {w.vram_total_mb > 0 ? `${w.vram_total_mb} MB VRAM` : 'Browser Silicon'}
                      {w.measured_gflops > 0 ? ` · ${w.measured_gflops} GFLOPS` : ''}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Job Queue */}
        <div className="p-4 rounded-xl bg-[#0c1426] border border-white/10 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-white flex items-center gap-2">
              <Activity className="w-4 h-4 text-emerald-400" />
              Distributed Job Queue &amp; Results ({snapshot.jobs.length})
            </h3>
          </div>

          {snapshot.jobs.length === 0 ? (
            <p className="text-xs text-slate-400 py-3">
              Swarm queue is empty. Dispatch a Python, WebGPU, LLM, or FFmpeg task to test peer settlement.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {snapshot.jobs.map((job) => {
                const isMine = job.requester_id === snapshot.session.userId;
                const canClaim =
                  Boolean(myWorker) &&
                  !busyExecuting &&
                  job.status === 'queued' &&
                  canWorkerSatisfyJob(myWorker!, job);

                return (
                  <div
                    key={job.id}
                    className="p-2.5 rounded-lg bg-black/40 border border-white/10 space-y-1.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-white flex items-center gap-1.5">
                        <Terminal className="w-3.5 h-3.5 text-blue-400" />
                        {job.title}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <Badge className="bg-white/10 text-cyan-200 border-white/10 text-[10px] font-mono">
                          {Number(job.max_credits)} CR
                        </Badge>
                        <Badge
                          className={`text-[10px] ${
                            job.status === 'completed'
                              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                              : job.status === 'failed' || job.status === 'cancelled'
                              ? 'bg-red-500/20 text-red-300 border-red-500/30'
                              : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                          }`}
                        >
                          {job.status.toUpperCase()}
                        </Badge>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-400 font-mono">
                      <span>
                        {job.job_type} · cap={job.required_capability}
                        {job.hardware_used ? ` · ${job.hardware_used}` : ''}
                        {job.elapsed_ms !== null ? ` (${job.elapsed_ms} ms)` : ''}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {canClaim && (
                          <button
                            type="button"
                            onClick={() => handleClaimAndRun(job.id)}
                            className="px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-sans font-bold text-[10px]"
                          >
                            Run &amp; Earn
                          </button>
                        )}
                        {isMine && job.status === 'queued' && (
                          <button
                            type="button"
                            onClick={() => handleCancelJob(job)}
                            className="px-2 py-0.5 rounded bg-red-600/20 hover:bg-red-600/40 text-red-300 font-sans font-bold text-[10px]"
                          >
                            Cancel &amp; Refund
                          </button>
                        )}
                      </div>
                    </div>

                    {(job.result_stdout || job.error_message) && (
                      <pre className="p-2 rounded bg-[#050814] border border-white/5 text-[10px] font-mono text-emerald-200 whitespace-pre-wrap max-h-24 overflow-y-auto">
                        {job.result_stdout || job.error_message}
                      </pre>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* 5. Immutable Credit Ledger Audit Trail */}
      <div className="p-4 rounded-xl bg-[#0c1426] border border-white/10 space-y-3">
        <h3 className="text-xs font-bold text-white flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-emerald-400" />
          Double-Entry Credit Ledger (Last 20 Settlements)
        </h3>
        {snapshot.ledger.length === 0 ? (
          <p className="text-xs text-slate-400">No ledger entries recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[11px]">
              <thead>
                <tr className="border-b border-white/10 text-slate-400">
                  <th className="py-1.5 pr-3">Type</th>
                  <th className="py-1.5 pr-3">Description</th>
                  <th className="py-1.5 pr-3 text-right">Delta</th>
                  <th className="py-1.5 text-right">Balance After</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 font-mono">
                {snapshot.ledger.map((row) => (
                  <tr key={row.id}>
                    <td className="py-1.5 pr-3 text-cyan-300">{row.entry_type}</td>
                    <td className="py-1.5 pr-3 font-sans text-slate-200">{row.description}</td>
                    <td
                      className={`py-1.5 pr-3 text-right font-bold ${
                        Number(row.delta_credits) >= 0 ? 'text-emerald-300' : 'text-amber-300'
                      }`}
                    >
                      {Number(row.delta_credits) >= 0 ? '+' : ''}
                      {Number(row.delta_credits).toFixed(2)}
                    </td>
                    <td className="py-1.5 text-right text-white">
                      {Number(row.balance_after).toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
