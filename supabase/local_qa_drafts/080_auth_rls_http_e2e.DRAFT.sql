-- ISOLATED CI FIXTURE ONLY. Never put in supabase/migrations or apply remotely.
-- This exercises real GoTrue JWT / PostgREST RLS behavior, NOT Garciloga's
-- un-restored enterprise production schema.
BEGIN;
DO $guard$
BEGIN
  IF current_setting('garciloga.local_qa_e2e', true)
       IS DISTINCT FROM 'codezero-workspace-sandbox'
    OR to_regclass('public.garciloga_qa_e2e_members') IS NOT NULL
    OR to_regclass('public.garciloga_qa_e2e_records') IS NOT NULL
  THEN RAISE EXCEPTION 'LOCAL_E2E_FIXTURE_GUARD_DENIED'; END IF;
END $guard$;
CREATE TABLE public.garciloga_qa_e2e_members (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL,
  active boolean NOT NULL DEFAULT true
);
CREATE TABLE public.garciloga_qa_e2e_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  test_label text NOT NULL
);
ALTER TABLE public.garciloga_qa_e2e_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.garciloga_qa_e2e_records ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.garciloga_qa_e2e_members,public.garciloga_qa_e2e_records FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.garciloga_qa_e2e_members TO authenticated;
GRANT SELECT,INSERT ON public.garciloga_qa_e2e_records TO authenticated;
CREATE POLICY qa_members_own ON public.garciloga_qa_e2e_members
  FOR SELECT TO authenticated USING (user_id=(select auth.uid()));
CREATE POLICY qa_records_tenant_read ON public.garciloga_qa_e2e_records
  FOR SELECT TO authenticated USING (
    EXISTS (
      SELECT 1 FROM public.garciloga_qa_e2e_members m
      WHERE m.user_id=(select auth.uid())
        AND m.tenant_id=garciloga_qa_e2e_records.tenant_id AND m.active
    )
  );
CREATE POLICY qa_records_tenant_insert ON public.garciloga_qa_e2e_records
  FOR INSERT TO authenticated WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.garciloga_qa_e2e_members m
      WHERE m.user_id=(select auth.uid())
        AND m.tenant_id=garciloga_qa_e2e_records.tenant_id AND m.active
    )
  );
COMMIT;
