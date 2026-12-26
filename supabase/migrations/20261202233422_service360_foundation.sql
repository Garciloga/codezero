begin;

create table public.service360_staff (
  organization_id uuid not null,
  user_id uuid not null,
  role text not null check (role in ('supervisor', 'agent', 'viewer')),
  primary key (organization_id, user_id),
  foreign key (organization_id, user_id)
    references public.organization_memberships(organization_id, user_id) on delete cascade
);

create table public.service360_brands (
  organization_id uuid not null references public.organizations(id),
  id uuid not null default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  primary key (organization_id, id)
);
create unique index service360_brand_name_idx on public.service360_brands (organization_id, lower(btrim(name)));

create table public.service360_business_units (
  organization_id uuid not null references public.organizations(id),
  id uuid not null default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  primary key (organization_id, id)
);
create unique index service360_unit_name_idx on public.service360_business_units (organization_id, lower(btrim(name)));

create table public.service360_departments (
  organization_id uuid not null,
  id uuid not null default gen_random_uuid(),
  business_unit_id uuid not null,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  primary key (organization_id, id),
  foreign key (organization_id, business_unit_id) references public.service360_business_units(organization_id, id)
);
create unique index service360_department_name_idx
  on public.service360_departments (organization_id, business_unit_id, lower(btrim(name)));

create table public.service360_sla_rules (
  organization_id uuid not null references public.organizations(id),
  priority text not null check (priority in ('low', 'normal', 'high', 'urgent')),
  resolution_minutes integer not null check (resolution_minutes between 1 and 43200),
  primary key (organization_id, priority)
);

create table public.service360_tickets (
  organization_id uuid not null references public.organizations(id),
  id uuid not null default gen_random_uuid(),
  brand_id uuid,
  department_id uuid,
  assigned_to uuid,
  subject text not null check (char_length(btrim(subject)) between 1 and 200),
  description text not null check (char_length(btrim(description)) between 1 and 8000),
  status text not null default 'open' check (status in ('open', 'pending', 'resolved', 'closed')),
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high', 'urgent')),
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  resolution_due_at timestamptz,
  resolved_at timestamptz,
  revision integer not null default 1 check (revision > 0),
  primary key (organization_id, id),
  foreign key (organization_id, brand_id) references public.service360_brands(organization_id, id),
  foreign key (organization_id, department_id) references public.service360_departments(organization_id, id),
  foreign key (organization_id, assigned_to) references public.organization_memberships(organization_id, user_id)
    on delete set null (assigned_to)
);
create index service360_ticket_recent_idx on public.service360_tickets (organization_id, updated_at desc, id);
create index service360_ticket_status_idx on public.service360_tickets (organization_id, status, updated_at desc, id);
create index service360_ticket_sla_idx on public.service360_tickets (organization_id, resolution_due_at)
  where status in ('open', 'pending') and resolution_due_at is not null;
create index service360_ticket_department_idx on public.service360_tickets (organization_id, department_id, updated_at desc, id);

create table public.service360_notes (
  organization_id uuid not null,
  ticket_id uuid not null,
  id uuid not null default gen_random_uuid(),
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  primary key (organization_id, ticket_id, id),
  foreign key (organization_id, ticket_id) references public.service360_tickets(organization_id, id)
);
create index service360_note_recent_idx on public.service360_notes (organization_id, ticket_id, created_at desc, id);

create table public.service360_audit (
  organization_id uuid not null references public.organizations(id),
  id bigint generated always as identity primary key,
  entity text not null,
  entity_id text not null,
  ticket_id uuid,
  action text not null check (action in ('INSERT', 'UPDATE', 'DELETE')),
  actor_id uuid,
  changes jsonb not null,
  created_at timestamptz not null default now()
);
create index service360_audit_ticket_idx on public.service360_audit (organization_id, ticket_id, id desc);

-- Explicit permission matrix. A platform role never grants Service 360° access.
create function codezero_private.service360_can(p_org uuid, p_permission text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select auth.uid()) is not null
    and not exists (
      select 1 from public.platform_internal_organizations i
      where i.organization_id = p_org and i.internal_key = 'garciloga_platform'
    )
    and codezero_private.org_module_access(p_org, (select auth.uid()), 'service_360')
    and (
      (p_permission in ('read', 'write', 'supervise', 'configure')
        and codezero_private.commercial_admin(p_org, (select auth.uid())))
      or exists (
        select 1 from public.service360_staff s
        where s.organization_id = p_org and s.user_id = (select auth.uid())
        and case s.role
          when 'supervisor' then p_permission in ('read', 'write', 'supervise')
          when 'agent' then p_permission in ('read', 'write')
          when 'viewer' then p_permission = 'read'
        end
      )
    ), false)
$$;
revoke all on function codezero_private.service360_can(uuid,text) from public, anon, authenticated;
grant execute on function codezero_private.service360_can(uuid,text) to authenticated;

