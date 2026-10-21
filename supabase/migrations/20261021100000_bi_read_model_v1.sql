-- F9 · Garciloga BI read model v1 (from docs/business-intelligence/schema-review.sql).
-- Additive and idempotent: an org-total daily metrics table with invoker RLS for active
-- org owners/admins, and the security-invoker view read by lib/business-intelligence/source.ts.
-- Creating it exposes nothing by itself: the app reads it only when GARCILOGA_BI_APPROVED_VIEW=1.
-- The table starts empty; populating it (the refresh job) is a separate, pending step.
-- Requires PostgreSQL 15+ (security_invoker views). Apply to garciloga-qa first.
BEGIN;

CREATE TABLE IF NOT EXISTS public.bi_daily_metrics_v1 (
  organization_id uuid NOT NULL,
  day date NOT NULL,
  segment text NOT NULL,
  metric text NOT NULL,
  value bigint NOT NULL,
  PRIMARY KEY(organization_id,day,segment,metric),
  CONSTRAINT bi_segment_check CHECK (
    -- V1 publicly readable table contains only organization-level facts.
    -- Exposing individual cohorts here would bypass the application's
    -- segmentation privacy gate via direct PostgREST queries.
    segment = 'overall'
  ),
  CONSTRAINT bi_metric_check CHECK(metric IN (
    'daily_active_users','registered_users','activity_events',
    'active_customers','active_employees',
    'tickets_created','tickets_resolved',
    'revenue_cents','paid_subscriptions'
  )),
  CONSTRAINT bi_nonnegative_check CHECK(value >= 0 AND value <= 9007199254740991)
);
ALTER TABLE public.bi_daily_metrics_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bi_daily_metrics_v1 FORCE ROW LEVEL SECURITY;

-- On some projects these roles retain privileges through default grants:
REVOKE ALL ON public.bi_daily_metrics_v1 FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.bi_daily_metrics_v1 TO authenticated;

-- Keep tenant authorization inside invoker RLS. Neither globally scoped
-- platform roles nor an arbitrary organization_id confers access.
DROP POLICY IF EXISTS bi_org_admin_select_v1 ON public.bi_daily_metrics_v1;
CREATE POLICY bi_org_admin_select_v1 ON public.bi_daily_metrics_v1
 FOR SELECT TO authenticated
 USING (
  (select auth.uid()) IS NOT NULL
  AND EXISTS (
    SELECT 1 FROM public.organization_memberships m
    JOIN public.organizations o ON o.id=m.organization_id
    JOIN public.profiles p ON p.id=m.user_id
    WHERE m.organization_id=bi_daily_metrics_v1.organization_id
      AND m.user_id=(select auth.uid())
      AND m.active IS TRUE
      AND m.role IN ('owner','admin')
      AND o.active IS TRUE
      AND p.status='active'
  )
 );

-- Security-invoker view retains caller's permissions and RLS.
CREATE OR REPLACE VIEW public.organization_bi_daily_v1
 WITH (security_invoker=true,security_barrier=true)
 AS SELECT organization_id,day,segment,metric,value
 FROM public.bi_daily_metrics_v1;
REVOKE ALL ON public.organization_bi_daily_v1 FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.organization_bi_daily_v1 TO authenticated;

COMMENT ON TABLE public.bi_daily_metrics_v1 IS
  'BI-only org-total read model, one overall row per metric/day, no segment details.';
COMMENT ON VIEW public.organization_bi_daily_v1 IS
  'Tenant-isolated invoker-security BI contract v1; source refresh external.';

COMMIT;
