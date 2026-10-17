-- CRM-owned schema only. No changes to organization, identity, HR, billing or support tables.
-- Pending execution exclusively in an authorized isolated database.
begin;
create schema if not exists crm_private;
revoke all on schema crm_private from public, anon;
grant usage on schema crm_private to authenticated, service_role;

create function crm_private.crm_access(p_organization uuid, p_write boolean default false)
returns boolean language sql stable security definer set search_path = '' as $$
  select (select auth.uid()) is not null
    and exists(
      select 1 from auth.users u
      where u.id = (select auth.uid()) and u.email_confirmed_at is not null
    )
    and exists(
      select 1
      from public.organization_memberships m
      join public.organizations o on o.id = m.organization_id and o.active
      join public.profiles p on p.id = m.user_id and p.status = 'active'
      where m.organization_id = p_organization
        and m.user_id = (select auth.uid())
        and m.active
        and m.role in ('owner','admin','manager','supervisor')
        and (not p_write or m.role in ('owner','admin','manager'))
    );
$$;
revoke all on function crm_private.crm_access(uuid,boolean) from public, anon;
grant execute on function crm_private.crm_access(uuid,boolean) to authenticated, service_role;

create table public.crm_accounts (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete restrict,
 name text not null check (length(trim(name)) between 2 and 160),
 segment text check (segment is null or length(segment) between 1 and 80),
 lifecycle text not null default 'prospect' check (lifecycle in ('prospect','onboarding','customer','inactive')),
 renewal_on date,
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(organization_id,id)
);
create table public.crm_contacts (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete restrict,
 account_id uuid not null,
 full_name text not null check (length(trim(full_name)) between 2 and 160),
 email text check (email is null or length(email) <= 200),
 job_title text check (job_title is null or length(job_title) <= 120),
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 foreign key(organization_id,account_id) references public.crm_accounts(organization_id,id) on delete restrict,
 unique(organization_id,id)
);
create table public.crm_opportunities (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete restrict,
 account_id uuid not null,
 title text not null check (length(trim(title)) between 2 and 160),
 stage text not null default 'qualification' check(stage in ('qualification','discovery','proposal','negotiation','won','lost')),
 amount_cents bigint not null default 0 check(amount_cents between 0 and 99999999999),
 currency text not null default 'MXN' check(currency in ('MXN','USD')),
 close_on date,
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 foreign key(organization_id,account_id) references public.crm_accounts(organization_id,id) on delete restrict,
 unique(organization_id,id),
 unique(organization_id,account_id,id)
);
create table public.crm_activities (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete restrict,
 account_id uuid not null,
 opportunity_id uuid,
 kind text not null check (kind in ('call','meeting','email','note')),
 summary text not null check(length(trim(summary)) between 2 and 2000),
 occurred_at timestamptz not null default now(),
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 foreign key(organization_id,account_id) references public.crm_accounts(organization_id,id) on delete restrict,
 foreign key(organization_id,account_id,opportunity_id) references public.crm_opportunities(organization_id,account_id,id) on delete restrict,
 unique(organization_id,id)
);
create table public.crm_tasks (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete restrict,
 account_id uuid not null,
 opportunity_id uuid,
 title text not null check (length(trim(title)) between 2 and 200),
 due_on date,
 state text not null default 'open' check(state in ('open','done')),
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 foreign key(organization_id,account_id) references public.crm_accounts(organization_id,id) on delete restrict,
 foreign key(organization_id,account_id,opportunity_id) references public.crm_opportunities(organization_id,account_id,id) on delete restrict,
 unique(organization_id,id)
);
create table public.crm_audit (
 id bigint generated always as identity primary key,
 organization_id uuid not null,
 actor_id uuid,
 entity_type text not null,
 entity_id uuid not null,
 event_type text not null check(event_type in ('INSERT','UPDATE')),
 occurred_at timestamptz not null default now()
);

create index crm_accounts_org_idx on public.crm_accounts(organization_id,created_at desc);
create index crm_contacts_account_idx on public.crm_contacts(organization_id,account_id);
create index crm_opportunities_pipeline_idx on public.crm_opportunities(organization_id,stage,close_on);
create index crm_opportunities_account_idx on public.crm_opportunities(organization_id,account_id);
create index crm_activities_recent_idx on public.crm_activities(organization_id,account_id,occurred_at desc);
create index crm_tasks_due_idx on public.crm_tasks(organization_id,state,due_on);
-- Stable chronological navigation: both queries order by occurred_at,id DESC.
create index crm_audit_org_idx on public.crm_audit(organization_id,occurred_at desc,id desc);
-- Exact entity/event filters are both optional; tenant-first index never widens RLS.
create index crm_audit_entity_event_idx
  on public.crm_audit(organization_id,entity_type,event_type,occurred_at desc,id desc);

create function crm_private.stamp_mutation()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
 if TG_OP = 'INSERT' then
   NEW.created_by := auth.uid();
   NEW.created_at := now();
 else
   if NEW.id is distinct from OLD.id
      or NEW.organization_id is distinct from OLD.organization_id
      or NEW.created_by is distinct from OLD.created_by
      or NEW.created_at is distinct from OLD.created_at
   then raise exception 'CRM_IMMUTABLE_IDENTITY'; end if;
 end if;
 NEW.updated_at := now();
 return NEW;
end $$;

create function crm_private.write_audit()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
 insert into public.crm_audit(organization_id,actor_id,entity_type,entity_id,event_type)
 values(NEW.organization_id,auth.uid(),TG_TABLE_NAME,NEW.id,TG_OP);
 return NEW;
end $$;
revoke all on function crm_private.stamp_mutation(),crm_private.write_audit() from public, anon, authenticated;

do $$
declare entity text;
begin
 foreach entity in array array['crm_accounts','crm_contacts','crm_opportunities','crm_activities','crm_tasks'] loop
   execute format('create trigger crm_stamp before insert or update on public.%I for each row execute function crm_private.stamp_mutation()',entity);
   execute format('create trigger crm_log after insert or update on public.%I for each row execute function crm_private.write_audit()',entity);
   execute format('alter table public.%I enable row level security',entity);
   execute format('revoke all on public.%I from public,anon,authenticated',entity);
   execute format('grant select,insert on public.%I to authenticated',entity);
   execute format('grant all on public.%I to service_role',entity);
   execute format('create policy crm_read on public.%I for select to authenticated using(crm_private.crm_access(organization_id,false))',entity);
   execute format('create policy crm_create on public.%I for insert to authenticated with check(crm_private.crm_access(organization_id,true) and created_by=(select auth.uid()))',entity);
   execute format('create policy crm_edit on public.%I for update to authenticated using(crm_private.crm_access(organization_id,true)) with check(crm_private.crm_access(organization_id,true) and created_by is not null)',entity);
 end loop;
end $$;

grant update(name,segment,lifecycle,renewal_on) on public.crm_accounts to authenticated;
grant update(full_name,email,job_title) on public.crm_contacts to authenticated;
grant update(title,stage,amount_cents,currency,close_on) on public.crm_opportunities to authenticated;
grant update(summary,kind,occurred_at) on public.crm_activities to authenticated;
grant update(title,due_on,state) on public.crm_tasks to authenticated;

alter table public.crm_audit enable row level security;
revoke all on public.crm_audit from public,anon,authenticated;
grant select on public.crm_audit to authenticated;
grant all on public.crm_audit to service_role;
create policy crm_audit_read on public.crm_audit for select to authenticated
 using(crm_private.crm_access(organization_id,false));

commit;
