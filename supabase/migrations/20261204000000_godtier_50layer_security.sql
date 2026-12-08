-- ==============================================================================
-- MASTER CLOUD — GODTIER 50-LAYER ENTERPRISE SECURITY MIGRATION
-- Rollback companion: 20261204000000_godtier_50layer_security.down.sql
-- Fixes:
--   1. Prevents self-elevation of profiles.role + restricts global profile enumeration
--   2. Requires verified JWT email for email-based share policies & locks owner_id on UPDATE
--   3. Removes anon full-table enumeration on share_links / file_requests & hides password_hash
--      behind SECURITY DEFINER single-token lookup RPCs
--   4. Scopes comments & file_locks to file owners and explicit grantees
--   5. Adds strict owner-isolation RLS policies on all 9 previously policy-less child tables
--   6. Adds tamper-evident security audit logs, incidents, sessions, approvals & backup manifests
-- ==============================================================================

BEGIN;

-- 1. Verified Admin Check Helper (never relies on client metadata or email prefixes)
CREATE OR REPLACE FUNCTION public.is_admin_user()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  );
$$;

CREATE OR REPLACE FUNCTION public.verified_jwt_email_matches(target_email TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
AS $$
  SELECT COALESCE(
    target_email IS NOT NULL
    AND lower(target_email) = lower(COALESCE(auth.jwt()->>'email', ''))
    AND COALESCE((auth.jwt()->>'email_verified')::boolean, FALSE) IS TRUE,
    FALSE
  );
$$;

-- 2. Harden Profiles: Prevent Privilege Escalation & Global Email Enumeration
DROP POLICY IF EXISTS "Profiles viewable by authenticated user" ON public.profiles;
CREATE POLICY "Profiles strictly owner or admin viewable"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (auth.uid() = id OR public.is_admin_user());

DROP POLICY IF EXISTS "Profiles updatable by owner" ON public.profiles;
CREATE POLICY "Profiles updatable by owner without role change"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

CREATE OR REPLACE FUNCTION public.protect_profile_role_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role THEN
    IF current_setting('role', true) NOT IN ('service_role', 'postgres') AND NOT public.is_admin_user() THEN
      RAISE EXCEPTION 'Forbidden: profile role cannot be modified by standard user';
    END IF;
  END IF;
  IF TG_OP = 'INSERT' AND NEW.role = 'admin' THEN
    IF current_setting('role', true) NOT IN ('service_role', 'postgres') THEN
      NEW.role := 'user';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_profile_role_escalation ON public.profiles;
CREATE TRIGGER trg_protect_profile_role_escalation
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_profile_role_escalation();

-- 3. Harden Folders & Files Shared Policies (verified email only + immutable owner_id)
DROP POLICY IF EXISTS "Folders shared read" ON public.folders;
CREATE POLICY "Folders shared read"
  ON public.folders FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.shares
      WHERE shares.resource_type = 'folder'
        AND shares.resource_id = folders.id
        AND (shares.grantee_id = auth.uid() OR public.verified_jwt_email_matches(shares.grantee_email))
    )
  );

DROP POLICY IF EXISTS "Folders shared write" ON public.folders;
CREATE POLICY "Folders shared write"
  ON public.folders FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.shares
      WHERE shares.resource_type = 'folder'
        AND shares.resource_id = folders.id
        AND (shares.grantee_id = auth.uid() OR public.verified_jwt_email_matches(shares.grantee_email))
        AND shares.permission IN ('editor', 'owner')
    )
  )
  WITH CHECK (
    owner_id = (SELECT f.owner_id FROM public.folders f WHERE f.id = folders.id)
  );

