-- Fix found by replaying the full migration history: these RLS policies called
-- codezero_private.perf_is_org_admin, which authenticated deliberately cannot execute
-- (migration 20261104090000), so admin reads failed with "permission denied".
-- Replace with an inline check on the caller's own active owner/admin membership.
begin;
drop policy if exists perf_360_credits_admin_read on public.perf_360_cycle_credits;
create policy perf_360_credits_admin_read on public.perf_360_cycle_credits for select to authenticated
 using (exists(select 1 from public.organization_memberships m where m.organization_id = perf_360_cycle_credits.organization_id
   and m.user_id = (select auth.uid()) and m.active and m.role in ('owner','admin'))
   and codezero_private.perf_active_member(organization_id));
drop policy if exists perf_360_roster_admin_read on public.perf_360_cycle_roster;
create policy perf_360_roster_admin_read on public.perf_360_cycle_roster for select to authenticated
 using (exists(select 1 from public.organization_memberships m where m.organization_id = perf_360_cycle_roster.organization_id
   and m.user_id = (select auth.uid()) and m.active and m.role in ('owner','admin'))
   and codezero_private.perf_active_member(organization_id));
drop policy if exists perf_external_invitations_admin_read on public.perf_external_invitations;
create policy perf_external_invitations_admin_read on public.perf_external_invitations for select to authenticated
 using (exists(select 1 from public.organization_memberships m where m.organization_id = perf_external_invitations.organization_id
   and m.user_id = (select auth.uid()) and m.active and m.role in ('owner','admin'))
   and codezero_private.perf_active_member(organization_id));
commit;
