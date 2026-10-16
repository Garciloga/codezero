-- QA-only, read-only release gate for organization onboarding and invitations.
-- Never use this query to install schema, grant privileges, or update production.
DO $company_qa$
DECLARE item text;
 missing text[]:=ARRAY[]::text[];
 provider oid;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM supabase_migrations.schema_migrations
               WHERE version='20261014021855')
 THEN RAISE EXCEPTION 'QA_ENVIRONMENT_REQUIRED' USING ERRCODE='42501'; END IF;
 FOREACH item IN ARRAY ARRAY[
   'organization_memberships','organization_invitations','organization_contracts',
   'organization_teams','organization_team_grants'
 ] LOOP
  IF to_regclass('public.'||item) IS NULL THEN missing:=array_append(missing,'table:'||item); END IF;
 END LOOP;
 FOREACH item IN ARRAY ARRAY[
   'company_can_invite','create_company_invitation','claim_company_invitation_email',
   'revoke_company_invitation','configure_company_team',
   'provision_company_contract','set_company_contract','update_workspace_member_details'
 ] LOOP
  SELECT p.oid INTO provider FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
   WHERE n.nspname='public' AND p.proname=item;
  IF provider IS NULL THEN
   missing:=array_append(missing,'rpc:'||item);
  ELSIF has_function_privilege('anon',provider,'EXECUTE') THEN
   RAISE EXCEPTION 'UNSAFE_COMPANY_RPC_PRIVILEGES_%',item USING ERRCODE='42501';
  END IF;
  provider:=NULL;
 END LOOP;
 IF cardinality(missing)>0 THEN
  RAISE EXCEPTION 'QA_COMPANY_SCHEMA_INCOMPLETE: %',array_to_string(missing,', ')
   USING ERRCODE='55000';
 END IF;
END
$company_qa$;
SELECT 'QA_COMPANY_CONTRACTS_READY' AS result;