create function codezero_private.service360_assignment_target(p_org uuid, p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select codezero_private.service360_can(p_org, 'supervise')
    and codezero_private.org_module_access(p_org, p_user, 'service_360')
    and exists (
      select 1 from public.service360_staff s
      where s.organization_id = p_org and s.user_id = p_user and s.role in ('agent','supervisor')
    )
$$;
revoke all on function codezero_private.service360_assignment_target(uuid,uuid) from public, anon, authenticated;
grant execute on function codezero_private.service360_assignment_target(uuid,uuid) to authenticated;

create function codezero_private.service360_assignment_options(p_org uuid)
returns table(user_id uuid, display_name text)
language sql stable security definer set search_path = '' as $$
  select m.user_id, m.display_name
  from public.service360_staff s
  join public.organization_memberships m using (organization_id,user_id)
  where s.organization_id = p_org and codezero_private.service360_can(p_org, 'supervise')
    and s.role in ('agent','supervisor')
    and codezero_private.org_module_access(p_org, m.user_id, 'service_360')
  order by m.display_name, m.user_id
$$;
revoke all on function codezero_private.service360_assignment_options(uuid) from public, anon, authenticated;
grant execute on function codezero_private.service360_assignment_options(uuid) to authenticated;

create function public.service360_assignment_options(p_org uuid)
returns table(user_id uuid, display_name text)
language sql stable security invoker set search_path = '' as $$
  select * from codezero_private.service360_assignment_options(p_org)
$$;
revoke all on function public.service360_assignment_options(uuid) from public, anon, authenticated;
grant execute on function public.service360_assignment_options(uuid) to authenticated;

create function public.service360_access(p_org uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'read', codezero_private.service360_can(p_org, 'read'),
    'write', codezero_private.service360_can(p_org, 'write'),
    'supervise', codezero_private.service360_can(p_org, 'supervise'),
    'configure', codezero_private.service360_can(p_org, 'configure')
  )
$$;
revoke all on function public.service360_access(uuid) from public, anon, authenticated;
grant execute on function public.service360_access(uuid) to authenticated;

-- Operating snapshot of the current organization under the caller's RLS.
create function public.service360_queue_summary(p_org uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select case when codezero_private.service360_can(p_org, 'read') then
    jsonb_build_object(
      'backlog', count(*) filter (where status in ('open','pending')),
      'unassigned', count(*) filter (where status in ('open','pending') and assigned_to is null),
      'urgent', count(*) filter (where status in ('open','pending') and priority = 'urgent'),
      'mine', count(*) filter (where status in ('open','pending') and assigned_to = (select auth.uid())),
      'sla_alerts', count(*) filter (where status in ('open','pending') and resolution_due_at <= now() + interval '30 minutes')
    ) end
  from public.service360_tickets
  where organization_id = p_org
$$;
revoke all on function public.service360_queue_summary(uuid) from public, anon, authenticated;
grant execute on function public.service360_queue_summary(uuid) to authenticated;

alter table public.service360_staff enable row level security;
alter table public.service360_brands enable row level security;
alter table public.service360_business_units enable row level security;
alter table public.service360_departments enable row level security;
alter table public.service360_sla_rules enable row level security;
alter table public.service360_tickets enable row level security;
alter table public.service360_notes enable row level security;
alter table public.service360_audit enable row level security;

revoke all on public.service360_staff, public.service360_brands, public.service360_business_units,
  public.service360_departments, public.service360_sla_rules, public.service360_tickets,
  public.service360_notes, public.service360_audit from public, anon, authenticated, service_role;
grant select on public.service360_staff, public.service360_brands, public.service360_business_units,
  public.service360_departments, public.service360_sla_rules, public.service360_tickets,
  public.service360_notes, public.service360_audit to authenticated;
grant insert (organization_id, user_id, role), update (role), delete on public.service360_staff to authenticated;
grant insert (organization_id, name), update (name) on public.service360_brands to authenticated;
grant insert (organization_id, name), update (name) on public.service360_business_units to authenticated;
grant insert (organization_id, business_unit_id, name), update (name) on public.service360_departments to authenticated;
grant insert (organization_id, priority, resolution_minutes), update (resolution_minutes), delete on public.service360_sla_rules to authenticated;
grant insert (organization_id, brand_id, department_id, subject, description, priority),
  update (status, priority, assigned_to) on public.service360_tickets to authenticated;
grant insert (organization_id, ticket_id, body) on public.service360_notes to authenticated;

create policy service360_staff_read on public.service360_staff for select to authenticated
  using (codezero_private.service360_can(organization_id, 'configure'));
create policy service360_staff_configure on public.service360_staff for all to authenticated
  using (codezero_private.service360_can(organization_id, 'configure'))
  with check (codezero_private.service360_can(organization_id, 'configure'));

create policy service360_brand_read on public.service360_brands for select to authenticated
  using (codezero_private.service360_can(organization_id, 'read'));
create policy service360_brand_add on public.service360_brands for insert to authenticated
  with check (codezero_private.service360_can(organization_id, 'configure'));
create policy service360_brand_edit on public.service360_brands for update to authenticated
  using (codezero_private.service360_can(organization_id, 'configure'))
  with check (codezero_private.service360_can(organization_id, 'configure'));

create policy service360_unit_read on public.service360_business_units for select to authenticated
  using (codezero_private.service360_can(organization_id, 'read'));
create policy service360_unit_configure on public.service360_business_units for all to authenticated
  using (codezero_private.service360_can(organization_id, 'configure'))
  with check (codezero_private.service360_can(organization_id, 'configure'));

create policy service360_department_read on public.service360_departments for select to authenticated
  using (codezero_private.service360_can(organization_id, 'read'));
create policy service360_department_configure on public.service360_departments for all to authenticated
  using (codezero_private.service360_can(organization_id, 'configure'))
  with check (codezero_private.service360_can(organization_id, 'configure'));

create policy service360_sla_read on public.service360_sla_rules for select to authenticated
  using (codezero_private.service360_can(organization_id, 'read'));
create policy service360_sla_configure on public.service360_sla_rules for all to authenticated
  using (codezero_private.service360_can(organization_id, 'configure'))
  with check (codezero_private.service360_can(organization_id, 'configure'));

create function public.service360_set_resolution_sla(p_org uuid, p_priority text, p_minutes integer)
returns void language sql security invoker set search_path = '' as $$
  insert into public.service360_sla_rules (organization_id, priority, resolution_minutes)
  values (p_org, p_priority, p_minutes)
  on conflict (organization_id, priority) do update set resolution_minutes = excluded.resolution_minutes
  where service360_sla_rules.resolution_minutes <> excluded.resolution_minutes
$$;
revoke all on function public.service360_set_resolution_sla(uuid,text,integer) from public, anon, authenticated;
grant execute on function public.service360_set_resolution_sla(uuid,text,integer) to authenticated;

create policy service360_ticket_read on public.service360_tickets for select to authenticated
  using (codezero_private.service360_can(organization_id, 'read'));
create policy service360_ticket_add on public.service360_tickets for insert to authenticated
  with check (codezero_private.service360_can(organization_id, 'write'));
create policy service360_ticket_edit on public.service360_tickets for update to authenticated
  using (codezero_private.service360_can(organization_id, 'write'))
  with check (codezero_private.service360_can(organization_id, 'write'));

create policy service360_note_read on public.service360_notes for select to authenticated
  using (codezero_private.service360_can(organization_id, 'read'));
create policy service360_note_add on public.service360_notes for insert to authenticated
  with check (codezero_private.service360_can(organization_id, 'write'));

create policy service360_audit_read on public.service360_audit for select to authenticated
  using (codezero_private.service360_can(organization_id, 'supervise'));
create trigger service360_audit_immutable before update or delete on public.service360_audit
  for each row execute function codezero_private.commercial_audit_immutable();

create function public.service360_set_staff(p_org uuid, p_user uuid, p_role text)
returns void language sql security invoker set search_path = '' as $$
  insert into public.service360_staff (organization_id, user_id, role)
  values (p_org, p_user, p_role)
  on conflict (organization_id, user_id) do update set role = excluded.role
  where service360_staff.role <> excluded.role
$$;
revoke all on function public.service360_set_staff(uuid,uuid,text) from public, anon, authenticated;
grant execute on function public.service360_set_staff(uuid,uuid,text) to authenticated;

-- Limit interactive writes across both Next.js and direct authenticated Data API calls.
create function codezero_private.service360_limit_write()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := (select auth.uid());
  bucket text;
  window_start timestamptz := date_trunc('minute', statement_timestamp());
  consumed integer;
begin
  if tg_op = 'UPDATE' and pg_trigger_depth() > 1 then return new; end if;
  if actor is null or not codezero_private.service360_can(new.organization_id, 'write') then
    raise exception using errcode = '42501', message = 'SERVICE360_WRITE_FORBIDDEN';
  end if;
  bucket := 'service360:write:' || encode(sha256(convert_to(new.organization_id::text || ':' || actor::text, 'UTF8')), 'hex');
  insert into public.api_rate_limits (bucket_key, bucket_start, request_count) values (bucket, window_start, 1)
    on conflict (bucket_key, bucket_start) do update
    set request_count = api_rate_limits.request_count + 1
    where api_rate_limits.request_count < 60
    returning request_count into consumed;
  if consumed is null then
    raise exception using errcode = 'P0001', message = 'SERVICE360_RATE_LIMIT';
  end if;
  return new;
end
$$;
revoke all on function codezero_private.service360_limit_write() from public, anon, authenticated, service_role;
create trigger service360_limit_tickets before insert or update on public.service360_tickets
  for each row execute function codezero_private.service360_limit_write();
create trigger service360_limit_notes before insert on public.service360_notes
  for each row execute function codezero_private.service360_limit_write();

create function codezero_private.service360_ticket_set_due()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  select new.created_at + make_interval(mins => rule.resolution_minutes)
    into new.resolution_due_at
    from public.service360_sla_rules rule
    where rule.organization_id = new.organization_id and rule.priority = new.priority;
  return new;
end
$$;
revoke all on function codezero_private.service360_ticket_set_due() from public, anon, authenticated;
create trigger service360_ticket_set_due before insert on public.service360_tickets
  for each row execute function codezero_private.service360_ticket_set_due();

create function codezero_private.service360_ticket_revision()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  -- Clear a deleted membership through the FK trigger without blocking account removal.
  if new.assigned_to is distinct from old.assigned_to and not (new.assigned_to is null and pg_trigger_depth() > 1) then
    if not codezero_private.service360_can(new.organization_id, 'supervise')
      or (new.assigned_to is not null and not codezero_private.service360_assignment_target(new.organization_id, new.assigned_to))
    then
      raise exception using errcode = '42501', message = 'SERVICE360_ASSIGNMENT_FORBIDDEN';
    end if;
  end if;
  if (new.status, new.priority, new.assigned_to) is not distinct from (old.status, old.priority, old.assigned_to) then
    return null;
  end if;
  new.revision := old.revision + 1;
  new.updated_at := clock_timestamp();
  if new.status in ('open','pending') then
    new.resolved_at := null;
  elsif old.resolved_at is null then
    new.resolved_at := new.updated_at;
  end if;
  return new;
end
$$;
revoke all on function codezero_private.service360_ticket_revision() from public, anon, authenticated;
create trigger service360_ticket_revision before update on public.service360_tickets
  for each row execute function codezero_private.service360_ticket_revision();

create function codezero_private.service360_record_audit()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  previous_row jsonb := coalesce(to_jsonb(old), '{}'::jsonb);
  current_row jsonb := coalesce(to_jsonb(new), '{}'::jsonb);
  subject_row jsonb := previous_row || current_row;
  fields text[];
  safe_changes jsonb;
begin
  if tg_table_schema <> 'public' then raise exception 'SERVICE360_AUDIT_SOURCE'; end if;
  case tg_table_name
    when 'service360_staff' then fields := array['role'];
    when 'service360_brands' then fields := array[]::text[];
    when 'service360_business_units' then fields := array[]::text[];
    when 'service360_departments' then fields := array['business_unit_id'];
    when 'service360_sla_rules' then fields := array['resolution_minutes'];
    when 'service360_tickets' then fields := array['status','priority','brand_id','department_id','assigned_to','revision','resolution_due_at','resolved_at'];
    when 'service360_notes' then fields := array[]::text[];
    else raise exception 'SERVICE360_AUDIT_SOURCE';
  end case;
  select coalesce(jsonb_object_agg(k, jsonb_build_object('before',previous_row->k,'after',current_row->k)), '{}'::jsonb)
    into safe_changes from unnest(fields) as f(k)
    where previous_row->k is distinct from current_row->k;
  insert into public.service360_audit (organization_id, entity, entity_id, ticket_id, action, actor_id, changes)
    values ((subject_row->>'organization_id')::uuid, tg_table_name,
      coalesce(subject_row->>'id', subject_row->>'user_id', subject_row->>'priority'),
      (case when tg_table_name = 'service360_tickets' then subject_row->>'id' else subject_row->>'ticket_id' end)::uuid,
      tg_op, (select auth.uid()), safe_changes);
  return null;
end
$$;
revoke all on function codezero_private.service360_record_audit() from public, anon, authenticated, service_role;
create trigger service360_staff_audit after insert or update or delete on public.service360_staff
  for each row execute function codezero_private.service360_record_audit();
create trigger service360_brands_audit after insert or update on public.service360_brands
  for each row execute function codezero_private.service360_record_audit();
create trigger service360_business_units_audit after insert or update on public.service360_business_units
  for each row execute function codezero_private.service360_record_audit();
create trigger service360_departments_audit after insert or update on public.service360_departments
  for each row execute function codezero_private.service360_record_audit();
create trigger service360_sla_audit after insert or update or delete on public.service360_sla_rules
  for each row execute function codezero_private.service360_record_audit();
create trigger service360_tickets_audit after insert or update on public.service360_tickets
  for each row execute function codezero_private.service360_record_audit();
create trigger service360_notes_audit after insert on public.service360_notes
  for each row execute function codezero_private.service360_record_audit();

commit;
