begin;

alter table public.service360_automation_rules
  drop constraint service360_automation_rules_event_check,
  add constraint service360_automation_rules_event_check
    check (event in ('created','reopened','sla_due_soon','sla_overdue'));

create or replace function codezero_private.service360_create_automation(
  p_org uuid,p_name text,p_event text,p_department uuid,p_match_priority text,p_action text,p_target_priority text
) returns text language plpgsql security definer set search_path='' as $$
declare rule_id uuid;
begin
  if not codezero_private.service360_can(p_org,'configure') then
    raise exception using errcode='42501',message='SERVICE360_AUTOMATION_FORBIDDEN';
  end if;
  if coalesce(char_length(btrim(p_name)),0) not between 1 and 80
    or p_event is null or p_event not in ('created','reopened','sla_due_soon','sla_overdue')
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

create function public.service360_preview_automation(
  p_org uuid,p_department uuid,p_match_priority text,p_event text
) returns bigint language plpgsql stable security invoker set search_path='' as $$
begin
  if not codezero_private.service360_can(p_org,'configure') then
    raise exception using errcode='42501',message='SERVICE360_AUTOMATION_FORBIDDEN';
  end if;
  if p_event in ('created','reopened') then
    return public.service360_preview_automation(p_org,p_department,p_match_priority);
  end if;
  if p_event is null or p_event not in ('sla_due_soon','sla_overdue')
    or (p_match_priority is not null and p_match_priority not in ('low','normal','high','urgent'))
    or (p_department is not null and not exists(
      select 1 from public.service360_departments where (organization_id,id)=(p_org,p_department)))
  then return null; end if;

  return (select count(*) from public.service360_tickets t
    where t.organization_id=p_org and t.status in ('open','pending')
      and t.resolution_due_at<=statement_timestamp()+interval '30 minutes'
      and (t.resolution_due_at<=statement_timestamp())=(p_event='sla_overdue')
      and (p_department is null or t.department_id=p_department)
      and (p_match_priority is null or t.priority=p_match_priority)
      and not exists (select 1 from public.service360_audit a
        where (a.organization_id,a.ticket_id,a.entity_id)=(t.organization_id,t.id,p_event)
          and a.entity='service360_automation_run'));
end
$$;

-- Only new, trusted execution receipts can make scheduled ticket changes. The
-- normal ticket update still records the revision and leaves the SLA intact.
create function codezero_private.service360_apply_sla_automation()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  update public.service360_tickets t set priority=new.changes->>'target_priority'
  where (t.organization_id,t.id)=(new.organization_id,new.ticket_id)
    and t.status in ('open','pending') and t.resolution_due_at=(new.changes->>'due_at')::timestamptz
    and t.priority is distinct from new.changes->>'target_priority';
  return null;
end
$$;

create trigger service360_apply_sla_automation after insert on public.service360_audit
for each row when (new.entity='service360_automation_run'
  and new.entity_id in ('sla_due_soon','sla_overdue')
  and new.changes->>'action'='set_priority')
execute function codezero_private.service360_apply_sla_automation();

create function codezero_private.service360_emit_sla_automations(p_org uuid default null)
returns integer language sql volatile set search_path='' as $$
  with candidates as materialized (
    select t.organization_id,t.id,t.resolution_due_at,t.priority,phase.event,r.id as rule_id,r.name,r.action,r.target_priority
    from public.service360_tickets t
    join public.organizations o on o.id=t.organization_id and o.active
    cross join lateral (select case when t.resolution_due_at<=statement_timestamp()
      then 'sla_overdue' else 'sla_due_soon' end as event) phase
    cross join lateral (
      select rule.id,rule.name,rule.action,rule.target_priority from public.service360_automation_rules rule
      where rule.organization_id=t.organization_id and rule.event=phase.event and rule.enabled
        and (rule.department_id is null or rule.department_id=t.department_id)
        and (rule.match_priority is null or rule.match_priority=t.priority)
      order by (rule.department_id is not null) desc,(rule.match_priority is not null) desc,rule.created_at,rule.id
      limit 1 for share of rule
    ) r
    where (p_org is null or t.organization_id=p_org)
      and t.status in ('open','pending') and t.resolution_due_at<=statement_timestamp()+interval '30 minutes'
      and exists (select 1 from public.organization_module_entitlements e
        where e.organization_id=t.organization_id and e.entitlement_key='service_360'
          and e.active and e.valid_until>statement_timestamp())
      and not exists (select 1 from public.platform_internal_organizations i
        where i.organization_id=t.organization_id and i.internal_key='garciloga_platform')
      and not exists (select 1 from public.service360_audit a
        where (a.organization_id,a.ticket_id,a.entity_id)=(t.organization_id,t.id,phase.event)
          and a.entity='service360_automation_run')
    order by t.resolution_due_at,t.organization_id,t.id
    limit 200 for update of t skip locked
  ), inserted as (
    insert into public.service360_audit(organization_id,entity,entity_id,ticket_id,action,actor_id,changes)
    select c.organization_id,'service360_automation_run',c.event,c.id,'INSERT',auth.uid(),
      jsonb_strip_nulls(jsonb_build_object('rule_id',c.rule_id,'rule_name',c.name,'event',c.event,
        'action',c.action,'prior_priority',c.priority,'target_priority',c.target_priority,'due_at',c.resolution_due_at))
    from candidates c
    on conflict (organization_id,ticket_id,entity_id) where entity='service360_automation_run' do nothing
    returning 1
  )
  select count(*)::integer from inserted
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
  alerts:=alerts+codezero_private.service360_emit_sla_escalations(p_org);
  return alerts+codezero_private.service360_emit_sla_automations(p_org);
end
$$;

revoke all on function public.service360_preview_automation(uuid,uuid,text,text),
  codezero_private.service360_apply_sla_automation(),codezero_private.service360_emit_sla_automations(uuid)
  from public,anon,authenticated,service_role;
grant execute on function public.service360_preview_automation(uuid,uuid,text,text) to authenticated;

do $$
begin
  if exists(select 1 from pg_extension where extname='pg_cron') then
    perform cron.schedule('garciloga-service360-sla-alerts','*/5 * * * *',
      'select codezero_private.service360_emit_sla_alerts(); select codezero_private.service360_emit_sla_escalations(); select codezero_private.service360_emit_sla_automations();');
  end if;
end
$$;

commit;
