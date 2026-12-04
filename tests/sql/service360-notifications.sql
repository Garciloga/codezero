begin;
-- Fixture data written as the owner role; triggers run as security definer.
insert into public.service360_staff(organization_id,user_id,role)
  values ('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000003','agent');

select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
do $$
declare
  org uuid := '30000000-0000-4000-8000-000000000001';
  agent uuid := '20000000-0000-4000-8000-000000000003';
  viewer uuid := '20000000-0000-4000-8000-000000000001'; -- admin member without a Service 360 staff role
  ticket uuid;
  channel uuid;
  n integer;
begin
  delete from public.user_inbox_notifications;
  insert into public.service360_tickets(organization_id,subject,description,created_by)
    values (org,'Privado: número de tarjeta','Contenido privado',agent) returning id into ticket;
  update public.service360_tickets set assigned_to = agent where id = ticket;
  select count(*) into n from public.user_inbox_notifications
    where user_id = agent and category = 'ticket' and href = '/service-360/' || org || '?ticket=' || ticket;
  if n <> 1 then raise exception 'assignment notice missing: %', n; end if;
  if exists (select 1 from public.user_inbox_notifications where title like '%tarjeta%' or title like '%privado%') then
    raise exception 'notice leaked ticket content';
  end if;

  update public.service360_tickets set assigned_to = null where id = ticket;
  if exists (select 1 from public.user_inbox_notifications where user_id = viewer) then raise exception 'non-staff member was notified'; end if;

  insert into public.notice_preferences(user_id,disabled_types) values (agent, array['ticket','message']);
  update public.service360_tickets set assigned_to = agent where id = ticket;
  if (select count(*) from public.user_inbox_notifications where user_id = agent) <> 1 then raise exception 'disabled preference ignored'; end if;
  delete from public.notice_preferences where user_id = agent;
  update public.service360_tickets set assigned_to = null where id = ticket;
  update public.service360_tickets set assigned_to = agent where id = ticket;
  if (select count(*) from public.user_inbox_notifications where user_id = agent and category = 'ticket') <> 2 then
    raise exception 'reassignment was not notified again';
  end if;

  select id into channel from public.service360_external_channels where organization_id = org limit 1;
  if channel is null then
    insert into public.service360_external_channels(organization_id,brand_id,name,credential_digest)
      select org, b.id, 'Notif', repeat('c',64) from public.service360_brands b where b.organization_id = org limit 1 returning id into channel;
  end if;
  insert into public.service360_external_threads(organization_id,channel_id,external_id,ticket_id) values (org,channel,'notif-thread',ticket);
  insert into public.service360_inbound_messages(organization_id,channel_id,event_id,external_thread_id,ticket_id,subject,body)
    values (org,channel,'notif-1','notif-thread',ticket,'Asunto','Uno'),
           (org,channel,'notif-2','notif-thread',ticket,'Asunto','Dos');
  if (select count(*) from public.user_inbox_notifications where user_id = agent and category = 'message') <> 1 then
    raise exception 'inbound notices were not collapsed to one per hour';
  end if;
end
$$;

set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
do $$
begin
  if exists (select 1 from public.user_inbox_notifications) then raise exception 'another user could read notices'; end if;
end
$$;
rollback;
