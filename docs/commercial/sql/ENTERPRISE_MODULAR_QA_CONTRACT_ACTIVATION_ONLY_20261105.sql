-- Phase 18 — QA ONLY. DO NOT APPLY TO PRODUCTION.
-- An owner-approved TEST payment can grant an existing real QA entitlement
-- only after *every* purchased proposal component has been independently
-- certified to exact, existing catalog rights. No default certifications.
CREATE TABLE public.enterprise_modular_qa_certifications (
 proposal_version text NOT NULL,
 proposal_key text NOT NULL CHECK (proposal_key IN (
   'base:essential','base:growth','base:enterprise',
   'prisma_intelligence','workforce_pro','talent_development',
   'harkat_commercial','finance_pro','nara_copilot')),
 catalog_key text NOT NULL REFERENCES public.commercial_modules(key),
 catalog_version text NOT NULL,
 entitlement_keys text[] NOT NULL CHECK (cardinality(entitlement_keys)>0),
 certified boolean NOT NULL DEFAULT false,
 certified_by uuid REFERENCES public.profiles(id),
 certified_at timestamptz,
 certification_note text NOT NULL CHECK (length(btrim(certification_note)) BETWEEN 20 AND 1000),
 PRIMARY KEY(proposal_version,proposal_key),
 CHECK ((certified AND certified_by IS NOT NULL AND certified_at IS NOT NULL)
     OR (NOT certified AND certified_at IS NULL))
);
CREATE UNIQUE INDEX enterprise_modular_qa_certification_catalog_unique
 ON public.enterprise_modular_qa_certifications(proposal_version,catalog_key);

CREATE TABLE public.enterprise_modular_qa_activations (
 request_key uuid PRIMARY KEY,
 organization_id uuid NOT NULL REFERENCES public.organizations(id),
 quote_id uuid NOT NULL,
 quote_revision integer NOT NULL CHECK(quote_revision>0),
 stripe_invoice_id text NOT NULL UNIQUE,
 paid_event_id text NOT NULL UNIQUE REFERENCES public.enterprise_modular_test_paid_terms(stripe_event_id),
 approved_by uuid NOT NULL REFERENCES public.profiles(id),
 entitlement_keys text[] NOT NULL CHECK(cardinality(entitlement_keys)>0),
 seat_limit integer NOT NULL CHECK(seat_limit BETWEEN 5 AND 100000),
 valid_until timestamptz NOT NULL,
 recorded_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(organization_id)
);
CREATE INDEX enterprise_modular_qa_activation_quote_idx
 ON public.enterprise_modular_qa_activations(organization_id,quote_id,quote_revision);
CREATE INDEX enterprise_modular_qa_activation_owner_fk_idx
 ON public.enterprise_modular_qa_activations(approved_by);
CREATE INDEX enterprise_modular_qa_cert_catalog_fk_idx
 ON public.enterprise_modular_qa_certifications(catalog_key);
CREATE INDEX enterprise_modular_qa_cert_owner_fk_idx
 ON public.enterprise_modular_qa_certifications(certified_by)
 WHERE certified_by IS NOT NULL;

CREATE OR REPLACE FUNCTION public.enterprise_modular_qa_activation_immutable()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $f$
BEGIN
 RAISE EXCEPTION 'QA_ACTIVATION_APPEND_ONLY';
END $f$;
CREATE TRIGGER enterprise_modular_qa_activation_immutable
 BEFORE UPDATE OR DELETE ON public.enterprise_modular_qa_activations
 FOR EACH ROW EXECUTE FUNCTION public.enterprise_modular_qa_activation_immutable();

