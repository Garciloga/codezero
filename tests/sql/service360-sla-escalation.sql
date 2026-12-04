begin;

select set_config('test.escalate_org','37000000-0000-4000-8000-000000000001',true);
select set_config('test.escalate_other','37000000-0000-4000-8000-000000000002',true);
select set_config('test.escalate_admin','20000000-0000-4000-8000-000000000001',true);
select set_config('test.escalate_target','20000000-0000-4000-8000-000000000003',true);
select set_config('request.jwt.claim.sub',current_setting('test.escalate_admin'),true);

insert into public.service360_business_units(organization_id,id,name)
select id,'37400000-0000-4000-8000-000000000001','Escalation fixture'
from public.organizations where id in (current_setting('test.escalate_org')::uuid,current_setting('test.escalate_other')::uuid);
insert into public.service360_departments(organization_id,id,business_unit_id,name) values
  (current_setting('test.escalate_org')::uuid,'37500000-0000-4000-8000-000000000001','37400000-0000-4000-8000-000000000001','First department'),
  (current_setting('test.escalate_org')::uuid,'37500000-0000-4000-8000-000000000002','37400000-0000-4000-8000-000000000001','Other department'),
  (current_setting('test.escalate_other')::uuid,'37500000-0000-4000-8000-000000000003','37400000-0000-4000-8000-000000000001','Foreign department');

set local role authenticated;
do $$
declare org uuid := current_setting('test.escalate_org')::uuid;
  department constant uuid := '37500000-0000-4000-8000-000000000001';
  agent uuid := current_setting('test.escalate_target')::uuid;
begin
  if public.service360_set_escalation_rule(org,department,'normal',agent,30,true) is distinct from 'invalid'
    or public.service360_set_escalation_rule(org,department,'normal','20000000-0000-4000-8000-000000000002',30,true) is distinct from 'invalid'
    or public.service360_set_escalation_rule(org,'37500000-0000-4000-8000-000000000003','normal',agent,30,true) is distinct from 'invalid' then
    raise exception 'Invalid department or supervisor was accepted';
  end if;
end $$;
select public.service360_set_staff(current_setting('test.escalate_org')::uuid,current_setting('test.escalate_target')::uuid,'supervisor');
do $$
declare org uuid := current_setting('test.escalate_org')::uuid;
  department constant uuid := '37500000-0000-4000-8000-000000000001';
  supervisor uuid := current_setting('test.escalate_target')::uuid;
begin
  if public.service360_set_escalation_rule(org,department,'normal',supervisor,10081,true) is distinct from 'invalid' then
    raise exception 'Rule accepted excessive grace';
  end if;
  if public.service360_set_escalation_rule(org,department,'normal',supervisor,30,true) is distinct from 'saved' then
    raise exception 'Valid rule was rejected';
  end if;
  if public.service360_set_escalation_rule(org,department,'normal',supervisor,30,true) is distinct from 'saved' then
    raise exception 'Retry did not accept the same rule';
  end if;
  if (select count(*) from public.service360_audit where organization_id=org and entity='service360_sla_escalation_rule')<>1 then
    raise exception 'Configuration audit was not idempotent';
  end if;
end $$;

