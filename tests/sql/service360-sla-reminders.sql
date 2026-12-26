begin;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
insert into public.service360_sla_rules(organization_id,priority,resolution_minutes)
values('37000000-0000-4000-8000-000000000001','low',60);
insert into public.service360_tickets(organization_id,id,department_id,subject,description,priority,created_at)
values('37000000-0000-4000-8000-000000000001','37950000-0000-4000-8000-000000000001',
  '37500000-0000-4000-8000-000000000001','SLA reminder fixture','Fixture','low',statement_timestamp()-interval '70 minutes');

set local role authenticated;
do $$
declare org constant uuid:='37000000-0000-4000-8000-000000000001';
begin
  if public.service360_create_automation(org,'Invalid reminder','created',null,null,'reminder',null) is distinct from 'invalid'
    or public.service360_create_automation(org,'Supervisor reminder','sla_overdue',null,'low','reminder',null) is distinct from 'saved'
  then raise exception 'Reminder configuration accepted the wrong event'; end if;
  perform public.service360_toggle_automation(org,id,true) from public.service360_automation_rules
    where organization_id=org and name='Supervisor reminder';
end $$;

reset role;
select set_config('request.jwt.claim.sub','',true);
select codezero_private.service360_emit_sla_automations('37000000-0000-4000-8000-000000000001');
select codezero_private.service360_emit_sla_automations('37000000-0000-4000-8000-000000000001');

set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000003',true);
do $$
declare org constant uuid:='37000000-0000-4000-8000-000000000001';
  ticket constant uuid:='37950000-0000-4000-8000-000000000001';
begin
  if (select count(*) from public.service360_automation_reminders(org) r
      where r.ticket_id=ticket and event='sla_overdue' and due_at is not null)<>1
    or public.service360_ack_automation_reminder(org,ticket,'sla_due_soon') is distinct from 'invalid'
  then raise exception 'The right reminder was not queued exactly once'; end if;
  if public.service360_ack_automation_reminder(org,ticket,'sla_overdue') is distinct from 'saved'
    or public.service360_ack_automation_reminder(org,ticket,'sla_overdue') is distinct from 'saved'
  then raise exception 'Acknowledgement was not idempotent'; end if;
  if exists(select 1 from public.service360_automation_reminders(org) r where r.ticket_id=ticket)
    or (select count(*) from public.service360_audit a where a.organization_id=org and a.ticket_id=ticket
      and a.entity='service360_automation_reminder_ack')<>1
  then raise exception 'Acknowledgement did not clear the queue or appended multiple audit rows'; end if;
  begin
    perform public.service360_ack_automation_reminder('37000000-0000-4000-8000-000000000002',ticket,'sla_overdue');
    raise exception 'Supervisor could acknowledge cross-tenant reminders';
  exception when insufficient_privilege then null;
  end;
end $$;
rollback;
