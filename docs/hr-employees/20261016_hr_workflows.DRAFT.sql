-- GARCILOGA HR ONLY. Draft follow-up after 20261016_hr_records.DRAFT.sql.
-- Requires isolated PostgreSQL QA review BEFORE moving into an approved migration.
-- Does not call Auth, deliver email, change seats, charge customers or calculate invoices.
begin;

-- Reject amendments to recorded HR movements. Business corrections require new events.
create function public.hr_deny_historical_mutation() returns trigger
language plpgsql set search_path='' as $$
begin
  raise exception 'HR_HISTORY_IMMUTABLE';
end $$;
create trigger hr_events_immutable before update or delete on public.hr_employee_events
  for each row execute function public.hr_deny_historical_mutation();
create trigger hr_license_immutable before update or delete on public.hr_license_events
  for each row execute function public.hr_deny_historical_mutation();

-- Transactional bulk intake. Every row, duplicate, schema and permission check
-- succeeds or the PostgreSQL statement rolls back *all* records and audit events.
create function public.hr_import_employees(p_org uuid, p_rows jsonb)
returns uuid[]
language plpgsql security definer set search_path='' as $$
declare
  v_row jsonb;
  v_id uuid;
  v_ids uuid[] := '{}'::uuid[];
  v_actor uuid := auth.uid();
  v_key text;
  v_code text;
  v_email text;
  v_name text;
  v_job text;
  v_department text;
  v_team text;
  v_start date;
begin
  if not public.hr_can_administer(p_org) then raise exception 'HR_FORBIDDEN'; end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array'
    or jsonb_array_length(p_rows) < 1 or jsonb_array_length(p_rows) > 2000 then
    raise exception 'HR_INVALID_IMPORT_SIZE';
  end if;
  perform 1 from public.organizations where id=p_org and active for update;
  if not found then raise exception 'HR_ORGANIZATION_UNAVAILABLE'; end if;
  -- Lock scope serializes HR intake independently from other tenants.
  for v_row in select value from jsonb_array_elements(p_rows)
  loop
    if jsonb_typeof(v_row) <> 'object' then raise exception 'HR_INVALID_ROW'; end if;
    for v_key in select jsonb_object_keys(v_row) loop
      if v_key not in ('code','email','fullName','jobTitle','department','team','startDate') then
        raise exception 'HR_INVALID_FIELD';
      end if;
    end loop;
    v_code := btrim(v_row->>'code');
    v_name := btrim(v_row->>'fullName');
    v_email := lower(btrim(v_row->>'email'));
    v_job := btrim(v_row->>'jobTitle');
    v_department := nullif(btrim(v_row->>'department'), '');
    v_team := nullif(btrim(v_row->>'team'), '');
    if v_code is null or v_name is null or v_email is null or v_job is null
      or (v_row->>'startDate') is null
      or (v_row->>'startDate') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}      or v_code !~ '^[A-Za-z0-9][A-Za-z0-9._-]*$'
      or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
      or length(v_name) > 160 or length(v_job) > 120
      or length(v_code) > 40 or length(v_email) > 254
      or v_name = '' or v_job = '' then
      raise exception 'HR_INVALID_ROW';
    end if;
    -- Deliberately do not auto-link Auth identities: Identity owns verified acceptance.
    v_start := (v_row->>'startDate')::date;
    insert into public.hr_employee_records
      (organization_id, employee_code, full_name, email, job_title, department, team, start_date)
    values (p_org, v_code, v_name, v_email, v_job, v_department, v_team, v_start)
    returning id into v_id;
    insert into public.hr_employee_events
      (organization_id, employee_id, actor_id, action, data, version)
    values (p_org, v_id, v_actor, 'created', jsonb_build_object('source','bulk_import'), 1);
    v_ids := array_append(v_ids, v_id);
  end loop;
  return v_ids;
end $$;
revoke all on function public.hr_import_employees(uuid,jsonb) from public,anon;
grant execute on function public.hr_import_employees(uuid,jsonb) to authenticated;

