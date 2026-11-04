begin;
-- Additive, independent of appearance and learning progress.
create table public.welcome_preferences (
 user_id uuid primary key references auth.users(id) on delete cascade,
 hidden boolean not null default false,
 completed boolean not null default false,
 updated_at timestamptz not null default now()
);
alter table public.welcome_preferences enable row level security;
revoke all on public.welcome_preferences from public,anon,authenticated;
grant select,insert,update on public.welcome_preferences to authenticated;
grant all on public.welcome_preferences to service_role;
create policy welcome_own on public.welcome_preferences for all to authenticated
 using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));

create table public.platform_announcements (
 id uuid primary key default gen_random_uuid(),
 author_id uuid not null references public.profiles(id),
 title text not null check(length(title) between 3 and 160),
 body text not null check(length(body) between 3 and 4000),
 kind text not null check(kind in ('maintenance','incident','restored','update','operational','commercial','administrative')),
 priority integer not null default 1 check(priority between 0 and 3),
 tone text not null default 'info' check(tone in ('info','success','warning','danger')),
 scope text not null check(scope in ('global','organization','team','role','users')),
 organization_id uuid references public.organizations(id) on delete cascade,
 team_id uuid,
 target_role text check(target_role in ('owner','admin','manager','supervisor','learner')),
 target_users uuid[] not null default '{}',
 starts_at timestamptz not null default now(),
 ends_at timestamptz,
 state text not null default 'draft' check(state in ('draft','published','canceled')),
 dismissible boolean not null default true,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 foreign key(organization_id,team_id) references public.organization_teams(organization_id,id) on delete cascade,
 check(ends_at is null or ends_at>starts_at),
 check((scope='global' and organization_id is null and team_id is null and target_role is null and cardinality(target_users)=0)
 or (scope='organization' and organization_id is not null and team_id is null and target_role is null and cardinality(target_users)=0)
 or (scope='team' and organization_id is not null and team_id is not null and target_role is null and cardinality(target_users)=0)
 or (scope='role' and organization_id is not null and target_role is not null and team_id is null and cardinality(target_users)=0)
 or (scope='users' and cardinality(target_users) between 1 and 100 and team_id is null and target_role is null))
);
create index platform_announcements_live on public.platform_announcements(starts_at,ends_at) where state='published';
-- Use current database role/status, never user-editable JWT metadata.
create function codezero_private.suite_owner() returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select 1 from public.profiles where id=(select auth.uid()) and role='owner' and status='active')
$$;
revoke all on function codezero_private.suite_owner() from public,anon;
grant execute on function codezero_private.suite_owner() to authenticated;
grant usage on schema codezero_private to authenticated;
alter table public.platform_announcements enable row level security;
revoke all on public.platform_announcements from public,anon,authenticated;
grant select,insert,update on public.platform_announcements to authenticated;
grant all on public.platform_announcements to service_role;
create policy announcements_owner on public.platform_announcements for all to authenticated
 using(codezero_private.suite_owner()) with check(codezero_private.suite_owner() and author_id=(select auth.uid()));
create policy announcements_audience on public.platform_announcements for select to authenticated using(
 state='published' and starts_at<=now() and (ends_at is null or ends_at>now())
 and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.status='active')
 and (scope='global' or (scope='users' and (select auth.uid())=any(target_users))
 or (scope in ('organization','role') and exists(select 1 from public.organizations o where o.id=organization_id and o.active) and exists(select 1 from public.organization_memberships m
 where m.user_id=(select auth.uid()) and m.active and m.organization_id=platform_announcements.organization_id
 and (scope='organization' or m.role=target_role)))
 or (scope='team' and exists(select 1 from public.organizations o where o.id=organization_id and o.active) and exists(select 1 from public.organization_memberships m
 where m.user_id=(select auth.uid()) and m.active and m.organization_id=platform_announcements.organization_id
 and exists(select 1 from public.organization_team_members tm where tm.organization_id=m.organization_id
 and tm.user_id=m.user_id and tm.team_id=platform_announcements.team_id))))
);
create table public.announcement_history (
 id bigint generated always as identity primary key,
 announcement_id uuid not null references public.platform_announcements(id) on delete cascade,
 actor_id uuid not null references public.profiles(id),
 changed_at timestamptz not null default now(), snapshot jsonb not null
);
alter table public.announcement_history enable row level security;
revoke all on public.announcement_history from public,anon,authenticated;
grant select on public.announcement_history to authenticated;
grant select on public.announcement_history to service_role;
create policy announcement_history_owner on public.announcement_history for select to authenticated using(codezero_private.suite_owner());
-- A restricted trigger needs definer privileges solely to append immutable history.
-- It is not an exposed RPC; the actor is verified against the current DB profile.
create function codezero_private.audit_announcement() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if not codezero_private.suite_owner() then raise exception 'FORBIDDEN';end if;
 insert into public.announcement_history(announcement_id,actor_id,snapshot) values(new.id,auth.uid(),to_jsonb(new));
 return new;
end $$;
revoke all on function codezero_private.audit_announcement() from public,anon,authenticated;
create trigger announcement_audit after insert or update on public.platform_announcements for each row execute function codezero_private.audit_announcement();
create table public.announcement_receipts (
 announcement_id uuid not null references public.platform_announcements(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 read_at timestamptz not null default now(), dismissed boolean not null default false,
 primary key(announcement_id,user_id)
);
alter table public.announcement_receipts enable row level security;
revoke all on public.announcement_receipts from public,anon,authenticated;
grant select,insert,update on public.announcement_receipts to authenticated;
grant all on public.announcement_receipts to service_role;
create policy receipts_read on public.announcement_receipts for select to authenticated
 using(user_id=(select auth.uid()) or codezero_private.suite_owner());
create policy receipts_insert on public.announcement_receipts for insert to authenticated with check(
 user_id=(select auth.uid()) and exists(select 1 from public.platform_announcements a where a.id=announcement_id
 and a.state='published' and a.starts_at<=now() and (a.ends_at is null or a.ends_at>now()) and (not dismissed or a.dismissible)));
create policy receipts_update on public.announcement_receipts for update to authenticated
 using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()) and exists(
 select 1 from public.platform_announcements a where a.id=announcement_id and (not dismissed or a.dismissible)));
-- Atomic owner notifications for every verified CRM creation channel. No provider dependency.
create function codezero_private.notify_new_prospect() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 insert into public.user_inbox_notifications(user_id,dedupe_key,category,title,href)
 select id,'crm-lead:'||new.id,'operations',left('Nuevo prospecto: '||new.name,200),'/admin/direccion/clientes/'||new.id
 from public.profiles where role='owner' and status='active'
 on conflict(user_id,dedupe_key) do nothing;
 return new;
end $$;
revoke all on function codezero_private.notify_new_prospect() from public,anon,authenticated;
create trigger crm_owner_notification after insert on public.crm_accounts for each row execute function codezero_private.notify_new_prospect();
commit;