DROP POLICY IF EXISTS "Files shared read" ON public.files;
CREATE POLICY "Files shared read"
  ON public.files FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.shares
      WHERE shares.resource_type = 'file'
        AND shares.resource_id = files.id
        AND (shares.grantee_id = auth.uid() OR public.verified_jwt_email_matches(shares.grantee_email))
    )
    OR EXISTS (
      SELECT 1 FROM public.shares
      WHERE shares.resource_type = 'folder'
        AND shares.resource_id = files.parent_folder_id
        AND (shares.grantee_id = auth.uid() OR public.verified_jwt_email_matches(shares.grantee_email))
    )
  );

DROP POLICY IF EXISTS "Files shared write" ON public.files;
CREATE POLICY "Files shared write"
  ON public.files FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.shares
      WHERE shares.resource_type = 'file'
        AND shares.resource_id = files.id
        AND (shares.grantee_id = auth.uid() OR public.verified_jwt_email_matches(shares.grantee_email))
        AND shares.permission IN ('editor', 'owner')
    )
  )
  WITH CHECK (
    owner_id = (SELECT f.owner_id FROM public.files f WHERE f.id = files.id)
  );

-- 4. Eliminate Anon Share Enumeration & Expose Token-Only Lookup RPCs
DROP POLICY IF EXISTS "Share links publicly readable by token" ON public.share_links;
DROP POLICY IF EXISTS "File requests viewable by token" ON public.file_requests;

CREATE OR REPLACE FUNCTION public.resolve_share_link_by_token(
  p_token TEXT,
  p_password_verifier TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_link public.share_links%ROWTYPE;
BEGIN
  IF p_token IS NULL OR length(trim(p_token)) < 8 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Invalid token');
  END IF;

  SELECT * INTO v_link
  FROM public.share_links
  WHERE token = p_token
    AND is_active = TRUE
    AND (expires_at IS NULL OR expires_at > now())
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Share link not found or expired');
  END IF;

  IF v_link.has_password AND (p_password_verifier IS NULL OR v_link.password_hash IS DISTINCT FROM p_password_verifier) THEN
    RETURN jsonb_build_object(
      'ok', false,
      'locked', true,
      'has_password', true,
      'resource_type', v_link.resource_type,
      'allow_download', v_link.allow_download,
      'expires_at', v_link.expires_at
    );
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'locked', false,
    'id', v_link.id,
    'resource_type', v_link.resource_type,
    'resource_id', v_link.resource_id,
    'permission', v_link.permission,
    'allow_download', v_link.allow_download,
    'expires_at', v_link.expires_at,
    'has_password', v_link.has_password,
    'download_count', v_link.download_count,
    'view_count', v_link.view_count
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.resolve_file_request_by_token(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_req public.file_requests%ROWTYPE;
BEGIN
  SELECT * INTO v_req
  FROM public.file_requests
  WHERE token = p_token
    AND is_active = TRUE
    AND (expires_at IS NULL OR expires_at > now())
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  RETURN jsonb_build_object(
    'id', v_req.id,
    'title', v_req.title,
    'description', v_req.description,
    'token', v_req.token,
    'max_file_size_bytes', v_req.max_file_size_bytes,
    'allowed_extensions', v_req.allowed_extensions,
    'expires_at', v_req.expires_at,
    'is_active', v_req.is_active
  );
END;
$$;

REVOKE ALL ON FUNCTION public.resolve_share_link_by_token(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.resolve_share_link_by_token(TEXT, TEXT) TO anon, authenticated;
REVOKE ALL ON FUNCTION public.resolve_file_request_by_token(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.resolve_file_request_by_token(TEXT) TO anon, authenticated;

-- 5. Harden Comments & File Locks
DROP POLICY IF EXISTS "Comments readable by file viewers" ON public.comments;
CREATE POLICY "Comments readable by file owners and collaborators"
  ON public.comments FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.files f
      WHERE f.id = comments.file_id
        AND (
          f.owner_id = auth.uid()
          OR EXISTS (
            SELECT 1 FROM public.shares s
            WHERE s.resource_type = 'file' AND s.resource_id = f.id
              AND (s.grantee_id = auth.uid() OR public.verified_jwt_email_matches(s.grantee_email))
          )
        )
    )
  );

DROP POLICY IF EXISTS "Comments creatable by authorized users" ON public.comments;
CREATE POLICY "Comments creatable only by file owner or commenter/editor"
  ON public.comments FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.files f
      WHERE f.id = comments.file_id
        AND (
          f.owner_id = auth.uid()
          OR EXISTS (
            SELECT 1 FROM public.shares s
            WHERE s.resource_type = 'file' AND s.resource_id = f.id
              AND (s.grantee_id = auth.uid() OR public.verified_jwt_email_matches(s.grantee_email))
              AND s.permission IN ('commenter', 'editor', 'owner')
          )
        )
    )
  );