-- Patch only owned HR fields, under optimistic concurrency and row lock.
-- Store which fields changed, not old/new values containing personal data.
create function public.hr_update_employee(
  p_org uuid, p_employee uuid, p_version integer, p_changes jsonb
) returns integer
language plpgsql security definer set search_path='' as $$
declare
  v_row public.hr_employee_records%rowtype;
  v_key text;
  v_changed text[] := '{}'::text[];
  v_new text;
  v_date date;
  v_actor uuid := auth.uid();
begin
  if not public.hr_can_administer(p_org) then raise exception 'HR_FORBIDDEN'; end if;
  if p_changes is null or jsonb_typeof(p_changes) <> 'object' then
    raise exception 'HR_INVALID_CHANGES';
  end if;
  select * into v_row from public.hr_employee_records
    where organization_id=p_org and id=p_employee for update;
  if not found then raise exception 'HR_NOT_FOUND'; end if;
  if v_row.version <> p_version then raise exception 'HR_VERSION_CONFLICT'; end if;
  if v_row.status='inactive' then raise exception 'HR_INACTIVE_EMPLOYEE'; end if;
  for v_key in select jsonb_object_keys(p_changes) order by 1 loop
    if v_key not in ('code','fullName','email','jobTitle','department','team','startDate') then
      raise exception 'HR_INVALID_FIELD';
    end if;
    v_new := btrim(p_changes->>v_key);
    if v_key in ('code','fullName','email','jobTitle','startDate') and
      (v_new is null or v_new='') then raise exception 'HR_INVALID_FIELD'; end if;
    case v_key
      when 'code' then
        if v_new is distinct from v_row.employee_code then
          v_row.employee_code := v_new; v_changed := array_append(v_changed,v_key);
        end if;
      when 'fullName' then
        if v_new is distinct from v_row.full_name then
          v_row.full_name := v_new; v_changed := array_append(v_changed,v_key);
        end if;
      when 'email' then
        v_new := lower(v_new);
        if v_new is distinct from v_row.email then
          v_row.email := v_new; v_changed := array_append(v_changed,v_key);
        end if;
      when 'jobTitle' then
        if v_new is distinct from v_row.job_title then
          v_row.job_title := v_new; v_changed := array_append(v_changed,v_key);
        end if;
      when 'department' then
        v_new := nullif(v_new,'');
        if v_new is distinct from v_row.department then
          v_row.department := v_new; v_changed := array_append(v_changed,v_key);
        end if;
      when 'team' then
        v_new := nullif(v_new,'');
        if v_new is distinct from v_row.team then
          v_row.team := v_new; v_changed := array_append(v_changed,v_key);
        end if;
      when 'startDate' then
        if v_new !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}
        if v_date is distinct from v_row.start_date then
          v_row.start_date := v_date; v_changed := array_append(v_changed,v_key);
        end if;
    end case;
  end loop;
  if array_length(v_changed,1) is null then return v_row.version; end if;
  update public.hr_employee_records set
    employee_code=v_row.employee_code, full_name=v_row.full_name,
    email=v_row.email, job_title=v_row.job_title,
    department=v_row.department, team=v_row.team, start_date=v_row.start_date,
    version=version+1, updated_at=now()
  where organization_id=p_org and id=p_employee;
  insert into public.hr_employee_events
    (organization_id,employee_id,actor_id,action,data,version)
  values (p_org,p_employee,v_actor,'updated',
    jsonb_build_object('fields',v_changed),v_row.version+1);
  return v_row.version+1;
end $$;
revoke all on function public.hr_update_employee(uuid,uuid,integer,jsonb) from public,anon;
grant execute on function public.hr_update_employee(uuid,uuid,integer,jsonb) to authenticated;

-- HR creates durable *intents*, never Auth invitations or queued email claims.
-- A separate Identity-owned worker must accept/reject the handoff contract.
create function public.hr_request_invitation_intents(p_org uuid,p_employees uuid[])
returns table(employee_id uuid, email text, request_id uuid)
language plpgsql security definer set search_path='' as $$
declare
  v_employee public.hr_employee_records%rowtype;
  v_event uuid;
  v_intent uuid;
  v_actor uuid := auth.uid();
  v_seen integer := 0;
