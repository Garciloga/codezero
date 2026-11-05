-- Security hotfix applied to production through Supabase migration
-- 20261105090559 (2026-11-05). QA already had the same security_invoker setting.
-- This view was previously security-definer by default and an authenticated
-- role without an identity could read entitlement rows belonging to other users.
-- Keep RLS on the underlying tables as the caller's authority boundary.
ALTER VIEW public.account_entitlements SET (security_invoker = true);
