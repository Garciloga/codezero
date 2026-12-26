begin;

create index service360_ticket_intake_idx on public.service360_tickets(organization_id,created_at);

create function public.service360_workforce_demand(p_org uuid)
returns table(work_day date, observed bigint, forecast numeric)
language sql stable security invoker set search_path = '' as $$
  with boundary as (
    select (statement_timestamp() at time zone 'UTC')::date as today
    where codezero_private.service360_can(p_org,'supervise')
  ), intake as (
    select (t.created_at at time zone 'UTC')::date as day, count(*) as volume
    from public.service360_tickets t cross join boundary b
    where t.organization_id=p_org
      and t.created_at >= ((b.today-28)::timestamp at time zone 'UTC')
      and t.created_at < (b.today::timestamp at time zone 'UTC')
    group by 1
  ), history as (
    select (b.today-n) as day, coalesce(i.volume,0) as volume
    from boundary b cross join generate_series(1,28) n
    left join intake i on i.day=b.today-n
  ), weekday_estimate as (
    select extract(isodow from day) as weekday, round(avg(volume),1) as estimate
    from history
    group by 1
  )
  select day, volume, null::numeric from history
  union all
  select b.today+n, null::bigint, e.estimate
  from boundary b cross join generate_series(0,6) n
  join weekday_estimate e on e.weekday=extract(isodow from b.today+n)
  order by 1
$$;
revoke all on function public.service360_workforce_demand(uuid) from public,anon,authenticated,service_role;
grant execute on function public.service360_workforce_demand(uuid) to authenticated;

commit;
