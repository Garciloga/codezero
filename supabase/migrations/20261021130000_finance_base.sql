-- Reviewed finance base: no customer entitlements, prices or provider charges are changed.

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


CREATE TABLE IF NOT EXISTS public.platform_staff_role_grants(
 user_id uuid NOT NULL REFERENCES public.platform_staff(user_id) ON DELETE CASCADE,
 role_key text NOT NULL CHECK(role_key IN('general_admin','finance','support','customer_success','sales','marketing','academic','engineering','security')),
 granted_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(user_id,role_key)
);
ALTER TABLE public.platform_staff_role_grants ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.platform_staff_role_grants FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,DELETE ON public.platform_staff_role_grants TO service_role;

CREATE TABLE IF NOT EXISTS public.finance_obligations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 direction text NOT NULL CHECK (direction IN ('receivable','payable')),
 counterparty text NOT NULL CHECK (length(trim(counterparty)) BETWEEN 2 AND 140),
 description text NOT NULL CHECK (length(trim(description)) BETWEEN 3 AND 240),
 amount_total numeric(14,2) NOT NULL CHECK (amount_total > 0 AND amount_total <= 9999999999),
 amount_paid numeric(14,2) NOT NULL DEFAULT 0 CHECK (amount_paid >= 0 AND amount_paid <= amount_total),
 due_date date NOT NULL,
 state text NOT NULL DEFAULT 'open' CHECK (state IN ('open','cancelled')),
 created_by uuid NOT NULL REFERENCES public.profiles(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS finance_obligations_due_idx ON public.finance_obligations(due_date, direction)
 WHERE state='open';
CREATE TABLE IF NOT EXISTS public.finance_obligation_payments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 obligation_id uuid NOT NULL REFERENCES public.finance_obligations(id) ON DELETE RESTRICT,
 amount numeric(14,2) NOT NULL CHECK (amount > 0),
 paid_on date NOT NULL,
 request_key uuid NOT NULL UNIQUE,
 recorded_by uuid NOT NULL REFERENCES public.profiles(id),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS finance_payments_obligation_idx ON public.finance_obligation_payments(obligation_id,created_at);
ALTER TABLE public.finance_obligations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_obligation_payments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.finance_obligations FROM PUBLIC,anon,authenticated;
REVOKE ALL ON public.finance_obligation_payments FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON public.finance_obligations TO service_role;
GRANT SELECT,INSERT ON public.finance_obligation_payments TO service_role;


alter table public.finance_entries add column if not exists request_key uuid default gen_random_uuid();
alter table public.finance_obligations add column if not exists request_key uuid default gen_random_uuid();
