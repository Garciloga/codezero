begin;

alter table public.service360_routing_settings
  add column availability_source text not null default 'manual'
  check (availability_source in ('manual','shift','attendance','presence'));

create function codezero_private.service360_workforce_enabled(p_org uuid)
returns boolean language sql stable set search_path='' as $$
  select exists (
    select 1 from public.organization_module_entitlements e
    where e.organization_id=p_org and e.entitlement_key='time_tracking'
      and e.active and e.valid_until>statement_timestamp()
  )
$$;

-- Closing the shift, entering a break, and loss of entitlement take effect on
-- the next routing decision. Only the final availability bit leaves this code.
create function codezero_private.service360_available_for_routing(
  p_org uuid,p_agent uuid,p_source text,p_manual_until timestamptz,p_now timestamptz
) returns boolean language sql stable set search_path='' as $$
  select case
    when p_source='manual' then coalesce(p_manual_until>p_now,false)
    when p_source not in ('shift','attendance','presence') or p_source is null then false
    else codezero_private.service360_workforce_enabled(p_org)
      and codezero_private.org_module_access(p_org,p_agent,'time_tracking')
      and exists (
        select 1
        from public.tt_employees e
        join public.tt_shifts_scheduled sh on (sh.organization_id,sh.employee_id)=(e.organization_id,e.id)
        where (e.organization_id,e.user_id)=(p_org,p_agent) and e.active
          and sh.status in ('SCHEDULED','COVERED') and sh.start_utc<=p_now and p_now<sh.end_utc
          and (p_source='shift' or exists (
            select 1 from public.tt_work_sessions ws
            where (ws.organization_id,ws.employee_id,ws.scheduled_shift_id)=(e.organization_id,e.id,sh.id)
              and ws.state='WORKING' and ws.clock_in_utc<=p_now and ws.clock_out_utc is null
              and not ws.requires_review and not ws.hr_review_blocked
              and (p_source='attendance' or exists (
                select 1 from public.tt_time_punches_raw p
                join public.tt_presence_shield_evidence v
                  on (v.organization_id,v.employee_id,v.client_punch_id)=(p.organization_id,p.employee_id,p.client_punch_id)
                where (p.organization_id,p.employee_id,p.work_session_id)=(ws.organization_id,ws.employee_id,ws.id)
                  and p.punch_type='CLOCK_IN' and p.verdict='ACCEPTED' and p.source in ('DEVICE','KIOSK')
                  and p.recorded_at_utc=ws.clock_in_utc and v.recorded_at_utc=p.recorded_at_utc
                  and v.result='VERIFIED'
              ))
          ))
      )
  end
$$;

create function codezero_private.service360_set_availability_source(p_org uuid,p_source text)
returns text language plpgsql security definer set search_path='' as $$
begin
  if not codezero_private.service360_can(p_org,'configure') then
    raise exception using errcode='42501',message='SERVICE360_WORKFORCE_FORBIDDEN';
  end if;
  if p_source is null or p_source not in ('manual','shift','attendance','presence')
    or (p_source<>'manual' and not codezero_private.service360_workforce_enabled(p_org)) then return 'invalid'; end if;
  perform codezero_private.service360_routing_lock(p_org);
  insert into public.service360_routing_settings(organization_id,enabled,availability_source)
    values(p_org,false,p_source)
    on conflict (organization_id) do update set availability_source=excluded.availability_source
    where service360_routing_settings.availability_source is distinct from excluded.availability_source;
  if found then
    insert into public.service360_audit(organization_id,entity,entity_id,action,actor_id,changes)
      values(p_org,'service360_routing_settings',p_org::text,'UPDATE',(select auth.uid()),
        jsonb_build_object('availability_source',p_source));
  end if;
  return 'saved';
end
$$;

create function public.service360_set_availability_source(p_org uuid,p_source text)
returns text language sql security invoker set search_path='' as $$
  select codezero_private.service360_set_availability_source($1,$2)
$$;

revoke all on function codezero_private.service360_workforce_enabled(uuid),
  codezero_private.service360_available_for_routing(uuid,uuid,text,timestamptz,timestamptz),
  public.service360_set_availability_source(uuid,text),codezero_private.service360_set_availability_source(uuid,text)
  from public,anon,authenticated,service_role;
grant execute on function public.service360_set_availability_source(uuid,text),
  codezero_private.service360_set_availability_source(uuid,text) to authenticated;

create or replace function codezero_private.service360_pick_routing_agent(p_org uuid,p_department uuid,p_language text)
returns uuid language sql volatile set search_path='' as $$
  select r.user_id
  from public.service360_routing_agents r
  join public.service360_staff s using (organization_id,user_id)
  join public.service360_routing_settings settings on settings.organization_id=r.organization_id
  left join public.service360_routing_department_rules rule
    on (rule.organization_id,rule.department_id)=(r.organization_id,p_department) and rule.enabled
  left join public.service360_routing_qualifications q on (q.organization_id,q.user_id)=(r.organization_id,r.user_id)
  cross join lateral (
    select count(*) as active from public.service360_tickets t
    where (t.organization_id,t.assigned_to)=(r.organization_id,r.user_id) and t.status in ('open','pending')
  ) load
  left join lateral (
    select a.id from public.service360_audit a where a.organization_id=r.organization_id
      and a.entity='service360_routing' and a.changes->>'agent_id'=r.user_id::text
    order by a.id desc limit 1
  ) previous on true
  where r.organization_id=p_org and codezero_private.service360_available_for_routing(p_org,r.user_id,settings.availability_source,r.available_until,clock_timestamp())
    and s.role in ('supervisor','agent') and codezero_private.org_module_access(p_org,r.user_id,'service_360')
    and load.active<r.max_active
    and (rule.department_id is null or (
      exists(select 1 from public.service360_routing_agent_departments d
        where (d.organization_id,d.user_id,d.department_id)=(r.organization_id,r.user_id,rule.department_id))
      and coalesce(q.skills,'{}'::text[]) @> rule.skills
    ))
    and (coalesce(p_language,rule.language) is null or coalesce(p_language,rule.language)=any(q.languages))
  order by load.active::numeric/r.max_active,previous.id nulls first,r.user_id
  limit 1
$$;

create or replace function codezero_private.service360_routing_snapshot(p_org uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  source text;
begin
  if not codezero_private.service360_can(p_org,'supervise') then
    raise exception using errcode='42501',message='SERVICE360_ROUTING_FORBIDDEN';
  end if;
  select availability_source into source from public.service360_routing_settings where organization_id=p_org;
  source := coalesce(source,'manual');
  return jsonb_build_object(
    'enabled',coalesce((select enabled from public.service360_routing_settings where organization_id=p_org),false),
    'availabilitySource',source,'timeTrackingEnabled',codezero_private.service360_workforce_enabled(p_org),
    'agents',(select coalesce(jsonb_agg(jsonb_build_object('id',a.user_id,'name',a.display_name,'maxActive',r.max_active,
      'availableUntil',case when source='manual' then r.available_until end,'active',load.active,
      'available',r.max_active is not null and codezero_private.service360_available_for_routing(
        p_org,a.user_id,source,r.available_until,statement_timestamp())) order by a.display_name,a.user_id),'[]'::jsonb)
    from codezero_private.service360_assignment_options(p_org) a
    left join public.service360_routing_agents r on (r.organization_id,r.user_id)=(p_org,a.user_id)
    cross join lateral (
      select count(*) as active from public.service360_tickets t
      where (t.organization_id,t.assigned_to)=(p_org,a.user_id) and t.status in ('open','pending')
    ) load)
  );
end
$$;

commit;
