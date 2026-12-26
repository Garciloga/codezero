-- Explicit least-privilege grants. TRUNCATE and TRIGGER are NOT subject to RLS.
-- Required after 20261103150000; tested against Garciloga QA before production.
revoke all privileges on table public.suite_mentor_preferences from public,anon,authenticated;
revoke all privileges on table public.suite_one_on_ones from public,anon,authenticated;
revoke all privileges on table public.suite_enterprise_projects from public,anon,authenticated;
revoke all privileges on table public.suite_training_campaigns from public,anon,authenticated;
grant select,insert,update,delete on table public.suite_mentor_preferences to authenticated;
grant select on table public.suite_one_on_ones to authenticated;
grant select on table public.suite_enterprise_projects to authenticated;
grant select on table public.suite_training_campaigns to authenticated;
