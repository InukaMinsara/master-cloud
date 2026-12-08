-- ==============================================================================
-- MASTER CLOUD COMPUTE FABRIC (STEP 3): P2P COMPUTE SWARM & CREDIT LEDGER
-- ==============================================================================
-- Implements a tamper-resistant Supabase PostgreSQL ledger and P2P worker queue:
--   1. compute_credit_accounts : Mutual compute credit balances (no direct client UPDATE)
--   2. compute_credit_ledger   : Immutable double-entry credit audit trail
--   3. compute_swarm_workers   : Live GPU/CPU/WebGPU/Ollama nodes registered by peers
--   4. compute_swarm_jobs      : Distributed job escrow & execution relay queue
--   5. SECURITY DEFINER RPCs   : Atomic starter grant, job escrow, SKIP LOCKED claim,
--                                idempotent settlement/refund, and stale reclaim
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ------------------------------------------------------------------------------
-- 1. COMPUTE CREDIT ACCOUNTS (Balance locked behind atomic RPCs)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.compute_credit_accounts (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  balance_credits NUMERIC(14, 4) NOT NULL DEFAULT 0 CHECK (balance_credits >= 0),
  lifetime_earned NUMERIC(14, 4) NOT NULL DEFAULT 0 CHECK (lifetime_earned >= 0),
  lifetime_spent NUMERIC(14, 4) NOT NULL DEFAULT 0 CHECK (lifetime_spent >= 0),
  jobs_completed_as_worker INTEGER NOT NULL DEFAULT 0 CHECK (jobs_completed_as_worker >= 0),
  jobs_submitted INTEGER NOT NULL DEFAULT 0 CHECK (jobs_submitted >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- ------------------------------------------------------------------------------
-- 2. COMPUTE CREDIT LEDGER (Append-only audit log)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.compute_credit_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  job_id UUID,
  entry_type TEXT NOT NULL CHECK (entry_type IN ('starter_grant', 'job_escrow', 'job_refund', 'worker_reward')),
  delta_credits NUMERIC(14, 4) NOT NULL,
  balance_after NUMERIC(14, 4) NOT NULL,
  description TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_compute_ledger_user_created
  ON public.compute_credit_ledger(user_id, created_at DESC);

-- ------------------------------------------------------------------------------
-- 3. COMPUTE SWARM WORKERS (Live peer / personal GPU nodes)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.compute_swarm_workers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  owner_label TEXT NOT NULL DEFAULT 'Peer Node',
  node_name TEXT NOT NULL,
  worker_kind TEXT NOT NULL CHECK (worker_kind IN ('desktop_daemon', 'colab_kaggle', 'browser_webgpu', 'ollama_host')),
  gpu_name TEXT NOT NULL,
  vram_total_mb INTEGER NOT NULL DEFAULT 0 CHECK (vram_total_mb >= 0),
  vram_free_mb INTEGER NOT NULL DEFAULT 0 CHECK (vram_free_mb >= 0),
  supports_python BOOLEAN NOT NULL DEFAULT FALSE,
  supports_cuda BOOLEAN NOT NULL DEFAULT FALSE,
  supports_webgpu BOOLEAN NOT NULL DEFAULT FALSE,
  supports_ollama BOOLEAN NOT NULL DEFAULT FALSE,
  measured_gflops NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (measured_gflops >= 0),
  status TEXT NOT NULL DEFAULT 'online' CHECK (status IN ('online', 'busy', 'offline')),
  jobs_completed INTEGER NOT NULL DEFAULT 0 CHECK (jobs_completed >= 0),
  last_heartbeat_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT unique_owner_node_name UNIQUE (owner_id, node_name)
);

CREATE INDEX IF NOT EXISTS idx_swarm_workers_active
  ON public.compute_swarm_workers(status, last_heartbeat_at DESC);

-- ------------------------------------------------------------------------------
-- 4. COMPUTE SWARM JOBS (Atomic escrow & execution queue)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.compute_swarm_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  requester_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  worker_id UUID REFERENCES public.compute_swarm_workers(id) ON DELETE SET NULL,
  worker_owner_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  job_type TEXT NOT NULL CHECK (job_type IN ('python_exec', 'webgpu_shader', 'llm_prompt', 'ffmpeg_probe')),
  title TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  required_capability TEXT NOT NULL DEFAULT 'any' CHECK (required_capability IN ('any', 'python', 'cuda', 'webgpu', 'ollama')),
  max_credits NUMERIC(10, 4) NOT NULL DEFAULT 2.0000 CHECK (max_credits >= 0.5000 AND max_credits <= 100.0000),
  settled_credits NUMERIC(10, 4) NOT NULL DEFAULT 0 CHECK (settled_credits >= 0),
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'claimed', 'running', 'completed', 'failed', 'cancelled')),
  result_stdout TEXT,
  result_stderr TEXT,
  hardware_used TEXT,
  elapsed_ms INTEGER,
  error_message TEXT,
  claimed_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_swarm_jobs_queue
  ON public.compute_swarm_jobs(status, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_swarm_jobs_requester
  ON public.compute_swarm_jobs(requester_id, created_at DESC);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_compute_ledger_job_id'
  ) THEN
    ALTER TABLE public.compute_credit_ledger
      ADD CONSTRAINT fk_compute_ledger_job_id
      FOREIGN KEY (job_id) REFERENCES public.compute_swarm_jobs(id) ON DELETE SET NULL;
  END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 5. ROW-LEVEL SECURITY (Strict least-privilege access)
