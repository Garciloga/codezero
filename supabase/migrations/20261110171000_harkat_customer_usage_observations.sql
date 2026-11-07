-- Customer 360: real, read-only activity observations scoped to one won account.
-- Counts people with recorded actions, never seats or mere login/membership.
begin;

create index if not exists tt_sessions_crm_activity_idx
 on public.tt_work_sessions (organization_id, clock_in_utc)
 where clock_in_utc is not null;
create index if not exists activity_attempts_crm_usage_idx
 on public.activity_attempts (organization_id, created_at);
create index if not exists suite_academy_crm_usage_idx
 on public.suite_academy_read_progress (organization_id, read_at);

create or replace function public.crm_customer_usage_snapshot(p_account uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
 with customer as (
  select a.id account_id, a.organization_id, a.closed_at, o.created_at organization_created_at
  from public.crm_accounts a
  join public.organizations o on o.id=a.organization_id
  where a.id=p_account and a.stage='won'
 ),
 members as (
  select m.user_id from public.organization_memberships m
  join customer c on c.organization_id=m.organization_id
  where m.active=true
 ),
 observed as (
  select t.user_id,w.clock_in_utc at,'clock_in'::text source
  from public.tt_work_sessions w
  join customer c on c.organization_id=w.organization_id
  join public.tt_employees t on t.id=w.employee_id and t.organization_id=w.organization_id
  join members m on m.user_id=t.user_id
  where w.clock_in_utc>=now()-interval '60 days' and w.clock_in_utc<=now()
  union all
  select a.user_id,a.created_at at,'training'::text source
  from public.activity_attempts a
  join customer c on c.organization_id=a.organization_id
  join members m on m.user_id=a.user_id
  where a.created_at>=now()-interval '60 days' and a.created_at<=now()
  union all
  select r.user_id,r.read_at at,'academy'::text source
  from public.suite_academy_read_progress r
  join customer c on c.organization_id=r.organization_id
  join members m on m.user_id=r.user_id
  where r.read_at>=now()-interval '60 days' and r.read_at<=now()
 ),
 aggregate as (
  select
   count(distinct user_id) filter (where at>=now()-interval '7 days')::integer active_7d,
   count(distinct user_id) filter (where at>=now()-interval '30 days')::integer active_30d,
   count(distinct user_id) filter (where at>=now()-interval '14 days' and at<now()-interval '7 days')::integer active_previous_7d,
   count(distinct user_id) filter (where at>=now()-interval '60 days' and at<now()-interval '30 days')::integer active_previous_30d,
   count(*) filter (where at>=now()-interval '30 days' and source='clock_in')::integer clock_actions_30d,
   count(*) filter (where at>=now()-interval '30 days' and source='training')::integer training_actions_30d,
   count(*) filter (where at>=now()-interval '30 days' and source='academy')::integer academy_actions_30d,
   max(at) last_observed_at
  from observed
 )
 select jsonb_build_object(
  'account_id',c.account_id,'organization_id',c.organization_id,
  'closed_at',c.closed_at,'organization_created_at',c.organization_created_at,
  'enabled_members',(select count(*)::integer from members),
  'active_7d',a.active_7d,'active_30d',a.active_30d,
  'active_previous_7d',a.active_previous_7d,'active_previous_30d',a.active_previous_30d,
  'clock_actions_30d',a.clock_actions_30d,'training_actions_30d',a.training_actions_30d,
  'academy_actions_30d',a.academy_actions_30d,'last_observed_at',a.last_observed_at,
  'as_of',now()
 )
 from customer c cross join aggregate a
$$;

revoke all on function public.crm_customer_usage_snapshot(uuid) from public, anon, authenticated;
grant execute on function public.crm_customer_usage_snapshot(uuid) to service_role;

create or replace function public.crm_customer_usage_batch(p_after uuid default null,p_limit integer default 100)
returns table(account_id uuid,snapshot jsonb)
language sql stable security invoker set search_path = '' as $$
 select a.id, public.crm_customer_usage_snapshot(a.id)
 from public.crm_accounts a
 where a.stage='won' and a.organization_id is not null and (p_after is null or a.id>p_after)
 order by a.id limit least(greatest(coalesce(p_limit,100),1),200)
$$;
revoke all on function public.crm_customer_usage_batch(uuid,integer) from public, anon, authenticated;
grant execute on function public.crm_customer_usage_batch(uuid,integer) to service_role;

-- Existing alert dedupe by unique key, extend its kind vocabulary without new alert delivery.
alter table public.retention_alerts drop constraint if exists retention_alerts_kind_check;
alter table public.retention_alerts add constraint retention_alerts_kind_check check (
 kind in ('renewal_due','contract_expired','low_seat_usage','team_inactive',
 'learner_inactive','deal_stalled','workforce_reduction',
 'customer_low_adoption','customer_activity_drop')
);

commit;
