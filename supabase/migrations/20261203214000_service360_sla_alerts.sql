begin;

-- The audit record is also the delivery receipt for the internal alert.
create unique index service360_sla_alert_once_idx
  on public.service360_audit (organization_id,entity_id,ticket_id)
  where entity='service360_sla_alert';

create function codezero_private.service360_emit_sla_alerts(p_org uuid default null)
returns integer language sql volatile set search_path='' as $$
  with clock as (select statement_timestamp() as cutoff), candidates as materialized (
    select t.organization_id,t.id,t.resolution_due_at,x.kind
    from public.service360_tickets t
    join public.organizations o on o.id=t.organization_id and o.active
    cross join clock
    cross join lateral (select case when t.resolution_due_at<=clock.cutoff
      then 'overdue' else 'due_soon' end as kind) x
    where (p_org is null or t.organization_id=p_org)
      and t.status in ('open','pending') and t.resolution_due_at<=clock.cutoff+interval '30 minutes'
      and exists (select 1 from public.organization_module_entitlements e
        where e.organization_id=t.organization_id and e.entitlement_key='service_360'
          and e.active and e.valid_until>clock.cutoff)
      and not exists (select 1 from public.platform_internal_organizations i
        where i.organization_id=t.organization_id and i.internal_key='garciloga_platform')
      and not exists (select 1 from public.service360_audit a
        where a.organization_id=t.organization_id and a.entity='service360_sla_alert'
          and a.entity_id=x.kind and a.ticket_id=t.id)
    order by (x.kind='overdue'),t.resolution_due_at,t.organization_id,t.id
    limit 200 for update of t skip locked
  ), inserted as (
    insert into public.service360_audit(organization_id,entity,entity_id,ticket_id,action,actor_id,changes)
    select c.organization_id,'service360_sla_alert',c.kind,c.id,'INSERT',auth.uid(),
      jsonb_build_object('kind',c.kind,'due_at',c.resolution_due_at)
    from candidates c
    on conflict (organization_id,entity_id,ticket_id) where entity='service360_sla_alert' do nothing
    returning 1
  )
  select count(*)::integer from inserted
$$;

create function codezero_private.service360_refresh_sla_alerts(p_org uuid)
returns integer language plpgsql security definer set search_path='' as $$
begin
  if not codezero_private.service360_can(p_org,'supervise') then
    raise exception using errcode='42501',message='SERVICE360_SLA_ALERT_FORBIDDEN';
  end if;
  insert into public.api_rate_limits(bucket_key,bucket_start,request_count)
    values('service360:sla-refresh:'||p_org::text,date_trunc('minute',statement_timestamp()),1)
    on conflict do nothing;
  if not found then return null; end if;
  return codezero_private.service360_emit_sla_alerts(p_org);
end
$$;

create function public.service360_refresh_sla_alerts(p_org uuid)
returns integer language sql security invoker set search_path='' as $$
  select codezero_private.service360_refresh_sla_alerts($1)
$$;

create function public.service360_sla_alerts(p_org uuid,p_kind text)
returns table(ticket_id uuid,subject text,priority text,due_at timestamptz,recorded_at timestamptz)
language plpgsql stable security invoker set search_path='' as $$
begin
  if not codezero_private.service360_can(p_org,'supervise') then
    raise exception using errcode='42501',message='SERVICE360_SLA_ALERT_FORBIDDEN';
  end if;
  if p_kind is null or p_kind not in ('due_soon','overdue') then
    raise exception using errcode='22023',message='SERVICE360_SLA_ALERT_KIND';
  end if;
  return query
    select t.id,t.subject,t.priority,t.resolution_due_at,a.created_at
    from public.service360_tickets t
    join public.service360_audit a on (a.organization_id,a.ticket_id)=(t.organization_id,t.id)
      and a.entity='service360_sla_alert' and a.entity_id=p_kind
    where t.organization_id=p_org and t.status in ('open','pending')
      and t.resolution_due_at<=statement_timestamp()+interval '30 minutes'
      and (t.resolution_due_at<=statement_timestamp())=(p_kind='overdue')
    order by t.resolution_due_at,t.id limit 50;
end
$$;

revoke all on function codezero_private.service360_emit_sla_alerts(uuid),
  codezero_private.service360_refresh_sla_alerts(uuid),public.service360_refresh_sla_alerts(uuid),
  public.service360_sla_alerts(uuid,text) from public,anon,authenticated,service_role;
grant execute on function codezero_private.service360_refresh_sla_alerts(uuid),
  public.service360_refresh_sla_alerts(uuid),public.service360_sla_alerts(uuid,text) to authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname='pg_cron') then
    perform cron.schedule('garciloga-service360-sla-alerts','*/5 * * * *',
      'select codezero_private.service360_emit_sla_alerts();');
  end if;
end
$$;

commit;
