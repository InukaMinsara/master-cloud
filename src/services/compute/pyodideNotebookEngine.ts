/**
 * src/services/compute/pyodideNotebookEngine.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * MASTER CLOUD COMPUTE FABRIC — ZERO-COST IN-BROWSER & REMOTE GPU NOTEBOOK KERNEL
 *
 * Runs real Python (CPython compiled to WebAssembly via Pyodide) inside a
 * non-blocking background Web Worker:
 * - Zero server compute cost, unlimited local execution
 * - Automatic SharedArrayBuffer interrupt support when crossOriginIsolated
 * - Worker-kill & instant respawn fallback for guaranteed stop/abort control
 * - Optional Remote Cloud GPU Kernel dispatch (/api/v1/exec) for PyTorch/CUDA
 * ─────────────────────────────────────────────────────────────────────────────
 */

export type NotebookKernelTarget = 'browser_pyodide' | 'remote_gpu_worker';

export interface NotebookExecutionResult {
  success: boolean;
  stdout: string;
  stderr: string;
  resultText: string;
  elapsedMs: number;
  kernelUsed: NotebookKernelTarget;
  hardwareLabel: string;
  error?: string;
}

const PYODIDE_CDN_URL = 'https://cdn.jsdelivr.net/pyodide/v0.26.4/full/pyodide.mjs';

const WORKER_SOURCE = `
let pyodide = null;
let interruptBuffer = null;

async function ensurePyodide(cdnUrl) {
  if (pyodide) return pyodide;
  self.postMessage({ type: 'status', status: 'loading_runtime', message: 'Initializing Python WebAssembly runtime...' });
  const mod = await import(cdnUrl);
  pyodide = await mod.loadPyodide();
  if (typeof SharedArrayBuffer !== 'undefined' && interruptBuffer) {
    pyodide.setInterruptBuffer(interruptBuffer);
  }
  self.postMessage({ type: 'status', status: 'ready', message: 'Python WebAssembly kernel ready.' });
  return pyodide;
}

self.onmessage = async (event) => {
  const { type, id, code, cdnUrl, buffer } = event.data || {};
  if (type === 'set_interrupt_buffer') {
    interruptBuffer = buffer;
    if (pyodide && interruptBuffer) {
      pyodide.setInterruptBuffer(interruptBuffer);
    }
    return;
  }

  if (type === 'init') {
    try {
      await ensurePyodide(cdnUrl);
      self.postMessage({ type: 'init_done', id });
    } catch (err) {
      self.postMessage({ type: 'init_error', id, error: err?.message || String(err) });
    }
    return;
  }

  if (type === 'exec') {
    const start = performance.now();
    try {
      const py = await ensurePyodide(cdnUrl);
      if (interruptBuffer) {
        Atomics.store(interruptBuffer, 0, 0);
      }

      // Auto-load imported built-in Pyodide packages like numpy if referenced
      await py.loadPackagesFromImports(code).catch(() => {});

      let stdoutLines = [];
      let stderrLines = [];
      py.setStdout({ batched: (msg) => stdoutLines.push(msg) });
      py.setStderr({ batched: (msg) => stderrLines.push(msg) });

      const result = await py.runPythonAsync(code);
      const elapsedMs = Math.round((performance.now() - start) * 100) / 100;

      let resultText = '';
      if (result !== undefined && result !== null) {
        try {
          resultText = typeof result.toString === 'function' ? result.toString() : String(result);
        } catch {
          resultText = String(result);
        }
        if (typeof result.destroy === 'function') {
          try { result.destroy(); } catch {}
        }
      }

      self.postMessage({
        type: 'exec_result',
        id,
        success: true,
        stdout: stdoutLines.join('\\n'),
        stderr: stderrLines.join('\\n'),
        resultText,
        elapsedMs,
      });
    } catch (err) {
      const elapsedMs = Math.round((performance.now() - start) * 100) / 100;
      self.postMessage({
        type: 'exec_result',
        id,
        success: false,
        stdout: '',
        stderr: err?.message || String(err),
        resultText: '',
        elapsedMs,
        error: err?.message || String(err),
      });
    }
  }
};
`;

class PyodideNotebookEngine {
  private worker: Worker | null = null;
  private workerBlobUrl: string | null = null;
  private interruptArray: Uint8Array | null = null;
  private pending = new Map<string, { resolve: (val: any) => void; reject: (err: any) => void }>();
  private statusListeners = new Set<(status: string, message: string) => void>();

