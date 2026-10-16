-- Read-only QA acceptance readiness. Validates DB rights and isolation; NOT proof of HTTP Auth E2E.
DO $qa_gate$
DECLARE p oid;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM supabase_migrations.schema_migrations
   WHERE name='qa_company_accept_with_team_membership_20261015')
 OR NOT EXISTS(SELECT 1 FROM supabase_migrations.schema_migrations
   WHERE name='qa_company_contract_capacity_dispatch_fix_20261015')
 THEN RAISE EXCEPTION 'QA_ACCEPTANCE_MIGRATIONS_MISSING' USING ERRCODE='42501';END IF;
 SELECT p0.oid INTO p FROM pg_proc p0 JOIN pg_namespace n ON n.oid=p0.pronamespace
 WHERE n.nspname='public' AND p0.proname='accept_company_invitation'
 AND pg_get_function_identity_arguments(p0.oid)='p_invite uuid, p_actor uuid, p_verified_email text, p_name text';
 IF p IS NULL THEN RAISE EXCEPTION 'QA_ACCEPTANCE_SIGNATURE_MISSING';END IF;
 IF EXISTS(SELECT 1 FROM pg_proc WHERE oid=p AND prosecdef)
 THEN RAISE EXCEPTION 'QA_ACCEPTANCE_MUST_BE_SECURITY_INVOKER';END IF;
 IF has_function_privilege('anon',p,'EXECUTE') OR has_function_privilege('authenticated',p,'EXECUTE')
 OR NOT has_function_privilege('service_role',p,'EXECUTE')
 THEN RAISE EXCEPTION 'QA_ACCEPTANCE_RPC_PERMISSIONS_WRONG';END IF;
 IF to_regprocedure('public.accept_workspace_invitation(uuid,uuid,text,text)') IS NULL
 THEN RAISE EXCEPTION 'QA_ACADEMIC_ACCEPTANCE_WAS_REMOVED';END IF;
 IF (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
  WHERE n.nspname='public' AND c.relname IN
  ('organization_contracts','organization_teams','organization_team_members','organization_team_grants')
  AND c.relrowsecurity)<>4 THEN RAISE EXCEPTION 'QA_COMPANY_RLS_NOT_ENABLED';END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgname='qa_commercial_contract_member_capacity' AND tgenabled='O')
 OR NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgname='qa_commercial_contract_invite_capacity' AND tgenabled='O')
 THEN RAISE EXCEPTION 'QA_COMPANY_SEAT_GUARDS_MISSING';END IF;
END $qa_gate$;
SELECT 'QA_COMPANY_ACCEPTANCE_DATABASE_READY_HTTP_E2E_PENDING' AS result;
