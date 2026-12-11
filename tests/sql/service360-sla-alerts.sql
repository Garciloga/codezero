begin;

select set_config('test.alerts_org','37000000-0000-4000-8000-000000000001',true);
select set_config('test.alerts_other','37000000-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
insert into public.organizations(id,name) values
  (current_setting('test.alerts_org')::uuid,'Alerts fixture A'),
  (current_setting('test.alerts_other')::uuid,'Alerts fixture B');
insert into public.organization_memberships(organization_id,user_id,display_name,role) values
  (current_setting('test.alerts_org')::uuid,'20000000-0000-4000-8000-000000000001','Alerts admin A','admin'),
  (current_setting('test.alerts_org')::uuid,'20000000-0000-4000-8000-000000000003','Alerts agent A','learner'),
  (current_setting('test.alerts_other')::uuid,'20000000-0000-4000-8000-000000000002','Alerts admin B','admin');
insert into public.service360_staff values
  (current_setting('test.alerts_org')::uuid,'20000000-0000-4000-8000-000000000003','agent');
insert into public.organization_module_entitlements(organization_id,entitlement_key,seat_limit,active,valid_until,sources)
select id,'service_360',0,id=current_setting('test.alerts_org')::uuid,now()+interval '1 day',array['fixture']
from public.organizations where id in (current_setting('test.alerts_org')::uuid,current_setting('test.alerts_other')::uuid);
insert into public.service360_sla_rules(organization_id,priority,resolution_minutes)
select id,'normal',60 from public.organizations
where id in (current_setting('test.alerts_org')::uuid,current_setting('test.alerts_other')::uuid);
insert into public.service360_tickets(organization_id,id,created_by,subject,description,priority,created_at)
select current_setting('test.alerts_org')::uuid,
  ('37100000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,auth.uid(),
  'Alert fixture '||n,'Fixture',case when n=4 then 'urgent' else 'normal' end,now()-age
from (values (1,interval '40 minutes'),(2,'70 minutes'),(3,'10 minutes'),(4,'90 minutes'),(5,'90 minutes')) fixtures(n,age);
update public.service360_tickets set status='resolved' where
  (organization_id,id)=(current_setting('test.alerts_org')::uuid,'37100000-0000-4000-8000-000000000005');

-- The overdue ticket had already produced a warning before the deadline.
insert into public.service360_audit(organization_id,entity,entity_id,ticket_id,action,changes)
values(current_setting('test.alerts_org')::uuid,'service360_sla_alert','due_soon','37100000-0000-4000-8000-000000000002',
  'INSERT','{"kind":"due_soon"}');

set local role authenticated;
do $$
declare org uuid := current_setting('test.alerts_org')::uuid;
begin
  if public.service360_refresh_sla_alerts(org) is distinct from 2
    or public.service360_refresh_sla_alerts(org) is not null then
    raise exception 'Manual check did not produce two alerts and throttle its retry';
  end if;
  if (select array_agg(subject) from public.service360_sla_alerts(org,'due_soon')) is distinct from array['Alert fixture 1']
    or (select array_agg(subject) from public.service360_sla_alerts(org,'overdue')) is distinct from array['Alert fixture 2'] then
    raise exception 'Alerts crossed deadline phases or included an ineligible ticket';
  end if;
  begin
    perform public.service360_sla_alerts(current_setting('test.alerts_other')::uuid,'overdue');
    raise exception 'Other tenant alert list is accessible';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.service360_refresh_sla_alerts(current_setting('test.alerts_other')::uuid);
    raise exception 'Other tenant alerts can be generated';
  exception when insufficient_privilege then null;
  end;
  begin
    perform codezero_private.service360_emit_sla_alerts();
    raise exception 'Authenticated user can access the global scheduler function';
  exception when insufficient_privilege then null;
  end;
end $$;

select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000003',true);
do $$
begin
  begin
    perform public.service360_sla_alerts(current_setting('test.alerts_org')::uuid,'overdue');
    raise exception 'An agent without supervision can read the alert panel';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.service360_refresh_sla_alerts(current_setting('test.alerts_org')::uuid);
    raise exception 'An agent without supervision can refresh alerts';
  exception when insufficient_privilege then null;
  end;
end $$;

select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
update public.service360_tickets set status='closed' where
  (organization_id,id)=(current_setting('test.alerts_org')::uuid,'37100000-0000-4000-8000-000000000002');
do $$
begin
  if exists (select 1 from public.service360_sla_alerts(current_setting('test.alerts_org')::uuid,'overdue')) then
    raise exception 'Closed ticket remains in the active alert list';
  end if;
end $$;
update public.service360_tickets set status='open' where
  (organization_id,id)=(current_setting('test.alerts_org')::uuid,'37100000-0000-4000-8000-000000000002');

reset role;
do $$
declare org uuid := current_setting('test.alerts_org')::uuid;
begin
  if codezero_private.service360_emit_sla_alerts(org) is distinct from 0 then
    raise exception 'Reopen or retry created a duplicate alert';
  end if;
  if (select count(*) from public.service360_audit where organization_id=org and entity='service360_sla_alert')<>3
    or (select count(*) from public.service360_audit where organization_id=org and entity='service360_sla_alert'
      and ticket_id='37100000-0000-4000-8000-000000000002')<>2 then
    raise exception 'Warning and overdue history were not recorded once each';
  end if;
end $$;

-- Seed the same ticket UUID in another company and leave a candidate for the
-- parallel scheduler check. Both are synthetic and the container is discarded.
update public.organization_module_entitlements set active=true where organization_id=current_setting('test.alerts_other')::uuid;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
insert into public.service360_tickets(organization_id,id,created_by,subject,description,created_at)
values(current_setting('test.alerts_other')::uuid,'37100000-0000-4000-8000-000000000002',auth.uid(),'Other tenant alert','Fixture',now()-interval '3 hours');
update public.organization_module_entitlements set active=false where organization_id=current_setting('test.alerts_other')::uuid;
do $$
begin
  if codezero_private.service360_emit_sla_alerts(current_setting('test.alerts_other')::uuid) is distinct from 0 then
    raise exception 'The scheduler generated an alert without an active license';
  end if;
end $$;
update public.organization_module_entitlements set active=true where organization_id=current_setting('test.alerts_other')::uuid;
commit;
