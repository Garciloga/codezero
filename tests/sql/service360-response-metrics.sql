begin;

select set_config('test.metrics_org','35000000-0000-4000-8000-000000000001',true);
select set_config('test.metrics_other','35000000-0000-4000-8000-000000000002',true);
select set_config('test.metrics_empty','35000000-0000-4000-8000-000000000003',true);
select set_config('test.metrics_admin','20000000-0000-4000-8000-000000000001',true);
select set_config('test.metrics_supervisor','20000000-0000-4000-8000-000000000002',true);
select set_config('test.metrics_agent','20000000-0000-4000-8000-000000000003',true);

insert into public.organizations(id,name) values
  (current_setting('test.metrics_org')::uuid,'Metrics fixture A'),
  (current_setting('test.metrics_other')::uuid,'Metrics fixture B'),
  (current_setting('test.metrics_empty')::uuid,'Metrics fixture empty');
insert into public.organization_memberships(organization_id,user_id,display_name,role) values
  (current_setting('test.metrics_org')::uuid,current_setting('test.metrics_admin')::uuid,'Metrics administrator','admin'),
  (current_setting('test.metrics_org')::uuid,current_setting('test.metrics_supervisor')::uuid,'Metrics supervisor','learner'),
  (current_setting('test.metrics_org')::uuid,current_setting('test.metrics_agent')::uuid,'Metrics agent','learner'),
  (current_setting('test.metrics_other')::uuid,current_setting('test.metrics_agent')::uuid,'Other administrator','admin'),
  (current_setting('test.metrics_empty')::uuid,current_setting('test.metrics_admin')::uuid,'Metrics administrator','admin');
insert into public.organization_module_entitlements(organization_id,entitlement_key,seat_limit,valid_until,sources)
  select id,'service_360',0,now()+interval '1 day',array['fixture']
  from public.organizations where id in (
    current_setting('test.metrics_org')::uuid,current_setting('test.metrics_other')::uuid,current_setting('test.metrics_empty')::uuid);
insert into public.service360_staff(organization_id,user_id,role) values
  (current_setting('test.metrics_org')::uuid,current_setting('test.metrics_supervisor')::uuid,'supervisor'),
  (current_setting('test.metrics_org')::uuid,current_setting('test.metrics_agent')::uuid,'agent');

insert into public.service360_brands(organization_id,id,name)
  select id,'35100000-0000-4000-8000-000000000001','Metrics brand'
  from public.organizations where id in (current_setting('test.metrics_org')::uuid,current_setting('test.metrics_other')::uuid);
insert into public.service360_brands(organization_id,id,name) values
  (current_setting('test.metrics_org')::uuid,'35100000-0000-4000-8000-000000000002','Second brand'),
  (current_setting('test.metrics_other')::uuid,'35100000-0000-4000-8000-000000000003','Foreign brand');
insert into public.service360_external_channels(organization_id,id,brand_id,name,credential_digest) values
  (current_setting('test.metrics_org')::uuid,'35200000-0000-4000-8000-000000000001','35100000-0000-4000-8000-000000000001','First channel',repeat('1',64)),
  (current_setting('test.metrics_org')::uuid,'35200000-0000-4000-8000-000000000003','35100000-0000-4000-8000-000000000002','Second channel',repeat('3',64)),
  (current_setting('test.metrics_other')::uuid,'35200000-0000-4000-8000-000000000002','35100000-0000-4000-8000-000000000001','Other channel',repeat('2',64));

-- Repeat ticket UUIDs across tenants to exercise scoped joins.
insert into public.service360_tickets(organization_id,id,external_channel_id,brand_id,subject,description,created_at)
select case when n=5 then current_setting('test.metrics_other')::uuid else current_setting('test.metrics_org')::uuid end,
  ('35300000-0000-4000-8000-' || lpad((case when n=5 then 2 else n end)::text,12,'0'))::uuid,
  case n when 4 then '35200000-0000-4000-8000-000000000003'::uuid when 5 then '35200000-0000-4000-8000-000000000002'::uuid
    else '35200000-0000-4000-8000-000000000001'::uuid end,
  case when n=4 then '35100000-0000-4000-8000-000000000002'::uuid else '35100000-0000-4000-8000-000000000001'::uuid end,
  'Metric fixture','Synthetic data',now()-age
