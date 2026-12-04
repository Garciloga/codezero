begin;

-- Service 360° → Garciloga notification center. Reuses public.notify_in_app,
-- which honors each person's notice_preferences and deduplicates per user.
-- Titles never include ticket subjects or customer content; the link opens the
-- ticket, where RLS decides again what the person may see.
-- Rollback: drop trigger service360_notify_assignment on public.service360_tickets;
--   drop trigger service360_notify_inbound on public.service360_inbound_messages;
--   drop function codezero_private.service360_notify_assignment();
--   drop function codezero_private.service360_notify_inbound();
--   drop function codezero_private.service360_notifiable(uuid,uuid);
create function codezero_private.service360_notifiable(p_org uuid, p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select codezero_private.org_module_access(p_org, p_user, 'service_360')
    and exists (select 1 from public.service360_staff s
      where s.organization_id = p_org and s.user_id = p_user and s.role in ('agent','supervisor'))
$$;
revoke all on function codezero_private.service360_notifiable(uuid,uuid) from public, anon, authenticated, service_role;

create function codezero_private.service360_notify_assignment()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.assigned_to is not null and new.assigned_to is distinct from old.assigned_to
     and new.assigned_to is distinct from auth.uid()
     and codezero_private.service360_notifiable(new.organization_id, new.assigned_to) then
    perform public.notify_in_app(new.assigned_to,
      'service360:assigned:' || new.id::text || ':' || new.revision::text,
      'ticket', 'Se te asignó un ticket en Service 360°',
      '/service-360/' || new.organization_id::text || '?ticket=' || new.id::text);
  end if;
  return new;
end
$$;
revoke all on function codezero_private.service360_notify_assignment() from public, anon, authenticated, service_role;
create trigger service360_notify_assignment after insert or update of assigned_to on public.service360_tickets
  for each row execute function codezero_private.service360_notify_assignment();

create function codezero_private.service360_notify_inbound()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  owner uuid;
begin
  select t.assigned_to into owner from public.service360_tickets t
    where (t.organization_id, t.id) = (new.organization_id, new.ticket_id);
  if owner is not null and codezero_private.service360_notifiable(new.organization_id, owner) then
    -- At most one notice per ticket and hour, so a busy conversation does not flood the inbox.
    perform public.notify_in_app(owner,
      'service360:message:' || new.ticket_id::text || ':' || to_char(date_trunc('hour', new.received_at at time zone 'UTC'), 'YYYYMMDDHH24'),
      'message', 'Nuevo mensaje del cliente en un ticket asignado de Service 360°',
      '/service-360/' || new.organization_id::text || '?ticket=' || new.ticket_id::text);
  end if;
  return new;
end
$$;
revoke all on function codezero_private.service360_notify_inbound() from public, anon, authenticated, service_role;
create trigger service360_notify_inbound after insert on public.service360_inbound_messages
  for each row execute function codezero_private.service360_notify_inbound();

commit;
