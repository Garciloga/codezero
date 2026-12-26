begin;

create table public.service360_sla_closures (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  closed_on date not null,
  primary key (organization_id,closed_on)
);
alter table public.service360_sla_closures enable row level security;
revoke all on public.service360_sla_closures from public,anon,authenticated,service_role;
grant select on public.service360_sla_closures to authenticated;
create policy service360_sla_closures_read on public.service360_sla_closures
  for select to authenticated using (codezero_private.service360_can(organization_id,'configure'));

create function codezero_private.service360_set_sla_closure(p_org uuid,p_on date,p_closed boolean)
returns text language plpgsql security definer set search_path = '' as $$
declare
  today date;
begin
  if not codezero_private.service360_can(p_org,'configure') then raise insufficient_privilege; end if;
  if p_on is null or not isfinite(p_on) or p_closed is null then return 'invalid'; end if;
  if p_closed then
    select (statement_timestamp() at time zone time_zone)::date into today
      from public.service360_sla_calendars where organization_id=p_org for share;
    if not found or p_on not between today and today+730 then return 'invalid'; end if;
    insert into public.service360_sla_closures(organization_id,closed_on)
      values(p_org,p_on) on conflict do nothing;
  else
    delete from public.service360_sla_closures where organization_id=p_org and closed_on=p_on;
  end if;
  if found then
    insert into public.service360_audit(organization_id,entity,entity_id,action,actor_id,changes)
      values(p_org,'service360_sla_closures',p_on::text,case when p_closed then 'INSERT' else 'DELETE' end,
        auth.uid(),jsonb_build_object('closed_on',p_on));
  end if;
  return 'saved';
end
$$;

create function public.service360_set_sla_closure(p_org uuid,p_on date,p_closed boolean)
returns text language sql security invoker set search_path = '' as $$
  select codezero_private.service360_set_sla_closure(p_org,p_on,p_closed)
$$;
revoke all on function codezero_private.service360_set_sla_closure(uuid,date,boolean),
  public.service360_set_sla_closure(uuid,date,boolean) from public,anon,authenticated,service_role;
grant execute on function codezero_private.service360_set_sla_closure(uuid,date,boolean),
  public.service360_set_sla_closure(uuid,date,boolean) to authenticated;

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
    if (calendar.days & (1 << (extract(isodow from work_date)::integer-1)))<>0
      and not exists(select 1 from public.service360_sla_closures
        where organization_id=new.organization_id and closed_on=work_date)
    then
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
