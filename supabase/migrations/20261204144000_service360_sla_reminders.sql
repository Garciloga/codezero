begin;

alter table public.service360_automation_rules
  drop constraint service360_automation_rules_action_check,
  add constraint service360_automation_rules_action_check check (action in ('set_priority','review','reminder')),
  add constraint service360_automation_reminder_event check (action<>'reminder' or event in ('sla_due_soon','sla_overdue'));

create unique index service360_automation_reminder_ack_once on public.service360_audit(organization_id,ticket_id,entity_id)
  where entity='service360_automation_reminder_ack';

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
    or p_action is null or p_action not in ('set_priority','review','reminder')
    or (p_action='reminder' and p_event not in ('sla_due_soon','sla_overdue'))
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

create function public.service360_automation_reminders(p_org uuid)
returns table(ticket_id uuid,subject text,event text,rule_name text,due_at timestamptz)
language plpgsql stable security invoker set search_path='' as $$
begin
  if not codezero_private.service360_can(p_org,'supervise') then
    raise exception using errcode='42501',message='SERVICE360_AUTOMATION_FORBIDDEN';
  end if;
  return query
    select t.id,t.subject,r.entity_id,r.changes->>'rule_name',t.resolution_due_at
    from public.service360_audit r
    join public.service360_tickets t on (t.organization_id,t.id)=(r.organization_id,r.ticket_id)
    where r.organization_id=p_org and r.entity='service360_automation_run'
      and r.changes->>'action'='reminder' and t.status in ('open','pending')
      and not exists(select 1 from public.service360_audit a
        where (a.organization_id,a.ticket_id,a.entity_id)=(r.organization_id,r.ticket_id,r.entity_id)
          and a.entity='service360_automation_reminder_ack')
    order by t.resolution_due_at,r.id limit 50;
end
$$;

create function codezero_private.service360_ack_automation_reminder(p_org uuid,p_ticket uuid,p_event text)
returns text language plpgsql security definer set search_path='' as $$
begin
  if not codezero_private.service360_can(p_org,'supervise') then
    raise exception using errcode='42501',message='SERVICE360_AUTOMATION_FORBIDDEN';
  end if;
  if p_event is null or p_event not in ('sla_due_soon','sla_overdue') or not exists (
    select 1 from public.service360_audit r where (r.organization_id,r.ticket_id,r.entity_id)=(p_org,p_ticket,p_event)
      and r.entity='service360_automation_run' and r.changes->>'action'='reminder'
  ) then return 'invalid'; end if;
  insert into public.service360_audit(organization_id,entity,entity_id,ticket_id,action,actor_id,changes)
  values(p_org,'service360_automation_reminder_ack',p_event,p_ticket,'INSERT',auth.uid(),jsonb_build_object('event',p_event))
  on conflict (organization_id,ticket_id,entity_id) where entity='service360_automation_reminder_ack' do nothing;
  return 'saved';
end
$$;

create function public.service360_ack_automation_reminder(p_org uuid,p_ticket uuid,p_event text)
returns text language sql security invoker set search_path='' as $$
  select codezero_private.service360_ack_automation_reminder($1,$2,$3)
$$;

revoke all on function public.service360_automation_reminders(uuid),
  codezero_private.service360_ack_automation_reminder(uuid,uuid,text),
  public.service360_ack_automation_reminder(uuid,uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.service360_automation_reminders(uuid),
  codezero_private.service360_ack_automation_reminder(uuid,uuid,text),
  public.service360_ack_automation_reminder(uuid,uuid,text) to authenticated;

commit;