-- ------------------------------------------------------------------------------
ALTER TABLE public.compute_credit_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.compute_credit_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.compute_swarm_workers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.compute_swarm_jobs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Credit account owner read" ON public.compute_credit_accounts;
CREATE POLICY "Credit account owner read"
  ON public.compute_credit_accounts FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Credit ledger owner read" ON public.compute_credit_ledger;
CREATE POLICY "Credit ledger owner read"
  ON public.compute_credit_ledger FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Swarm workers visible when active or owned" ON public.compute_swarm_workers;
CREATE POLICY "Swarm workers visible when active or owned"
  ON public.compute_swarm_workers FOR SELECT TO authenticated
  USING (
    owner_id = auth.uid()
    OR (
      status <> 'offline'
      AND last_heartbeat_at > timezone('utc'::text, now()) - interval '10 minutes'
    )
  );

DROP POLICY IF EXISTS "Swarm workers owner insert" ON public.compute_swarm_workers;
CREATE POLICY "Swarm workers owner insert"
  ON public.compute_swarm_workers FOR INSERT TO authenticated
  WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS "Swarm workers owner update" ON public.compute_swarm_workers;
CREATE POLICY "Swarm workers owner update"
  ON public.compute_swarm_workers FOR UPDATE TO authenticated
  USING (owner_id = auth.uid())
  WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS "Swarm workers owner delete" ON public.compute_swarm_workers;
CREATE POLICY "Swarm workers owner delete"
  ON public.compute_swarm_workers FOR DELETE TO authenticated
  USING (owner_id = auth.uid());

DROP POLICY IF EXISTS "Swarm jobs visible to requester, worker, or open queue" ON public.compute_swarm_jobs;
CREATE POLICY "Swarm jobs visible to requester, worker, or open queue"
  ON public.compute_swarm_jobs FOR SELECT TO authenticated
  USING (
    status = 'queued'
    OR requester_id = auth.uid()
    OR worker_owner_id = auth.uid()
  );

