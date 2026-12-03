begin;

create index service360_inbound_period_idx on public.service360_inbound_messages
  (organization_id,received_at,ticket_id);

create index service360_audit_sent_idx on public.service360_audit
  (organization_id,ticket_id,created_at)
  where entity='service360_outbound_messages' and action='UPDATE' and changes->>'state'='sent';

create index service360_audit_resolution_idx on public.service360_audit
  (organization_id,created_at,ticket_id)
  where entity='service360_tickets' and action='UPDATE' and changes->'resolved_at'->>'after' is not null;

create function public.service360_response_metrics(p_org uuid,p_days integer)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare
  period_end timestamptz := statement_timestamp();
  period_start timestamptz;
  metrics jsonb;
begin
  if not codezero_private.service360_can(p_org,'supervise') then
    raise exception using errcode='42501',message='SERVICE360_METRICS_FORBIDDEN';
  end if;
  if p_days is null or p_days not in (7,30,90) then
    raise exception using errcode='22023',message='SERVICE360_METRICS_PERIOD';
  end if;
  period_start := period_end - make_interval(hours => p_days * 24);

  with contacts as (
    select distinct m.ticket_id from public.service360_inbound_messages m
    where m.organization_id=p_org and m.received_at>=period_start and m.received_at<period_end
  ), first_responses as (
    select first_contact.at as contact_at, first_reply.at as reply_at
    from contacts c
    cross join lateral (
      select m.received_at as at from public.service360_inbound_messages m
      where (m.organization_id,m.ticket_id)=(p_org,c.ticket_id)
      order by m.received_at limit 1
    ) first_contact
    left join lateral (
      -- Provider receipts may repeat 'sent'. Use the first audited transition.
      select a.created_at as at from public.service360_audit a
      where (a.organization_id,a.ticket_id)=(p_org,c.ticket_id)
        and a.entity='service360_outbound_messages' and a.action='UPDATE'
        and a.changes->>'state'='sent' and a.created_at<period_end
      order by a.created_at limit 1
    ) first_reply on first_reply.at>=first_contact.at
    where first_contact.at>=period_start
  ), resolved as (
    select a.ticket_id,max((a.changes->'resolved_at'->>'after')::timestamptz) as resolved_at
    from public.service360_audit a
    where a.organization_id=p_org and a.entity='service360_tickets' and a.action='UPDATE'
      and a.created_at>=period_start and a.created_at<period_end
      and a.changes->'resolved_at'->>'after' is not null
    group by a.ticket_id
  )
  select jsonb_build_object(
    'periodStart',period_start,'periodEnd',period_end,
    'firstResponse', (select jsonb_build_object(
      'minutes',round(avg(extract(epoch from (reply_at-contact_at))/60),2),
      'sample',count(reply_at),'eligible',count(*)
    ) from first_responses),
    'resolution', (select jsonb_build_object(
      'minutes',round(avg(extract(epoch from (r.resolved_at-t.created_at))/60),2),
      'sample',count(*)
    ) from resolved r
      join public.service360_tickets t on (t.organization_id,t.id)=(p_org,r.ticket_id)
      where r.resolved_at>=t.created_at and r.resolved_at<period_end)
  ) into metrics;
  return metrics;
end
$$;

revoke all on function public.service360_response_metrics(uuid,integer) from public,anon,authenticated,service_role;
grant execute on function public.service360_response_metrics(uuid,integer) to authenticated;

commit;
