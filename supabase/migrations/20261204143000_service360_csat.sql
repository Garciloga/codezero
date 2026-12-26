begin;

create table public.service360_satisfaction (
  organization_id uuid not null,
  ticket_id uuid not null,
  customer_id uuid not null,
  score integer not null check (score between 1 and 5),
  created_at timestamptz not null default statement_timestamp(),
  primary key (organization_id,ticket_id),
  foreign key (organization_id,ticket_id) references public.service360_tickets(organization_id,id),
  foreign key (organization_id,customer_id) references public.service360_customers(organization_id,id)
);
create index service360_satisfaction_time_idx on public.service360_satisfaction(organization_id,created_at);
alter table public.service360_satisfaction enable row level security;
revoke all on public.service360_satisfaction from public,anon,authenticated,service_role;

create function codezero_private.service360_satisfaction_scope()
returns table(organization_id uuid,ticket_id uuid,customer_id uuid)
language sql stable set search_path='' as $$
  select t.organization_id,t.id,s.customer_id
  from codezero_private.service360_portal_scope() s
  join public.service360_customer_tickets x on (x.organization_id,x.customer_id)=(s.organization_id,s.customer_id)
  join public.service360_tickets t on (t.organization_id,t.id)=(x.organization_id,x.ticket_id)
  where t.status in ('resolved','closed')
$$;

create function codezero_private.service360_portal_satisfaction()
returns table(ticket_id uuid,score integer)
language sql stable security definer set search_path='' as $$
  select s.ticket_id,max(a.score)
  from codezero_private.service360_satisfaction_scope() s
  left join public.service360_satisfaction a on (a.organization_id,a.ticket_id)=(s.organization_id,s.ticket_id)
  where exists(select 1 from codezero_private.service360_portal_cases() c where c.ticket_id=s.ticket_id)
  group by s.ticket_id
  having count(*)=1 and bool_and(a.customer_id is null or a.customer_id=s.customer_id)
$$;

create function public.service360_portal_satisfaction()
returns table(ticket_id uuid,score integer)
language sql stable security invoker set search_path='' as $$
  select * from codezero_private.service360_portal_satisfaction()
$$;

create function codezero_private.service360_submit_satisfaction(p_ticket uuid,p_score integer)
returns text language plpgsql security definer set search_path='' as $$
declare org uuid; customer uuid; saved public.service360_satisfaction;
begin
  if p_ticket is null or p_score is null or p_score not between 1 and 5 then return 'invalid'; end if;
  begin
    select s.organization_id,s.customer_id into strict org,customer
      from codezero_private.service360_satisfaction_scope() s where s.ticket_id=p_ticket;
  exception when no_data_found or too_many_rows then return 'unavailable';
  end;

  perform 1 from public.service360_tickets t
    where (t.organization_id,t.id)=(org,p_ticket) and t.status in ('resolved','closed') for update;
  if not found or not exists (select 1 from codezero_private.service360_satisfaction_scope() s
    where (s.organization_id,s.ticket_id,s.customer_id)=(org,p_ticket,customer)) then return 'unavailable'; end if;

  insert into public.service360_satisfaction(organization_id,ticket_id,customer_id,score)
  values(org,p_ticket,customer,p_score)
  on conflict (organization_id,ticket_id) do nothing;
  if not found then
    select * into saved from public.service360_satisfaction a where (a.organization_id,a.ticket_id)=(org,p_ticket);
    if saved.customer_id is distinct from customer then return 'unavailable'; end if;
    return case when saved.score=p_score then 'saved' else 'conflict' end;
  end if;
  insert into public.service360_audit(organization_id,entity,entity_id,ticket_id,action,actor_id,changes)
  values(org,'service360_satisfaction',p_ticket::text,p_ticket,'INSERT',auth.uid(),'{}');
  return 'saved';
end
$$;

create function public.service360_submit_satisfaction(p_ticket uuid,p_score integer)
returns text language sql security invoker set search_path='' as $$
  select codezero_private.service360_submit_satisfaction($1,$2)
$$;