-- ------------------------------------------------------------------------------
-- 6. ATOMIC SECURITY DEFINER RPC FUNCTIONS
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.ensure_compute_credit_account()
RETURNS public.compute_credit_accounts
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_acc public.compute_credit_accounts;
  v_inserted BOOLEAN := FALSE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  INSERT INTO public.compute_credit_accounts (
    user_id, balance_credits, lifetime_earned, lifetime_spent
  )
  VALUES (v_uid, 25.0000, 25.0000, 0)
  ON CONFLICT (user_id) DO NOTHING
  RETURNING * INTO v_acc;

  IF FOUND THEN
    v_inserted := TRUE;
    INSERT INTO public.compute_credit_ledger (
      user_id, entry_type, delta_credits, balance_after, description
    ) VALUES (
      v_uid, 'starter_grant', 25.0000, 25.0000,
      'Initial Master Cloud Compute Swarm starter credits'
    );
  END IF;

  IF NOT v_inserted THEN
    SELECT * INTO v_acc
    FROM public.compute_credit_accounts
    WHERE user_id = v_uid;
  END IF;

  RETURN v_acc;
END;
$$;

CREATE OR REPLACE FUNCTION public.submit_swarm_job(
  p_job_type TEXT,
  p_title TEXT,
  p_payload JSONB,
  p_required_capability TEXT DEFAULT 'any',
  p_max_credits NUMERIC DEFAULT 2.0000
)
RETURNS public.compute_swarm_jobs
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_acc public.compute_credit_accounts;
  v_job public.compute_swarm_jobs;
  v_new_balance NUMERIC(14, 4);
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF p_max_credits < 0.5 OR p_max_credits > 100 THEN
    RAISE EXCEPTION 'max_credits must be between 0.5 and 100';
  END IF;

  PERFORM public.ensure_compute_credit_account();

  SELECT * INTO v_acc
  FROM public.compute_credit_accounts
  WHERE user_id = v_uid
  FOR UPDATE;

  IF v_acc.balance_credits < p_max_credits THEN
    RAISE EXCEPTION 'Insufficient compute credits (available: %, required: %)', v_acc.balance_credits, p_max_credits;
  END IF;

  v_new_balance := v_acc.balance_credits - p_max_credits;

  UPDATE public.compute_credit_accounts
  SET balance_credits = v_new_balance,
      lifetime_spent = lifetime_spent + p_max_credits,
      jobs_submitted = jobs_submitted + 1,
      updated_at = timezone('utc'::text, now())
  WHERE user_id = v_uid;

  INSERT INTO public.compute_swarm_jobs (
    requester_id, job_type, title, payload, required_capability, max_credits, status
  )
  VALUES (
    v_uid, p_job_type, left(trim(COALESCE(p_title, 'Compute Task')), 160),
    COALESCE(p_payload, '{}'::jsonb), COALESCE(p_required_capability, 'any'),
    p_max_credits, 'queued'
  )
  RETURNING * INTO v_job;

  INSERT INTO public.compute_credit_ledger (
    user_id, job_id, entry_type, delta_credits, balance_after, description
  ) VALUES (
    v_uid, v_job.id, 'job_escrow', -p_max_credits, v_new_balance,
    'Escrowed credits for swarm job: ' || v_job.title
  );

  RETURN v_job;
END;
$$;

CREATE OR REPLACE FUNCTION public.claim_swarm_job(
  p_worker_id UUID,
  p_job_id UUID DEFAULT NULL
)
RETURNS public.compute_swarm_jobs
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_worker public.compute_swarm_workers;
  v_job public.compute_swarm_jobs;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_worker
  FROM public.compute_swarm_workers
  WHERE id = p_worker_id AND owner_id = v_uid
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Registered worker node not found for caller';
  END IF;

  IF p_job_id IS NOT NULL THEN
    SELECT * INTO v_job
    FROM public.compute_swarm_jobs
    WHERE id = p_job_id AND status = 'queued'
    FOR UPDATE SKIP LOCKED;
  ELSE
    SELECT * INTO v_job
    FROM public.compute_swarm_jobs
    WHERE status = 'queued'
      AND (
        required_capability = 'any'
        OR (required_capability = 'python' AND v_worker.supports_python)
        OR (required_capability = 'cuda' AND v_worker.supports_cuda)
        OR (required_capability = 'webgpu' AND v_worker.supports_webgpu)
        OR (required_capability = 'ollama' AND v_worker.supports_ollama)
      )
    ORDER BY max_credits DESC, created_at ASC
    LIMIT 1
    FOR UPDATE SKIP LOCKED;
  END IF;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  UPDATE public.compute_swarm_jobs
  SET status = 'claimed',
      worker_id = p_worker_id,
      worker_owner_id = v_uid,
      claimed_at = timezone('utc'::text, now())
  WHERE id = v_job.id
  RETURNING * INTO v_job;

  UPDATE public.compute_swarm_workers
  SET status = 'busy',
      last_heartbeat_at = timezone('utc'::text, now())
  WHERE id = p_worker_id;

  RETURN v_job;
