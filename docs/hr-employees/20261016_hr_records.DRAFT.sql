-- GARCILOGA / HR ownership only. DRAFT: never apply to shared QA or production without coordinated review.
-- Identity owns authentication/memberships/invitation delivery; billing owns charge and renewal.
-- This script is additive and is NOT a Supabase migration.
begin;

create table public.hr_employee_records (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id),
  auth_user_id uuid references auth.users(id),
  employee_code text not null check (length(btrim(employee_code)) between 1 and 40 and employee_code ~ '^[A-Za-z0-9][A-Za-z0-9._-]*),
  email text not null check (length(email) between 5 and 254 and email = lower(btrim(email)) and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+),
  full_name text not null check (length(btrim(full_name)) between 1 and 160 and full_name !~ '[[:cntrl:]]'),
  job_title text not null check (length(btrim(job_title)) between 1 and 120 and job_title !~ '[[:cntrl:]]'),
  department text check (department is null or (length(department) between 1 and 120 and department !~ '[[:cntrl:]]')),
  team text check (team is null or (length(team) between 1 and 120 and team !~ '[[:cntrl:]]')),
  start_date date not null,
  status text not null default 'pending' check(status in ('pending','active','inactive')),
  invitation_status text not null default 'prepared' check(invitation_status in ('prepared','requested','accepted')),
  version integer not null default 1 check(version > 0),
  termination_date date,
  termination_reason text check(termination_reason in (
    'voluntary_resignation','dismissal_with_cause','dismissal_without_cause',
    'mutual_agreement','contract_expired','retirement','death','other')),
  license_release_on_renewal boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(organization_id,id),
  constraint hr_termination_consistency check (
    (status='inactive' and termination_date is not null and termination_reason is not null and license_release_on_renewal)
    or (status<>'inactive' and termination_date is null and termination_reason is null and not license_release_on_renewal)
  )
);
create unique index hr_employee_code_per_org on public.hr_employee_records(organization_id,lower(employee_code));
create unique index hr_employee_email_per_org on public.hr_employee_records(organization_id,lower(email));
create unique index hr_employee_auth_per_org on public.hr_employee_records(organization_id,auth_user_id) where auth_user_id is not null;
create index hr_employee_reporting on public.hr_employee_records(organization_id,status,department,team);

create table public.hr_employee_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  employee_id uuid not null,
  actor_id uuid not null references auth.users(id),
  action text not null check(action in ('created','updated','activated','terminated','reactivated','invitation_requested')),
  data jsonb not null default '{}'::jsonb,
  occurred_at timestamptz not null default now(),
  version integer not null check(version>0),
  foreign key(organization_id,employee_id) references public.hr_employee_records(organization_id,id)
);
create index hr_events_lookup on public.hr_employee_events(organization_id,employee_id,occurred_at,id);

create table public.hr_license_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  employee_id uuid not null,
  source_event_id uuid not null unique references public.hr_employee_events(id),
  action text not null check(action in ('release_at_renewal','cancel_release')),
  occurred_at timestamptz not null default now(),
  foreign key(organization_id,employee_id) references public.hr_employee_records(organization_id,id)
);
create index hr_license_events_by_org on public.hr_license_events(organization_id,occurred_at,id);

create table public.hr_invitation_intents (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  employee_id uuid not null,
  source_event_id uuid not null unique references public.hr_employee_events(id),
  status text not null default 'requested' check(status='requested'),
  created_at timestamptz not null default now(),
  unique(organization_id,employee_id),
  foreign key(organization_id,employee_id) references public.hr_employee_records(organization_id,id)
);

