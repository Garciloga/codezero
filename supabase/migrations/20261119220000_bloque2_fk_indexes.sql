-- Covering indexes for foreign keys flagged by Supabase performance advisors in QA (2026-11-20).
begin;
create index if not exists perf_360_credits_consumed_cycle_idx on public.perf_360_cycle_credits(organization_id, consumed_by_cycle) where consumed_by_cycle is not null;
create index if not exists perf_360_roster_org_cycle_idx on public.perf_360_cycle_roster(organization_id, cycle_id);
create index if not exists perf_360_roster_org_subject_idx on public.perf_360_cycle_roster(organization_id, subject_id);
create index if not exists perf_external_invites_org_inviter_idx on public.perf_external_invitations(organization_id, invited_by);
create index if not exists perf_external_invites_org_subject_idx on public.perf_external_invitations(organization_id, subject_id);
create index if not exists perf_external_submissions_org_invite_idx on public.perf_external_submissions(organization_id, invitation_id);
create index if not exists screening_audit_org_case_idx on public.screening_audit_events(organization_id, case_id);
create index if not exists screening_cases_org_creator_idx on public.screening_cases(organization_id, created_by);
create index if not exists screening_checks_org_case_idx on public.screening_checks(organization_id, case_id);
create index if not exists screening_checks_org_checker_idx on public.screening_checks(organization_id, checked_by) where checked_by is not null;
commit;