-- DB is the final authority: caller cannot supply entitlement keys, seats,
-- money, term or mapping. Service-only RPC, explicit owner and tenant proof.
CREATE OR REPLACE FUNCTION public.enterprise_modular_qa_apply_paid_contract(
 p_organization_id uuid,p_quote_id uuid,p_revision integer,
 p_stripe_invoice_id text,p_request_key uuid,p_actor_id uuid
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $f$
DECLARE
 v_q record;
 v_paid record;
 v_prior record;
 v_expected text[];
 v_keys text[]:=ARRAY[]::text[];
 v_key text;
 v_cert record;
 v_catalog record;
 v_seats integer;
 v_total bigint;
 v_active integer;
BEGIN
 IF p_organization_id IS NULL OR p_quote_id IS NULL OR
    p_revision IS NULL OR p_revision<1 OR p_stripe_invoice_id IS NULL OR
    p_request_key IS NULL OR p_actor_id IS NULL THEN
  RAISE EXCEPTION 'QA_ACTIVATION_INVALID_INPUT';
 END IF;

 -- Tenant row lock serializes ALL attempts for this organization.
 PERFORM 1 FROM public.organizations o
 WHERE o.id=p_organization_id AND o.active FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'QA_ACTIVATION_ORGANIZATION_NOT_ACTIVE'; END IF;
 IF EXISTS(SELECT 1 FROM public.platform_internal_organizations i
  WHERE i.organization_id=p_organization_id AND i.enabled) THEN
  RAISE EXCEPTION 'QA_ACTIVATION_PLATFORM_INTERNAL_FORBIDDEN';
 END IF;
 IF NOT EXISTS(
  SELECT 1 FROM public.platform_internal_organizations i
  JOIN public.organization_memberships m
   ON m.organization_id=i.organization_id AND m.user_id=i.platform_owner_id
     AND m.role='owner' AND m.active
  JOIN public.organizations o ON o.id=i.organization_id AND o.active
  JOIN public.profiles p ON p.id=i.platform_owner_id
   AND p.role='owner' AND p.status='active'
  -- Email confirmation is enforced by the authenticated server action;
  -- service_role has no SELECT privilege on auth.users.
  WHERE i.platform_owner_id=p_actor_id AND i.internal_key='garciloga_platform'
   AND i.enabled
 ) THEN RAISE EXCEPTION 'QA_ACTIVATION_VERIFIED_OWNER_REQUIRED'; END IF;

 SELECT * INTO v_prior FROM public.enterprise_modular_qa_activations
 WHERE request_key=p_request_key;
 IF FOUND THEN
  IF v_prior.organization_id<>p_organization_id OR
     v_prior.quote_id<>p_quote_id OR v_prior.quote_revision<>p_revision OR
     v_prior.stripe_invoice_id<>p_stripe_invoice_id OR
     v_prior.approved_by<>p_actor_id THEN
    RAISE EXCEPTION 'QA_ACTIVATION_IDEMPOTENCY_CONFLICT';
  END IF;
  RETURN pg_catalog.jsonb_build_object('state','already_applied',
    'organizationId',p_organization_id,'quoteId',p_quote_id,
    'seatLimit',v_prior.seat_limit,'grantsTestEntitlements',true,
    'touchesLiveBilling',false);
 END IF;
 IF EXISTS(SELECT 1 FROM public.enterprise_modular_qa_activations
  WHERE organization_id=p_organization_id)
 THEN RAISE EXCEPTION 'QA_ACTIVATION_ORGANIZATION_ALREADY_ACTIVATED'; END IF;

 SELECT q.current_state,q.current_revision,q.expires_at,
  r.quote_snapshot,r.request_snapshot,r.customer_consent_at,
  r.owner_approved_by,r.event_kind
 INTO v_q FROM public.enterprise_modular_quotes q
 JOIN public.enterprise_modular_quote_revisions r
  ON r.quote_id=q.id AND r.organization_id=q.organization_id
   AND r.revision=q.current_revision
 WHERE q.id=p_quote_id AND q.organization_id=p_organization_id
   AND q.current_revision=p_revision FOR UPDATE OF q;
 IF NOT FOUND OR v_q.current_state<>'owner_approved' OR
   v_q.event_kind<>'approve' OR v_q.customer_consent_at IS NULL OR
   v_q.owner_approved_by IS DISTINCT FROM p_actor_id OR
   v_q.expires_at<=pg_catalog.now()
 THEN RAISE EXCEPTION 'QA_ACTIVATION_QUOTE_NOT_APPROVED';END IF;
 IF v_q.quote_snapshot->>'currency'<>'MXN' OR
    v_q.quote_snapshot->>'billingInterval'<>'year' OR
    v_q.quote_snapshot->>'excludesTax'<>'true' OR
    v_q.quote_snapshot->>'grantsEntitlements'<>'false' OR
    v_q.quote_snapshot->>'requiresOwnerApproval'<>'true'
 THEN RAISE EXCEPTION 'QA_ACTIVATION_QUOTE_INVALID'; END IF;
 v_seats:=(v_q.quote_snapshot->>'seats')::integer;
 v_total:=(v_q.quote_snapshot->>'annualPrepayCents')::bigint;
 IF v_seats IS NULL OR v_seats<5 OR v_seats>100000 OR v_total IS NULL OR v_total<=0
 THEN RAISE EXCEPTION 'QA_ACTIVATION_QUOTE_INVALID'; END IF;

 SELECT * INTO v_paid FROM public.enterprise_modular_test_paid_terms t
 WHERE t.organization_id=p_organization_id AND t.quote_id=p_quote_id
  AND t.quote_revision=p_revision AND t.stripe_invoice_id=p_stripe_invoice_id
  AND t.stripe_livemode=false AND t.paid_through>pg_catalog.now()
  FOR SHARE;
 IF NOT FOUND OR v_paid.annual_pretax_cents<>v_total OR
  v_paid.seat_count<>v_seats OR v_paid.verified_total_cents<=0
 THEN RAISE EXCEPTION 'QA_ACTIVATION_PAID_INVOICE_MISMATCH'; END IF;

 -- Reject any legacy financial relationship rather than overwrite it.
 IF EXISTS(SELECT 1 FROM public.organization_contracts c
  WHERE c.organization_id=p_organization_id)
  OR EXISTS(SELECT 1 FROM public.organization_module_subscriptions s
  WHERE s.organization_id=p_organization_id)
  OR EXISTS(SELECT 1 FROM public.organization_module_entitlements e
  WHERE e.organization_id=p_organization_id
   AND NOT (e.sources <@ ARRAY[
     'launch_included_unbilled_20261104','free','baseline','system']::text[]))
 THEN RAISE EXCEPTION 'QA_ACTIVATION_LEGACY_MIGRATION_REQUIRED'; END IF;

 -- The entire proposed bundle is atomic. No partial certification/grants.
 IF pg_catalog.jsonb_typeof(v_q.quote_snapshot->'moduleKeys')<>'array' OR
    pg_catalog.jsonb_typeof(v_q.request_snapshot)<>'object'
 THEN RAISE EXCEPTION 'QA_ACTIVATION_MODULE_SET_INVALID'; END IF;
 IF v_q.quote_snapshot->>'base'<>'enterprise'
 THEN RAISE EXCEPTION 'QA_ACTIVATION_BASE_NOT_CERTIFIED'; END IF;
 SELECT pg_catalog.array_agg(x.key ORDER BY x.key)
 INTO v_expected FROM (
  SELECT 'base:'||(v_q.quote_snapshot->>'base') AS key
  UNION ALL SELECT m.value FROM pg_catalog.jsonb_array_elements_text(
   v_q.quote_snapshot->'moduleKeys') AS m(value)
 ) x;
 IF (SELECT pg_catalog.count(*) FROM pg_catalog.unnest(v_expected) a(x))<>
    (SELECT pg_catalog.count(DISTINCT x) FROM pg_catalog.unnest(v_expected) a(x))
 THEN RAISE EXCEPTION 'QA_ACTIVATION_DUPLICATE_MODULES'; END IF;

 FOREACH v_key IN ARRAY v_expected LOOP
  SELECT * INTO v_cert FROM public.enterprise_modular_qa_certifications c
   WHERE c.proposal_version=v_q.quote_snapshot->>'proposalVersion'
    AND c.proposal_key=v_key AND c.certified=true
    AND c.certified_by=p_actor_id AND c.certified_at IS NOT NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'QA_ACTIVATION_MODULE_NOT_CERTIFIED:%',v_key;END IF;
  IF (v_key='base:enterprise' AND v_cert.catalog_key<>'plan_enterprise') OR
     (v_key='workforce_pro' AND v_cert.catalog_key<>'time_tracking') THEN
   RAISE EXCEPTION 'QA_ACTIVATION_INVALID_CANONICAL_MAPPING:%',v_key;
  END IF;
  SELECT * INTO v_catalog FROM public.commercial_modules m
   WHERE m.key=v_cert.catalog_key AND m.active;
  IF NOT FOUND OR v_catalog.catalog_version<>v_cert.catalog_version OR
    v_catalog.entitlement_keys<>v_cert.entitlement_keys OR
    pg_catalog.cardinality(v_cert.entitlement_keys)=0
  THEN RAISE EXCEPTION 'QA_ACTIVATION_CATALOG_CERTIFICATE_CHANGED:%',v_key; END IF;
  v_keys:=v_keys||v_cert.entitlement_keys;
 END LOOP;

 SELECT pg_catalog.array_agg(DISTINCT x ORDER BY x) INTO v_keys
 FROM pg_catalog.unnest(v_keys) x;
 IF pg_catalog.cardinality(v_keys) IS NULL OR pg_catalog.cardinality(v_keys)=0
 THEN RAISE EXCEPTION 'QA_ACTIVATION_NO_CERTIFIED_RIGHTS';END IF;
 -- Keep any pre-existing free launch rights. A collision on the granted key
 -- is blocked rather than updating or overwriting that old source.
 IF EXISTS(SELECT 1 FROM public.organization_module_entitlements e
  WHERE e.organization_id=p_organization_id AND e.entitlement_key=ANY(v_keys))
 THEN RAISE EXCEPTION 'QA_ACTIVATION_EXISTING_RIGHT_COLLISION';END IF;

 INSERT INTO public.enterprise_modular_qa_activations(
  request_key,organization_id,quote_id,quote_revision,stripe_invoice_id,
  paid_event_id,approved_by,entitlement_keys,seat_limit,valid_until)
 VALUES(p_request_key,p_organization_id,p_quote_id,p_revision,p_stripe_invoice_id,
  v_paid.stripe_event_id,p_actor_id,v_keys,v_seats,v_paid.paid_through);

 INSERT INTO public.organization_module_entitlements(
  organization_id,entitlement_key,seat_limit,valid_until,active,sources)
 SELECT p_organization_id,k,v_seats,v_paid.paid_through,true,
  ARRAY['enterprise_modular_qa:'||p_request_key::text]
 FROM pg_catalog.unnest(v_keys) k;
 GET DIAGNOSTICS v_active = ROW_COUNT;
 IF v_active<>pg_catalog.cardinality(v_keys)
 THEN RAISE EXCEPTION 'QA_ACTIVATION_ENTITLEMENT_WRITE_MISMATCH'; END IF;
 RETURN pg_catalog.jsonb_build_object(
  'state','applied','organizationId',p_organization_id,'quoteId',p_quote_id,
  'seatLimit',v_seats,'entitlementCount',v_active,
  'grantsTestEntitlements',true,'touchesLiveBilling',false);
END $f$;

REVOKE ALL ON FUNCTION public.enterprise_modular_qa_apply_paid_contract(
 uuid,uuid,integer,text,uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.enterprise_modular_qa_apply_paid_contract(
 uuid,uuid,integer,text,uuid,uuid) TO service_role;
ALTER TABLE public.enterprise_modular_qa_certifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.enterprise_modular_qa_activations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.enterprise_modular_qa_certifications FROM PUBLIC,anon,authenticated;
REVOKE ALL ON public.enterprise_modular_qa_activations FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON public.enterprise_modular_qa_certifications TO service_role;
GRANT SELECT,INSERT ON public.enterprise_modular_qa_activations TO service_role;

-- QA ONLY: a signed module certification cannot be silently edited or removed.
CREATE OR REPLACE FUNCTION public.enterprise_modular_qa_certification_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $f$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'QA_CERTIFICATION_DELETE_FORBIDDEN';END IF;
 IF TG_OP='UPDATE' THEN
  IF OLD.certified THEN
   RAISE EXCEPTION 'QA_CERTIFICATION_ALREADY_FINAL';
  END IF;
  IF NEW.proposal_version IS DISTINCT FROM OLD.proposal_version OR
     NEW.proposal_key IS DISTINCT FROM OLD.proposal_key OR
     NEW.catalog_key IS DISTINCT FROM OLD.catalog_key OR
     NEW.catalog_version IS DISTINCT FROM OLD.catalog_version OR
     NEW.entitlement_keys IS DISTINCT FROM OLD.entitlement_keys OR
     NEW.certification_note IS DISTINCT FROM OLD.certification_note OR
     NOT NEW.certified OR NEW.certified_by IS NULL OR NEW.certified_at IS NULL
  THEN RAISE EXCEPTION 'QA_CERTIFICATION_ONLY_APPROVAL_ALLOWED'; END IF;
 END IF;
 RETURN NEW;
END $f$;
REVOKE ALL ON FUNCTION public.enterprise_modular_qa_certification_guard()
 FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS enterprise_modular_qa_certification_guard
 ON public.enterprise_modular_qa_certifications;
CREATE TRIGGER enterprise_modular_qa_certification_guard
 BEFORE UPDATE OR DELETE ON public.enterprise_modular_qa_certifications
 FOR EACH ROW EXECUTE FUNCTION public.enterprise_modular_qa_certification_guard();