-- Authenticated users only read their own organization's HR data when active owner/admin.
-- There is no direct authenticated table mutation path. RPCs own atomic writes/auditing.
create function public.hr_can_administer(p_org uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select auth.uid() is not null and exists (
    select 1 from public.organization_memberships m
      join public.organizations o on o.id=m.organization_id
      join public.profiles p on p.id=m.user_id
    where m.organization_id=p_org and m.user_id=auth.uid()
      and m.active and m.role in ('owner','admin')
      and o.active and p.status='active'
  );
$$;
revoke all on function public.hr_can_administer(uuid) from public,anon;
grant execute on function public.hr_can_administer(uuid) to authenticated;

alter table public.hr_employee_records enable row level security;
alter table public.hr_employee_events enable row level security;
alter table public.hr_license_events enable row level security;
alter table public.hr_invitation_intents enable row level security;
create policy hr_records_owner_read on public.hr_employee_records for select to authenticated
  using (public.hr_can_administer(organization_id));
create policy hr_events_owner_read on public.hr_employee_events for select to authenticated
  using (public.hr_can_administer(organization_id));
create policy hr_license_owner_read on public.hr_license_events for select to authenticated
  using (public.hr_can_administer(organization_id));
create policy hr_invitation_owner_read on public.hr_invitation_intents for select to authenticated
  using (public.hr_can_administer(organization_id));

revoke all on public.hr_employee_records,public.hr_employee_events,public.hr_license_events,public.hr_invitation_intents
  from public,anon,authenticated;
grant select on public.hr_employee_records,public.hr_employee_events,public.hr_license_events,public.hr_invitation_intents
  to authenticated;

create function public.hr_create_employee(
  p_org uuid, p_code text, p_name text, p_email text, p_job text,
  p_department text, p_team text, p_start date
) returns uuid
language plpgsql security definer set search_path='' as $$
declare v_id uuid; v_actor uuid:=auth.uid();
begin
  if not public.hr_can_administer(p_org) then raise exception 'HR_FORBIDDEN'; end if;
  if p_code is null or p_name is null or p_email is null or p_job is null or p_start is null
    then raise exception 'HR_INVALID_EMPLOYEE'; end if;
  insert into public.hr_employee_records (
    organization_id,employee_code,full_name,email,job_title,department,team,start_date
  ) values (
    p_org,btrim(p_code),btrim(p_name),lower(btrim(p_email)),btrim(p_job),
    nullif(btrim(p_department),''),nullif(btrim(p_team),''),p_start
  ) returning id into v_id;
  insert into public.hr_employee_events(organization_id,employee_id,actor_id,action,data,version)
  values(p_org,v_id,v_actor,'created',jsonb_build_object('source','individual'),1);
  return v_id;
end $$;
revoke all on function public.hr_create_employee(uuid,text,text,text,text,text,text,date) from public,anon;
grant execute on function public.hr_create_employee(uuid,text,text,text,text,text,text,date) to authenticated;

create function public.hr_terminate_employee(
  p_org uuid, p_employee uuid, p_version integer, p_reason text, p_date date
) returns integer
language plpgsql security definer set search_path='' as $$
declare v_row public.hr_employee_records%rowtype; v_event uuid; v_actor uuid:=auth.uid();
begin
  if not public.hr_can_administer(p_org) then raise exception 'HR_FORBIDDEN'; end if;
  select * into v_row from public.hr_employee_records where organization_id=p_org and id=p_employee for update;
  if not found then raise exception 'HR_NOT_FOUND'; end if;
  if v_row.version<>p_version then raise exception 'HR_VERSION_CONFLICT'; end if;
  if v_row.status<>'active' or p_date is null or p_date<v_row.start_date or p_reason is null or
    p_reason not in ('voluntary_resignation','dismissal_with_cause','dismissal_without_cause',
      'mutual_agreement','contract_expired','retirement','death','other') then
    raise exception 'HR_TERMINATION_INVALID';
  end if;
  update public.hr_employee_records set status='inactive',termination_date=p_date,
    termination_reason=p_reason,license_release_on_renewal=true,version=version+1,updated_at=now()
  where id=p_employee and organization_id=p_org;
  insert into public.hr_employee_events(organization_id,employee_id,actor_id,action,data,version)
    values(p_org,p_employee,v_actor,'terminated',
      jsonb_build_object('reason',p_reason,'effectiveDate',p_date,'licensePolicy','release_at_renewal'),v_row.version+1)
    returning id into v_event;
  insert into public.hr_license_events(organization_id,employee_id,source_event_id,action)
    values(p_org,p_employee,v_event,'release_at_renewal');
  return v_row.version+1;
end $$;
revoke all on function public.hr_terminate_employee(uuid,uuid,integer,text,date) from public,anon;
grant execute on function public.hr_terminate_employee(uuid,uuid,integer,text,date) to authenticated;

create function public.hr_reactivate_employee(p_org uuid,p_employee uuid,p_version integer)
returns integer language plpgsql security definer set search_path='' as $$
declare v_row public.hr_employee_records%rowtype; v_event uuid; v_actor uuid:=auth.uid();
begin
  if not public.hr_can_administer(p_org) then raise exception 'HR_FORBIDDEN'; end if;
  select * into v_row from public.hr_employee_records where organization_id=p_org and id=p_employee for update;
  if not found then raise exception 'HR_NOT_FOUND'; end if;
  if v_row.version<>p_version then raise exception 'HR_VERSION_CONFLICT'; end if;
  if v_row.status<>'inactive' then raise exception 'HR_REACTIVATION_INVALID'; end if;
  update public.hr_employee_records set status='active',termination_date=null,
    termination_reason=null,license_release_on_renewal=false,version=version+1,updated_at=now()
  where id=p_employee and organization_id=p_org;
  insert into public.hr_employee_events(organization_id,employee_id,actor_id,action,data,version)
    values(p_org,p_employee,v_actor,'reactivated',jsonb_build_object('licensePolicy','cancel_release'),v_row.version+1)
    returning id into v_event;
  insert into public.hr_license_events(organization_id,employee_id,source_event_id,action)
    values(p_org,p_employee,v_event,'cancel_release');
  return v_row.version+1;
end $$;
revoke all on function public.hr_reactivate_employee(uuid,uuid,integer) from public,anon;
grant execute on function public.hr_reactivate_employee(uuid,uuid,integer) to authenticated;

-- No HR RPC delivers invitations, consumes seats, charges cards, or modifies Auth identities.
commit;
),
  email text not null check (length(email) between 5 and 254 and email = lower(btrim(email)) and email like '%@%.%'),
  full_name text not null check (length(btrim(full_name)) between 1 and 160),
  job_title text not null check (length(btrim(job_title)) between 1 and 120),
  department text check (department is null or length(department) between 1 and 120),
  team text check (team is null or length(team) between 1 and 120),
  start_date date not null,
  status text not null default 'pending' check(status in ('pending','active','inactive')),
  invitation_status text not null default 'prepared' check(invitation_status in ('prepared','requested','accepted')),
  version integer not null default 1 check(version > 0),
  termination_date date,
  termination_reason text check(termination_reason in (
    'voluntary_resignation','dismissal_with_cause','dismissal_without_cause',
    'mutual_agreement','contract_expired','retirement','death','other')),
  license_release_on_renewal boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(organization_id,id),
  constraint hr_termination_consistency check (
    (status='inactive' and termination_date is not null and termination_reason is not null and license_release_on_renewal)
    or (status<>'inactive' and termination_date is null and termination_reason is null and not license_release_on_renewal)
  )
);
create unique index hr_employee_code_per_org on public.hr_employee_records(organization_id,lower(employee_code));
create unique index hr_employee_email_per_org on public.hr_employee_records(organization_id,lower(email));
create unique index hr_employee_auth_per_org on public.hr_employee_records(organization_id,auth_user_id) where auth_user_id is not null;
create index hr_employee_reporting on public.hr_employee_records(organization_id,status,department,team);