begin
  if not public.hr_can_administer(p_org) then raise exception 'HR_FORBIDDEN'; end if;
  if p_employees is null or cardinality(p_employees)<1 or cardinality(p_employees)>2000
    or (select count(distinct x) from unnest(p_employees) as x)<>cardinality(p_employees)
    or array_position(p_employees,null) is not null then
    raise exception 'HR_INVALID_INVITATION_BATCH';
  end if;
  perform 1 from public.organizations where id=p_org and active for update;
  if not found then raise exception 'HR_ORGANIZATION_UNAVAILABLE'; end if;
  for v_employee in
    select * from public.hr_employee_records
    where organization_id=p_org and id=any(p_employees) order by id for update
  loop
    if v_employee.status<>'pending' or v_employee.invitation_status<>'prepared' then
      raise exception 'HR_INVITATION_STATE';
    end if;
    update public.hr_employee_records set invitation_status='requested',
      version=version+1,updated_at=now()
    where organization_id=p_org and id=v_employee.id;
    insert into public.hr_employee_events
      (organization_id,employee_id,actor_id,action,data,version)
    values (p_org,v_employee.id,v_actor,'invitation_requested','{}'::jsonb,v_employee.version+1)
    returning id into v_event;
    insert into public.hr_invitation_intents
      (organization_id,employee_id,source_event_id)
    values (p_org,v_employee.id,v_event) returning id into v_intent;
    employee_id:=v_employee.id; email:=v_employee.email; request_id:=v_intent;
    v_seen:=v_seen+1;
    return next;
  end loop;
  if v_seen<>cardinality(p_employees) then
    raise exception 'HR_INVALID_INVITATION_BATCH';
  end if;
end $$;
revoke all on function public.hr_request_invitation_intents(uuid,uuid[]) from public,anon;
grant execute on function public.hr_request_invitation_intents(uuid,uuid[]) to authenticated;

commit;

      or v_code !~ '^[A-Za-z0-9][A-Za-z0-9._-]*$'
      or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
      or length(v_name) > 160 or length(v_job) > 120
      or length(v_code) > 40 or length(v_email) > 254
      or v_name = '' or v_job = '' then
      raise exception 'HR_INVALID_ROW';
    end if;
    -- Deliberately do not auto-link Auth identities: Identity owns verified acceptance.
    v_start := (v_row->>'startDate')::date;
    insert into public.hr_employee_records
      (organization_id, employee_code, full_name, email, job_title, department, team, start_date)
    values (p_org, v_code, v_name, v_email, v_job, v_department, v_team, v_start)
    returning id into v_id;
    insert into public.hr_employee_events
      (organization_id, employee_id, actor_id, action, data, version)
    values (p_org, v_id, v_actor, 'created', jsonb_build_object('source','bulk_import'), 1);
    v_ids := array_append(v_ids, v_id);
  end loop;
  return v_ids;
end $$;
revoke all on function public.hr_import_employees(uuid,jsonb) from public,anon;
grant execute on function public.hr_import_employees(uuid,jsonb) to authenticated;

-- Patch only owned HR fields, under optimistic concurrency and row lock.
-- Store which fields changed, not old/new values containing personal data.
create function public.hr_update_employee(
  p_org uuid, p_employee uuid, p_version integer, p_changes jsonb
) returns integer
language plpgsql security definer set search_path='' as $$
declare
  v_row public.hr_employee_records%rowtype;
  v_key text;
  v_changed text[] := '{}'::text[];
  v_new text;
  v_date date;
  v_actor uuid := auth.uid();
