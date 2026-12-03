begin;

create table public.service360_sla_escalation_rules (
  organization_id uuid not null,
  department_id uuid not null,
  priority text not null check (priority in ('low','normal','high','urgent')),
  supervisor_id uuid not null,
  grace_minutes integer not null check (grace_minutes between 0 and 10080),
  enabled boolean not null default true,
  primary key (organization_id,department_id,priority),
  foreign key (organization_id,department_id) references public.service360_departments(organization_id,id)
);
alter table public.service360_sla_escalation_rules enable row level security;
revoke all on public.service360_sla_escalation_rules from public,anon,authenticated,service_role;
grant select on public.service360_sla_escalation_rules to authenticated;
create policy service360_sla_escalation_config_read on public.service360_sla_escalation_rules for select to authenticated
  using (codezero_private.service360_can(organization_id,'configure'));

create unique index service360_sla_escalation_once_idx on public.service360_audit(organization_id,ticket_id)
  where entity='service360_sla_escalation';

create function codezero_private.service360_escalation_supervisor(p_org uuid,p_user uuid)
returns boolean language sql stable set search_path='' as $$
  select exists(select 1 from public.service360_staff s
    where (s.organization_id,s.user_id)=(p_org,p_user) and s.role='supervisor')
    and codezero_private.org_module_access(p_org,p_user,'service_360')
$$;

create function codezero_private.service360_set_escalation_rule(
  p_org uuid,p_department uuid,p_priority text,p_supervisor uuid,p_minutes integer,p_enabled boolean
) returns text language plpgsql security definer set search_path='' as $$
begin
  if not codezero_private.service360_can(p_org,'configure') then
    raise exception using errcode='42501',message='SERVICE360_ESCALATION_FORBIDDEN';
  end if;
  if p_priority is null or p_priority not in ('low','normal','high','urgent') or p_enabled is null
    or not exists (select 1 from public.service360_departments where (organization_id,id)=(p_org,p_department))
  then return 'invalid'; end if;

  if p_enabled then
    if p_minutes is null or p_minutes not between 0 and 10080
      or codezero_private.service360_escalation_supervisor(p_org,p_supervisor) is not true
    then return 'invalid'; end if;
    insert into public.service360_sla_escalation_rules as r(organization_id,department_id,priority,supervisor_id,grace_minutes)
    values(p_org,p_department,p_priority,p_supervisor,p_minutes)
    on conflict (organization_id,department_id,priority) do update
      set supervisor_id=excluded.supervisor_id,grace_minutes=excluded.grace_minutes,enabled=true
      where (r.supervisor_id,r.grace_minutes,r.enabled) is distinct from (excluded.supervisor_id,excluded.grace_minutes,true);
  else
    update public.service360_sla_escalation_rules r set enabled=false
    where (r.organization_id,r.department_id,r.priority)=(p_org,p_department,p_priority) and r.enabled;
  end if;
  if found then
    insert into public.service360_audit(organization_id,entity,entity_id,action,actor_id,changes)
    values(p_org,'service360_sla_escalation_rule',p_department::text||':'||p_priority,'UPDATE',auth.uid(),
      jsonb_strip_nulls(jsonb_build_object('enabled',p_enabled,'supervisor_id',case when p_enabled then p_supervisor end,
        'grace_minutes',case when p_enabled then p_minutes end)));
  end if;
  return 'saved';
end
$$;

create function public.service360_set_escalation_rule(
  p_org uuid,p_department uuid,p_priority text,p_supervisor uuid,p_minutes integer,p_enabled boolean
) returns text language sql security invoker set search_path='' as $$
  select codezero_private.service360_set_escalation_rule($1,$2,$3,$4,$5,$6)
$$;