create table public.hr_employee_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  employee_id uuid not null,
  actor_id uuid not null references auth.users(id),
  action text not null check(action in ('created','updated','activated','terminated','reactivated','invitation_requested')),
  data jsonb not null default '{}'::jsonb,
  occurred_at timestamptz not null default now(),
  version integer not null check(version>0),
  foreign key(organization_id,employee_id) references public.hr_employee_records(organization_id,id)
);
create index hr_events_lookup on public.hr_employee_events(organization_id,employee_id,occurred_at,id);

create table public.hr_license_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  employee_id uuid not null,
  source_event_id uuid not null unique references public.hr_employee_events(id),
  action text not null check(action in ('release_at_renewal','cancel_release')),
  occurred_at timestamptz not null default now(),
  foreign key(organization_id,employee_id) references public.hr_employee_records(organization_id,id)
);
create index hr_license_events_by_org on public.hr_license_events(organization_id,occurred_at,id);

create table public.hr_invitation_intents (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  employee_id uuid not null,
  source_event_id uuid not null unique references public.hr_employee_events(id),
  status text not null default 'requested' check(status='requested'),
  created_at timestamptz not null default now(),
  unique(organization_id,employee_id),
  foreign key(organization_id,employee_id) references public.hr_employee_records(organization_id,id)
);

