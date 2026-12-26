begin;

create table public.service360_sla_calendars (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  time_zone text not null,
  days integer not null check (days between 1 and 127),
  opens_minute integer not null check (opens_minute between 0 and 1379),
  closes_minute integer not null check (closes_minute between opens_minute+60 and 1439)
);
alter table public.service360_sla_calendars enable row level security;
revoke all on public.service360_sla_calendars from public,anon,authenticated,service_role;
grant select on public.service360_sla_calendars to authenticated;
create policy service360_sla_calendars_read on public.service360_sla_calendars
  for select to authenticated using (codezero_private.service360_can(organization_id,'configure'));

create function codezero_private.service360_save_sla_calendar(
  p_org uuid,p_time_zone text,p_days integer,p_opens integer,p_closes integer
)
returns text language plpgsql security definer set search_path = '' as $$
begin
  if not codezero_private.service360_can(p_org,'configure') then raise insufficient_privilege; end if;
  if p_days=0 then
    delete from public.service360_sla_calendars where organization_id=p_org;
    if found then
      insert into public.service360_audit(organization_id,entity,entity_id,action,actor_id,changes)
        values(p_org,'service360_sla_calendars',p_org::text,'DELETE',auth.uid(),'{}');
    end if;
    return 'saved';
  end if;
  if p_days is null or p_days not between 1 and 127
    or p_opens is null or p_opens not between 0 and 1379
    or p_closes is null or p_closes not between p_opens+60 and 1439
    or not exists(select 1 from pg_catalog.pg_timezone_names
      where name=p_time_zone and (name='UTC' or name ~ '^[A-Za-z_]+/'))
  then return 'invalid'; end if;
  insert into public.service360_sla_calendars as current(organization_id,time_zone,days,opens_minute,closes_minute)
    values(p_org,p_time_zone,p_days,p_opens,p_closes)
    on conflict (organization_id) do update set time_zone=excluded.time_zone,days=excluded.days,
      opens_minute=excluded.opens_minute,closes_minute=excluded.closes_minute
    where (current.time_zone,current.days,current.opens_minute,current.closes_minute)
      is distinct from (excluded.time_zone,excluded.days,excluded.opens_minute,excluded.closes_minute);
  if found then
    insert into public.service360_audit(organization_id,entity,entity_id,action,actor_id,changes)
      values(p_org,'service360_sla_calendars',p_org::text,'UPDATE',auth.uid(),
        jsonb_build_object('time_zone',p_time_zone,'days',p_days,'opens_minute',p_opens,'closes_minute',p_closes));
  end if;
  return 'saved';
end
$$;

create function public.service360_save_sla_calendar(
  p_org uuid,p_time_zone text,p_days integer,p_opens integer,p_closes integer
)
returns text language sql security invoker set search_path = '' as $$
  select codezero_private.service360_save_sla_calendar(p_org,p_time_zone,p_days,p_opens,p_closes)
$$;
revoke all on function codezero_private.service360_save_sla_calendar(uuid,text,integer,integer,integer),
  public.service360_save_sla_calendar(uuid,text,integer,integer,integer) from public,anon,authenticated,service_role;
grant execute on function codezero_private.service360_save_sla_calendar(uuid,text,integer,integer,integer),
  public.service360_save_sla_calendar(uuid,text,integer,integer,integer) to authenticated;

create or replace function codezero_private.service360_ticket_set_due()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  calendar public.service360_sla_calendars%rowtype;
  remaining interval;
  work_date date;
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
    if (calendar.days & (1 << (extract(isodow from work_date)::integer-1)))<>0 then
      window_start:=greatest(new.created_at,
        (work_date+make_interval(mins=>calendar.opens_minute)) at time zone calendar.time_zone);
      window_end:=(work_date+make_interval(mins=>calendar.closes_minute)) at time zone calendar.time_zone;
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
