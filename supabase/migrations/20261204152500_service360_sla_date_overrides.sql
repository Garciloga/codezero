begin;

alter table public.service360_sla_closures
  add column opens_minute integer,
  add column closes_minute integer,
  add constraint service360_sla_date_window check (
    (opens_minute is null and closes_minute is null) or
    (opens_minute is not null and closes_minute is not null
      and opens_minute between 0 and 1379 and closes_minute between opens_minute+60 and 1439)
  );

create function codezero_private.service360_set_sla_exception(p_org uuid,p_on date,p_store boolean,p_opens integer,p_closes integer)
returns text language plpgsql security definer set search_path = '' as $$
declare
  today date;
begin
  if not codezero_private.service360_can(p_org,'configure') then raise insufficient_privilege; end if;
  if p_on is null or not isfinite(p_on) or p_store is null then return 'invalid'; end if;
  if (p_opens is null)<>(p_closes is null)
    or (p_opens is not null and (p_opens not between 0 and 1379 or p_closes not between p_opens+60 and 1439))
  then return 'invalid'; end if;
  if p_store then
    select (statement_timestamp() at time zone time_zone)::date into today
      from public.service360_sla_calendars where organization_id=p_org for share;
    if not found or p_on not between today and today+730 then return 'invalid'; end if;
    insert into public.service360_sla_closures as existing(organization_id,closed_on,opens_minute,closes_minute)
      values(p_org,p_on,p_opens,p_closes)
      on conflict (organization_id,closed_on) do update set opens_minute=excluded.opens_minute,closes_minute=excluded.closes_minute
      where (existing.opens_minute,existing.closes_minute) is distinct from (excluded.opens_minute,excluded.closes_minute);
  else
    delete from public.service360_sla_closures where organization_id=p_org and closed_on=p_on;
  end if;
  if found then
    insert into public.service360_audit(organization_id,entity,entity_id,action,actor_id,changes)
      values(p_org,'service360_sla_closures',p_on::text,case when p_store then 'UPDATE' else 'DELETE' end,
        auth.uid(),jsonb_build_object('date',p_on,'opens_minute',p_opens,'closes_minute',p_closes));
  end if;
  return 'saved';
end
$$;

create or replace function codezero_private.service360_set_sla_closure(p_org uuid,p_on date,p_closed boolean)
returns text language sql security definer set search_path = '' as $$
  select codezero_private.service360_set_sla_exception(p_org,p_on,p_closed,null,null)
$$;

create function public.service360_set_sla_hours(p_org uuid,p_on date,p_opens integer,p_closes integer)
returns text language sql security invoker set search_path = '' as $$
  select codezero_private.service360_set_sla_exception(p_org,p_on,true,p_opens,p_closes)
$$;
revoke all on function codezero_private.service360_set_sla_exception(uuid,date,boolean,integer,integer),
  public.service360_set_sla_hours(uuid,date,integer,integer) from public,anon,authenticated,service_role;
grant execute on function codezero_private.service360_set_sla_exception(uuid,date,boolean,integer,integer),
  public.service360_set_sla_hours(uuid,date,integer,integer) to authenticated;

create or replace function codezero_private.service360_ticket_set_due()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  calendar public.service360_sla_calendars%rowtype;
  remaining interval;
  work_date date;
  opens_minute integer;
  closes_minute integer;
  window_start timestamptz;
  window_end timestamptz;
begin
  select make_interval(mins=>resolution_minutes) into remaining
    from public.service360_sla_rules where organization_id=new.organization_id and priority=new.priority;
  if remaining is null then
    new.resolution_due_at:=null;
    return new;
  end if;
  select * into calendar from public.service360_sla_calendars where organization_id=new.organization_id;
  if not found then
    new.resolution_due_at:=new.created_at+remaining;
    return new;
  end if;

  work_date:=(new.created_at at time zone calendar.time_zone)::date;
  loop
    select x.opens_minute,x.closes_minute into opens_minute,closes_minute
      from public.service360_sla_closures x where organization_id=new.organization_id and closed_on=work_date;
    if not found and (calendar.days & (1 << (extract(isodow from work_date)::integer-1)))<>0 then
      opens_minute:=calendar.opens_minute;
      closes_minute:=calendar.closes_minute;
    end if;
    if opens_minute is not null then
      window_start:=greatest(new.created_at,
        (work_date+make_interval(mins=>opens_minute)) at time zone calendar.time_zone);
      window_end:=(work_date+make_interval(mins=>closes_minute)) at time zone calendar.time_zone;
      if window_end>window_start then
        if remaining<=window_end-window_start then
          new.resolution_due_at:=window_start+remaining;
          return new;
        end if;
        remaining:=remaining-(window_end-window_start);
      end if;
    end if;
    work_date:=work_date+1;
  end loop;
end
$$;

commit;
