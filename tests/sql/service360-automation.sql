begin;

select set_config('test.auto_org','37000000-0000-4000-8000-000000000001',true);
select set_config('test.auto_other','37000000-0000-4000-8000-000000000002',true);
select set_config('test.auto_department','37500000-0000-4000-8000-000000000001',true);
select set_config('test.auto_ticket','37900000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
insert into public.service360_sla_rules(organization_id,priority,resolution_minutes)
values(current_setting('test.auto_org')::uuid,'urgent',15);

set local role authenticated;
do $$
declare org uuid:=current_setting('test.auto_org')::uuid;
begin
  if public.service360_create_automation(org,'Foreign','created','37500000-0000-4000-8000-000000000003',null,'review',null)
      is distinct from 'invalid'
    or public.service360_create_automation(org,'Invalid priority','created',null,null,'set_priority',null) is distinct from 'invalid'
    or public.service360_create_automation(org,'General','created',null,null,'set_priority','high') is distinct from 'saved'
    or public.service360_create_automation(org,'general','created',null,null,'review',null) is distinct from 'duplicate'
    or public.service360_create_automation(org,'Specific','created',current_setting('test.auto_department')::uuid,'normal','set_priority','urgent')
      is distinct from 'saved'
    or public.service360_create_automation(org,'Review reopens','reopened',null,null,'review',null) is distinct from 'saved'
  then raise exception 'Rule validation or draft save failed'; end if;
end $$;
insert into public.service360_tickets(organization_id,department_id,subject,description)
values(current_setting('test.auto_org')::uuid,current_setting('test.auto_department')::uuid,'Draft control','Fixtures');
do $$
declare org uuid:=current_setting('test.auto_org')::uuid;
declare dept uuid:=current_setting('test.auto_department')::uuid;
begin
  if (select priority from public.service360_tickets where organization_id=org and subject='Draft control') is distinct from 'normal'
    or exists(select 1 from public.service360_recent_automation_runs(org)) then
    raise exception 'A draft modified a ticket';
  end if;
  if public.service360_preview_automation(org,dept,'normal') is distinct from
      (select count(*) from public.service360_tickets t where t.organization_id=org and t.department_id=dept
        and t.status in ('open','pending') and t.priority='normal')
    or public.service360_preview_automation(org,'37500000-0000-4000-8000-000000000003',null) is not null
    or exists(select 1 from public.service360_recent_automation_runs(org))
  then raise exception 'Preview changed data or counted the wrong scope'; end if;
  begin
    perform public.service360_preview_automation(current_setting('test.auto_other')::uuid,null,null);
    raise exception 'Scope bypassed during preview';
  exception when insufficient_privilege then null;
  end;
end $$;

select public.service360_toggle_automation(organization_id,id,true)
from public.service360_automation_rules where organization_id=current_setting('test.auto_org')::uuid;
reset role;
insert into public.service360_tickets(organization_id,id,department_id,created_by,subject,description)
values(current_setting('test.auto_org')::uuid,current_setting('test.auto_ticket')::uuid,current_setting('test.auto_department')::uuid,
 auth.uid(),'Specific automated ticket','Fixture');
set local role authenticated;
insert into public.service360_tickets(organization_id,subject,description)
values(current_setting('test.auto_org')::uuid,'General automated ticket','Fixture');
do $$
declare org uuid:=current_setting('test.auto_org')::uuid;
begin
  if not exists(select 1 from public.service360_tickets where organization_id=org and id=current_setting('test.auto_ticket')::uuid
    and priority='urgent' and resolution_due_at=created_at+interval '15 minutes')
    or not exists(select 1 from public.service360_tickets where organization_id=org and subject='General automated ticket' and priority='high')
    or (select count(*) from public.service360_recent_automation_runs(org) where event='created')<>2
  then raise exception 'Priority, initial SLA or precedence is incorrect'; end if;
end $$;

update public.service360_tickets set status='resolved' where id=current_setting('test.auto_ticket')::uuid
  and organization_id=current_setting('test.auto_org')::uuid;
update public.service360_tickets set status='open' where id=current_setting('test.auto_ticket')::uuid
  and organization_id=current_setting('test.auto_org')::uuid;
update public.service360_tickets set priority='normal' where id=current_setting('test.auto_ticket')::uuid
  and organization_id=current_setting('test.auto_org')::uuid;
update public.service360_tickets set status='pending' where id=current_setting('test.auto_ticket')::uuid
  and organization_id=current_setting('test.auto_org')::uuid;
update public.service360_tickets set status='closed' where id=current_setting('test.auto_ticket')::uuid
  and organization_id=current_setting('test.auto_org')::uuid;
update public.service360_tickets set status='open' where id=current_setting('test.auto_ticket')::uuid
  and organization_id=current_setting('test.auto_org')::uuid;
do $$
declare org uuid:=current_setting('test.auto_org')::uuid;
begin
  if (select count(*) from public.service360_recent_automation_runs(org) where event='reopened' and executed_action='review')<>2
    or not exists(select 1 from public.service360_tickets where organization_id=org and id=current_setting('test.auto_ticket')::uuid
      and priority='normal' and resolution_due_at=created_at+interval '15 minutes')
  then raise exception 'Reopen or manual update did not preserve the correct execution and SLA'; end if;
end $$;

select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000003',true);
do $$
declare org uuid:=current_setting('test.auto_org')::uuid;
begin
  if exists(select 1 from public.service360_automation_rules where organization_id=org)
    or (select count(*) from public.service360_recent_automation_runs(org))<>4 then
    raise exception 'Supervision could read rules or could not inspect the history';
  end if;
  begin
    perform public.service360_toggle_automation(org,gen_random_uuid(),false);
    raise exception 'Supervisor could change configuration';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.service360_recent_automation_runs(current_setting('test.auto_other')::uuid);
    raise exception 'Cross-tenant execution history';
  exception when insufficient_privilege then null;
  end;
end $$;

select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
select public.service360_toggle_automation(organization_id,id,false)
from public.service360_automation_rules where organization_id=current_setting('test.auto_org')::uuid and event='created';
insert into public.service360_tickets(organization_id,subject,description)
values(current_setting('test.auto_org')::uuid,'Paused control','Fixture');
do $$
begin
  if (select priority from public.service360_tickets where organization_id=current_setting('test.auto_org')::uuid and subject='Paused control')
    is distinct from 'normal' or (select count(*) from public.service360_recent_automation_runs(current_setting('test.auto_org')::uuid))<>4
  then raise exception 'A paused rule executed or history was lost'; end if;
end $$;
rollback;