from (values (1,interval '1 day'),(2,'2 days'),(3,'9 days'),(4,'3 days'),(5,'2 days')) fixture(n,age);
insert into public.service360_external_threads(organization_id,channel_id,external_id,ticket_id)
select organization_id,external_channel_id,id::text,id from public.service360_tickets
where organization_id in (current_setting('test.metrics_org')::uuid,current_setting('test.metrics_other')::uuid);
insert into public.service360_inbound_messages(organization_id,channel_id,event_id,external_thread_id,ticket_id,subject,body,received_at)
select organization_id,external_channel_id,id::text,id::text,id,'Metric fixture','Synthetic contact',created_at
from public.service360_tickets where organization_id in (current_setting('test.metrics_org')::uuid,current_setting('test.metrics_other')::uuid);
insert into public.service360_inbound_messages(organization_id,channel_id,event_id,external_thread_id,ticket_id,subject,body,received_at)
select organization_id,external_channel_id,'recent-followup',id::text,id,'Follow-up','Synthetic contact',now()-interval '1 hour'
from public.service360_tickets where (organization_id,id)=(current_setting('test.metrics_org')::uuid,'35300000-0000-4000-8000-000000000003'::uuid);

-- Fixed event times model retried sends, receipt updates and resolutions.
insert into public.service360_audit(organization_id,entity,entity_id,ticket_id,action,changes,created_at)
select t.organization_id,'service360_outbound_messages',fixture.event,t.id,'UPDATE',
  jsonb_build_object('state',fixture.state),t.created_at+fixture.delay
from public.service360_tickets t join (values
  ('1',1,interval '10 minutes','sent','first-send'),
  ('1',1,'25 minutes','sent','later-receipt'),
  ('1',2,'18 minutes','leased','pending-send'),
  ('1',2,'30 minutes','failed','failed-send'),
  ('1',3,'30 minutes','sent','old-send'),
  ('1',4,'0 minutes','sent','same-instant-send'),
  ('2',2,'90 minutes','sent','foreign-send')
) fixture(tenant,n,delay,state,event)
on (t.organization_id,t.id)=(('35000000-0000-4000-8000-00000000000'||fixture.tenant)::uuid,
  ('35300000-0000-4000-8000-'||lpad(fixture.n::text,12,'0'))::uuid);

insert into public.service360_audit(organization_id,entity,entity_id,ticket_id,action,changes,created_at)
select t.organization_id,'service360_tickets',t.id::text,t.id,'UPDATE',
  jsonb_build_object('resolved_at',jsonb_build_object('after',case when fixture.elapsed is not null then t.created_at+fixture.elapsed end)),
  t.created_at+fixture.event_age
from public.service360_tickets t join (values
  ('1',1,interval '1 hour',interval '1 hour'),
  ('1',1,'2 hours','2 hours'),
  ('1',1,null,'3 hours'),
  ('1',3,'3 hours','3 hours'),
  ('2',2,'4 hours','4 hours')
) fixture(tenant,n,elapsed,event_age)
on (t.organization_id,t.id)=(('35000000-0000-4000-8000-00000000000'||fixture.tenant)::uuid,
  ('35300000-0000-4000-8000-'||lpad(fixture.n::text,12,'0'))::uuid);

set local role authenticated;
select set_config('request.jwt.claim.sub',current_setting('test.metrics_supervisor'),true);
do $$
declare
  org uuid := current_setting('test.metrics_org')::uuid;
  other_org uuid := current_setting('test.metrics_other')::uuid;
  week jsonb := public.service360_response_metrics(org,7);
  month jsonb := public.service360_response_metrics(org,30);
begin
  if week->'firstResponse' is distinct from '{"minutes":5,"sample":2,"eligible":3}'::jsonb
    or week->'resolution' is distinct from '{"minutes":120,"sample":1}'::jsonb then
    raise exception 'Unexpected seven-day report: %',week;
  end if;
  if month->'firstResponse' is distinct from '{"minutes":13.33,"sample":3,"eligible":4}'::jsonb
    or month->'resolution' is distinct from '{"minutes":150,"sample":2}'::jsonb
    or (month->>'periodEnd')::timestamptz-(month->>'periodStart')::timestamptz<>interval '720 hours'
    or month::text like '%fixture%' then
    raise exception 'Unexpected thirty-day report: %',month;
  end if;
  begin
    perform public.service360_response_metrics(other_org,7);
    raise exception 'Foreign aggregate was accessible';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.service360_response_metrics(org,365);
    raise exception 'Unbounded report period was allowed';
  exception when invalid_parameter_value then null;
  end;
  perform set_config('request.jwt.claim.sub',current_setting('test.metrics_agent'),true);
  begin
    perform public.service360_response_metrics(org,7);
    raise exception 'Agent could access the supervisor report';
  exception when insufficient_privilege then null;
  end;
  if public.service360_response_metrics(other_org,7)->'firstResponse' is distinct from '{"minutes":90,"sample":1,"eligible":1}'::jsonb then
    raise exception 'Other tenant aggregates included a same-ID contact';
  end if;