create function codezero_private.service360_emit_sla_escalations(p_org uuid default null)
returns integer language sql volatile set search_path='' as $$
  with candidates as materialized (
    select t.organization_id,t.id,t.resolution_due_at,r.department_id,r.priority,r.supervisor_id,r.grace_minutes
    from public.service360_tickets t
    join public.organizations o on o.id=t.organization_id and o.active
    join public.service360_sla_escalation_rules r
      on (r.organization_id,r.department_id,r.priority)=(t.organization_id,t.department_id,t.priority) and r.enabled
    where (p_org is null or t.organization_id=p_org)
      and t.status in ('open','pending') and t.resolution_due_at<=statement_timestamp()
      and t.resolution_due_at+make_interval(mins=>r.grace_minutes)<=statement_timestamp()
      and not exists (select 1 from public.platform_internal_organizations i
        where i.organization_id=t.organization_id and i.internal_key='garciloga_platform')
      and not exists (select 1 from public.service360_audit a
        where (a.organization_id,a.ticket_id)=(t.organization_id,t.id) and a.entity='service360_sla_escalation')
      and codezero_private.service360_escalation_supervisor(t.organization_id,r.supervisor_id)
    order by t.resolution_due_at,t.organization_id,t.id
    limit 200 for update of t skip locked for share of r skip locked
  ), inserted as (
    insert into public.service360_audit(organization_id,entity,entity_id,ticket_id,action,actor_id,changes)
    select c.organization_id,'service360_sla_escalation','raised',c.id,'INSERT',auth.uid(),
      jsonb_build_object('supervisor_id',c.supervisor_id,'department_id',c.department_id,'priority',c.priority,
        'due_at',c.resolution_due_at,'grace_minutes',c.grace_minutes)
    from candidates c on conflict (organization_id,ticket_id) where entity='service360_sla_escalation' do nothing
    returning 1
  )
  select count(*)::integer from inserted
$$;

create function public.service360_escalated_tickets(p_org uuid)
returns table(ticket_id uuid,subject text,priority text,due_at timestamptz,recorded_at timestamptz,supervisor_name text,mine boolean)
language plpgsql stable security invoker set search_path='' as $$
begin
  if not codezero_private.service360_can(p_org,'supervise') then
    raise exception using errcode='42501',message='SERVICE360_ESCALATION_FORBIDDEN';
  end if;
  return query
    with options as materialized (select * from public.service360_assignment_options(p_org))
    select t.id,t.subject,t.priority,t.resolution_due_at,a.created_at,o.display_name,
      (a.changes->>'supervisor_id')::uuid=auth.uid()
    from public.service360_audit a
    join public.service360_tickets t on (t.organization_id,t.id)=(a.organization_id,a.ticket_id)
    left join options o on o.user_id=(a.changes->>'supervisor_id')::uuid
    where a.organization_id=p_org and a.entity='service360_sla_escalation' and t.status in ('open','pending')
    order by 7 desc,t.resolution_due_at,t.id limit 50;
end
$$;

create or replace function codezero_private.service360_refresh_sla_alerts(p_org uuid)
returns integer language plpgsql security definer set search_path='' as $$
declare alerts integer;
begin
  if not codezero_private.service360_can(p_org,'supervise') then
    raise exception using errcode='42501',message='SERVICE360_SLA_ALERT_FORBIDDEN';
  end if;
  insert into public.api_rate_limits(bucket_key,bucket_start,request_count)
    values('service360:sla-refresh:'||p_org::text,date_trunc('minute',statement_timestamp()),1)
    on conflict do nothing;
  if not found then return null; end if;
  alerts:=codezero_private.service360_emit_sla_alerts(p_org);
  return alerts+codezero_private.service360_emit_sla_escalations(p_org);
end
$$;

revoke all on function codezero_private.service360_escalation_supervisor(uuid,uuid),
  codezero_private.service360_emit_sla_escalations(uuid),
  codezero_private.service360_set_escalation_rule(uuid,uuid,text,uuid,integer,boolean),
  public.service360_set_escalation_rule(uuid,uuid,text,uuid,integer,boolean),
  public.service360_escalated_tickets(uuid) from public,anon,authenticated,service_role;
grant execute on function codezero_private.service360_set_escalation_rule(uuid,uuid,text,uuid,integer,boolean),
  public.service360_set_escalation_rule(uuid,uuid,text,uuid,integer,boolean),
  public.service360_escalated_tickets(uuid) to authenticated;

do $$
begin
  if exists(select 1 from pg_extension where extname='pg_cron') then
    perform cron.schedule('garciloga-service360-sla-alerts','*/5 * * * *',
      'select codezero_private.service360_emit_sla_alerts(); select codezero_private.service360_emit_sla_escalations();');
  end if;
end
$$;

commit;