reset role;
insert into public.service360_sla_rules(organization_id,priority,resolution_minutes)
values(current_setting('test.escalate_org')::uuid,'high',60);
insert into public.service360_tickets(organization_id,id,department_id,created_by,subject,description,priority,created_at)
select current_setting('test.escalate_org')::uuid,
  ('37600000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,
  case when n=4 then '37500000-0000-4000-8000-000000000002'::uuid else '37500000-0000-4000-8000-000000000001'::uuid end,
  auth.uid(),'Escalation '||n,'Fixture',case when n=3 then 'high' else 'normal' end,now()-age
from (values (1,interval '100 minutes'),(2,'70 minutes'),(3,'100 minutes'),(4,'100 minutes'),(5,'100 minutes')) fixtures(n,age);
update public.service360_tickets set status='resolved' where
  (organization_id,id)=(current_setting('test.escalate_org')::uuid,'37600000-0000-4000-8000-000000000005');

do $$
declare org uuid := current_setting('test.escalate_org')::uuid;
begin
  if codezero_private.service360_emit_sla_escalations(org) is distinct from 1 then
    raise exception 'Worker did not select the one eligible ticket';
  end if;
  if codezero_private.service360_emit_sla_escalations(org) is distinct from 0 then
    raise exception 'Worker duplicated an existing escalation';
  end if;
  if (select count(*) from public.service360_audit where organization_id=org and entity='service360_sla_escalation')<>1
    or not exists(select 1 from public.service360_audit where organization_id=org and entity='service360_sla_escalation'
      and ticket_id='37600000-0000-4000-8000-000000000001' and changes->>'supervisor_id'=current_setting('test.escalate_target'))
    or exists(select 1 from public.service360_tickets where organization_id=org and id='37600000-0000-4000-8000-000000000001'
      and assigned_to is not null) then
    raise exception 'Escalation rule ignored or inbox assignment changed';
  end if;
end $$;

set local role authenticated;
select set_config('request.jwt.claim.sub',current_setting('test.escalate_target'),true);
do $$
declare org uuid := current_setting('test.escalate_org')::uuid;
begin
  if (select array_agg(subject) from public.service360_escalated_tickets(org) where mine)
    is distinct from array['Escalation 1'] then
    raise exception 'Escalation not visible to configured supervisor';
  end if;
  begin
    perform public.service360_escalated_tickets(current_setting('test.escalate_other')::uuid);
    raise exception 'Foreign escalation visible';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.service360_set_escalation_rule(org,'37500000-0000-4000-8000-000000000001','normal',null,null,false);
    raise exception 'Supervisor changed a rule without configuration permission';
  exception when insufficient_privilege then null;
  end;
end $$;

select set_config('request.jwt.claim.sub',current_setting('test.escalate_admin'),true);
update public.service360_tickets set status='closed' where
  (organization_id,id)=(current_setting('test.escalate_org')::uuid,'37600000-0000-4000-8000-000000000001');
do $$
begin
  if exists(select 1 from public.service360_escalated_tickets(current_setting('test.escalate_org')::uuid)) then
    raise exception 'Closed ticket visible in escalations';
  end if;
end $$;
update public.service360_tickets set status='open' where
  (organization_id,id)=(current_setting('test.escalate_org')::uuid,'37600000-0000-4000-8000-000000000001');
select public.service360_set_escalation_rule(current_setting('test.escalate_org')::uuid,'37500000-0000-4000-8000-000000000001','normal',null,null,false);

reset role;
insert into public.service360_tickets(organization_id,id,department_id,created_by,subject,description,created_at)
values(current_setting('test.escalate_org')::uuid,'37600000-0000-4000-8000-000000000006',
  '37500000-0000-4000-8000-000000000001',auth.uid(),'Parallel escalation','Fixture',now()-interval '2 hours');
do $$
begin
  if codezero_private.service360_emit_sla_escalations(current_setting('test.escalate_org')::uuid) is distinct from 0 then
    raise exception 'Disabled rule emitted an escalation';
  end if;
end $$;

set local role authenticated;
select public.service360_set_escalation_rule(current_setting('test.escalate_org')::uuid,'37500000-0000-4000-8000-000000000001','normal',
  current_setting('test.escalate_target')::uuid,30,true);
select public.service360_set_staff(current_setting('test.escalate_org')::uuid,current_setting('test.escalate_target')::uuid,'agent');
reset role;
do $$
begin
  if codezero_private.service360_emit_sla_escalations(current_setting('test.escalate_org')::uuid) is distinct from 0 then
    raise exception 'Rule used a supervisor who lost the role';
  end if;
end $$;
set local role authenticated;
select public.service360_set_staff(current_setting('test.escalate_org')::uuid,current_setting('test.escalate_target')::uuid,'supervisor');
commit;