begin
  if not public.hr_can_administer(p_org) then raise exception 'HR_FORBIDDEN'; end if;
  if p_changes is null or jsonb_typeof(p_changes) <> 'object' then
    raise exception 'HR_INVALID_CHANGES';
  end if;
  select * into v_row from public.hr_employee_records
    where organization_id=p_org and id=p_employee for update;
  if not found then raise exception 'HR_NOT_FOUND'; end if;
  if v_row.version <> p_version then raise exception 'HR_VERSION_CONFLICT'; end if;
  if v_row.status='inactive' then raise exception 'HR_INACTIVE_EMPLOYEE'; end if;
  for v_key in select jsonb_object_keys(p_changes) order by 1 loop
    if v_key not in ('code','fullName','email','jobTitle','department','team','startDate') then
      raise exception 'HR_INVALID_FIELD';
    end if;
    v_new := btrim(p_changes->>v_key);
    if v_key in ('code','fullName','email','jobTitle','startDate') and
      (v_new is null or v_new='') then raise exception 'HR_INVALID_FIELD'; end if;
    case v_key
      when 'code' then
        if v_new is distinct from v_row.employee_code then
          v_row.employee_code := v_new; v_changed := array_append(v_changed,v_key);
        end if;
      when 'fullName' then
        if v_new is distinct from v_row.full_name then
          v_row.full_name := v_new; v_changed := array_append(v_changed,v_key);
        end if;
      when 'email' then
        v_new := lower(v_new);
        if v_new is distinct from v_row.email then
          v_row.email := v_new; v_changed := array_append(v_changed,v_key);
        end if;
      when 'jobTitle' then
        if v_new is distinct from v_row.job_title then
          v_row.job_title := v_new; v_changed := array_append(v_changed,v_key);
        end if;
      when 'department' then
        v_new := nullif(v_new,'');
        if v_new is distinct from v_row.department then
          v_row.department := v_new; v_changed := array_append(v_changed,v_key);
        end if;
      when 'team' then
        v_new := nullif(v_new,'');
        if v_new is distinct from v_row.team then
          v_row.team := v_new; v_changed := array_append(v_changed,v_key);
        end if;
      when 'startDate' then
        v_date := v_new::date;
        if v_date is distinct from v_row.start_date then
          v_row.start_date := v_date; v_changed := array_append(v_changed,v_key);
        end if;
    end case;
  end loop;
  if array_length(v_changed,1) is null then return v_row.version; end if;
  update public.hr_employee_records set
    employee_code=v_row.employee_code, full_name=v_row.full_name,
    email=v_row.email, job_title=v_row.job_title,
    department=v_row.department, team=v_row.team, start_date=v_row.start_date,
    version=version+1, updated_at=now()
  where organization_id=p_org and id=p_employee;
  insert into public.hr_employee_events
    (organization_id,employee_id,actor_id,action,data,version)
  values (p_org,p_employee,v_actor,'updated',
    jsonb_build_object('fields',v_changed),v_row.version+1);
  return v_row.version+1;
end $$;
revoke all on function public.hr_update_employee(uuid,uuid,integer,jsonb) from public,anon;
grant execute on function public.hr_update_employee(uuid,uuid,integer,jsonb) to authenticated;

-- HR creates durable *intents*, never Auth invitations or queued email claims.
-- A separate Identity-owned worker must accept/reject the handoff contract.
create function public.hr_request_invitation_intents(p_org uuid,p_employees uuid[])
returns table(employee_id uuid, email text, request_id uuid)
language plpgsql security definer set search_path='' as $$
declare
  v_employee public.hr_employee_records%rowtype;
  v_event uuid;
  v_intent uuid;
  v_actor uuid := auth.uid();
  v_seen integer := 0;
begin
  if not public.hr_can_administer(p_org) then raise exception 'HR_FORBIDDEN'; end if;
  if p_employees is null or cardinality(p_employees)<1 or cardinality(p_employees)>2000
    or cardinality(array(select distinct x from unnest(p_employees) x))<>cardinality(p_employees)
    or array_position(p_employees,null) is not null then
    raise exception 'HR_INVALID_INVITATION_BATCH';
  end if;
  perform 1 from public.organizations where id=p_org and active for update;
  if not found then raise exception 'HR_ORGANIZATION_UNAVAILABLE'; end if;
  for v_employee in
    select * from public.hr_employee_records
    where organization_id=p_org and id=any(p_employees) order by id for update
  loop
    if v_employee.status<>'pending' or v_employee.invitation_status<>'prepared' then
      raise exception 'HR_INVITATION_STATE';
    end if;
    update public.hr_employee_records set invitation_status='requested',
      version=version+1,updated_at=now()
    where organization_id=p_org and id=v_employee.id;
    insert into public.hr_employee_events
      (organization_id,employee_id,actor_id,action,data,version)
    values (p_org,v_employee.id,v_actor,'invitation_requested','{}'::jsonb,v_employee.version+1)
    returning id into v_event;
    insert into public.hr_invitation_intents
      (organization_id,employee_id,source_event_id)
    values (p_org,v_employee.id,v_event) returning id into v_intent;
    employee_id:=v_employee.id; email:=v_employee.email; request_id:=v_intent;
    v_seen:=v_seen+1;
    return next;
  end loop;
  if v_seen<>cardinality(p_employees) then
    raise exception 'HR_INVALID_INVITATION_BATCH';
  end if;