alter function public.service360_compare_response_metrics(uuid,integer,uuid,uuid,boolean)
  rename to service360_compare_response_metrics_base;
alter function public.service360_compare_response_metrics_base(uuid,integer,uuid,uuid,boolean)
  set schema codezero_private;

create function codezero_private.service360_csat_measurement(
  p_org uuid,p_period jsonb,p_brand uuid,p_channel uuid,p_manual boolean
) returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('percent',round(100.0*count(*) filter(where s.score>=4)/nullif(count(*),0),2),
    'sample',count(*),'satisfied',count(*) filter(where s.score>=4))
  from public.service360_satisfaction s
  join public.service360_tickets t on (t.organization_id,t.id)=(s.organization_id,s.ticket_id)
  where s.organization_id=p_org and codezero_private.service360_can(p_org,'supervise')
    and s.created_at>=(p_period->>'periodStart')::timestamptz and s.created_at<(p_period->>'periodEnd')::timestamptz
    and (p_brand is null or t.brand_id=p_brand)
    and (p_channel is null or t.external_channel_id=p_channel)
    and (not p_manual or t.external_channel_id is null)
$$;

create function public.service360_compare_response_metrics(
  p_org uuid,p_days integer,p_brand uuid default null,p_channel uuid default null,p_manual boolean default false
) returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare report jsonb; current_period jsonb; previous_period jsonb; history jsonb;
begin
  report:=codezero_private.service360_compare_response_metrics_base(p_org,p_days,p_brand,p_channel,p_manual);
  current_period:=report->'current';
  previous_period:=report->'previous';
  select jsonb_agg(p.period||jsonb_build_object('csat',
    codezero_private.service360_csat_measurement(p_org,p.period,p_brand,p_channel,p_manual)) order by p.ordinality)
  into history from jsonb_array_elements(report->'history') with ordinality p(period,ordinality);
  return jsonb_build_object(
    'current',current_period||jsonb_build_object('csat',
      codezero_private.service360_csat_measurement(p_org,current_period,p_brand,p_channel,p_manual)),
    'previous',previous_period||jsonb_build_object('csat',
      codezero_private.service360_csat_measurement(p_org,previous_period,p_brand,p_channel,p_manual)),
    'history',history);
end
$$;

create function codezero_private.service360_customer_satisfaction(p_org uuid,p_customer uuid)
returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('percent',round(100.0*count(*) filter(where s.score>=4)/nullif(count(*),0),2),'sample',count(*))
  from public.service360_satisfaction s
  join public.service360_customer_tickets x
    on (x.organization_id,x.ticket_id,x.customer_id)=(s.organization_id,s.ticket_id,s.customer_id)
  where (s.organization_id,s.customer_id)=(p_org,p_customer) and codezero_private.service360_can(p_org,'supervise')
$$;

create function public.service360_customer_satisfaction(p_org uuid,p_customer uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
  select codezero_private.service360_customer_satisfaction($1,$2)
$$;

revoke all on function codezero_private.service360_satisfaction_scope(),
  codezero_private.service360_csat_measurement(uuid,jsonb,uuid,uuid,boolean),
  codezero_private.service360_portal_satisfaction(),public.service360_portal_satisfaction(),
  codezero_private.service360_submit_satisfaction(uuid,integer),public.service360_submit_satisfaction(uuid,integer),
  public.service360_compare_response_metrics(uuid,integer,uuid,uuid,boolean),
  codezero_private.service360_customer_satisfaction(uuid,uuid),public.service360_customer_satisfaction(uuid,uuid)
  from public,anon,authenticated,service_role;
grant execute on function codezero_private.service360_csat_measurement(uuid,jsonb,uuid,uuid,boolean),
  codezero_private.service360_portal_satisfaction(),public.service360_portal_satisfaction(),
  codezero_private.service360_submit_satisfaction(uuid,integer),public.service360_submit_satisfaction(uuid,integer),
  public.service360_compare_response_metrics(uuid,integer,uuid,uuid,boolean),
  codezero_private.service360_customer_satisfaction(uuid,uuid),public.service360_customer_satisfaction(uuid,uuid) to authenticated;

commit;