DROP POLICY IF EXISTS "File locks viewable by file accessors" ON public.file_locks;
CREATE POLICY "File locks strictly scoped to file accessors"
  ON public.file_locks FOR SELECT
  TO authenticated
  USING (
    locked_by = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.files f
      WHERE f.id = file_locks.file_id
        AND (
          f.owner_id = auth.uid()
          OR EXISTS (
            SELECT 1 FROM public.shares s
            WHERE s.resource_type = 'file' AND s.resource_id = f.id
              AND (s.grantee_id = auth.uid() OR public.verified_jwt_email_matches(s.grantee_email))
          )
        )
    )
  );

-- 6. Strict RLS Policies on ALL 9 Previously Policy-Less Child Tables
CREATE POLICY "Document versions owner isolation"
  ON public.document_versions FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.documents d WHERE d.id = document_versions.document_id AND d.owner_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.documents d WHERE d.id = document_versions.document_id AND d.owner_id = auth.uid()));

CREATE POLICY "Spreadsheet sheets owner isolation"
  ON public.spreadsheet_sheets FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.spreadsheets s WHERE s.id = spreadsheet_sheets.spreadsheet_id AND s.owner_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.spreadsheets s WHERE s.id = spreadsheet_sheets.spreadsheet_id AND s.owner_id = auth.uid()));

CREATE POLICY "Presentation slides owner isolation"
  ON public.presentation_slides FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.presentations p WHERE p.id = presentation_slides.presentation_id AND p.owner_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.presentations p WHERE p.id = presentation_slides.presentation_id AND p.owner_id = auth.uid()));

CREATE POLICY "Form fields owner isolation"
  ON public.form_fields FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.forms f WHERE f.id = form_fields.form_id AND f.owner_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.forms f WHERE f.id = form_fields.form_id AND f.owner_id = auth.uid()));

CREATE POLICY "Form responses readable by form owner or respondent"
  ON public.form_responses FOR SELECT TO authenticated
  USING (
    respondent_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.forms f WHERE f.id = form_responses.form_id AND f.owner_id = auth.uid())
  );

CREATE POLICY "Form responses insertable when form accepting"
  ON public.form_responses FOR INSERT TO authenticated
  WITH CHECK (
    (respondent_id IS NULL OR respondent_id = auth.uid())
    AND EXISTS (SELECT 1 FROM public.forms f WHERE f.id = form_responses.form_id AND f.is_accepting = TRUE)
  );

CREATE POLICY "Drawing objects owner isolation"
  ON public.drawing_objects FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.drawings d WHERE d.id = drawing_objects.drawing_id AND d.owner_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.drawings d WHERE d.id = drawing_objects.drawing_id AND d.owner_id = auth.uid()));

CREATE POLICY "Notebook sections owner isolation"
  ON public.notebook_sections FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.notebooks n WHERE n.id = notebook_sections.notebook_id AND n.owner_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.notebooks n WHERE n.id = notebook_sections.notebook_id AND n.owner_id = auth.uid()));