end $$;
revoke all on function public.hr_request_invitation_intents(uuid,uuid[]) from public,anon;
grant execute on function public.hr_request_invitation_intents(uuid,uuid[]) to authenticated;

commit;
 then
          raise exception 'HR_INVALID_DATE';
        end if;
        v_date := v_new::date;
        if v_date is distinct from v_row.start_date then
          v_row.start_date := v_date; v_changed := array_append(v_changed,v_key);
        end if;
    end case;
  end loop;
  if array_length(v_changed,1) is null then return v_row.version; end if;
  update public.hr_employee_records set
    employee_code=v_row.employee_code, full_name=v_row.full_name,
    email=v_row.email, job_title=v_row.job_title,
    department=v_row.department, team=v_row.team, start_date=v_row.start_date,
    version=version+1, updated_at=now()
  where organization_id=p_org and id=p_employee;
  insert into public.hr_employee_events
    (organization_id,employee_id,actor_id,action,data,version)
  values (p_org,p_employee,v_actor,'updated',
    jsonb_build_object('fields',v_changed),v_row.version+1);
  return v_row.version+1;
end $$;
revoke all on function public.hr_update_employee(uuid,uuid,integer,jsonb) from public,anon;
grant execute on function public.hr_update_employee(uuid,uuid,integer,jsonb) to authenticated;

-- HR creates durable *intents*, never Auth invitations or queued email claims.
-- A separate Identity-owned worker must accept/reject the handoff contract.
create function public.hr_request_invitation_intents(p_org uuid,p_employees uuid[])
returns table(employee_id uuid, email text, request_id uuid)
language plpgsql security definer set search_path='' as $$
declare
  v_employee public.hr_employee_records%rowtype;
  v_event uuid;
  v_intent uuid;
  v_actor uuid := auth.uid();
  v_seen integer := 0;
begin
  if not public.hr_can_administer(p_org) then raise exception 'HR_FORBIDDEN'; end if;
  if p_employees is null or cardinality(p_employees)<1 or cardinality(p_employees)>2000
    or cardinality(array(select distinct x from unnest(p_employees) x))<>cardinality(p_employees)
    or array_position(p_employees,null) is not null then
    raise exception 'HR_INVALID_INVITATION_BATCH';
  end if;
  perform 1 from public.organizations where id=p_org and active for update;
  if not found then raise exception 'HR_ORGANIZATION_UNAVAILABLE'; end if;
  for v_employee in
    select * from public.hr_employee_records
    where organization_id=p_org and id=any(p_employees) order by id for update
  loop
    if v_employee.status<>'pending' or v_employee.invitation_status<>'prepared' then
      raise exception 'HR_INVITATION_STATE';
    end if;
    update public.hr_employee_records set invitation_status='requested',
      version=version+1,updated_at=now()
    where organization_id=p_org and id=v_employee.id;
    insert into public.hr_employee_events
      (organization_id,employee_id,actor_id,action,data,version)
    values (p_org,v_employee.id,v_actor,'invitation_requested','{}'::jsonb,v_employee.version+1)
    returning id into v_event;
    insert into public.hr_invitation_intents
      (organization_id,employee_id,source_event_id)
    values (p_org,v_employee.id,v_event) returning id into v_intent;
    employee_id:=v_employee.id; email:=v_employee.email; request_id:=v_intent;
    v_seen:=v_seen+1;
    return next;
  end loop;
  if v_seen<>cardinality(p_employees) then
    raise exception 'HR_INVALID_INVITATION_BATCH';
  end if;
end $$;
revoke all on function public.hr_request_invitation_intents(uuid,uuid[]) from public,anon;
grant execute on function public.hr_request_invitation_intents(uuid,uuid[]) to authenticated;

