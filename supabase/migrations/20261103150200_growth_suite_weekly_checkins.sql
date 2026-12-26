-- GrowthPlan weekly self-reflections. Owner-only by default, manager sees only explicitly shared check-ins.
-- Staged on QA first; NO production migration has been run.
create table if not exists public.suite_growth_checkins (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 plan_id uuid not null references public.learning_development_plans(id) on delete cascade,
 owner_id uuid not null references public.profiles(id) on delete cascade,
 week_number integer not null check(week_number between 1 and 13),
 reflection text not null check(char_length(reflection) between 10 and 2000),
 blocker text not null default '' check(char_length(blocker)<=500),
 next_action text not null check(char_length(next_action) between 10 and 600),
 shared_with_manager boolean not null default false,
 updated_at timestamptz not null default now(),
 created_at timestamptz not null default now(),
 unique(plan_id,week_number)
);
create index if not exists suite_growth_checkins_person on public.suite_growth_checkins(organization_id,owner_id,plan_id);
alter table public.suite_growth_checkins enable row level security;
create policy "growth checkins owner or explicitly shared manager read" on public.suite_growth_checkins
for select to authenticated using (
 exists(select 1 from public.organization_memberships m where m.organization_id=suite_growth_checkins.organization_id
  and m.user_id=(select auth.uid()) and m.active)
 and exists(select 1 from public.learning_development_plans p where p.id=suite_growth_checkins.plan_id
  and p.organization_id=suite_growth_checkins.organization_id and p.user_id=suite_growth_checkins.owner_id)
 and (
  suite_growth_checkins.owner_id=(select auth.uid())
  or (suite_growth_checkins.shared_with_manager and exists(
    select 1 from codezero_private.organization_access a
    where a.organization_id=suite_growth_checkins.organization_id
    and a.viewer_id=(select auth.uid()) and a.target_id=suite_growth_checkins.owner_id
  ))
 )
);
create policy "growth checkins owner insert" on public.suite_growth_checkins for insert to authenticated with check (
 owner_id=(select auth.uid()) and exists(select 1 from public.organization_memberships m where m.organization_id=suite_growth_checkins.organization_id
  and m.user_id=(select auth.uid()) and m.active)
 and exists(select 1 from public.learning_development_plans p where p.id=suite_growth_checkins.plan_id
  and p.organization_id=suite_growth_checkins.organization_id and p.user_id=(select auth.uid()) and p.state='accepted')
);
create policy "growth checkins owner update" on public.suite_growth_checkins for update to authenticated
 using (owner_id=(select auth.uid()) and exists(select 1 from public.organization_memberships m where m.organization_id=suite_growth_checkins.organization_id
  and m.user_id=(select auth.uid()) and m.active))
 with check (owner_id=(select auth.uid()) and exists(select 1 from public.organization_memberships m where m.organization_id=suite_growth_checkins.organization_id
  and m.user_id=(select auth.uid()) and m.active)
 and exists(select 1 from public.learning_development_plans p where p.id=suite_growth_checkins.plan_id
  and p.organization_id=suite_growth_checkins.organization_id and p.user_id=(select auth.uid()) and p.state='accepted'));
create policy "growth checkins owner delete" on public.suite_growth_checkins for delete to authenticated using (
 owner_id=(select auth.uid()) and exists(select 1 from public.organization_memberships m
 where m.organization_id=suite_growth_checkins.organization_id and m.user_id=(select auth.uid()) and m.active));
revoke all privileges on table public.suite_growth_checkins from public,anon,authenticated;
grant select,insert,update,delete on table public.suite_growth_checkins to authenticated;
