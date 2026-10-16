-- QA ONLY: a contracted company cannot bypass purchased seats via a legacy member/invite route.
-- Uncontracted QA-academy fixtures preserve their existing QA seat-limit controls.
DO $guard$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM supabase_migrations.schema_migrations
   WHERE name='qa_company_service_rpcs_isolated_20261015')
 OR to_regprocedure('codezero_private.qa_assert_seat_capacity(uuid,boolean)') IS NULL
 OR to_regclass('public.organization_contracts') IS NULL
 THEN RAISE EXCEPTION 'QA_COMPANY_FOUNDATION_NOT_READY' USING ERRCODE='42501';END IF;
 IF EXISTS(SELECT 1 FROM public.organizations LIMIT 1)
 THEN RAISE EXCEPTION 'QA_COMPANY_EXISTING_DATA_REVIEW_REQUIRED' USING ERRCODE='22023';END IF;
END $guard$;
CREATE FUNCTION codezero_private.qa_contract_capacity_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $$
DECLARE contracted boolean:=false;limit_seats integer;active_contract boolean;until_date timestamptz;actual integer;
BEGIN
 IF TG_TABLE_NAME='organization_memberships' THEN
  IF NOT NEW.active THEN RETURN NEW;END IF;
 ELSIF TG_TABLE_NAME='organization_invitations' THEN
  IF NEW.accepted_at IS NOT NULL OR NEW.revoked_at IS NOT NULL OR NEW.expires_at<=now()
  THEN RETURN NEW;END IF;
 ELSE RAISE EXCEPTION 'UNEXPECTED_COMPANY_CAPACITY_TABLE' USING ERRCODE='22023';END IF;
 -- All same-company writers serialize on the parent org row, matching existing QA locks.
 PERFORM 1 FROM public.organizations WHERE id=NEW.organization_id FOR UPDATE;
 SELECT true,seat_limit,active,valid_until INTO contracted,limit_seats,active_contract,until_date
 FROM public.organization_contracts WHERE organization_id=NEW.organization_id;
 -- Legacy academic QA companies deliberately do not have a commercial contract.
 IF NOT COALESCE(contracted,false) THEN RETURN NEW;END IF;
 IF NOT active_contract OR until_date<=now() THEN
  RAISE EXCEPTION 'COMPANY_CONTRACT_INACTIVE' USING ERRCODE='23514';END IF;
 actual:=public.company_seat_usage(NEW.organization_id);
 IF actual>limit_seats THEN
  RAISE EXCEPTION 'CONTRACT_SEAT_CAPACITY_EXCEEDED' USING ERRCODE='23514';END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION codezero_private.qa_contract_capacity_guard() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER qa_commercial_contract_member_capacity AFTER INSERT OR UPDATE OF active
 ON public.organization_memberships FOR EACH ROW
 EXECUTE FUNCTION codezero_private.qa_contract_capacity_guard();
CREATE TRIGGER qa_commercial_contract_invite_capacity AFTER INSERT OR UPDATE OF
 email,accepted_at,revoked_at,expires_at ON public.organization_invitations FOR EACH ROW
 EXECUTE FUNCTION codezero_private.qa_contract_capacity_guard();
