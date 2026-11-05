-- Least-privilege column controls for operational absence records.
-- Applied to garciloga-qa on 2026-11-05; NOT yet applied to production.
-- This does not remove historical notes. Service role retains lawful, audited
-- access while user-facing organizational roles use dates and operational type.
REVOKE SELECT, INSERT, UPDATE ON TABLE public.business_ops_absences FROM authenticated;
GRANT SELECT (id, organization_id, user_id, starts_on, ends_on, kind, created_by, created_at, updated_at)
 ON TABLE public.business_ops_absences TO authenticated;
GRANT INSERT (organization_id, user_id, starts_on, ends_on, kind)
 ON TABLE public.business_ops_absences TO authenticated;
GRANT UPDATE (starts_on, ends_on, kind)
 ON TABLE public.business_ops_absences TO authenticated;
