begin;

create table public.service360_automation_rules (
  organization_id uuid not null references public.organizations(id),
  id uuid not null default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  event text not null check (event in ('created','reopened')),
  department_id uuid,
  match_priority text check (match_priority in ('low','normal','high','urgent')),
  action text not null check (action in ('set_priority','review')),
  target_priority text check (target_priority in ('low','normal','high','urgent')),
  enabled boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (organization_id,id),
  foreign key (organization_id,department_id) references public.service360_departments(organization_id,id),
  check ((action='set_priority')=(target_priority is not null))
);
create unique index service360_automation_name_idx
  on public.service360_automation_rules(organization_id,lower(btrim(name)));
create index service360_automation_active_idx
  on public.service360_automation_rules(organization_id,event,created_at,id) where enabled;
alter table public.service360_automation_rules enable row level security;
revoke all on public.service360_automation_rules from public,anon,authenticated,service_role;
grant select on public.service360_automation_rules to authenticated;
create policy service360_automation_rule_read on public.service360_automation_rules for select to authenticated
  using (codezero_private.service360_can(organization_id,'configure'));

create unique index service360_automation_run_once_idx on public.service360_audit(organization_id,ticket_id,entity_id)
  where entity='service360_automation_run';

create function codezero_private.service360_create_automation(
  p_org uuid,p_name text,p_event text,p_department uuid,p_match_priority text,p_action text,p_target_priority text
) returns text language plpgsql security definer set search_path='' as $$
declare rule_id uuid;
begin
  if not codezero_private.service360_can(p_org,'configure') then
    raise exception using errcode='42501',message='SERVICE360_AUTOMATION_FORBIDDEN';
  end if;
  if coalesce(char_length(btrim(p_name)),0) not between 1 and 80
    or p_event is null or p_event not in ('created','reopened')
    or p_action is null or p_action not in ('set_priority','review')
    or ((p_action='set_priority')<>(p_target_priority is not null))
    or (p_match_priority is not null and p_match_priority not in ('low','normal','high','urgent'))
    or (p_target_priority is not null and p_target_priority not in ('low','normal','high','urgent'))
    or (p_department is not null and not exists(
      select 1 from public.service360_departments where (organization_id,id)=(p_org,p_department)))
  then return 'invalid'; end if;

  insert into public.service360_automation_rules(organization_id,name,event,department_id,match_priority,action,target_priority)
  values(p_org,btrim(p_name),p_event,p_department,p_match_priority,p_action,p_target_priority)
  on conflict (organization_id,lower(btrim(name))) do nothing returning id into rule_id;
  if not found then return 'duplicate'; end if;
  insert into public.service360_audit(organization_id,entity,entity_id,action,actor_id,changes)
  values(p_org,'service360_automation_rule',rule_id::text,'INSERT',auth.uid(),jsonb_build_object('enabled',false));
  return 'saved';
end
$$;

create function public.service360_create_automation(
  p_org uuid,p_name text,p_event text,p_department uuid,p_match_priority text,p_action text,p_target_priority text
) returns text language sql security invoker set search_path='' as $$
  select codezero_private.service360_create_automation($1,$2,$3,$4,$5,$6,$7)
$$;

create function codezero_private.service360_toggle_automation(p_org uuid,p_rule uuid,p_enabled boolean)
returns text language plpgsql security definer set search_path='' as $$
begin
  if not codezero_private.service360_can(p_org,'configure') then
    raise exception using errcode='42501',message='SERVICE360_AUTOMATION_FORBIDDEN';
  end if;
  if p_enabled is null or not exists (
    select 1 from public.service360_automation_rules where (organization_id,id)=(p_org,p_rule)
  ) then return 'invalid'; end if;
  update public.service360_automation_rules set enabled=p_enabled
  where (organization_id,id)=(p_org,p_rule) and enabled is distinct from p_enabled;
  if found then
    insert into public.service360_audit(organization_id,entity,entity_id,action,actor_id,changes)
    values(p_org,'service360_automation_rule',p_rule::text,'UPDATE',auth.uid(),jsonb_build_object('enabled',p_enabled));
  end if;
  return 'saved';
end
$$;

create function public.service360_toggle_automation(p_org uuid,p_rule uuid,p_enabled boolean)
returns text language sql security invoker set search_path='' as $$
  select codezero_private.service360_toggle_automation($1,$2,$3)
$$;

