begin;

create function public.service360_compare_response_metrics(
  p_org uuid,p_days integer,p_brand uuid default null,p_channel uuid default null,p_manual boolean default false
) returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare
  cutoff timestamptz := statement_timestamp();
  duration interval;
  report jsonb;
begin
  if not codezero_private.service360_can(p_org,'supervise') then
    raise exception using errcode='42501',message='SERVICE360_METRICS_FORBIDDEN';
  end if;
  if p_days is null or p_days not in (7,30,90) then
    raise exception using errcode='22023',message='SERVICE360_METRICS_PERIOD';
  end if;
  if p_manual is null or (p_manual and p_channel is not null)
    or (p_brand is not null and not exists (
      select 1 from public.service360_brands b where (b.organization_id,b.id)=(p_org,p_brand)
    )) or (p_channel is not null and not exists (
      select 1 from public.service360_external_channels c where (c.organization_id,c.id)=(p_org,p_channel)
    )) then
    raise exception using errcode='22023',message='SERVICE360_METRICS_FILTER';
  end if;
  duration := make_interval(hours => p_days * 24);

  with windows(period_key,period_start,period_end) as (
    values ('current',cutoff-duration,cutoff),('previous',cutoff-duration-duration,cutoff-duration)
  )
  select jsonb_object_agg(w.period_key,jsonb_build_object(
    'periodStart',w.period_start,'periodEnd',w.period_end,
    'firstResponse',frt.measurement,'resolution',ttr.measurement
  )) into report
  from windows w
  cross join lateral (
    select jsonb_build_object(
      'minutes',round(avg(extract(epoch from (first_reply.at-first_contact.at))/60),2),
      'sample',count(first_reply.at),'eligible',count(*)
    ) as measurement
    from (
      select distinct m.ticket_id from public.service360_inbound_messages m
      where m.organization_id=p_org and m.received_at>=w.period_start and m.received_at<w.period_end
        and not p_manual
    ) c
    join public.service360_tickets t on (t.organization_id,t.id)=(p_org,c.ticket_id)
      and (p_brand is null or t.brand_id=p_brand)
      and (p_channel is null or t.external_channel_id=p_channel)
    cross join lateral (
      select m.received_at as at from public.service360_inbound_messages m
      where (m.organization_id,m.ticket_id)=(p_org,c.ticket_id)
      order by m.received_at limit 1
    ) first_contact
    left join lateral (
      -- Provider receipts can repeat 'sent'. Only the earliest audited send counts.
      select a.created_at as at from public.service360_audit a
      where (a.organization_id,a.ticket_id)=(p_org,c.ticket_id)
        and a.entity='service360_outbound_messages' and a.action='UPDATE'
        and a.changes->>'state'='sent' and a.created_at<w.period_end
      order by a.created_at limit 1
    ) first_reply on first_reply.at>=first_contact.at
    where first_contact.at>=w.period_start
  ) frt
  cross join lateral (
    select jsonb_build_object(
      'minutes',round(avg(extract(epoch from (r.resolved_at-r.created_at))/60),2),'sample',count(*)
    ) as measurement
    from (
      select t.id,t.created_at,max(e.at) as resolved_at
      from public.service360_audit a
      join public.service360_tickets t on (t.organization_id,t.id)=(a.organization_id,a.ticket_id)
      cross join lateral (select (a.changes->'resolved_at'->>'after')::timestamptz as at) e
      where a.organization_id=p_org and a.entity='service360_tickets' and a.action='UPDATE'
        and a.created_at>=w.period_start and a.created_at<w.period_end
        and a.changes->'resolved_at'->>'after' is not null and e.at>=t.created_at and e.at<w.period_end
        and (p_brand is null or t.brand_id=p_brand)
        and (p_channel is null or t.external_channel_id=p_channel)
        and (not p_manual or t.external_channel_id is null)
      group by t.organization_id,t.id
    ) r
  ) ttr;
  return report;
end
$$;

revoke all on function public.service360_compare_response_metrics(uuid,integer,uuid,uuid,boolean)
  from public,anon,authenticated,service_role;
grant execute on function public.service360_compare_response_metrics(uuid,integer,uuid,uuid,boolean) to authenticated;

-- Preserve the contract for callers that only request the current window.
create or replace function public.service360_response_metrics(p_org uuid,p_days integer)
returns jsonb language sql stable security invoker set search_path='' as $$
  select public.service360_compare_response_metrics($1,$2)->'current'
$$;

commit;