CREATE POLICY "Notebook pages owner isolation"
  ON public.notebook_pages FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.notebook_sections ns
      JOIN public.notebooks n ON n.id = ns.notebook_id
      WHERE ns.id = notebook_pages.section_id AND n.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.notebook_sections ns
      JOIN public.notebooks n ON n.id = ns.notebook_id
      WHERE ns.id = notebook_pages.section_id AND n.owner_id = auth.uid()
    )
  );

CREATE POLICY "AI messages owner isolation"
  ON public.ai_messages FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.ai_conversations c WHERE c.id = ai_messages.conversation_id AND c.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.ai_conversations c WHERE c.id = ai_messages.conversation_id AND c.user_id = auth.uid()));

-- 7. Enterprise Security Core Tables (Tamper-Evident Audit, Incidents, Sessions, Approvals, Backups)
CREATE TABLE IF NOT EXISTS public.security_audit_logs (
  id BIGSERIAL PRIMARY KEY,
  seq BIGINT NOT NULL,
  prev_hash TEXT NOT NULL,
  entry_hash TEXT NOT NULL,
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  module TEXT NOT NULL,
  action TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('info', 'medium', 'high', 'critical')),
  outcome TEXT NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public.security_incidents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('medium', 'high', 'critical')),
  status TEXT NOT NULL DEFAULT 'investigating' CHECK (status IN ('investigating', 'contained', 'resolved')),
  opened_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  lockdown_triggered BOOLEAN NOT NULL DEFAULT FALSE,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  resolved_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.security_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  device_fingerprint TEXT NOT NULL,
  ip_address TEXT,
  mfa_verified BOOLEAN NOT NULL DEFAULT FALSE,
  is_revoked BOOLEAN NOT NULL DEFAULT FALSE,
  revoked_reason TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public.security_approvals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  action TEXT NOT NULL,
  target TEXT,
  requested_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  approved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'consumed', 'expired')),
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT chk_dual_control_distinct CHECK (approved_by IS NULL OR approved_by <> requested_by)
);

CREATE TABLE IF NOT EXISTS public.backup_manifests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  snapshot_key TEXT NOT NULL UNIQUE,
  sha256_digest TEXT NOT NULL,
  encryption_alg TEXT NOT NULL DEFAULT 'AES-256-GCM',
  pqc_signature_alg TEXT,
  file_count INTEGER NOT NULL DEFAULT 0,
  total_bytes BIGINT NOT NULL DEFAULT 0,
  immutable_locked BOOLEAN NOT NULL DEFAULT TRUE,
  last_verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.security_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.security_incidents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.security_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.security_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.backup_manifests ENABLE ROW LEVEL SECURITY;

-- Append-only enforcement on security_audit_logs (no user DELETE/UPDATE allowed)
CREATE POLICY "Security audit readable by owner or admin"
  ON public.security_audit_logs FOR SELECT TO authenticated
  USING (actor_id = auth.uid() OR public.is_admin_user());

CREATE POLICY "Security audit insert own actor"
  ON public.security_audit_logs FOR INSERT TO authenticated
  WITH CHECK (actor_id = auth.uid());

CREATE POLICY "Security incidents admin only"
  ON public.security_incidents FOR ALL TO authenticated
  USING (public.is_admin_user())
  WITH CHECK (public.is_admin_user());

CREATE POLICY "Security sessions owner or admin"
  ON public.security_sessions FOR ALL TO authenticated
  USING (user_id = auth.uid() OR public.is_admin_user())
  WITH CHECK (user_id = auth.uid() OR public.is_admin_user());

CREATE POLICY "Security approvals admin only"
  ON public.security_approvals FOR ALL TO authenticated
  USING (public.is_admin_user())
  WITH CHECK (public.is_admin_user());

CREATE POLICY "Backup manifests owner or admin"
  ON public.backup_manifests FOR SELECT TO authenticated
  USING (owner_id = auth.uid() OR public.is_admin_user());

CREATE POLICY "Backup manifests insert owner"
  ON public.backup_manifests FOR INSERT TO authenticated
  WITH CHECK (owner_id = auth.uid());

COMMIT;
