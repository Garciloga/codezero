-- Draft migration. Do not apply to production before security review.
-- Internal collaborators are separate from profile.role and organization memberships.
CREATE TABLE IF NOT EXISTS public.platform_staff (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  role_key text NOT NULL CHECK (role_key IN ('general_admin','finance','support','customer_success','sales','marketing','academic','engineering','security')),
  active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.platform_permission_overrides (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  permission_key text NOT NULL CHECK (permission_key IN (
    'staff.view','finance.view','finance.write','finance.export','finance.tax_review',
    'support.view','support.reply','cs.view','sales.view','marketing.view',
    'academic.view','engineering.view','security.audit',
    'customer.learning.view','customer.community.write'
  )),
  effect text NOT NULL CHECK (effect IN ('allow','deny')),
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, permission_key)
);
-- An internal employee may not become the owner by manipulating these tables:
-- all writes are service-role only and owner-authorized on the backend.
CREATE TABLE IF NOT EXISTS public.finance_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  operation_date date NOT NULL,
  kind text NOT NULL CHECK (kind IN ('income','expense')),
  description text NOT NULL CHECK (length(trim(description)) BETWEEN 3 AND 180),
  amount_net numeric(14,2) NOT NULL CHECK (amount_net > 0 AND amount_net <= 999999999999.99),
  iva_rate numeric(4,2) NOT NULL CHECK (iva_rate IN (0,0.16)),
  iva_amount numeric(14,2) NOT NULL CHECK (iva_amount >= 0),
  iva_creditable boolean NOT NULL DEFAULT false,
  retention_code text NOT NULL DEFAULT 'none' CHECK (retention_code IN ('none','professional_general','professional_resico')),
  withheld_isr numeric(14,2) NOT NULL DEFAULT 0 CHECK (withheld_isr >= 0),
  withheld_iva numeric(14,2) NOT NULL DEFAULT 0 CHECK (withheld_iva >= 0),
  status text NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed','void')),
  source text NOT NULL DEFAULT 'manual' CHECK (source = 'manual'),
  created_by uuid NOT NULL REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  request_key uuid UNIQUE,
  CHECK (kind = 'expense' OR (retention_code = 'none' AND withheld_isr = 0 AND withheld_iva = 0 AND iva_creditable = false)),
  CHECK (kind = 'income' OR NOT (iva_creditable AND iva_rate = 0)),
  CHECK (retention_code <> 'none' OR (withheld_isr = 0 AND withheld_iva = 0)),
  CHECK (withheld_iva <= iva_amount)
);
CREATE INDEX IF NOT EXISTS finance_entries_operation_date_idx ON public.finance_entries(operation_date DESC);
CREATE INDEX IF NOT EXISTS platform_staff_role_key_idx ON public.platform_staff(role_key) WHERE active;
CREATE INDEX IF NOT EXISTS platform_permission_overrides_user_idx ON public.platform_permission_overrides(user_id);
ALTER TABLE public.platform_staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_permission_overrides ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_entries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.platform_staff FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.platform_permission_overrides FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.finance_entries FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.platform_staff TO service_role;
GRANT ALL ON public.platform_permission_overrides TO service_role;
GRANT ALL ON public.finance_entries TO service_role;
-- No authenticated policies: all financial/personnel operations go through guarded server routes.

-- BEGIN additional DRAFT hardening: mandatory audit in the SAME database transaction.
-- Executable only via service_role and after authorization in the Next.js route.
-- Matches the 12-argument contract installed in garciloga-qa (issue #134): the
-- form's request_key makes a resubmitted POST return the original entry.
ALTER TABLE public.finance_entries ADD COLUMN IF NOT EXISTS request_key uuid UNIQUE;
DROP FUNCTION IF EXISTS public.finance_create_manual_entry(date,text,text,numeric,numeric,numeric,boolean,text,numeric,numeric,uuid);
CREATE OR REPLACE FUNCTION public.finance_create_manual_entry(
 p_operation_date date,p_kind text,p_description text,p_amount_net numeric,
 p_iva_rate numeric,p_iva_amount numeric,p_iva_creditable boolean,
 p_retention_code text,p_withheld_isr numeric,p_withheld_iva numeric,p_actor uuid,p_request_key uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE v_entry uuid;
DECLARE previous_entry public.finance_entries%ROWTYPE;
BEGIN
 IF p_actor IS NULL OR p_request_key IS NULL THEN RAISE EXCEPTION 'ACTOR_OR_KEY_REQUIRED' USING ERRCODE='22023'; END IF;
 -- Serialize retries of this key before checking and writing its first ledger row.
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_request_key::text,104));
 SELECT * INTO previous_entry FROM public.finance_entries WHERE request_key=p_request_key;
 IF FOUND THEN
  IF previous_entry.status <> 'confirmed' OR
     ROW(previous_entry.operation_date,previous_entry.kind,previous_entry.description,
       previous_entry.amount_net,previous_entry.iva_rate,previous_entry.iva_amount,
       previous_entry.iva_creditable,previous_entry.retention_code,
       previous_entry.withheld_isr,previous_entry.withheld_iva,previous_entry.created_by)
     IS DISTINCT FROM
     ROW(p_operation_date,p_kind,p_description,p_amount_net,p_iva_rate,p_iva_amount,
       p_iva_creditable,p_retention_code,p_withheld_isr,p_withheld_iva,p_actor) THEN
   RAISE EXCEPTION 'IDEMPOTENCY_CONFLICT' USING ERRCODE='23505';
  END IF;
  RETURN previous_entry.id;
 END IF;
 INSERT INTO public.finance_entries (
 operation_date,kind,description,amount_net,iva_rate,iva_amount,iva_creditable,
 retention_code,withheld_isr,withheld_iva,source,status,created_by,request_key)
 VALUES (p_operation_date,p_kind,p_description,p_amount_net,p_iva_rate,p_iva_amount,
 p_iva_creditable,p_retention_code,p_withheld_isr,p_withheld_iva,'manual','confirmed',p_actor,p_request_key)
 RETURNING id INTO v_entry;
 INSERT INTO public.admin_audit_log(actor_user_id,action,target_type,target_id,metadata)
 VALUES (p_actor,'finance_entry_manual_created','finance_entry',v_entry::text,
  jsonb_build_object('date',p_operation_date,'kind',p_kind,'amount_net',p_amount_net,'idempotency_key',p_request_key));
 RETURN v_entry;
END $$;
REVOKE ALL ON FUNCTION public.finance_create_manual_entry(date,text,text,numeric,numeric,numeric,boolean,text,numeric,numeric,uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.finance_create_manual_entry(date,text,text,numeric,numeric,numeric,boolean,text,numeric,numeric,uuid,uuid) TO service_role;