end $$;

select set_config('request.jwt.claim.sub',current_setting('test.metrics_admin'),true);
do $$
declare org uuid := current_setting('test.metrics_org')::uuid;
        empty_report jsonb := public.service360_response_metrics(current_setting('test.metrics_empty')::uuid,90);
begin
  if empty_report->'firstResponse' is distinct from '{"minutes":null,"sample":0,"eligible":0}'::jsonb
    or empty_report->'resolution' is distinct from '{"minutes":null,"sample":0}'::jsonb then
    raise exception 'Empty denominators should return null means';
  end if;
  if public.service360_enqueue_reply(org,'35300000-0000-4000-8000-000000000002','35400000-0000-4000-8000-000000000001','Fixture reply')
    is distinct from 'queued' then
    raise exception 'Agent reply was not queued';
  end if;
  if public.service360_response_metrics(org,7)->'firstResponse'->>'sample' is distinct from '2' then
    raise exception 'Queued reply was counted';
  end if;
end $$;

select set_config('request.jwt.claim.sub','',true);
set local role service_role;
do $$
declare channel constant uuid := '35200000-0000-4000-8000-000000000001';
        reply constant uuid := '35400000-0000-4000-8000-000000000001';
        digest constant text := repeat('1',64);
        lease jsonb := public.service360_external_delivery(channel,digest,'claim',null,null,null);
begin
  if (lease->>'deliveryId')::uuid is distinct from reply
    or public.service360_external_delivery(channel,digest,'ack',reply,(lease->>'leaseToken')::uuid,'sent')->>'status'
      is distinct from 'acknowledged' then
    raise exception 'Delivery workflow did not acknowledge the reply';
  end if;
end $$;

set local role authenticated;
select set_config('request.jwt.claim.sub',current_setting('test.metrics_admin'),true);
update public.service360_tickets set status='resolved'
where (organization_id,id)=(current_setting('test.metrics_org')::uuid,'35300000-0000-4000-8000-000000000002');
update public.service360_tickets set status='closed'
where (organization_id,id)=(current_setting('test.metrics_org')::uuid,'35300000-0000-4000-8000-000000000002');
do $$
declare report jsonb := public.service360_response_metrics(current_setting('test.metrics_org')::uuid,7);
begin
  if report->'firstResponse'->>'sample' is distinct from '3' or report->'resolution'->>'sample' is distinct from '2' then
    raise exception 'Report did not consume delivery and ticket events exactly once: %',report;
  end if;
end $$;

reset role;
-- A reply after the previous cutoff must never change that comparison sample.
insert into public.service360_tickets(organization_id,id,external_channel_id,brand_id,subject,description,created_at,created_by)
values (current_setting('test.metrics_org')::uuid,'35300000-0000-4000-8000-000000000006',
  '35200000-0000-4000-8000-000000000001','35100000-0000-4000-8000-000000000001','Late reply','Synthetic data',now()-interval '8 days',null);
insert into public.service360_external_threads(organization_id,channel_id,external_id,ticket_id)
values(current_setting('test.metrics_org')::uuid,'35200000-0000-4000-8000-000000000001','late-thread','35300000-0000-4000-8000-000000000006');
insert into public.service360_inbound_messages(organization_id,channel_id,event_id,external_thread_id,ticket_id,subject,body,received_at)
values(current_setting('test.metrics_org')::uuid,'35200000-0000-4000-8000-000000000001','late-event','late-thread',
  '35300000-0000-4000-8000-000000000006','Late reply','Synthetic data',now()-interval '8 days');
insert into public.service360_audit(organization_id,entity,entity_id,ticket_id,action,changes,created_at)
values (current_setting('test.metrics_org')::uuid,'service360_outbound_messages','late-send','35300000-0000-4000-8000-000000000006',
  'UPDATE','{"state":"sent"}',now()-interval '5 days');
insert into public.service360_tickets(organization_id,id,brand_id,subject,description,created_at,created_by)
values(current_setting('test.metrics_org')::uuid,'35300000-0000-4000-8000-000000000007','35100000-0000-4000-8000-000000000002',
  'Manual resolution','Synthetic data',now()-interval '1 hour',current_setting('test.metrics_admin')::uuid);

set local role authenticated;
update public.service360_tickets set status='resolved'
where (organization_id,id)=(current_setting('test.metrics_org')::uuid,'35300000-0000-4000-8000-000000000007');

-- Advance past the fixture's resolution before sampling the half-open window.
select pg_sleep(0.01);

