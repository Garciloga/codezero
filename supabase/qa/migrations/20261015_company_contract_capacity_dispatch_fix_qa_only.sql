-- QA-only bugfix for previously installed company capacity trigger; no table mutations.
DO $guard$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM supabase_migrations.schema_migrations
  WHERE name='qa_company_contract_capacity_guard_20261015')
 THEN RAISE EXCEPTION 'QA_CAPACITY_GUARD_REQUIRED' USING ERRCODE='42501';END IF;
END $guard$;
CREATE OR REPLACE FUNCTION codezero_private.qa_contract_capacity_guard()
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