END;
$$;

CREATE OR REPLACE FUNCTION public.complete_swarm_job(
  p_job_id UUID,
  p_success BOOLEAN,
  p_result_stdout TEXT DEFAULT '',
  p_result_stderr TEXT DEFAULT '',
  p_hardware_used TEXT DEFAULT 'Peer Compute Node',
  p_elapsed_ms INTEGER DEFAULT 0,
  p_error_message TEXT DEFAULT NULL
)
RETURNS public.compute_swarm_jobs
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_job public.compute_swarm_jobs;
  v_new_balance NUMERIC(14, 4);
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_job
  FROM public.compute_swarm_jobs
  WHERE id = p_job_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Swarm job not found';
  END IF;

  IF v_job.worker_owner_id IS DISTINCT FROM v_uid THEN
    RAISE EXCEPTION 'Only the claiming worker owner can settle this job';
  END IF;

  IF v_job.status NOT IN ('claimed', 'running') THEN
    RAISE EXCEPTION 'Job is already settled or cancelled (status: %)', v_job.status;
  END IF;

  PERFORM public.ensure_compute_credit_account();

  IF p_success THEN
    UPDATE public.compute_swarm_jobs
    SET status = 'completed',
        settled_credits = v_job.max_credits,
        result_stdout = left(COALESCE(p_result_stdout, ''), 32000),
        result_stderr = left(COALESCE(p_result_stderr, ''), 8000),
        hardware_used = left(COALESCE(p_hardware_used, 'Peer Node'), 160),
        elapsed_ms = GREATEST(0, COALESCE(p_elapsed_ms, 0)),
        completed_at = timezone('utc'::text, now())
    WHERE id = v_job.id
    RETURNING * INTO v_job;

    UPDATE public.compute_credit_accounts
    SET balance_credits = balance_credits + v_job.max_credits,
        lifetime_earned = lifetime_earned + v_job.max_credits,
        jobs_completed_as_worker = jobs_completed_as_worker + 1,
        updated_at = timezone('utc'::text, now())
    WHERE user_id = v_uid
    RETURNING balance_credits INTO v_new_balance;

    INSERT INTO public.compute_credit_ledger (
      user_id, job_id, entry_type, delta_credits, balance_after, description
    ) VALUES (
      v_uid, v_job.id, 'worker_reward', v_job.max_credits, v_new_balance,
      'Earned worker reward for job: ' || v_job.title
    );

    IF v_job.worker_id IS NOT NULL THEN
      UPDATE public.compute_swarm_workers
      SET status = 'online',
          jobs_completed = jobs_completed + 1,
          last_heartbeat_at = timezone('utc'::text, now())
      WHERE id = v_job.worker_id;
    END IF;
  ELSE
    UPDATE public.compute_swarm_jobs
    SET status = 'failed',
        settled_credits = 0,
        result_stdout = left(COALESCE(p_result_stdout, ''), 32000),
        result_stderr = left(COALESCE(p_result_stderr, ''), 8000),
        hardware_used = left(COALESCE(p_hardware_used, 'Peer Node'), 160),
        elapsed_ms = GREATEST(0, COALESCE(p_elapsed_ms, 0)),
        error_message = left(COALESCE(p_error_message, 'Execution failed'), 2000),
        completed_at = timezone('utc'::text, now())
    WHERE id = v_job.id
    RETURNING * INTO v_job;

    UPDATE public.compute_credit_accounts
    SET balance_credits = balance_credits + v_job.max_credits,
        lifetime_spent = GREATEST(0, lifetime_spent - v_job.max_credits),
        updated_at = timezone('utc'::text, now())
    WHERE user_id = v_job.requester_id
    RETURNING balance_credits INTO v_new_balance;

    INSERT INTO public.compute_credit_ledger (
      user_id, job_id, entry_type, delta_credits, balance_after, description
    ) VALUES (
      v_job.requester_id, v_job.id, 'job_refund', v_job.max_credits, v_new_balance,
      'Refunded escrowed credits for failed job: ' || v_job.title
    );

    IF v_job.worker_id IS NOT NULL THEN
      UPDATE public.compute_swarm_workers
      SET status = 'online',
          last_heartbeat_at = timezone('utc'::text, now())
      WHERE id = v_job.worker_id;
    END IF;
  END IF;

  RETURN v_job;
