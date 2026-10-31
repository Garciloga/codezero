-- Private read acknowledgements, never evidence of skill or certified completion.
create table if not exists public.suite_academy_read_progress (
 organization_id uuid not null references public.organizations(id) on delete cascade,
 user_id uuid not null references public.profiles(id) on delete cascade,
 item_id uuid not null references public.organization_academy_items(id) on delete cascade,
 read_at timestamptz not null default now(),
 primary key (organization_id,user_id,item_id)
);
create index if not exists suite_academy_read_progress_item on public.suite_academy_read_progress(organization_id,item_id);
alter table public.suite_academy_read_progress enable row level security;
create policy "Academy personal progress read" on public.suite_academy_read_progress for select to authenticated
 using (user_id=(select auth.uid()) and exists(
 select 1 from public.organization_memberships m where m.organization_id=suite_academy_read_progress.organization_id
 and m.user_id=(select auth.uid()) and m.active));
create policy "Academy personal progress create" on public.suite_academy_read_progress for insert to authenticated
 with check (user_id=(select auth.uid()) and exists(
 select 1 from public.organization_memberships m join public.organizations o on o.id=m.organization_id
 where m.organization_id=suite_academy_read_progress.organization_id
 and m.user_id=(select auth.uid()) and m.active and o.active)
 and exists(select 1 from public.organization_academies a where a.organization_id=suite_academy_read_progress.organization_id and a.published)
 and exists(select 1 from public.organization_academy_items i
 where i.id=suite_academy_read_progress.item_id and i.organization_id=suite_academy_read_progress.organization_id));
create policy "Academy personal progress delete" on public.suite_academy_read_progress for delete to authenticated
 using (user_id=(select auth.uid()) and exists(
 select 1 from public.organization_memberships m where m.organization_id=suite_academy_read_progress.organization_id
 and m.user_id=(select auth.uid()) and m.active));
revoke all privileges on table public.suite_academy_read_progress from public,anon,authenticated;
grant select,insert,delete on table public.suite_academy_read_progress to authenticated;
