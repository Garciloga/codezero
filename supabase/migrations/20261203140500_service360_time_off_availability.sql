begin;

alter table public.service360_routing_settings
  add column respect_time_off boolean not null default false;

create function codezero_private.service360_time_off_enabled(p_org uuid)
returns boolean language sql stable set search_path='' as $$
  select exists (
    select 1 from public.organization_module_entitlements
    where organization_id=p_org and entitlement_key='time_off'
      and active and valid_until>statement_timestamp()
  )
$$;

-- Keep the approved calendar and persisted UTC intervals in Time Off. Routing
-- uses the overlap alone, independently of a leave policy's clock-in restrictions.
create function codezero_private.service360_on_approved_leave(p_org uuid,p_agent uuid,p_now timestamptz)
returns boolean language sql stable set search_path='' as $$
  select exists (
    select 1
    from public.tt_employees e
    left join public.tt_branches b on (b.organization_id,b.id)=(e.organization_id,e.branch_id)
    left join public.tt_organization_settings o on o.organization_id=e.organization_id
    cross join lateral (
      select (p_now at time zone coalesce(e.timezone,b.timezone,o.default_timezone,'UTC'))::date as local_date
    ) calendar
    where (e.organization_id,e.user_id)=(p_org,p_agent) and e.active
      and (
        exists (
          select 1 from public.leave_requests r
          where (r.tenant_id,r.employee_id)=(e.organization_id,e.id) and r.status='APPROVED'
            and calendar.local_date between r.start_date and r.end_date
            and r.start_day_portion='FULL_DAY' and r.end_day_portion='FULL_DAY'
            and r.requested_hours_per_day is null
            and not exists (
              select 1 from jsonb_array_elements(r.excluded_dates_breakdown) excluded(day)
              where excluded.day->>'date'=calendar.local_date::text
            )
        ) or exists (
          select 1 from public.leave_request_intervals i
          join public.leave_requests r on (r.tenant_id,r.employee_id,r.id)=(i.tenant_id,i.employee_id,i.request_id)
          where (i.tenant_id,i.employee_id)=(e.organization_id,e.id) and r.status='APPROVED'
            and i.start_utc<=p_now and p_now<i.end_utc
        )
      )
  )
$$;

create or replace function codezero_private.service360_available_for_routing(
  p_org uuid,p_agent uuid,p_source text,p_manual_until timestamptz,p_now timestamptz
) returns boolean language sql stable set search_path='' as $$
  select case
    when exists (
      select 1 from public.service360_routing_settings settings
      where settings.organization_id=p_org and settings.respect_time_off
    ) and codezero_private.service360_time_off_enabled(p_org)
      and codezero_private.service360_on_approved_leave(p_org,p_agent,p_now) then false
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

create function codezero_private.service360_set_time_off_availability(p_org uuid,p_enabled boolean)
returns text language plpgsql security definer set search_path='' as $$
begin
  if not codezero_private.service360_can(p_org,'configure') then
    raise exception using errcode='42501',message='SERVICE360_WORKFORCE_FORBIDDEN';
  end if;
  if p_enabled is null or (p_enabled and not codezero_private.service360_time_off_enabled(p_org)) then
    return 'invalid';
  end if;
  perform codezero_private.service360_routing_lock(p_org);
  insert into public.service360_routing_settings(organization_id,enabled,respect_time_off)
    values(p_org,false,p_enabled)
    on conflict (organization_id) do update set respect_time_off=excluded.respect_time_off
    where service360_routing_settings.respect_time_off is distinct from excluded.respect_time_off;
  if found then
    insert into public.service360_audit(organization_id,entity,entity_id,action,actor_id,changes)
      values(p_org,'service360_routing_settings',p_org::text,'UPDATE',(select auth.uid()),
        jsonb_build_object('respect_time_off',p_enabled));
  end if;
  return 'saved';
end
$$;

create function public.service360_set_time_off_availability(p_org uuid,p_enabled boolean)
returns text language sql security invoker set search_path='' as $$
  select codezero_private.service360_set_time_off_availability($1,$2)
$$;

revoke all on function codezero_private.service360_time_off_enabled(uuid),
  codezero_private.service360_on_approved_leave(uuid,uuid,timestamptz),
  public.service360_set_time_off_availability(uuid,boolean),
  codezero_private.service360_set_time_off_availability(uuid,boolean)
  from public,anon,authenticated,service_role;
grant execute on function public.service360_set_time_off_availability(uuid,boolean),
  codezero_private.service360_set_time_off_availability(uuid,boolean) to authenticated;

create or replace function codezero_private.service360_routing_snapshot(p_org uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  settings public.service360_routing_settings%rowtype;
  source text;
begin
  if not codezero_private.service360_can(p_org,'supervise') then
    raise exception using errcode='42501',message='SERVICE360_ROUTING_FORBIDDEN';
  end if;
  select * into settings from public.service360_routing_settings where organization_id=p_org;
  source := coalesce(settings.availability_source,'manual');
  return jsonb_build_object(
    'enabled',coalesce(settings.enabled,false),
    'availabilitySource',source,'timeTrackingEnabled',codezero_private.service360_workforce_enabled(p_org),
    'respectTimeOff',coalesce(settings.respect_time_off,false),
    'timeOffEnabled',codezero_private.service360_time_off_enabled(p_org),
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