-- Authenticated users only read their own organization's HR data when active owner/admin.
-- There is no direct authenticated table mutation path. RPCs own atomic writes/auditing.
create function public.hr_can_administer(p_org uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select auth.uid() is not null and exists (
    select 1 from public.organization_memberships m
      join public.organizations o on o.id=m.organization_id
      join public.profiles p on p.id=m.user_id
    where m.organization_id=p_org and m.user_id=auth.uid()
      and m.active and m.role in ('owner','admin')
      and o.active and p.status='active'
  );
$$;
revoke all on function public.hr_can_administer(uuid) from public,anon;
grant execute on function public.hr_can_administer(uuid) to authenticated;

alter table public.hr_employee_records enable row level security;
alter table public.hr_employee_events enable row level security;
alter table public.hr_license_events enable row level security;
alter table public.hr_invitation_intents enable row level security;
create policy hr_records_owner_read on public.hr_employee_records for select to authenticated
  using (public.hr_can_administer(organization_id));
create policy hr_events_owner_read on public.hr_employee_events for select to authenticated
  using (public.hr_can_administer(organization_id));
create policy hr_license_owner_read on public.hr_license_events for select to authenticated
  using (public.hr_can_administer(organization_id));
create policy hr_invitation_owner_read on public.hr_invitation_intents for select to authenticated
  using (public.hr_can_administer(organization_id));

revoke all on public.hr_employee_records,public.hr_employee_events,public.hr_license_events,public.hr_invitation_intents
  from public,anon,authenticated;
grant select on public.hr_employee_records,public.hr_employee_events,public.hr_license_events,public.hr_invitation_intents
  to authenticated;

create function public.hr_create_employee(
  p_org uuid, p_code text, p_name text, p_email text, p_job text,
  p_department text, p_team text, p_start date
) returns uuid
language plpgsql security definer set search_path='' as $$
declare v_id uuid; v_actor uuid:=auth.uid();
begin
  if not public.hr_can_administer(p_org) then raise exception 'HR_FORBIDDEN'; end if;
  if p_code is null or p_name is null or p_email is null or p_job is null or p_start is null
    then raise exception 'HR_INVALID_EMPLOYEE'; end if;
  insert into public.hr_employee_records (
    organization_id,employee_code,full_name,email,job_title,department,team,start_date
  ) values (
    p_org,btrim(p_code),btrim(p_name),lower(btrim(p_email)),btrim(p_job),
    nullif(btrim(p_department),''),nullif(btrim(p_team),''),p_start
  ) returning id into v_id;
  insert into public.hr_employee_events(organization_id,employee_id,actor_id,action,data,version)
  values(p_org,v_id,v_actor,'created',jsonb_build_object('employeeCode',p_code),1);
  return v_id;
end $$;
revoke all on function public.hr_create_employee(uuid,text,text,text,text,text,text,date) from public,anon;
grant execute on function public.hr_create_employee(uuid,text,text,text,text,text,text,date) to authenticated;

create function public.hr_terminate_employee(
  p_org uuid, p_employee uuid, p_version integer, p_reason text, p_date date
) returns integer
language plpgsql security definer set search_path='' as $$
declare v_row public.hr_employee_records%rowtype; v_event uuid; v_actor uuid:=auth.uid();
begin
  if not public.hr_can_administer(p_org) then raise exception 'HR_FORBIDDEN'; end if;
  select * into v_row from public.hr_employee_records where organization_id=p_org and id=p_employee for update;
  if not found then raise exception 'HR_NOT_FOUND'; end if;
  if v_row.version<>p_version then raise exception 'HR_VERSION_CONFLICT'; end if;
  if v_row.status<>'active' or p_date is null or p_date<v_row.start_date or p_reason is null or
    p_reason not in ('voluntary_resignation','dismissal_with_cause','dismissal_without_cause',
      'mutual_agreement','contract_expired','retirement','death','other') then
    raise exception 'HR_TERMINATION_INVALID';
  end if;
  update public.hr_employee_records set status='inactive',termination_date=p_date,
    termination_reason=p_reason,license_release_on_renewal=true,version=version+1,updated_at=now()
  where id=p_employee and organization_id=p_org;
  insert into public.hr_employee_events(organization_id,employee_id,actor_id,action,data,version)
    values(p_org,p_employee,v_actor,'terminated',
      jsonb_build_object('reason',p_reason,'effectiveDate',p_date,'licensePolicy','release_at_renewal'),v_row.version+1)
    returning id into v_event;
  insert into public.hr_license_events(organization_id,employee_id,source_event_id,action)
    values(p_org,p_employee,v_event,'release_at_renewal');
  return v_row.version+1;
end $$;
revoke all on function public.hr_terminate_employee(uuid,uuid,integer,text,date) from public,anon;
grant execute on function public.hr_terminate_employee(uuid,uuid,integer,text,date) to authenticated;

create function public.hr_reactivate_employee(p_org uuid,p_employee uuid,p_version integer)
returns integer language plpgsql security definer set search_path='' as $$
declare v_row public.hr_employee_records%rowtype; v_event uuid; v_actor uuid:=auth.uid();
begin
  if not public.hr_can_administer(p_org) then raise exception 'HR_FORBIDDEN'; end if;
  select * into v_row from public.hr_employee_records where organization_id=p_org and id=p_employee for update;
  if not found then raise exception 'HR_NOT_FOUND'; end if;
  if v_row.version<>p_version then raise exception 'HR_VERSION_CONFLICT'; end if;
  if v_row.status<>'inactive' then raise exception 'HR_REACTIVATION_INVALID'; end if;
  update public.hr_employee_records set status='active',termination_date=null,
    termination_reason=null,license_release_on_renewal=false,version=version+1,updated_at=now()
  where id=p_employee and organization_id=p_org;
  insert into public.hr_employee_events(organization_id,employee_id,actor_id,action,data,version)
    values(p_org,p_employee,v_actor,'reactivated',jsonb_build_object('licensePolicy','cancel_release'),v_row.version+1)
    returning id into v_event;
  insert into public.hr_license_events(organization_id,employee_id,source_event_id,action)
    values(p_org,p_employee,v_event,'cancel_release');
  return v_row.version+1;
end $$;
revoke all on function public.hr_reactivate_employee(uuid,uuid,integer) from public,anon;
grant execute on function public.hr_reactivate_employee(uuid,uuid,integer) to authenticated;

-- No HR RPC delivers invitations, consumes seats, charges cards, or modifies Auth identities.
commit;
),
  full_name text not null check (length(btrim(full_name)) between 1 and 160),
  job_title text not null check (length(btrim(job_title)) between 1 and 120),
  department text check (department is null or length(department) between 1 and 120),
  team text check (team is null or length(team) between 1 and 120),
  start_date date not null,
  status text not null default 'pending' check(status in ('pending','active','inactive')),
  invitation_status text not null default 'prepared' check(invitation_status in ('prepared','requested','accepted')),
  version integer not null default 1 check(version > 0),
  termination_date date,
  termination_reason text check(termination_reason in (
    'voluntary_resignation','dismissal_with_cause','dismissal_without_cause',
    'mutual_agreement','contract_expired','retirement','death','other')),
  license_release_on_renewal boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(organization_id,id),
  constraint hr_termination_consistency check (
    (status='inactive' and termination_date is not null and termination_reason is not null and license_release_on_renewal)
    or (status<>'inactive' and termination_date is null and termination_reason is null and not license_release_on_renewal)
  )
);
create unique index hr_employee_code_per_org on public.hr_employee_records(organization_id,lower(employee_code));
create unique index hr_employee_email_per_org on public.hr_employee_records(organization_id,lower(email));
create unique index hr_employee_auth_per_org on public.hr_employee_records(organization_id,auth_user_id) where auth_user_id is not null;
create index hr_employee_reporting on public.hr_employee_records(organization_id,status,department,team);

