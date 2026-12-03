begin;

select set_config('test.sla_org','36000000-0000-4000-8000-000000000001',true);
select set_config('test.sla_other','36000000-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);

insert into public.organizations(id,name) values
  (current_setting('test.sla_org')::uuid,'SLA fixture A'),
  (current_setting('test.sla_other')::uuid,'SLA fixture B');
insert into public.organization_memberships(organization_id,user_id,display_name,role) values
  (current_setting('test.sla_org')::uuid,'20000000-0000-4000-8000-000000000001','SLA admin A','admin'),
  (current_setting('test.sla_other')::uuid,'20000000-0000-4000-8000-000000000002','SLA admin B','admin');
insert into public.organization_module_entitlements(organization_id,entitlement_key,seat_limit,valid_until,sources)
select id,'service_360',0,now()+interval '1 day',array['fixture']
from public.organizations where id in (current_setting('test.sla_org')::uuid,current_setting('test.sla_other')::uuid);
insert into public.service360_sla_rules(organization_id,priority,resolution_minutes)
select id,'normal',60 from public.organizations
where id in (current_setting('test.sla_org')::uuid,current_setting('test.sla_other')::uuid);
insert into public.service360_brands(organization_id,id,name) values
  (current_setting('test.sla_org')::uuid,'36100000-0000-4000-8000-000000000001','Primary brand'),
  (current_setting('test.sla_org')::uuid,'36100000-0000-4000-8000-000000000002','Second brand'),
  (current_setting('test.sla_other')::uuid,'36100000-0000-4000-8000-000000000003','Foreign brand');
insert into public.service360_external_channels(organization_id,id,brand_id,name,credential_digest)
values (current_setting('test.sla_org')::uuid,'36200000-0000-4000-8000-000000000001',
        '36100000-0000-4000-8000-000000000002','Test channel',repeat('4',64)),
       (current_setting('test.sla_other')::uuid,'36200000-0000-4000-8000-000000000002',
        '36100000-0000-4000-8000-000000000003','Other channel',repeat('5',64));

insert into public.service360_tickets(organization_id,id,brand_id,external_channel_id,created_by,subject,description,priority,created_at)
select case when n=9 then current_setting('test.sla_other')::uuid else current_setting('test.sla_org')::uuid end,
  ('36300000-0000-4000-8000-'||lpad((case when n=9 then 3 else n end)::text,12,'0'))::uuid,
  case n when 5 then '36100000-0000-4000-8000-000000000002'::uuid when 9 then '36100000-0000-4000-8000-000000000003'::uuid
    else '36100000-0000-4000-8000-000000000001'::uuid end,
  case n when 5 then '36200000-0000-4000-8000-000000000001'::uuid when 9 then '36200000-0000-4000-8000-000000000002'::uuid end,
  case when n not in (5,9) then auth.uid() end,
  'SLA synthetic ticket','Fixture',case when n=7 then 'urgent' else 'normal' end,
  now()-age
from (values (1,interval '1 day'),(2,'2 days'),(3,'3 days'),(4,'4 days'),(5,'5 days'),
             (6,'10 minutes'),(7,'6 days'),(8,'10 days'),(9,'3 days')) fixture(n,age);

-- Resolution audit events are backdated only in the disposable fixture.
insert into public.service360_audit(organization_id,entity,entity_id,ticket_id,action,changes,created_at)
select t.organization_id,'service360_tickets',t.id::text,t.id,'UPDATE',
  jsonb_build_object('resolved_at',jsonb_build_object('after',case when f.resolved then t.created_at+f.at end)),
  t.created_at+f.at
from (values
  (1,interval '60 minutes',true), (2,'61 minutes',true),
  (4,'30 minutes',true),(4,'40 minutes',false),(4,'90 minutes',true),
  (5,'20 minutes',true),(5,'65 minutes',false),
  (6,'5 minutes',true),(7,'5 minutes',true),(9,'10 minutes',true)
) f(n,at,resolved)
join public.service360_tickets t on t.id=('36300000-0000-4000-8000-'||lpad((case when f.n=9 then 3 else f.n end)::text,12,'0'))::uuid
  and t.organization_id=case when f.n=9 then current_setting('test.sla_other')::uuid else current_setting('test.sla_org')::uuid end
order by f.at;

update public.service360_sla_rules set resolution_minutes=5 where organization_id=current_setting('test.sla_org')::uuid;
set local role authenticated;
do $$
declare
  org uuid := current_setting('test.sla_org')::uuid;
  report jsonb := public.service360_compare_response_metrics(org,7);
begin
  if report#>'{current,sla}' is distinct from '{"percent":40,"sample":5,"met":2,"breached":3}'::jsonb
    or report#>'{previous,sla}' is distinct from '{"percent":0,"sample":1,"met":0,"breached":1}'::jsonb
    or (select sum((point#>>'{sla,sample}')::int) from jsonb_array_elements(report->'history') point)<>5
    or (select sum((point#>>'{sla,met}')::int) from jsonb_array_elements(report->'history') point)<>2 then
    raise exception 'Unexpected SLA evidence or denominator: %',report;
  end if;
  report:=public.service360_compare_response_metrics(org,7,p_manual=>true);
  if report#>'{current,sla}' is distinct from '{"percent":25,"sample":4,"met":1,"breached":3}'::jsonb then
    raise exception 'Manual filter produced an unexpected SLA result: %',report;
  end if;
  report:=public.service360_compare_response_metrics(org,7,p_channel=>'36200000-0000-4000-8000-000000000001');
  if report#>'{current,sla}' is distinct from '{"percent":100,"sample":1,"met":1,"breached":0}'::jsonb
    or report#>'{previous,sla}' is distinct from '{"percent":null,"sample":0,"met":0,"breached":0}'::jsonb then
    raise exception 'Channel filter produced an unexpected SLA result: %',report;
  end if;
  report:=public.service360_compare_response_metrics(org,7,'36100000-0000-4000-8000-000000000001',
    '36200000-0000-4000-8000-000000000001');
  if report#>'{current,sla}' is distinct from '{"percent":null,"sample":0,"met":0,"breached":0}'::jsonb then
    raise exception 'Empty filter intersection was not preserved: %',report;
  end if;
  begin
    perform public.service360_compare_response_metrics(current_setting('test.sla_other')::uuid,7);
    raise exception 'Foreign SLA results were visible';
  exception when insufficient_privilege then null;
  end;
end $$;
rollback;
