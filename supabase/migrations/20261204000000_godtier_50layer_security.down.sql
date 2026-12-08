-- ==============================================================================
-- ROLLBACK MIGRATION FOR 20261204000000_godtier_50layer_security.sql
-- Cleanly restores schema prior to the 50-layer enterprise security migration.
-- ==============================================================================

BEGIN;

DROP POLICY IF EXISTS "Backup manifests insert owner" ON public.backup_manifests;
DROP POLICY IF EXISTS "Backup manifests owner or admin" ON public.backup_manifests;
DROP POLICY IF EXISTS "Security approvals admin only" ON public.security_approvals;
DROP POLICY IF EXISTS "Security sessions owner or admin" ON public.security_sessions;
DROP POLICY IF EXISTS "Security incidents admin only" ON public.security_incidents;
DROP POLICY IF EXISTS "Security audit insert own actor" ON public.security_audit_logs;
DROP POLICY IF EXISTS "Security audit readable by owner or admin" ON public.security_audit_logs;

DROP TABLE IF EXISTS public.backup_manifests;
DROP TABLE IF EXISTS public.security_approvals;
DROP TABLE IF EXISTS public.security_sessions;
DROP TABLE IF EXISTS public.security_incidents;
DROP TABLE IF EXISTS public.security_audit_logs;

DROP POLICY IF EXISTS "AI messages owner isolation" ON public.ai_messages;
DROP POLICY IF EXISTS "Notebook pages owner isolation" ON public.notebook_pages;
DROP POLICY IF EXISTS "Notebook sections owner isolation" ON public.notebook_sections;
DROP POLICY IF EXISTS "Drawing objects owner isolation" ON public.drawing_objects;
DROP POLICY IF EXISTS "Form responses insertable when form accepting" ON public.form_responses;
DROP POLICY IF EXISTS "Form responses readable by form owner or respondent" ON public.form_responses;
DROP POLICY IF EXISTS "Form fields owner isolation" ON public.form_fields;
DROP POLICY IF EXISTS "Presentation slides owner isolation" ON public.presentation_slides;
DROP POLICY IF EXISTS "Spreadsheet sheets owner isolation" ON public.spreadsheet_sheets;
DROP POLICY IF EXISTS "Document versions owner isolation" ON public.document_versions;

DROP POLICY IF EXISTS "File locks strictly scoped to file accessors" ON public.file_locks;
CREATE POLICY "File locks viewable by file accessors"
  ON public.file_locks FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Comments creatable only by file owner or commenter/editor" ON public.comments;
CREATE POLICY "Comments creatable by authorized users"
  ON public.comments FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Comments readable by file owners and collaborators" ON public.comments;
CREATE POLICY "Comments readable by file viewers"
  ON public.comments FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.files WHERE files.id = comments.file_id AND files.owner_id = auth.uid()));

DROP FUNCTION IF EXISTS public.resolve_file_request_by_token(TEXT);
DROP FUNCTION IF EXISTS public.resolve_share_link_by_token(TEXT, TEXT);

DROP TRIGGER IF EXISTS trg_protect_profile_role_escalation ON public.profiles;
DROP FUNCTION IF EXISTS public.protect_profile_role_escalation();

DROP POLICY IF EXISTS "Profiles updatable by owner without role change" ON public.profiles;
CREATE POLICY "Profiles updatable by owner" ON public.profiles FOR UPDATE TO authenticated USING (auth.uid() = id);

DROP POLICY IF EXISTS "Profiles strictly owner or admin viewable" ON public.profiles;
CREATE POLICY "Profiles viewable by authenticated user" ON public.profiles FOR SELECT TO authenticated USING (true);

DROP FUNCTION IF EXISTS public.verified_jwt_email_matches(TEXT);
DROP FUNCTION IF EXISTS public.is_admin_user();

COMMIT;
