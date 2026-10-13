-- DRAFT ONLY — NOT IN supabase/migrations and NOT APPLIED to production.
-- Gate: dedicated Supabase sandbox, owner review, Stripe Test, RLS adversarial QA.
-- Current production lacks paid_access_until, therefore the Next.js flag MUST remain OFF.
BEGIN;
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS paid_access_until timestamptz;
COMMENT ON COLUMN public.profiles.paid_access_until IS
  'Trusted Stripe paid-through timestamp. Server-only updates after signed event verification; no client write.';

-- Avoid publicly exposed privileged RPCs; the schema is not an exposed Data API schema.
CREATE OR REPLACE FUNCTION codezero_private.active_learning_contract(p_user uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT p_user = (SELECT auth.uid()) AND EXISTS (
    SELECT 1
      FROM public.organization_memberships m
      JOIN public.organization_contracts c ON c.organization_id=m.organization_id
      JOIN public.organizations o ON o.id=m.organization_id
      WHERE m.user_id=p_user AND m.active AND o.active
        AND c.active AND c.valid_until>now()
  );
$$;
REVOKE ALL ON FUNCTION codezero_private.active_learning_contract(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION codezero_private.active_learning_contract(uuid) TO authenticated;

-- Strengthen the existing first-hop RLS: all child level policies depend on it.
-- Confirm no later permissive SELECT policy defeats this before promoting.
ALTER POLICY "Users can read entitled levels" ON public.levels
USING (
  status='published' AND EXISTS (
    SELECT 1 FROM public.profiles p
      WHERE p.id=(SELECT auth.uid()) AND p.status='active'
        AND (
          p.role IN ('owner','admin')
          OR levels.level_number=1
          OR (
            p.plan_name IN ('starter','pro','enterprise')
            AND (
              (p.stripe_subscription_id IS NULL AND coalesce(p.billing_status,'manual') NOT IN ('canceled','unpaid','incomplete','incomplete_expired','paused'))
              OR (
                p.stripe_subscription_id IS NOT NULL AND
                p.billing_status IN ('active','trialing','past_due') AND
                p.paid_access_until>now()
              )
            )
          )
          OR codezero_private.active_learning_contract(p.id)
        )
  )
);
COMMIT;

-- NOT YET INCLUDED: same server authorization on all exercise/exam/project RPCs,
-- account_entitlements and consume_quota billing-period alignment, annual multi-item
-- Stripe lifecycle tests, event replay/out-of-order handling and service-role bypass QA.
-- Backfill Stripe ID -> verified current paid period before enabling flag.
-- A billing_status of 'past_due' NEVER extends paid_access_until.
-- Rollback in SANDBOX only: restore old RLS definition and remove new function;
-- keep the added paid_access_until column for read-only audit if data was written.
