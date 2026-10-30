-- QA-only schema reconciliation for account_addons.
-- Apply to Supabase QA project lfbviwinvgcydgcpfezp ONLY.
-- Production already has this table. Do not put under supabase/migrations/.
DO $qa$
BEGIN
 IF to_regclass('public.account_addons') IS NOT NULL THEN
  RAISE EXCEPTION 'QA_ACCOUNT_ADDONS_ALREADY_EXISTS';
 END IF;
 IF to_regclass('public.addons') IS NULL OR to_regclass('public.profiles') IS NULL THEN
  RAISE EXCEPTION 'QA_ADDON_PREREQUISITES_MISSING';
 END IF;
END $qa$;

CREATE TABLE public.account_addons (
 user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 addon_key text NOT NULL REFERENCES public.addons(key),
 status text NOT NULL DEFAULT 'inactive'
   CONSTRAINT account_addons_status_check
   CHECK (status IN ('inactive','active','past_due','canceled','incomplete','unpaid')),
 stripe_customer_id text,
 stripe_subscription_id text,
 stripe_schedule_id text,
 current_price_id text,
 cancel_at_period_end boolean NOT NULL DEFAULT false,
 started_at timestamptz,
 updated_at timestamptz NOT NULL DEFAULT now(),
 catalog_key text REFERENCES public.addons(key),
 stripe_subscription_item_id text UNIQUE,
 paid_until timestamptz,
 CONSTRAINT account_addons_pkey PRIMARY KEY(user_id,addon_key)
);
CREATE INDEX account_addons_addon_key_idx ON public.account_addons(addon_key);
CREATE INDEX account_addons_catalog_idx ON public.account_addons(catalog_key);
CREATE INDEX account_addons_subscription_idx ON public.account_addons(stripe_subscription_id);

ALTER TABLE public.account_addons ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.account_addons FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.account_addons TO authenticated;
GRANT ALL ON TABLE public.account_addons TO service_role;

CREATE POLICY "Users can read own addons"
 ON public.account_addons AS PERMISSIVE FOR SELECT TO authenticated
 USING (user_id = (SELECT auth.uid()));

-- QA has no account_security / owner_support_sessions. Keep the production
-- account_not_archived guard's deny-on-archived semantics, without pretending
-- this fixture covers support impersonation. Do not broaden read access.
CREATE POLICY account_not_archived
 ON public.account_addons AS RESTRICTIVE FOR ALL TO authenticated
 USING (EXISTS (
  SELECT 1 FROM public.profiles p
  WHERE p.id=(SELECT auth.uid()) AND p.status='active' AND p.deleted_at IS NULL
 ))
 WITH CHECK (EXISTS (
  SELECT 1 FROM public.profiles p
  WHERE p.id=(SELECT auth.uid()) AND p.status='active' AND p.deleted_at IS NULL
 ));

COMMENT ON TABLE public.account_addons IS
 'QA-only reconciliation of production add-on entitlements. Support-session policies absent in QA; not a certified full-policy mirror.';