create table public.hr_employee_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  employee_id uuid not null,
  actor_id uuid not null references auth.users(id),
  action text not null check(action in ('created','updated','activated','terminated','reactivated','invitation_requested')),
  data jsonb not null default '{}'::jsonb,
  occurred_at timestamptz not null default now(),
  version integer not null check(version>0),
  foreign key(organization_id,employee_id) references public.hr_employee_records(organization_id,id)
);
create index hr_events_lookup on public.hr_employee_events(organization_id,employee_id,occurred_at,id);

create table public.hr_license_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  employee_id uuid not null,
  source_event_id uuid not null unique references public.hr_employee_events(id),
  action text not null check(action in ('release_at_renewal','cancel_release')),
  occurred_at timestamptz not null default now(),
  foreign key(organization_id,employee_id) references public.hr_employee_records(organization_id,id)
);
create index hr_license_events_by_org on public.hr_license_events(organization_id,occurred_at,id);

create table public.hr_invitation_intents (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  employee_id uuid not null,
  source_event_id uuid not null unique references public.hr_employee_events(id),
  status text not null default 'requested' check(status='requested'),
  created_at timestamptz not null default now(),
  unique(organization_id,employee_id),
  foreign key(organization_id,employee_id) references public.hr_employee_records(organization_id,id)
);

