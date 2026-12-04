begin;

-- SLA reminders created by automations (audit rows 'service360_automation_run'
-- with action 'reminder') notify the organization's supervisors through the
-- Garciloga notification center. One notice per supervisor, ticket and event.
-- Rollback: drop trigger service360_notify_sla_reminder on public.service360_audit;
--   drop function codezero_private.service360_notify_sla_reminder();
create function codezero_private.service360_notify_sla_reminder()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  supervisor uuid;
begin
  if new.entity <> 'service360_automation_run' or new.ticket_id is null or new.changes->>'action' is distinct from 'reminder' then
    return new;
  end if;
  for supervisor in
    select s.user_id from public.service360_staff s
    where s.organization_id = new.organization_id and s.role = 'supervisor'
      and codezero_private.service360_notifiable(new.organization_id, s.user_id)
  loop
    perform public.notify_in_app(supervisor,
      'service360:sla:' || new.ticket_id::text || ':' || new.entity_id,
      'ticket',
      case when new.entity_id = 'sla_overdue' then 'Un ticket de Service 360° venció su SLA'
        else 'Un ticket de Service 360° está por vencer su SLA' end,
      '/service-360/' || new.organization_id::text || '/automations');
  end loop;
  return new;
end
$$;
revoke all on function codezero_private.service360_notify_sla_reminder() from public, anon, authenticated, service_role;
create trigger service360_notify_sla_reminder after insert on public.service360_audit
  for each row when (new.entity = 'service360_automation_run')
  execute function codezero_private.service360_notify_sla_reminder();

commit;
