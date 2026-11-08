-- Harkat Customer 360 · Time Off utilization + idempotent 7/30/60/90 onboarding.
-- Read-only utilization sources; no payroll, billing, mail, or seat changes.
begin;

alter table public.crm_customer_tasks
 add column if not exists milestone_key text;

do $$
begin
 if not exists (select 1 from pg_constraint where conname='crm_customer_tasks_milestone_check'
                and conrelid='public.crm_customer_tasks'::regclass)
 then
  alter table public.crm_customer_tasks add constraint crm_customer_tasks_milestone_check
   check (milestone_key is null or milestone_key in ('onboarding_7','onboarding_30','onboarding_60','onboarding_90'));
 end if;
end $$;

create unique index if not exists crm_customer_tasks_milestone_unique
 on public.crm_customer_tasks(account_id,milestone_key)
 where milestone_key is not null;

-- Only server-side service_role can call. Actor is checked again in SQL.
create or replace function public.crm_create_onboarding_plan(p_account uuid,p_actor uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 v_close timestamptz;
 v_count integer := 0;
begin
 if not codezero_private.is_platform_staff(p_actor) then
  raise exception 'FORBIDDEN';
 end if;
 select a.closed_at into v_close from public.crm_accounts a
 where a.id=p_account and a.stage='won';
 if not found then raise exception 'CUSTOMER_NOT_WON'; end if;
 if v_close is null then raise exception 'MISSING_CONVERSION_DATE'; end if;
 with milestones(milestone_key,title,days) as (
  values
   ('onboarding_7'::text,'Onboarding · confirmar acceso, champion e invitaciones'::text,7),
   ('onboarding_30'::text,'Adopción · revisar uso real y configuración de módulos'::text,30),
   ('onboarding_60'::text,'Customer Success · resolver barreras y evaluar objetivos'::text,60),
   ('onboarding_90'::text,'Resultados · revisar valor, relación y siguientes pasos'::text,90)
 ), inserted as (
  insert into public.crm_customer_tasks(account_id,milestone_key,title,due_on,created_by)
  select p_account,m.milestone_key,m.title,
   ((v_close at time zone 'America/Mexico_City')::date + m.days),
   p_actor
  from milestones m
  on conflict (account_id,milestone_key) where milestone_key is not null do nothing
  returning id
 )
 select count(*) into v_count from inserted;
 return jsonb_build_object('account_id',p_account,'created',v_count,'existing',4-v_count);
end $$;
revoke all on function public.crm_create_onboarding_plan(uuid,uuid) from public,anon,authenticated;
grant execute on function public.crm_create_onboarding_plan(uuid,uuid) to service_role;

create index if not exists leave_requests_customer360_usage_idx
 on public.leave_requests(tenant_id,created_at)
 where status <> 'DRAFT'::public.leave_request_status;
create index if not exists free_time_off_requests_customer360_usage_idx
 on public.free_time_off_requests(organization_id,requested_at);

-- Replace the prior snapshot without changing its signature.
-- Both Free and enterprise Time Off requests count as user actions, never memberships.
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
  union all
  select m.user_id,l.created_at at,'time_off'::text source
  from public.leave_requests l
  join customer c on c.organization_id=l.tenant_id
  join public.tt_employees t on t.id=l.employee_id and t.organization_id=l.tenant_id
  join members m on m.user_id=t.user_id
  where l.status<>'DRAFT'::public.leave_request_status
   and l.created_at>=now()-interval '60 days' and l.created_at<=now()
  union all
  select m.user_id,f.requested_at at,'time_off'::text source
  from public.free_time_off_requests f
  join customer c on c.organization_id=f.organization_id
  join members m on m.user_id=f.user_id
  where f.requested_at>=now()-interval '60 days' and f.requested_at<=now()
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
   count(*) filter (where at>=now()-interval '30 days' and source='time_off')::integer time_off_actions_30d,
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
  'academy_actions_30d',a.academy_actions_30d,'time_off_actions_30d',a.time_off_actions_30d,
  'last_observed_at',a.last_observed_at,
  'as_of',now()
 )
 from customer c cross join aggregate a
$$;
revoke all on function public.crm_customer_usage_snapshot(uuid) from public,anon,authenticated;
grant execute on function public.crm_customer_usage_snapshot(uuid) to service_role;

commit;
