import type {
  ComputeRequiredCapability,
  ComputeSwarmJobRecord,
  ComputeSwarmJobType,
  ComputeSwarmWorkerRecord,
} from '@/types/database';

export function estimateSwarmJobCredits(
  jobType: ComputeSwarmJobType,
  requiredCapability: ComputeRequiredCapability
): number {
  switch (jobType) {
    case 'webgpu_shader':
      return 1.0;
    case 'ffmpeg_probe':
      return 1.5;
    case 'python_exec':
      return requiredCapability === 'cuda' ? 4.0 : 1.5;
    case 'llm_prompt':
      return requiredCapability === 'ollama' ? 2.5 : 2.0;
    default:
      return 2.0;
  }
}

/**
 * Security Guard:
 * Native OS Python/CUDA (`/api/v1/exec`) MUST NEVER run arbitrary Python submitted
 * by another user. Third-party peer `python_exec` jobs are strictly confined to
 * the Browser Pyodide WebAssembly Worker sandbox.
 */
export function canExecuteNativePythonOnHost(
  jobRequesterId: string,
  currentUserId: string | null | undefined,
  daemonOnline: boolean,
  daemonToken: string
): boolean {
  if (!jobRequesterId || !currentUserId) return false;
  if (jobRequesterId !== currentUserId) return false;
  return Boolean(daemonOnline && daemonToken && daemonToken.trim().length >= 8);
}

export function canWorkerSatisfyJob(
  worker: Pick<
    ComputeSwarmWorkerRecord,
    'supports_python' | 'supports_cuda' | 'supports_webgpu' | 'supports_ollama'
  >,
  job: Pick<ComputeSwarmJobRecord, 'required_capability' | 'job_type'>
): boolean {
  switch (job.required_capability) {
    case 'cuda':
      if (!worker.supports_cuda) return false;
      break;
    case 'python':
      if (!worker.supports_python) return false;
      break;
    case 'webgpu':
      if (!worker.supports_webgpu) return false;
      break;
    case 'ollama':
      if (!worker.supports_ollama) return false;
      break;
    default:
      break;
  }

  if (job.job_type === 'webgpu_shader' && !worker.supports_webgpu) return false;
  return true;
}

export function isSchemaMissingError(err: any): boolean {
  const code = String(err?.code || '');
  const msg = String(err?.message || err?.details || '').toLowerCase();
  return (
    code === '42P01' ||
    code === '42883' ||
    code === 'PGRST202' ||
    code === 'PGRST205' ||
    msg.includes('does not exist') ||
    msg.includes('could not find the function') ||
    msg.includes('could not find the table')
  );
}
