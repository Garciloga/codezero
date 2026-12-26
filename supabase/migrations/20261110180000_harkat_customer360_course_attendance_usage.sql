-- Customer 360: extend verified user adoption into course decisions and digital attendance acknowledgments.
-- No private decision text, employee files, payroll, or training outcomes are exposed.
begin;

create index if not exists org_course_decisions_c360_submitted_idx
 on public.organization_course_decision_drafts(organization_id,submitted_at)
 where submitted_at is not null;
create index if not exists tt_mx_attendance_ack_c360_idx
 on public.tt_mx_attendance_acknowledgements(organization_id,accepted_at);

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
  join public.free_organizations fo on fo.id=f.organization_id
  join customer c on c.organization_id=fo.upgraded_organization_id
  join members m on m.user_id=f.user_id
  where f.requested_at>=now()-interval '60 days' and f.requested_at<=now()
  union all
  -- Submitted course decisions; never count unsent drafts or private text.
  select d.user_id,d.submitted_at at,'course_decision'::text source
  from public.organization_course_decision_drafts d
  join customer c on c.organization_id=d.organization_id
  join members m on m.user_id=d.user_id
  where d.submitted_at is not null
   and d.submitted_at>=now()-interval '60 days' and d.submitted_at<=now()
  union all
  -- Explicit attendance acknowledgement action by a currently active member.
  select ack.accepted_by,ack.accepted_at at,'attendance_ack'::text source
  from public.tt_mx_attendance_acknowledgements ack
  join customer c on c.organization_id=ack.organization_id
  join members m on m.user_id=ack.accepted_by
  where ack.accepted_at>=now()-interval '60 days' and ack.accepted_at<=now()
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
   count(*) filter (where at>=now()-interval '30 days' and source='course_decision')::integer course_decision_actions_30d,
   count(*) filter (where at>=now()-interval '30 days' and source='attendance_ack')::integer attendance_ack_actions_30d,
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
  'course_decision_actions_30d',a.course_decision_actions_30d,'attendance_ack_actions_30d',a.attendance_ack_actions_30d,
  'last_observed_at',a.last_observed_at,
  'as_of',now()
 )
 from customer c cross join aggregate a
$$;
revoke all on function public.crm_customer_usage_snapshot(uuid) from public,anon,authenticated;
grant execute on function public.crm_customer_usage_snapshot(uuid) to service_role;

commit;