do $$
declare
  org uuid := current_setting('test.metrics_org')::uuid;
  first_brand constant uuid := '35100000-0000-4000-8000-000000000001';
  second_brand constant uuid := '35100000-0000-4000-8000-000000000002';
  first_channel constant uuid := '35200000-0000-4000-8000-000000000001';
  second_channel constant uuid := '35200000-0000-4000-8000-000000000003';
  report jsonb := public.service360_compare_response_metrics(org,7,first_brand,first_channel);
begin
  if report#>>'{previous,periodEnd}' is distinct from report#>>'{current,periodStart}'
    or (report#>>'{current,periodEnd}')::timestamptz-(report#>>'{previous,periodStart}')::timestamptz<>interval '336 hours'
    or report#>'{previous,firstResponse}' is distinct from '{"minutes":30,"sample":1,"eligible":2}'::jsonb
    or report#>'{previous,resolution}' is distinct from '{"minutes":180,"sample":1}'::jsonb
    or report#>>'{current,firstResponse,eligible}' is distinct from '2'
    or report#>>'{current,resolution,sample}' is distinct from '2' then
    raise exception 'Incorrect filtered comparison: %',report;
  end if;
  if jsonb_array_length(report->'history') is distinct from 7
    or report#>>'{history,0,periodStart}' is distinct from report#>>'{current,periodStart}'
    or report#>>'{history,6,periodEnd}' is distinct from report#>>'{current,periodEnd}'
    or (select sum((day#>>'{firstResponse,eligible}')::integer) from jsonb_array_elements(report->'history') day)<>2
    or (select sum((day#>>'{resolution,sample}')::integer) from jsonb_array_elements(report->'history') day)<>2
    or not exists (select 1 from jsonb_array_elements(report->'history') day
      where day->'resolution'='{"minutes":null,"sample":0}'::jsonb) then
    raise exception 'History did not preserve the current rollup or show empty days: %',report;
  end if;
  report:=public.service360_compare_response_metrics(org,7,p_channel=>second_channel);
  if report#>'{current,firstResponse}' is distinct from '{"minutes":0,"sample":1,"eligible":1}'::jsonb
    or report#>>'{current,resolution,sample}' is distinct from '0' then
    raise exception 'Channel filter included other channels or manual tickets: %',report;
  end if;
  if not exists (select 1 from jsonb_array_elements(report->'history') day
    where day->'firstResponse'='{"minutes":0,"sample":1,"eligible":1}'::jsonb) then
    raise exception 'History lost a measured zero response time';
  end if;
  report:=public.service360_compare_response_metrics(org,7,second_brand);
  if report#>>'{current,firstResponse,sample}' is distinct from '1'
    or report#>>'{current,resolution,sample}' is distinct from '1' then
    raise exception 'Brand filter included another brand: %',report;
  end if;
  report:=public.service360_compare_response_metrics(org,7,second_brand,p_manual=>true);
  if report#>'{current,firstResponse}' is distinct from '{"minutes":null,"sample":0,"eligible":0}'::jsonb
    or report#>>'{current,resolution,sample}' is distinct from '1'
    or coalesce((report#>>'{current,resolution,minutes}')::numeric,0)<60 then
    raise exception 'Invalid manual channel comparison: %',report;
  end if;
  report:=public.service360_compare_response_metrics(org,7,first_brand,second_channel);
  if report#>>'{current,firstResponse,eligible}' is distinct from '0' then
    raise exception 'Brand and channel filters did not intersect: %',report;
  end if;
  begin
    perform public.service360_compare_response_metrics(org,7,p_brand=>'35100000-0000-4000-8000-000000000003');
    raise exception 'Foreign brand filter was allowed';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.service360_compare_response_metrics(org,7,p_channel=>'35200000-0000-4000-8000-000000000002');
    raise exception 'Foreign channel filter was allowed';
  exception when invalid_parameter_value then null;
  end;
end $$;

reset role;
update public.service360_staff set role='viewer'
where (organization_id,user_id)=(current_setting('test.metrics_org')::uuid,current_setting('test.metrics_agent')::uuid);
set local role authenticated;
select set_config('request.jwt.claim.sub',current_setting('test.metrics_agent'),true);
do $$
begin
  begin
    perform public.service360_response_metrics(current_setting('test.metrics_org')::uuid,90);
    raise exception 'Viewer could access the supervisor report';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;
set local role anon;
do $$
begin
  begin
    perform public.service360_response_metrics(current_setting('test.metrics_org')::uuid,7);
    raise exception 'Anonymous user could execute the report';
  exception when insufficient_privilege then null;
  end;
end $$;
rollback;
