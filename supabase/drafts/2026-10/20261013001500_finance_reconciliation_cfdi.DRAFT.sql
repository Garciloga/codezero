-- GARCILOGA FINANCE DRAFT, 2026-10-13. NEVER APPLY TO PRODUCTION WITHOUT SECURITY/FISCAL REVIEW.
-- Prerequisites: draft finance_obligations, profiles, admin_audit_log, finance RBAC tables.
-- Internal platform ledger only; customer organization ledgers require separate tenant design.
CREATE TABLE IF NOT EXISTS public.finance_external_evidence (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 source text NOT NULL CHECK(source IN ('stripe','bank','manual')),
 external_ref text NOT NULL CHECK(length(external_ref) BETWEEN 6 AND 128),
 fingerprint_sha256 text NOT NULL CHECK(fingerprint_sha256 ~ '^[0-9a-f]{64}$'),
 kind text NOT NULL CHECK(kind IN ('collection','disbursement','refund','fee')),
 currency text NOT NULL DEFAULT 'MXN' CHECK(currency='MXN'),
 amount_minor bigint NOT NULL CHECK(amount_minor > 0 AND amount_minor <= 999999999999),
 occurred_on date NOT NULL,
 settlement_state text NOT NULL CHECK(settlement_state IN ('settled','pending','failed')),
 obligation_id uuid REFERENCES public.finance_obligations(id) ON DELETE RESTRICT,
 review_state text NOT NULL DEFAULT 'pending' CHECK(review_state IN ('pending','applied','held')),
 submitted_by uuid NOT NULL REFERENCES public.profiles(id),
 reviewed_by uuid REFERENCES public.profiles(id),
 reviewed_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(source,external_ref),
 CHECK(review_state <> 'applied' OR (reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL)),
 CHECK(review_state <> 'applied' OR (settlement_state='settled' AND kind IN ('collection','disbursement')))
);
CREATE INDEX IF NOT EXISTS finance_evidence_pending_idx ON public.finance_external_evidence(created_at DESC) WHERE review_state='pending';

-- A CFDI UUID and its status are references only: no XML generation, no stamping, no SAT guarantee.
CREATE TABLE IF NOT EXISTS public.finance_cfdi_evidence (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 cfdi_uuid uuid NOT NULL UNIQUE,
 issuer_rfc text NOT NULL,
 receiver_rfc text NOT NULL,
 issued_on date NOT NULL,
 currency text NOT NULL CHECK(currency IN ('MXN','USD')),
 total_minor bigint NOT NULL CHECK(total_minor > 0),
 obligation_id uuid REFERENCES public.finance_obligations(id) ON DELETE RESTRICT,
 validation_state text NOT NULL DEFAULT 'unverified' CHECK(validation_state IN ('unverified','verified','cancelled')),
 official_verification_ref text,
 verified_by uuid REFERENCES public.profiles(id),
 verified_at timestamptz,
 created_by uuid NOT NULL REFERENCES public.profiles(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK(validation_state='unverified' OR (verified_by IS NOT NULL AND verified_at IS NOT NULL AND official_verification_ref IS NOT NULL)),
 CHECK(length(issuer_rfc) BETWEEN 12 AND 13 AND length(receiver_rfc) BETWEEN 12 AND 13)
);
-- For both tables: NO exposed client access. Service-role API only with internal finance authorization.
ALTER TABLE public.finance_external_evidence ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_cfdi_evidence ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.finance_external_evidence FROM PUBLIC,anon,authenticated;
REVOKE ALL ON public.finance_cfdi_evidence FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON public.finance_external_evidence TO service_role;
GRANT SELECT,INSERT,UPDATE ON public.finance_cfdi_evidence TO service_role;

-- Explicit second human reviewer: records the external event as a payment using row locks,
-- prevents duplicate payment, and atomically audits. Does not handle refunds, fees or CFDI.
-- Do not call from UI until sandbox race-condition and authorization QA are complete.
CREATE OR REPLACE FUNCTION public.finance_apply_reviewed_evidence(p_evidence uuid,p_reviewer uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $$
DECLARE e public.finance_external_evidence%ROWTYPE;
        o public.finance_obligations%ROWTYPE;
        v_payment uuid;
BEGIN
 IF p_reviewer IS NULL THEN RAISE EXCEPTION 'REVIEWER_REQUIRED' USING ERRCODE='22023'; END IF;
 SELECT * INTO e FROM public.finance_external_evidence WHERE id=p_evidence FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'EVIDENCE_NOT_FOUND' USING ERRCODE='22023'; END IF;
 IF e.review_state='applied' THEN
   SELECT id INTO v_payment FROM public.finance_obligation_payments WHERE request_key=e.id;
   RETURN v_payment;
 END IF;
 IF e.review_state<>'pending' OR e.kind NOT IN ('collection','disbursement') OR
    e.settlement_state<>'settled' OR e.currency<>'MXN' OR e.obligation_id IS NULL THEN
   RAISE EXCEPTION 'NOT_SETTLED_OR_NOT_APPLICABLE' USING ERRCODE='22023';
 END IF;
 IF e.submitted_by=p_reviewer THEN RAISE EXCEPTION 'SECOND_REVIEWER_REQUIRED' USING ERRCODE='42501'; END IF;
 SELECT * INTO o FROM public.finance_obligations WHERE id=e.obligation_id FOR UPDATE;
 IF NOT FOUND OR o.state<>'open' OR (e.kind='collection' AND o.direction<>'receivable') OR
   (e.kind='disbursement' AND o.direction<>'payable') THEN
   RAISE EXCEPTION 'DIRECTION_OR_STATUS_MISMATCH' USING ERRCODE='22023';
 END IF;
 IF (o.amount_total-o.amount_paid)*100 < e.amount_minor THEN
   RAISE EXCEPTION 'AMOUNT_EXCEEDS_BALANCE' USING ERRCODE='22023';
 END IF;
 INSERT INTO public.finance_obligation_payments(obligation_id,amount,paid_on,request_key,recorded_by)
 VALUES (o.id,e.amount_minor::numeric/100,e.occurred_on,e.id,p_reviewer)
 RETURNING id INTO v_payment;
 UPDATE public.finance_obligations SET amount_paid=amount_paid+e.amount_minor::numeric/100,
   updated_at=now() WHERE id=o.id;
 UPDATE public.finance_external_evidence SET review_state='applied',
   reviewed_by=p_reviewer,reviewed_at=now() WHERE id=e.id;
 INSERT INTO public.admin_audit_log(actor_user_id,action,target_type,target_id,metadata)
 VALUES(p_reviewer,'finance_external_evidence_applied','finance_external_evidence',e.id::text,
 jsonb_build_object('source',e.source,'event',e.external_ref,'payment_id',v_payment));
 RETURN v_payment;
END $$;
REVOKE ALL ON FUNCTION public.finance_apply_reviewed_evidence(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.finance_apply_reviewed_evidence(uuid,uuid) TO service_role;