create function public.service360_preview_automation(p_org uuid,p_department uuid,p_match_priority text)
returns bigint language plpgsql stable security invoker set search_path='' as $$
begin
  if not codezero_private.service360_can(p_org,'configure') then
    raise exception using errcode='42501',message='SERVICE360_AUTOMATION_FORBIDDEN';
  end if;
  if (p_match_priority is not null and p_match_priority not in ('low','normal','high','urgent'))
    or (p_department is not null and not exists(
      select 1 from public.service360_departments where (organization_id,id)=(p_org,p_department)))
  then return null; end if;
  return (select count(*) from public.service360_tickets t where t.organization_id=p_org and t.status in ('open','pending')
    and (p_department is null or t.department_id=p_department) and (p_match_priority is null or t.priority=p_match_priority));
end
$$;

create function codezero_private.service360_apply_automation()
returns trigger language plpgsql security definer set search_path='' as $$
declare rule public.service360_automation_rules%rowtype; event_type text; event_key text;
begin
  if tg_op='INSERT' then
    event_type:='created'; event_key:='created';
  elsif old.status in ('resolved','closed') and new.status in ('open','pending') then
    event_type:='reopened'; event_key:='reopened:'||(old.revision+1);
  else
    return new;
  end if;

  select r.* into rule from public.service360_automation_rules r
  where r.organization_id=new.organization_id and r.event=event_type and r.enabled
    and (r.department_id is null or r.department_id=new.department_id)
    and (r.match_priority is null or r.match_priority=new.priority)
  order by (r.department_id is not null) desc,(r.match_priority is not null) desc,r.created_at,r.id
  limit 1 for share of r;
  if not found then return new; end if;

  if not exists (select 1 from public.organization_module_entitlements e
    join public.organizations o on o.id=e.organization_id and o.active
    where e.organization_id=new.organization_id and e.entitlement_key='service_360'
      and e.active and e.valid_until>statement_timestamp()
      and not exists(select 1 from public.platform_internal_organizations i
        where i.organization_id=e.organization_id and i.internal_key='garciloga_platform'))
  then return new; end if;

  insert into public.service360_audit(organization_id,entity,entity_id,ticket_id,action,actor_id,changes)
  values(new.organization_id,'service360_automation_run',event_key,new.id,'INSERT',auth.uid(),
    jsonb_strip_nulls(jsonb_build_object('rule_id',rule.id,'rule_name',rule.name,'event',event_type,
      'action',rule.action,'prior_priority',new.priority,'target_priority',rule.target_priority)))
  on conflict (organization_id,ticket_id,entity_id) where entity='service360_automation_run' do nothing;
  if found and rule.action='set_priority' then new.priority:=rule.target_priority; end if;
  return new;
end
$$;

-- Run after write authorization and before the revision and original SLA are recorded.
create trigger service360_ticket_automation before insert or update of status on public.service360_tickets
for each row execute function codezero_private.service360_apply_automation();

create function public.service360_recent_automation_runs(p_org uuid)
returns table(ticket_id uuid,subject text,rule_name text,event text,executed_action text,target_priority text,recorded_at timestamptz)
language plpgsql stable security invoker set search_path='' as $$
begin
  if not codezero_private.service360_can(p_org,'supervise') then
    raise exception using errcode='42501',message='SERVICE360_AUTOMATION_FORBIDDEN';
  end if;
  return query
    select t.id,t.subject,a.changes->>'rule_name',a.changes->>'event',a.changes->>'action',
      a.changes->>'target_priority',a.created_at
    from public.service360_audit a
    join public.service360_tickets t on (t.organization_id,t.id)=(a.organization_id,a.ticket_id)
    where a.organization_id=p_org and a.entity='service360_automation_run'
    order by a.id desc limit 50;
end
$$;

revoke all on function codezero_private.service360_apply_automation(),
  codezero_private.service360_create_automation(uuid,text,text,uuid,text,text,text),
  public.service360_create_automation(uuid,text,text,uuid,text,text,text),
  codezero_private.service360_toggle_automation(uuid,uuid,boolean),public.service360_toggle_automation(uuid,uuid,boolean),
  public.service360_preview_automation(uuid,uuid,text),public.service360_recent_automation_runs(uuid)
  from public,anon,authenticated,service_role;
grant execute on function codezero_private.service360_create_automation(uuid,text,text,uuid,text,text,text),
  public.service360_create_automation(uuid,text,text,uuid,text,text,text),
  codezero_private.service360_toggle_automation(uuid,uuid,boolean),public.service360_toggle_automation(uuid,uuid,boolean),
  public.service360_preview_automation(uuid,uuid,text),public.service360_recent_automation_runs(uuid) to authenticated;

commit;
