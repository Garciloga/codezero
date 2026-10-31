-- Growth Suite V2, staged only. Apply on isolated QA before production.
-- Data minimization: no automatic personnel ranking or public sharing.
create table if not exists public.suite_mentor_preferences (
 organization_id uuid not null references public.organizations(id) on delete cascade,
 user_id uuid not null references public.profiles(id) on delete cascade,
 topics text[] not null default '{}',
 language text not null default 'es' check (language in ('es','en','pt','fr')),
 open_to_mentor boolean not null default false,
 consent_at timestamptz,
 updated_at timestamptz not null default now(),
 primary key (organization_id,user_id),
 constraint mentor_topics check (cardinality(topics) between 0 and 5),
 constraint mentor_consent check (not open_to_mentor or consent_at is not null)
);
alter table public.suite_mentor_preferences enable row level security;
create policy "mentor preference visible to members when opted in" on public.suite_mentor_preferences
 for select to authenticated using (
  exists (select 1 from public.organization_memberships m where m.organization_id=suite_mentor_preferences.organization_id
   and m.user_id=(select auth.uid()) and m.active)
  and (user_id=(select auth.uid()) or (open_to_mentor and consent_at is not null))
 );
create policy "mentor preference owner insert" on public.suite_mentor_preferences for insert to authenticated
 with check (user_id=(select auth.uid()) and exists
 (select 1 from public.organization_memberships m where m.organization_id=suite_mentor_preferences.organization_id
 and m.user_id=(select auth.uid()) and m.active));
create policy "mentor preference owner update" on public.suite_mentor_preferences for update to authenticated
 using (user_id=(select auth.uid()) and exists
 (select 1 from public.organization_memberships m where m.organization_id=suite_mentor_preferences.organization_id
 and m.user_id=(select auth.uid()) and m.active))
 with check (user_id=(select auth.uid()) and exists
 (select 1 from public.organization_memberships m where m.organization_id=suite_mentor_preferences.organization_id
 and m.user_id=(select auth.uid()) and m.active));
create policy "mentor preference owner delete" on public.suite_mentor_preferences for delete to authenticated
 using (user_id=(select auth.uid()));
grant select,insert,update,delete on public.suite_mentor_preferences to authenticated;

create table if not exists public.suite_one_on_ones (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 employee_id uuid not null references public.profiles(id),
 manager_id uuid not null references public.profiles(id),
 created_by uuid not null references public.profiles(id),
 starts_at timestamptz not null,
 status text not null default 'proposed' check (status in ('proposed','accepted','completed','cancelled')),
 agenda text not null default '' check (char_length(agenda)<=2000),
 agreements text not null default '' check (char_length(agreements)<=4000),
 revision integer not null default 1 check (revision>0),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check (employee_id<>manager_id)
);
create index if not exists suite_one_on_ones_org_employee on public.suite_one_on_ones(organization_id,employee_id,starts_at desc);
create index if not exists suite_one_on_ones_org_manager on public.suite_one_on_ones(organization_id,manager_id,starts_at desc);
alter table public.suite_one_on_ones enable row level security;
create policy "one on ones participants only" on public.suite_one_on_ones for select to authenticated using (
 (employee_id=(select auth.uid()) or manager_id=(select auth.uid()))
 and exists(select 1 from public.organization_memberships m where m.organization_id=suite_one_on_ones.organization_id
  and m.user_id=(select auth.uid()) and m.active));
-- No direct writes by authenticated role. Validated API performs all state transitions.
grant select on public.suite_one_on_ones to authenticated;
revoke insert,update,delete on public.suite_one_on_ones from authenticated,anon;

create table if not exists public.suite_enterprise_projects (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 assigned_by uuid not null references public.profiles(id),
 assigned_to uuid not null references public.profiles(id),
 title text not null check (char_length(title) between 5 and 120),
 brief text not null check (char_length(brief) between 10 and 4000),
 due_at date not null,
 evidence text not null default '' check (char_length(evidence)<=5000),
 review_note text not null default '' check (char_length(review_note)<=2000),
 state text not null default 'assigned' check (state in ('assigned','submitted','approved','changes_requested','cancelled')),
 revision integer not null default 1 check (revision>0),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists suite_enterprise_projects_by_employee on public.suite_enterprise_projects(organization_id,assigned_to,created_at desc);
alter table public.suite_enterprise_projects enable row level security;
create policy "enterprise projects assigned member or authorized reviewer" on public.suite_enterprise_projects for select to authenticated using (
 (assigned_to=(select auth.uid()) or (assigned_by=(select auth.uid()) and exists
  (select 1 from codezero_private.organization_access a where a.organization_id=suite_enterprise_projects.organization_id
   and a.viewer_id=(select auth.uid()) and a.target_id=suite_enterprise_projects.assigned_to)))
 and exists(select 1 from public.organization_memberships m where m.organization_id=suite_enterprise_projects.organization_id
  and m.user_id=(select auth.uid()) and m.active));
grant select on public.suite_enterprise_projects to authenticated;
revoke insert,update,delete on public.suite_enterprise_projects from authenticated,anon;

create table if not exists public.suite_training_campaigns (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 created_by uuid not null references public.profiles(id),
 course_id uuid not null,
 title text not null check (char_length(title) between 5 and 120),
 recipient_ids uuid[] not null,
 starts_at timestamptz not null,
 due_at timestamptz not null,
 state text not null default 'draft' check (state in ('draft','scheduled','dispatched','cancelled')),
 dispatched_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint suite_campaign_recipients check(cardinality(recipient_ids) between 1 and 50),
 constraint suite_campaign_dates check(due_at>starts_at)
);
create index if not exists suite_training_campaigns_due on public.suite_training_campaigns(starts_at) where state='scheduled';
alter table public.suite_training_campaigns enable row level security;
create policy "campaign managers may read own campaigns" on public.suite_training_campaigns for select to authenticated using (
 (created_by=(select auth.uid()) or exists(select 1 from public.organization_memberships m
  where m.organization_id=suite_training_campaigns.organization_id and m.user_id=(select auth.uid())
  and m.active and m.role in ('owner','admin')))
 and exists(select 1 from public.organization_memberships m
  where m.organization_id=suite_training_campaigns.organization_id and m.user_id=(select auth.uid()) and m.active));
grant select on public.suite_training_campaigns to authenticated;
revoke insert,update,delete on public.suite_training_campaigns from authenticated,anon;