-- Authenticated users only read their own organization's HR data when active owner/admin.
-- There is no direct authenticated table mutation path. RPCs own atomic writes/auditing.
create function public.hr_can_administer(p_org uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select auth.uid() is not null and exists (
    select 1 from public.organization_memberships m
      join public.organizations o on o.id=m.organization_id
      join public.profiles p on p.id=m.user_id
    where m.organization_id=p_org and m.user_id=auth.uid()
      and m.active and m.role in ('owner','admin')
      and o.active and p.status='active'
  );
$$;
revoke all on function public.hr_can_administer(uuid) from public,anon;
grant execute on function public.hr_can_administer(uuid) to authenticated;

alter table public.hr_employee_records enable row level security;
alter table public.hr_employee_events enable row level security;
alter table public.hr_license_events enable row level security;
alter table public.hr_invitation_intents enable row level security;
create policy hr_records_owner_read on public.hr_employee_records for select to authenticated
  using (public.hr_can_administer(organization_id));
create policy hr_events_owner_read on public.hr_employee_events for select to authenticated
  using (public.hr_can_administer(organization_id));
create policy hr_license_owner_read on public.hr_license_events for select to authenticated
  using (public.hr_can_administer(organization_id));
create policy hr_invitation_owner_read on public.hr_invitation_intents for select to authenticated
  using (public.hr_can_administer(organization_id));

revoke all on public.hr_employee_records,public.hr_employee_events,public.hr_license_events,public.hr_invitation_intents
  from public,anon,authenticated;
grant select on public.hr_employee_records,public.hr_employee_events,public.hr_license_events,public.hr_invitation_intents
  to authenticated;

create function public.hr_create_employee(
  p_org uuid, p_code text, p_name text, p_email text, p_job text,
  p_department text, p_team text, p_start date
) returns uuid
language plpgsql security definer set search_path='' as $$
declare v_id uuid; v_actor uuid:=auth.uid();
begin
  if not public.hr_can_administer(p_org) then raise exception 'HR_FORBIDDEN'; end if;
  if p_code is null or p_name is null or p_email is null or p_job is null or p_start is null
    then raise exception 'HR_INVALID_EMPLOYEE'; end if;
  insert into public.hr_employee_records (
    organization_id,employee_code,full_name,email,job_title,department,team,start_date
  ) values (
    p_org,btrim(p_code),btrim(p_name),lower(btrim(p_email)),btrim(p_job),
    nullif(btrim(p_department),''),nullif(btrim(p_team),''),p_start
  ) returning id into v_id;
  insert into public.hr_employee_events(organization_id,employee_id,actor_id,action,data,version)
  values(p_org,v_id,v_actor,'created',jsonb_build_object('employeeCode',p_code),1);
  return v_id;
end $$;
revoke all on function public.hr_create_employee(uuid,text,text,text,text,text,text,date) from public,anon;
grant execute on function public.hr_create_employee(uuid,text,text,text,text,text,text,date) to authenticated;

create function public.hr_terminate_employee(
  p_org uuid, p_employee uuid, p_version integer, p_reason text, p_date date
) returns integer
language plpgsql security definer set search_path='' as $$
declare v_row public.hr_employee_records%rowtype; v_event uuid; v_actor uuid:=auth.uid();
begin
  if not public.hr_can_administer(p_org) then raise exception 'HR_FORBIDDEN'; end if;
  select * into v_row from public.hr_employee_records where organization_id=p_org and id=p_employee for update;
  if not found then raise exception 'HR_NOT_FOUND'; end if;
  if v_row.version<>p_version then raise exception 'HR_VERSION_CONFLICT'; end if;
  if v_row.status<>'active' or p_date is null or p_date<v_row.start_date or p_reason is null or
    p_reason not in ('voluntary_resignation','dismissal_with_cause','dismissal_without_cause',
      'mutual_agreement','contract_expired','retirement','death','other') then
    raise exception 'HR_TERMINATION_INVALID';
  end if;
  update public.hr_employee_records set status='inactive',termination_date=p_date,
    termination_reason=p_reason,license_release_on_renewal=true,version=version+1,updated_at=now()
  where id=p_employee and organization_id=p_org;
  insert into public.hr_employee_events(organization_id,employee_id,actor_id,action,data,version)
    values(p_org,p_employee,v_actor,'terminated',
      jsonb_build_object('reason',p_reason,'effectiveDate',p_date,'licensePolicy','release_at_renewal'),v_row.version+1)
    returning id into v_event;
  insert into public.hr_license_events(organization_id,employee_id,source_event_id,action)
    values(p_org,p_employee,v_event,'release_at_renewal');
  return v_row.version+1;
end $$;
revoke all on function public.hr_terminate_employee(uuid,uuid,integer,text,date) from public,anon;
grant execute on function public.hr_terminate_employee(uuid,uuid,integer,text,date) to authenticated;

create function public.hr_reactivate_employee(p_org uuid,p_employee uuid,p_version integer)
returns integer language plpgsql security definer set search_path='' as $$
declare v_row public.hr_employee_records%rowtype; v_event uuid; v_actor uuid:=auth.uid();
begin
  if not public.hr_can_administer(p_org) then raise exception 'HR_FORBIDDEN'; end if;
  select * into v_row from public.hr_employee_records where organization_id=p_org and id=p_employee for update;
  if not found then raise exception 'HR_NOT_FOUND'; end if;
  if v_row.version<>p_version then raise exception 'HR_VERSION_CONFLICT'; end if;
  if v_row.status<>'inactive' then raise exception 'HR_REACTIVATION_INVALID'; end if;
  update public.hr_employee_records set status='active',termination_date=null,
    termination_reason=null,license_release_on_renewal=false,version=version+1,updated_at=now()
  where id=p_employee and organization_id=p_org;
  insert into public.hr_employee_events(organization_id,employee_id,actor_id,action,data,version)
    values(p_org,p_employee,v_actor,'reactivated',jsonb_build_object('licensePolicy','cancel_release'),v_row.version+1)
    returning id into v_event;
  insert into public.hr_license_events(organization_id,employee_id,source_event_id,action)
    values(p_org,p_employee,v_event,'cancel_release');
  return v_row.version+1;
end $$;
revoke all on function public.hr_reactivate_employee(uuid,uuid,integer) from public,anon;
grant execute on function public.hr_reactivate_employee(uuid,uuid,integer) to authenticated;

-- No HR RPC delivers invitations, consumes seats, charges cards, or modifies Auth identities.
commit;
),
  email text not null check (length(email) between 5 and 254 and email = lower(btrim(email)) and email like '%@%.%'),
  full_name text not null check (length(btrim(full_name)) between 1 and 160),
  job_title text not null check (length(btrim(job_title)) between 1 and 120),
  department text check (department is null or length(department) between 1 and 120),
  team text check (team is null or length(team) between 1 and 120),
  start_date date not null,
  status text not null default 'pending' check(status in ('pending','active','inactive')),
  invitation_status text not null default 'prepared' check(invitation_status in ('prepared','requested','accepted')),
  version integer not null default 1 check(version > 0),
  termination_date date,
  termination_reason text check(termination_reason in (
    'voluntary_resignation','dismissal_with_cause','dismissal_without_cause',
    'mutual_agreement','contract_expired','retirement','death','other')),
  license_release_on_renewal boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(organization_id,id),
  constraint hr_termination_consistency check (
    (status='inactive' and termination_date is not null and termination_reason is not null and license_release_on_renewal)
    or (status<>'inactive' and termination_date is null and termination_reason is null and not license_release_on_renewal)
  )
);
create unique index hr_employee_code_per_org on public.hr_employee_records(organization_id,lower(employee_code));
create unique index hr_employee_email_per_org on public.hr_employee_records(organization_id,lower(email));
create unique index hr_employee_auth_per_org on public.hr_employee_records(organization_id,auth_user_id) where auth_user_id is not null;
create index hr_employee_reporting on public.hr_employee_records(organization_id,status,department,team);

