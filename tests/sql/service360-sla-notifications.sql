begin;
insert into public.service360_staff(organization_id,user_id,role)
  values ('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000003','supervisor');
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
do $$
declare
  org uuid := '30000000-0000-4000-8000-000000000001';
  supervisor uuid := '20000000-0000-4000-8000-000000000003';
  ticket uuid;
begin
  delete from public.user_inbox_notifications;
  insert into public.service360_tickets(organization_id,subject,description) values (org,'SLA privado','Texto') returning id into ticket;
  insert into public.service360_audit(organization_id,entity,entity_id,ticket_id,action,actor_id,changes)
    values (org,'service360_automation_run','sla_due_soon',ticket,'INSERT',null,'{"action":"reminder","event":"sla_due_soon"}'),
           (org,'service360_automation_run','sla_overdue',ticket,'INSERT',null,'{"action":"reminder","event":"sla_overdue"}');
  insert into public.service360_audit(organization_id,entity,entity_id,ticket_id,action,actor_id,changes)
    select org,'service360_automation_run','sla_due_soon',t.id,'INSERT',null,'{"action":"set_priority"}'
    from public.service360_tickets t where t.organization_id = org and t.id <> ticket limit 1;
  if (select count(*) from public.user_inbox_notifications where user_id = supervisor) <> 2 then
    raise exception 'supervisor notices: %', (select count(*) from public.user_inbox_notifications where user_id = supervisor);
  end if;
  if not exists (select 1 from public.user_inbox_notifications where user_id = supervisor and title = 'Un ticket de Service 360° venció su SLA'
      and href = '/service-360/' || org || '/automations') then raise exception 'overdue notice missing'; end if;
  if exists (select 1 from public.user_inbox_notifications where title like '%privado%') then raise exception 'subject leaked'; end if;
  if exists (select 1 from public.user_inbox_notifications where user_id <> supervisor) then raise exception 'non-supervisor notified'; end if;
end
$$;
rollback;