commit;

      or v_code !~ '^[A-Za-z0-9][A-Za-z0-9._-]*$'
      or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
      or length(v_name) > 160 or length(v_job) > 120
      or length(v_code) > 40 or length(v_email) > 254
      or v_name = '' or v_job = '' then
      raise exception 'HR_INVALID_ROW';
    end if;
    -- Deliberately do not auto-link Auth identities: Identity owns verified acceptance.
    v_start := (v_row->>'startDate')::date;
    insert into public.hr_employee_records
      (organization_id, employee_code, full_name, email, job_title, department, team, start_date)
    values (p_org, v_code, v_name, v_email, v_job, v_department, v_team, v_start)
    returning id into v_id;
    insert into public.hr_employee_events
      (organization_id, employee_id, actor_id, action, data, version)
    values (p_org, v_id, v_actor, 'created', jsonb_build_object('source','bulk_import'), 1);
    v_ids := array_append(v_ids, v_id);
  end loop;
  return v_ids;
end $$;
revoke all on function public.hr_import_employees(uuid,jsonb) from public,anon;
grant execute on function public.hr_import_employees(uuid,jsonb) to authenticated;

-- Patch only owned HR fields, under optimistic concurrency and row lock.
-- Store which fields changed, not old/new values containing personal data.
create function public.hr_update_employee(
  p_org uuid, p_employee uuid, p_version integer, p_changes jsonb
) returns integer
language plpgsql security definer set search_path='' as $$
declare
  v_row public.hr_employee_records%rowtype;
  v_key text;
  v_changed text[] := '{}'::text[];
  v_new text;
  v_date date;
  v_actor uuid := auth.uid();
begin
  if not public.hr_can_administer(p_org) then raise exception 'HR_FORBIDDEN'; end if;
  if p_changes is null or jsonb_typeof(p_changes) <> 'object' then
    raise exception 'HR_INVALID_CHANGES';
  end if;
  select * into v_row from public.hr_employee_records
    where organization_id=p_org and id=p_employee for update;
  if not found then raise exception 'HR_NOT_FOUND'; end if;
  if v_row.version <> p_version then raise exception 'HR_VERSION_CONFLICT'; end if;
  if v_row.status='inactive' then raise exception 'HR_INACTIVE_EMPLOYEE'; end if;
  for v_key in select jsonb_object_keys(p_changes) order by 1 loop
    if v_key not in ('code','fullName','email','jobTitle','department','team','startDate') then
      raise exception 'HR_INVALID_FIELD';
    end if;
    v_new := btrim(p_changes->>v_key);
    if v_key in ('code','fullName','email','jobTitle','startDate') and
      (v_new is null or v_new='') then raise exception 'HR_INVALID_FIELD'; end if;
    case v_key
      when 'code' then
        if v_new is distinct from v_row.employee_code then
          v_row.employee_code := v_new; v_changed := array_append(v_changed,v_key);
        end if;
      when 'fullName' then
        if v_new is distinct from v_row.full_name then
          v_row.full_name := v_new; v_changed := array_append(v_changed,v_key);
        end if;
      when 'email' then
        v_new := lower(v_new);
        if v_new is distinct from v_row.email then
          v_row.email := v_new; v_changed := array_append(v_changed,v_key);
        end if;
      when 'jobTitle' then
        if v_new is distinct from v_row.job_title then
          v_row.job_title := v_new; v_changed := array_append(v_changed,v_key);
        end if;
      when 'department' then
        v_new := nullif(v_new,'');
        if v_new is distinct from v_row.department then
          v_row.department := v_new; v_changed := array_append(v_changed,v_key);
        end if;
      when 'team' then
        v_new := nullif(v_new,'');
        if v_new is distinct from v_row.team then
          v_row.team := v_new; v_changed := array_append(v_changed,v_key);
        end if;
      when 'startDate' then
        v_date := v_new::date;
        if v_date is distinct from v_row.start_date then
          v_row.start_date := v_date; v_changed := array_append(v_changed,v_key);
        end if;
    end case;
  end loop;
  if array_length(v_changed,1) is null then return v_row.version; end if;
  update public.hr_employee_records set
    employee_code=v_row.employee_code, full_name=v_row.full_name,
    email=v_row.email, job_title=v_row.job_title,
    department=v_row.department, team=v_row.team, start_date=v_row.start_date,
    version=version+1, updated_at=now()
  where organization_id=p_org and id=p_employee;
  insert into public.hr_employee_events
    (organization_id,employee_id,actor_id,action,data,version)
  values (p_org,p_employee,v_actor,'updated',
    jsonb_build_object('fields',v_changed),v_row.version+1);
  return v_row.version+1;
