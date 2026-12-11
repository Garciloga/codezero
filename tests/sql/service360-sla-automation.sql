begin;

select set_config('test.sla_auto_org','37000000-0000-4000-8000-000000000001',true);
select set_config('test.sla_auto_other','37000000-0000-4000-8000-000000000002',true);
select set_config('test.sla_auto_dept','37500000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);

insert into public.service360_sla_rules(organization_id,priority,resolution_minutes)
values(current_setting('test.sla_auto_org')::uuid,'urgent',60);

insert into public.service360_tickets(organization_id,id,department_id,created_by,subject,description,priority,created_at)
select current_setting('test.sla_auto_org')::uuid,
  ('37910000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,current_setting('test.sla_auto_dept')::uuid,
  auth.uid(),'Automation fixture '||n,'Fixture','urgent',statement_timestamp()-make_interval(mins=>age)
from (values (1,45),(2,65),(3,10),(4,65)) fixtures(n,age);
update public.service360_tickets set status='closed'
where organization_id=current_setting('test.sla_auto_org')::uuid and id='37910000-0000-4000-8000-000000000004';

-- A previously warned ticket can still run its independent overdue phase.
insert into public.service360_audit(organization_id,entity,entity_id,ticket_id,action,changes)
values(current_setting('test.sla_auto_org')::uuid,'service360_automation_run','sla_due_soon',
  '37910000-0000-4000-8000-000000000002','INSERT','{"event":"sla_due_soon","action":"review"}');

set local role authenticated;
do $$
declare org uuid:=current_setting('test.sla_auto_org')::uuid;
  dept uuid:=current_setting('test.sla_auto_dept')::uuid;
begin
  if public.service360_preview_automation(org,dept,'urgent','sla_due_soon') is distinct from 1::bigint
    or public.service360_preview_automation(org,dept,'urgent','sla_overdue') is distinct from 1::bigint
    or public.service360_preview_automation(org,dept,'urgent','invalid') is not null
    or public.service360_preview_automation(org,'37500000-0000-4000-8000-000000000003','urgent','sla_overdue') is not null
    or public.service360_create_automation(org,'Warning','sla_due_soon',dept,'urgent','review',null) is distinct from 'saved'
    or public.service360_create_automation(org,'Deadline','sla_overdue',dept,'urgent','set_priority','high') is distinct from 'saved'
  then raise exception 'Deadline rule validation or read-only preview failed'; end if;
  perform set_config('test.sla_auto_high_baseline',
    public.service360_preview_automation(org,dept,'high','sla_overdue')::text,true);
  begin
    perform public.service360_preview_automation(current_setting('test.sla_auto_other')::uuid,null,null,'sla_overdue');
    raise exception 'Cross-tenant preview was allowed';
  exception when insufficient_privilege then null;
  end;
  begin
    perform codezero_private.service360_emit_sla_automations(org);
    raise exception 'An authenticated session could call the private scheduler';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;
do $$
begin
  if codezero_private.service360_emit_sla_automations(current_setting('test.sla_auto_org')::uuid) is distinct from 0 then
    raise exception 'Draft deadline rules ran before activation';
  end if;
end $$;

set local role authenticated;
select public.service360_toggle_automation(organization_id,id,true) from public.service360_automation_rules
where organization_id=current_setting('test.sla_auto_org')::uuid and event in ('sla_due_soon','sla_overdue');
reset role;
select set_config('request.jwt.claim.sub','',true);
do $$
declare org uuid:=current_setting('test.sla_auto_org')::uuid;
begin
  if codezero_private.service360_emit_sla_automations(current_setting('test.sla_auto_other')::uuid) is distinct from 0
    or codezero_private.service360_emit_sla_automations(org) is distinct from 2
    or codezero_private.service360_emit_sla_automations(org) is distinct from 0 then
    raise exception 'Worker selected the wrong scope, missed a phase, or duplicated a run';
  end if;
  if not exists (select 1 from public.service360_tickets where organization_id=org
      and id='37910000-0000-4000-8000-000000000002' and priority='high' and revision=2
      and resolution_due_at=created_at+interval '60 minutes')
    or not exists (select 1 from public.service360_tickets where organization_id=org
      and id='37910000-0000-4000-8000-000000000001' and priority='urgent' and revision=1)
    or (select count(*) from public.service360_audit where organization_id=org and entity='service360_automation_run')<>3
    or not exists (select 1 from public.service360_audit where organization_id=org and entity='service360_automation_run'
      and entity_id='sla_overdue' and ticket_id='37910000-0000-4000-8000-000000000002'
      and changes->>'action'='set_priority' and changes ? 'due_at' and actor_id is null)
  then raise exception 'The action, revision, original deadline, or execution history is incorrect'; end if;
end $$;

set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
do $$
declare org uuid:=current_setting('test.sla_auto_org')::uuid;
begin
  if public.service360_preview_automation(org,current_setting('test.sla_auto_dept')::uuid,'urgent','sla_due_soon')
      is distinct from 0::bigint
    or public.service360_preview_automation(org,current_setting('test.sla_auto_dept')::uuid,'high','sla_overdue')
      is distinct from current_setting('test.sla_auto_high_baseline')::bigint then
    raise exception 'Preview included a phase that already ran';
  end if;
end $$;
reset role;
delete from public.api_rate_limits where bucket_key='service360:sla-refresh:'||current_setting('test.sla_auto_org');
insert into public.service360_tickets(organization_id,id,department_id,created_by,subject,description,priority,created_at)
values(current_setting('test.sla_auto_org')::uuid,'37910000-0000-4000-8000-000000000006',
  current_setting('test.sla_auto_dept')::uuid,auth.uid(),'Manual refresh SLA fixture','Fixture','urgent',
  statement_timestamp()-interval '70 minutes');
set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000003',true);
do $$
declare org uuid:=current_setting('test.sla_auto_org')::uuid;
begin
  if public.service360_refresh_sla_alerts(org) is null then
    raise exception 'The supervisor refresh did not run';
  end if;
  if not exists(select 1 from public.service360_recent_automation_runs(org)
      where ticket_id='37910000-0000-4000-8000-000000000006' and event='sla_overdue')
  then raise exception 'The supervisor refresh did not run the configured deadline automation'; end if;
  if public.service360_refresh_sla_alerts(org) is not null then
    raise exception 'Manual refresh did not preserve the original rate limit';
  end if;
end $$;
rollback;

-- Keep one scoped fixture for the parallel workers in the disposable runner.
begin;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
insert into public.service360_automation_rules(organization_id,name,event,department_id,match_priority,action,target_priority,enabled)
values('37000000-0000-4000-8000-000000000001','Concurrent SLA','sla_overdue','37500000-0000-4000-8000-000000000001','urgent','set_priority','high',true);
insert into public.service360_sla_rules(organization_id,priority,resolution_minutes)
values('37000000-0000-4000-8000-000000000001','urgent',60);
insert into public.service360_tickets(organization_id,id,department_id,created_by,subject,description,priority,created_at)
values('37000000-0000-4000-8000-000000000001','37910000-0000-4000-8000-000000000005','37500000-0000-4000-8000-000000000001',
  auth.uid(),'Concurrent SLA fixture','Fixture','urgent',statement_timestamp()-interval '70 minutes');
commit;