create table public.hr_employee_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  employee_id uuid not null,
  actor_id uuid not null references auth.users(id),
  action text not null check(action in ('created','updated','activated','terminated','reactivated','invitation_requested')),
  data jsonb not null default '{}'::jsonb,
  occurred_at timestamptz not null default now(),
  version integer not null check(version>0),
  foreign key(organization_id,employee_id) references public.hr_employee_records(organization_id,id)
);
create index hr_events_lookup on public.hr_employee_events(organization_id,employee_id,occurred_at,id);

create table public.hr_license_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  employee_id uuid not null,
  source_event_id uuid not null unique references public.hr_employee_events(id),
  action text not null check(action in ('release_at_renewal','cancel_release')),
  occurred_at timestamptz not null default now(),
  foreign key(organization_id,employee_id) references public.hr_employee_records(organization_id,id)
);
create index hr_license_events_by_org on public.hr_license_events(organization_id,occurred_at,id);

create table public.hr_invitation_intents (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  employee_id uuid not null,
  source_event_id uuid not null unique references public.hr_employee_events(id),
  status text not null default 'requested' check(status='requested'),
  created_at timestamptz not null default now(),
  unique(organization_id,employee_id),
  foreign key(organization_id,employee_id) references public.hr_employee_records(organization_id,id)
);