end $$;
revoke all on function public.hr_update_employee(uuid,uuid,integer,jsonb) from public,anon;
grant execute on function public.hr_update_employee(uuid,uuid,integer,jsonb) to authenticated;

-- HR creates durable *intents*, never Auth invitations or queued email claims.
-- A separate Identity-owned worker must accept/reject the handoff contract.
create function public.hr_request_invitation_intents(p_org uuid,p_employees uuid[])
returns table(employee_id uuid, email text, request_id uuid)
language plpgsql security definer set search_path='' as $$
declare
  v_employee public.hr_employee_records%rowtype;
  v_event uuid;
  v_intent uuid;
  v_actor uuid := auth.uid();
  v_seen integer := 0;
begin
  if not public.hr_can_administer(p_org) then raise exception 'HR_FORBIDDEN'; end if;
  if p_employees is null or cardinality(p_employees)<1 or cardinality(p_employees)>2000
    or cardinality(array(select distinct x from unnest(p_employees) x))<>cardinality(p_employees)
    or array_position(p_employees,null) is not null then
    raise exception 'HR_INVALID_INVITATION_BATCH';
  end if;
  perform 1 from public.organizations where id=p_org and active for update;
  if not found then raise exception 'HR_ORGANIZATION_UNAVAILABLE'; end if;
  for v_employee in
    select * from public.hr_employee_records
    where organization_id=p_org and id=any(p_employees) order by id for update
  loop
    if v_employee.status<>'pending' or v_employee.invitation_status<>'prepared' then
      raise exception 'HR_INVITATION_STATE';
    end if;
    update public.hr_employee_records set invitation_status='requested',
      version=version+1,updated_at=now()
    where organization_id=p_org and id=v_employee.id;
    insert into public.hr_employee_events
      (organization_id,employee_id,actor_id,action,data,version)
    values (p_org,v_employee.id,v_actor,'invitation_requested','{}'::jsonb,v_employee.version+1)
    returning id into v_event;
    insert into public.hr_invitation_intents
      (organization_id,employee_id,source_event_id)
    values (p_org,v_employee.id,v_event) returning id into v_intent;
    employee_id:=v_employee.id; email:=v_employee.email; request_id:=v_intent;
    v_seen:=v_seen+1;
    return next;
  end loop;
  if v_seen<>cardinality(p_employees) then
    raise exception 'HR_INVALID_INVITATION_BATCH';
  end if;
end $$;
revoke all on function public.hr_request_invitation_intents(uuid,uuid[]) from public,anon;
grant execute on function public.hr_request_invitation_intents(uuid,uuid[]) to authenticated;


-- Aggregates across the complete tenant roster and movement ledger. No inferred
-- license charges or financial calculations are returned.
create function public.hr_employee_summary(p_org uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
  v_people jsonb;
  v_movements jsonb;
  v_departments jsonb;
begin
  if not public.hr_can_administer(p_org) then raise exception 'HR_FORBIDDEN'; end if;
  select jsonb_build_object(
    'total',count(*),
    'pending',count(*) filter(where status='pending'),
    'active',count(*) filter(where status='active'),
    'inactive',count(*) filter(where status='inactive'),
    'invitationRequests',count(*) filter(where invitation_status='requested'),
    'licenseReleaseAtRenewal',count(*) filter(where license_release_on_renewal)
  ) into v_people from public.hr_employee_records where organization_id=p_org;
  select coalesce(jsonb_object_agg(t.action,t.total),'{}'::jsonb)
    into v_movements from (
      select action,count(*) as total from public.hr_employee_events
      where organization_id=p_org group by action
    ) t;
  select coalesce(jsonb_object_agg(t.department,t.total),'{}'::jsonb)
    into v_departments from (
      select coalesce(department,'Sin departamento') as department,count(*) as total
      from public.hr_employee_records where organization_id=p_org
      group by coalesce(department,'Sin departamento')
    ) t;
  return jsonb_build_object(
    'people',v_people,'movements',v_movements,'departments',v_departments
  );
end $$;
revoke all on function public.hr_employee_summary(uuid) from public,anon;
grant execute on function public.hr_employee_summary(uuid) to authenticated;

commit;
