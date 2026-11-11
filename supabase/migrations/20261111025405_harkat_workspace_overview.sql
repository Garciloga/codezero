-- Read-only bounded projections for the private platform CRM, not tenant dashboards.
-- No table grants, policies, sales actions or commercial automation change.
create index crm_accounts_followup_page_idx on public.crm_accounts
 ((date_trunc('milliseconds',next_step_at at time zone 'UTC')),updated_at desc,id desc)
 where stage not in ('won','lost') and next_step_at is not null;

create function public.crm_workspace_overview(
 p_view text default 'resumen',p_now timestamptz default now(),p_task_page bigint default 1
) returns jsonb
language sql stable security invoker set search_path=pg_catalog,public
as $$
 with stages(stage,weight,segment) as (values
  ('lead',0.05::double precision,'prospectos'),('contacting',0.08,'prospectos'),
  ('contacted',0.15,'prospectos'),('qualified',0.25,'oportunidades'),
  ('demo',0.35,'oportunidades'),('proposal',0.6,'oportunidades'),
  ('negotiation',0.75,'oportunidades'),('nurture',0.03,'prospectos'),
  ('on_hold',0.05,'oportunidades'),('won',1,'clientes'),('lost',0,'perdidos')
 ), active as materialized (
  select a.id,a.stage,greatest(0,coalesce(a.expected_mxn_cents,0))::double precision as cents,
   a.updated_at,a.next_step_at,a.closed_at
  from public.crm_accounts a
  where not exists(select 1 from public.crm_outbound_account_archives x where x.account_id=a.id)
 ), stage_totals as (
  select s.stage,s.segment,count(a.id) as count,
   coalesce(sum(a.cents order by a.updated_at desc,a.id desc),0) as cents
  from stages s left join active a on a.stage=s.stage group by s.stage,s.segment
 ), totals as (
  -- Match JS iteration order/IEEE arithmetic, including half-cent rounding.
  select coalesce(sum(a.cents*s.weight order by a.updated_at desc,a.id desc)
    filter(where a.stage not in ('won','lost')),0) as weighted,
   count(*) filter(where a.stage not in ('won','lost') and isfinite(a.next_step_at) and a.next_step_at<p_now) as overdue,
   coalesce(sum(a.cents order by a.updated_at desc,a.id desc)
    filter(where a.stage='won' and isfinite(a.closed_at)
     and date_trunc('month',a.closed_at at time zone 'UTC')=date_trunc('month',p_now at time zone 'UTC')),0) as won_month,
   count(*) filter(where a.stage='won') as won_count,
   count(*) filter(where a.stage in ('won','lost')) as closed_count,
   count(*) filter(where a.stage not in ('won','lost') and isfinite(a.next_step_at)) as task_count,
   count(*) filter(where a.stage not in ('won','lost') and isfinite(a.next_step_at)
    and (a.next_step_at at time zone 'UTC')::date<(p_now at time zone 'UTC')::date) as overdue_task_count
  from active a join stages s on s.stage=a.stage
 ), paging as (
  select task_count,overdue_task_count,
   least(greatest(coalesce(p_task_page,1),1),greatest(1,(task_count+49)/50)) as page
  from totals
 ), task_rows as (
  select a.id,a.name,a.next_step,a.next_step_at,
   case when a.next_step_at<p_now and (a.next_step_at at time zone 'UTC')::date<(p_now at time zone 'UTC')::date then 'vencida'
    when (a.next_step_at at time zone 'UTC')::date=(p_now at time zone 'UTC')::date then 'hoy'
    when (a.next_step_at at time zone 'UTC')::date<=((p_now at time zone 'UTC')+interval '7 days')::date then 'semana'
    else 'despues' end as bucket,
   a.updated_at
  from public.crm_accounts a
  where p_view in ('resumen','actividad') and a.stage not in ('won','lost')
   and a.next_step_at is not null and isfinite(a.next_step_at)
   and not exists(select 1 from public.crm_outbound_account_archives x where x.account_id=a.id)
  order by date_trunc('milliseconds',a.next_step_at at time zone 'UTC'),a.updated_at desc,a.id desc
  limit (case when p_view='resumen' then 6 else 50 end)
  offset (case when p_view='actividad' then (select (page-1)*50 from paging) else 0 end)
 ), cards as (
  select card.* from stages s cross join lateral (
   select a.id,a.name,a.stage,a.expected_seats,a.expected_mxn_cents,a.next_step_at,a.updated_at
   from public.crm_accounts a where p_view='pipeline' and a.stage=s.stage
    and not exists(select 1 from public.crm_outbound_account_archives x where x.account_id=a.id)
   order by a.updated_at desc,a.id desc limit 12
  ) card
 )
 select case when p_view not in ('resumen','pipeline','actividad') or p_view is null or p_now is null then null else
  jsonb_build_object(
   'pipeline',jsonb_build_object(
    'byStage',(select jsonb_object_agg(stage,jsonb_build_object('count',count,'cents',cents)) from stage_totals),
    'weightedCents',floor(t.weighted)+case when t.weighted-floor(t.weighted)>=0.5 then 1 else 0 end,
    'overdue',t.overdue,'wonThisMonthCents',t.won_month,
    'winRate',case when t.closed_count=0 then null else t.won_count::double precision/t.closed_count end),
   'segments',(select jsonb_object_agg(segment,count) from (select segment,sum(count) as count from stage_totals group by segment) z),
   'tasks',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'next_step',next_step,'next_step_at',next_step_at,'bucket',bucket)
    order by date_trunc('milliseconds',next_step_at at time zone 'UTC'),updated_at desc,id desc) from task_rows),'[]'::jsonb),
   'task_count',p.task_count,'overdue_task_count',p.overdue_task_count,'task_page',p.page,
   'cards',coalesce((select jsonb_agg(to_jsonb(c) order by c.updated_at desc,c.id desc) from cards c),'[]'::jsonb)
  ) end from totals t cross join paging p;
$$;
revoke all on function public.crm_workspace_overview(text,timestamptz,bigint) from public,anon,authenticated;
grant execute on function public.crm_workspace_overview(text,timestamptz,bigint) to service_role;
comment on function public.crm_workspace_overview(text,timestamptz,bigint) is
 'Platform staff read model. Exact portfolio aggregates, bounded cards and paged follow-ups; no shared cache or writes.';
