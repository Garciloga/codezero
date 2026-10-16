-- QA ONLY. Explicit client-deny RLS policies; does not grant table privileges.
-- Guard against deployment outside the isolated qa-finance foundation.
DO $qa_guard$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM supabase_migrations.schema_migrations WHERE version='20261016022055')
 THEN RAISE EXCEPTION 'QA_FINANCE_FOUNDATION_REQUIRED' USING ERRCODE='42501'; END IF;
END $qa_guard$;
CREATE POLICY "QA no direct client finance_entries" ON public.finance_entries
 FOR ALL TO anon,authenticated USING (false) WITH CHECK (false);
CREATE POLICY "QA no direct client finance_obligations" ON public.finance_obligations
 FOR ALL TO anon,authenticated USING (false) WITH CHECK (false);
CREATE POLICY "QA no direct client finance_obligation_payments" ON public.finance_obligation_payments
 FOR ALL TO anon,authenticated USING (false) WITH CHECK (false);
CREATE POLICY "QA no direct client platform_staff" ON public.platform_staff
 FOR ALL TO anon,authenticated USING (false) WITH CHECK (false);
CREATE POLICY "QA no direct client platform_staff_role_grants" ON public.platform_staff_role_grants
 FOR ALL TO anon,authenticated USING (false) WITH CHECK (false);
CREATE POLICY "QA no direct client platform_permission_overrides" ON public.platform_permission_overrides
 FOR ALL TO anon,authenticated USING (false) WITH CHECK (false);