  public onStatus(listener: (status: string, message: string) => void): () => void {
    this.statusListeners.add(listener);
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  private emitStatus(status: string, message: string): void {
    for (const listener of this.statusListeners) {
      listener(status, message);
    }
  }

  private ensureWorker(): Worker {
    if (this.worker) return this.worker;
    if (typeof Worker === 'undefined') {
      throw new Error('Web Workers are not available in this environment.');
    }

    if (!this.workerBlobUrl) {
      const blob = new Blob([WORKER_SOURCE], { type: 'application/javascript' });
      this.workerBlobUrl = URL.createObjectURL(blob);
    }

    const worker = new Worker(this.workerBlobUrl, { type: 'module' });

    if (typeof SharedArrayBuffer !== 'undefined' && (globalThis as any).crossOriginIsolated) {
      try {
        const sab = new SharedArrayBuffer(4);
        this.interruptArray = new Uint8Array(sab);
        worker.postMessage({ type: 'set_interrupt_buffer', buffer: this.interruptArray });
      } catch {
        this.interruptArray = null;
      }
    }

    worker.onmessage = (event) => {
      const msg = event.data || {};
      if (msg.type === 'status') {
        this.emitStatus(msg.status, msg.message);
        return;
      }
      const req = msg.id ? this.pending.get(msg.id) : null;
      if (!req) return;
      this.pending.delete(msg.id);

      if (msg.type === 'init_error') {
        req.reject(new Error(msg.error || 'Failed to initialize Pyodide'));
      } else {
        req.resolve(msg);
      }
    };

    worker.onerror = (err) => {
      const message = err?.message || 'Python worker crashed';
      for (const [, req] of this.pending) {
        req.reject(new Error(message));
      }
      this.pending.clear();
      this.terminateWorker();
    };

    this.worker = worker;
    return worker;
  }

  public terminateWorker(): void {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    this.interruptArray = null;
    for (const [, req] of this.pending) {
      req.reject(new Error('Execution interrupted by user.'));
    }
    this.pending.clear();
  }

  public interruptExecution(): void {
    if (this.interruptArray) {
      // SIGINT = 2 interrupts Pyodide cleanly via SharedArrayBuffer without losing state
      Atomics.store(this.interruptArray, 0, 2);
      this.emitStatus('interrupted', 'Sent SIGINT interrupt via SharedArrayBuffer.');
    } else {
      this.terminateWorker();
      this.emitStatus('restarted', 'Terminated and reset Python Worker cleanly.');
    }
  }

  public async warmupBrowserKernel(): Promise<void> {
    const worker = this.ensureWorker();
    const id = `init_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    await new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      worker.postMessage({ type: 'init', id, cdnUrl: PYODIDE_CDN_URL });
    });
  }

  public async executeCell(
    code: string,
    target: NotebookKernelTarget,
    remoteWorkerUrl?: string,
    remoteWorkerToken?: string
  ): Promise<NotebookExecutionResult> {
    if (!code.trim()) {
      return {
        success: true,
        stdout: '',
        stderr: '',
        resultText: '',
        elapsedMs: 0,
        kernelUsed: target,
        hardwareLabel: target === 'browser_pyodide' ? 'Browser WebAssembly (Pyodide)' : 'Remote GPU Kernel',
      };
    }

    if (target === 'remote_gpu_worker') {
      const cleanBase = (remoteWorkerUrl || '').trim().replace(/\/+$/, '');
      if (!cleanBase) {
        return {
          success: false,
          stdout: '',
          stderr: 'No Remote GPU Worker URL configured. Connect your Colab/Kaggle/Local worker URL first.',
          resultText: '',
          elapsedMs: 0,
          kernelUsed: 'remote_gpu_worker',
          hardwareLabel: 'Disconnected',
          error: 'Missing remote worker URL',
        };
      }

      const start = performance.now();
      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (remoteWorkerToken && remoteWorkerToken.trim()) {
          headers['Authorization'] = `Bearer ${remoteWorkerToken.trim()}`;
        }
        const res = await fetch(`${cleanBase}/api/v1/exec`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ code, timeout_sec: 45 }),
          signal: AbortSignal.timeout(50000),
        });
        const data = await res.json().catch(() => ({}));
        const elapsedMs = Math.round((performance.now() - start) * 100) / 100;

        if (!res.ok) {
          return {
            success: false,
            stdout: data.stdout || '',
            stderr: data.stderr || data.detail || `Remote worker returned HTTP ${res.status}`,
            resultText: '',
            elapsedMs,
            kernelUsed: 'remote_gpu_worker',
            hardwareLabel: data.hardware || cleanBase,
            error: data.detail || `HTTP ${res.status}`,
          };
        }

        return {
          success: Boolean(data.success !== false),
          stdout: String(data.stdout || ''),
          stderr: String(data.stderr || ''),
          resultText: String(data.result || ''),
          elapsedMs: Number(data.elapsed_ms) || elapsedMs,
          kernelUsed: 'remote_gpu_worker',
          hardwareLabel: String(data.hardware || 'Remote Cloud GPU'),
          error: data.error,
        };
      } catch (err: any) {
        const elapsedMs = Math.round((performance.now() - start) * 100) / 100;
        return {
          success: false,
          stdout: '',
          stderr: err?.message || 'Failed to connect to remote GPU worker.',
          resultText: '',
          elapsedMs,
          kernelUsed: 'remote_gpu_worker',
          hardwareLabel: cleanBase,
          error: err?.message || 'Network error',
        };
      }
    }

    // Browser Pyodide Web Worker Execution ($0 Cost, Unlimited)
    const worker = this.ensureWorker();
    const id = `exec_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    const msg = await new Promise<any>((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      worker.postMessage({ type: 'exec', id, code, cdnUrl: PYODIDE_CDN_URL });
    });

    return {
      success: Boolean(msg.success),
      stdout: String(msg.stdout || ''),
      stderr: String(msg.stderr || ''),
      resultText: String(msg.resultText || ''),
      elapsedMs: Number(msg.elapsedMs) || 0,
      kernelUsed: 'browser_pyodide',
      hardwareLabel: 'Browser CPython WASM (Pyodide Worker)',
      error: msg.error,
    };
  }
}

export const pyodideNotebookEngine = new PyodideNotebookEngine();