-- Authenticated users only read their own organization's HR data when active owner/admin.
-- There is no direct authenticated table mutation path. RPCs own atomic writes/auditing.
create function public.hr_can_administer(p_org uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select auth.uid() is not null and exists (
    select 1 from public.organization_memberships m
      join public.organizations o on o.id=m.organization_id
      join public.profiles p on p.id=m.user_id
    where m.organization_id=p_org and m.user_id=auth.uid()
      and m.active and m.role in ('owner','admin')
      and o.active and p.status='active'
  );
$$;
revoke all on function public.hr_can_administer(uuid) from public,anon;
grant execute on function public.hr_can_administer(uuid) to authenticated;

alter table public.hr_employee_records enable row level security;
alter table public.hr_employee_events enable row level security;
alter table public.hr_license_events enable row level security;
alter table public.hr_invitation_intents enable row level security;
create policy hr_records_owner_read on public.hr_employee_records for select to authenticated
  using (public.hr_can_administer(organization_id));
create policy hr_events_owner_read on public.hr_employee_events for select to authenticated
  using (public.hr_can_administer(organization_id));
create policy hr_license_owner_read on public.hr_license_events for select to authenticated
  using (public.hr_can_administer(organization_id));
create policy hr_invitation_owner_read on public.hr_invitation_intents for select to authenticated
  using (public.hr_can_administer(organization_id));

revoke all on public.hr_employee_records,public.hr_employee_events,public.hr_license_events,public.hr_invitation_intents
  from public,anon,authenticated;
grant select on public.hr_employee_records,public.hr_employee_events,public.hr_license_events,public.hr_invitation_intents
  to authenticated;

create function public.hr_create_employee(
  p_org uuid, p_code text, p_name text, p_email text, p_job text,
  p_department text, p_team text, p_start date
) returns uuid
language plpgsql security definer set search_path='' as $$
declare v_id uuid; v_actor uuid:=auth.uid();
begin
  if not public.hr_can_administer(p_org) then raise exception 'HR_FORBIDDEN'; end if;
  if p_code is null or p_name is null or p_email is null or p_job is null or p_start is null
    then raise exception 'HR_INVALID_EMPLOYEE'; end if;
  insert into public.hr_employee_records (
    organization_id,employee_code,full_name,email,job_title,department,team,start_date
  ) values (
    p_org,btrim(p_code),btrim(p_name),lower(btrim(p_email)),btrim(p_job),
    nullif(btrim(p_department),''),nullif(btrim(p_team),''),p_start
  ) returning id into v_id;
  insert into public.hr_employee_events(organization_id,employee_id,actor_id,action,data,version)
  values(p_org,v_id,v_actor,'created',jsonb_build_object('employeeCode',p_code),1);
  return v_id;
end $$;
revoke all on function public.hr_create_employee(uuid,text,text,text,text,text,text,date) from public,anon;
grant execute on function public.hr_create_employee(uuid,text,text,text,text,text,text,date) to authenticated;

create function public.hr_terminate_employee(
  p_org uuid, p_employee uuid, p_version integer, p_reason text, p_date date
) returns integer
language plpgsql security definer set search_path='' as $$
declare v_row public.hr_employee_records%rowtype; v_event uuid; v_actor uuid:=auth.uid();
begin
  if not public.hr_can_administer(p_org) then raise exception 'HR_FORBIDDEN'; end if;
  select * into v_row from public.hr_employee_records where organization_id=p_org and id=p_employee for update;
  if not found then raise exception 'HR_NOT_FOUND'; end if;
  if v_row.version<>p_version then raise exception 'HR_VERSION_CONFLICT'; end if;
  if v_row.status<>'active' or p_date is null or p_date<v_row.start_date or p_reason is null or
    p_reason not in ('voluntary_resignation','dismissal_with_cause','dismissal_without_cause',
      'mutual_agreement','contract_expired','retirement','death','other') then
    raise exception 'HR_TERMINATION_INVALID';
  end if;
  update public.hr_employee_records set status='inactive',termination_date=p_date,
    termination_reason=p_reason,license_release_on_renewal=true,version=version+1,updated_at=now()
  where id=p_employee and organization_id=p_org;
  insert into public.hr_employee_events(organization_id,employee_id,actor_id,action,data,version)
    values(p_org,p_employee,v_actor,'terminated',
      jsonb_build_object('reason',p_reason,'effectiveDate',p_date,'licensePolicy','release_at_renewal'),v_row.version+1)
    returning id into v_event;
  insert into public.hr_license_events(organization_id,employee_id,source_event_id,action)
    values(p_org,p_employee,v_event,'release_at_renewal');
  return v_row.version+1;
end $$;
revoke all on function public.hr_terminate_employee(uuid,uuid,integer,text,date) from public,anon;
grant execute on function public.hr_terminate_employee(uuid,uuid,integer,text,date) to authenticated;

create function public.hr_reactivate_employee(p_org uuid,p_employee uuid,p_version integer)
returns integer language plpgsql security definer set search_path='' as $$
declare v_row public.hr_employee_records%rowtype; v_event uuid; v_actor uuid:=auth.uid();
begin
  if not public.hr_can_administer(p_org) then raise exception 'HR_FORBIDDEN'; end if;
  select * into v_row from public.hr_employee_records where organization_id=p_org and id=p_employee for update;
  if not found then raise exception 'HR_NOT_FOUND'; end if;
  if v_row.version<>p_version then raise exception 'HR_VERSION_CONFLICT'; end if;
  if v_row.status<>'inactive' then raise exception 'HR_REACTIVATION_INVALID'; end if;
  update public.hr_employee_records set status='active',termination_date=null,
    termination_reason=null,license_release_on_renewal=false,version=version+1,updated_at=now()
  where id=p_employee and organization_id=p_org;
  insert into public.hr_employee_events(organization_id,employee_id,actor_id,action,data,version)
    values(p_org,p_employee,v_actor,'reactivated',jsonb_build_object('licensePolicy','cancel_release'),v_row.version+1)
    returning id into v_event;
  insert into public.hr_license_events(organization_id,employee_id,source_event_id,action)
    values(p_org,p_employee,v_event,'cancel_release');
  return v_row.version+1;
end $$;
revoke all on function public.hr_reactivate_employee(uuid,uuid,integer) from public,anon;
grant execute on function public.hr_reactivate_employee(uuid,uuid,integer) to authenticated;

-- No HR RPC delivers invitations, consumes seats, charges cards, or modifies Auth identities.
commit;