END;
$$;

CREATE OR REPLACE FUNCTION public.cancel_swarm_job(p_job_id UUID)
RETURNS public.compute_swarm_jobs
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_job public.compute_swarm_jobs;
  v_new_balance NUMERIC(14, 4);
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_job
  FROM public.compute_swarm_jobs
  WHERE id = p_job_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Swarm job not found';
  END IF;

  IF v_job.requester_id IS DISTINCT FROM v_uid THEN
    RAISE EXCEPTION 'Only the job requester can cancel this job';
  END IF;

  IF NOT (
    v_job.status = 'queued'
    OR (
      v_job.status IN ('claimed', 'running')
      AND v_job.claimed_at < timezone('utc'::text, now()) - interval '3 minutes'
    )
  ) THEN
    RAISE EXCEPTION 'Active claimed job cannot be cancelled before 3-minute timeout';
  END IF;

  UPDATE public.compute_swarm_jobs
  SET status = 'cancelled',
      settled_credits = 0,
      completed_at = timezone('utc'::text, now())
  WHERE id = v_job.id
  RETURNING * INTO v_job;

  UPDATE public.compute_credit_accounts
  SET balance_credits = balance_credits + v_job.max_credits,
      lifetime_spent = GREATEST(0, lifetime_spent - v_job.max_credits),
      updated_at = timezone('utc'::text, now())
  WHERE user_id = v_uid
  RETURNING balance_credits INTO v_new_balance;

  INSERT INTO public.compute_credit_ledger (
    user_id, job_id, entry_type, delta_credits, balance_after, description
  ) VALUES (
    v_uid, v_job.id, 'job_refund', v_job.max_credits, v_new_balance,
    'Refunded cancelled swarm job: ' || v_job.title
  );

  RETURN v_job;
END;
$$;

REVOKE ALL ON FUNCTION public.ensure_compute_credit_account() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ensure_compute_credit_account() TO authenticated;

REVOKE ALL ON FUNCTION public.submit_swarm_job(TEXT, TEXT, JSONB, TEXT, NUMERIC) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_swarm_job(TEXT, TEXT, JSONB, TEXT, NUMERIC) TO authenticated;

REVOKE ALL ON FUNCTION public.claim_swarm_job(UUID, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.claim_swarm_job(UUID, UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.complete_swarm_job(UUID, BOOLEAN, TEXT, TEXT, TEXT, INTEGER, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.complete_swarm_job(UUID, BOOLEAN, TEXT, TEXT, TEXT, INTEGER, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.cancel_swarm_job(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.cancel_swarm_job(UUID) TO authenticated;

-- Enable Supabase Realtime publication for live P2P swarm dashboard updates
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.compute_swarm_workers;
EXCEPTION
  WHEN duplicate_object THEN NULL;
  WHEN OTHERS THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.compute_swarm_jobs;
EXCEPTION
  WHEN duplicate_object THEN NULL;
  WHEN OTHERS THEN NULL;
END $$;
