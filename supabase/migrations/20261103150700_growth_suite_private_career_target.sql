-- One private self-selected career interest per organization.
-- Never a job application, hiring decision, official performance rating or role change.
create table if not exists public.suite_career_targets (
 organization_id uuid not null references public.organizations(id) on delete cascade,
 user_id uuid not null references public.profiles(id) on delete cascade,
 target_position_key text not null check(char_length(target_position_key) between 2 and 90),
 motivation text not null default '' check(char_length(motivation)<=1000),
 updated_at timestamptz not null default now(),
 primary key(organization_id,user_id)
);
alter table public.suite_career_targets enable row level security;
create policy "Career goal private self read" on public.suite_career_targets for select to authenticated using (
 user_id=(select auth.uid()) and exists(select 1 from public.organization_memberships m
 where m.organization_id=suite_career_targets.organization_id and m.user_id=(select auth.uid()) and m.active));
create policy "Career goal private self create" on public.suite_career_targets for insert to authenticated with check (
 user_id=(select auth.uid()) and exists(select 1 from public.organization_memberships m join public.organizations o on o.id=m.organization_id
 where m.organization_id=suite_career_targets.organization_id and m.user_id=(select auth.uid()) and m.active and o.active));
create policy "Career goal private self edit" on public.suite_career_targets for update to authenticated
 using (user_id=(select auth.uid()) and exists(select 1 from public.organization_memberships m
 where m.organization_id=suite_career_targets.organization_id and m.user_id=(select auth.uid()) and m.active))
 with check (user_id=(select auth.uid()) and exists(select 1 from public.organization_memberships m
 where m.organization_id=suite_career_targets.organization_id and m.user_id=(select auth.uid()) and m.active));
create policy "Career goal private self remove" on public.suite_career_targets for delete to authenticated using (
 user_id=(select auth.uid()) and exists(select 1 from public.organization_memberships m
 where m.organization_id=suite_career_targets.organization_id and m.user_id=(select auth.uid()) and m.active));
revoke all privileges on table public.suite_career_targets from public,anon,authenticated;
grant select,insert,update,delete on table public.suite_career_targets to authenticated;
