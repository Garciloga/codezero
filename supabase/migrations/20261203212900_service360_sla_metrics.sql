begin;

create index service360_sla_reporting_idx on public.service360_tickets
  (organization_id,resolution_due_at,id) where resolution_due_at is not null;

create index service360_audit_sla_timeline_idx on public.service360_audit
  (organization_id,ticket_id,id desc) include (created_at)
  where entity='service360_tickets' and action='UPDATE' and changes ? 'resolved_at';

create or replace function public.service360_compare_response_metrics(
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
  ), contacts as materialized (
    select w.period_key, first_contact.at as observed_at,
      extract(epoch from (first_reply.at-first_contact.at))/60 as minutes
    from windows w
    cross join lateral (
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
  ), resolutions as materialized (
    -- Choose one resolution per ticket per comparison window before bucketing.
    select distinct on (w.period_key,t.id) w.period_key,a.created_at as observed_at,
      extract(epoch from (e.at-t.created_at))/60 as minutes
    from windows w
    join public.service360_audit a on a.created_at>=w.period_start and a.created_at<w.period_end
    join public.service360_tickets t on (t.organization_id,t.id)=(a.organization_id,a.ticket_id)
    cross join lateral (select (a.changes->'resolved_at'->>'after')::timestamptz as at) e
    where a.organization_id=p_org and a.entity='service360_tickets' and a.action='UPDATE'
      and a.changes->'resolved_at'->>'after' is not null and e.at>=t.created_at and e.at<w.period_end
      and (p_brand is null or t.brand_id=p_brand)
      and (p_channel is null or t.external_channel_id=p_channel)
      and (not p_manual or t.external_channel_id is null)
    order by w.period_key,t.id,e.at desc,a.id desc
  ), sla_outcomes as (
    -- One obligation per ticket, assigned to its frozen deadline. The last
    -- resolution change by that deadline is null if it had already reopened.
    select w.period_key,t.resolution_due_at,
      coalesce(last_resolution.at between t.created_at and t.resolution_due_at,false) as met
    from windows w
    join public.service360_tickets t on t.organization_id=p_org
      and t.resolution_due_at>=w.period_start and t.resolution_due_at<w.period_end
    left join lateral (
      select (a.changes->'resolved_at'->>'after')::timestamptz as at
      from public.service360_audit a
      where (a.organization_id,a.ticket_id)=(t.organization_id,t.id)
        and a.entity='service360_tickets' and a.action='UPDATE' and a.changes ? 'resolved_at'
        and a.created_at<=t.resolution_due_at
      order by a.id desc limit 1
    ) last_resolution on true
    where (p_brand is null or t.brand_id=p_brand)
      and (p_channel is null or t.external_channel_id=p_channel)
      and (not p_manual or t.external_channel_id is null)
  ), buckets(period_key,period_start,period_end,is_daily) as (
    select w.period_key,w.period_start,w.period_end,false from windows w
    union all
    select 'current',cutoff-duration+step.n*interval '24 hours',
      cutoff-duration+(step.n+1)*interval '24 hours',true
    from generate_series(0,p_days-1) step(n)
  ), contact_totals as (
    select period_key,day_start,jsonb_build_object(
      'minutes',round(avg(minutes),2),'sample',count(minutes),'eligible',count(*)
    ) as measurement
    from (
      select period_key,minutes,date_bin(interval '24 hours',observed_at,cutoff-duration) as day_start
      from contacts
    ) grouped
    group by grouping sets ((period_key),(period_key,day_start))
  ), resolution_totals as (
    select period_key,day_start,jsonb_build_object(
      'minutes',round(avg(minutes),2),'sample',count(*)
    ) as measurement
    from (
      select period_key,minutes,date_bin(interval '24 hours',observed_at,cutoff-duration) as day_start
      from resolutions
    ) grouped
    group by grouping sets ((period_key),(period_key,day_start))
  ), sla_totals as (
    select period_key,day_start,jsonb_build_object(
      'percent',round(100.0*count(*) filter (where met)/count(*),2),
      'sample',count(*),'met',count(*) filter (where met),'breached',count(*) filter (where not met)
    ) as measurement
    from (
      select period_key,met,date_bin(interval '24 hours',resolution_due_at,cutoff-duration) as day_start
      from sla_outcomes
    ) grouped
    group by grouping sets ((period_key),(period_key,day_start))
  ), readings as (
    select b.period_key,b.period_start,b.is_daily,jsonb_build_object(
      'periodStart',b.period_start,'periodEnd',b.period_end,
      'firstResponse',coalesce(c.measurement,'{"minutes":null,"sample":0,"eligible":0}'::jsonb),
      'resolution',coalesce(r.measurement,'{"minutes":null,"sample":0}'::jsonb),
      'sla',coalesce(s.measurement,'{"percent":null,"sample":0,"met":0,"breached":0}'::jsonb)
    ) as reading
    from buckets b
    left join contact_totals c on c.period_key=b.period_key
      and c.day_start is not distinct from case when b.is_daily then b.period_start end
    left join resolution_totals r on r.period_key=b.period_key
      and r.day_start is not distinct from case when b.is_daily then b.period_start end
    left join sla_totals s on s.period_key=b.period_key
      and s.day_start is not distinct from case when b.is_daily then b.period_start end
  )
  select jsonb_object_agg(period_key,reading) filter (where not is_daily)
    || jsonb_build_object('history',jsonb_agg(reading order by period_start) filter (where is_daily))
    into report from readings;
  return report;
end
$$;

commit;
