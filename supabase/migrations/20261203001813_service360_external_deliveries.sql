begin;

create table public.service360_outbound_messages (
  organization_id uuid not null,
  id uuid not null,
  channel_id uuid not null,
  ticket_id uuid not null,
  body text not null check (char_length(btrim(body)) between 1 and 8000),
  created_by uuid not null,
  created_at timestamptz not null default clock_timestamp(),
  available_at timestamptz not null default clock_timestamp(),
  state text not null default 'pending' check (state in ('pending','leased','sent','failed')),
  attempts integer not null default 0 check (attempts between 0 and 5),
  lease_token uuid,
  lease_until timestamptz,
  last_outcome text check (last_outcome in ('sent','retry','failed')),
  primary key (organization_id, id),
  foreign key (organization_id, channel_id, ticket_id)
    references public.service360_external_threads(organization_id, channel_id, ticket_id),
  check ((lease_until is not null) = (state = 'leased'))
);
create index service360_outbound_queue_idx on public.service360_outbound_messages
  (organization_id, channel_id, state, available_at, lease_until, created_at, id) where state in ('pending','leased');
create index service360_outbound_ticket_idx on public.service360_outbound_messages
  (organization_id, ticket_id, created_at desc, id);

alter table public.service360_outbound_messages enable row level security;
revoke all on public.service360_outbound_messages from public, anon, authenticated, service_role;
grant select (organization_id, id, ticket_id, body, created_at, state) on public.service360_outbound_messages to authenticated;
create policy service360_outbound_read on public.service360_outbound_messages for select to authenticated
  using (codezero_private.service360_can(organization_id, 'read'));

create trigger service360_limit_outbound before insert on public.service360_outbound_messages
  for each row execute function codezero_private.service360_limit_write();

create function codezero_private.service360_enqueue_reply(p_org uuid, p_ticket uuid, p_message uuid, p_body text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  channel_id uuid;
  existing public.service360_outbound_messages;
begin
  if not codezero_private.service360_can(p_org, 'write') then
    raise exception using errcode = '42501', message = 'SERVICE360_WRITE_FORBIDDEN';
  end if;
  select t.external_channel_id into channel_id from public.service360_tickets t
    where t.organization_id = p_org and t.id = p_ticket and t.external_channel_id is not null for update;
  if not found then return 'unavailable'; end if;
  select * into existing from public.service360_outbound_messages m
    where m.organization_id = p_org and m.id = p_message;
  if found then
    if (existing.ticket_id, existing.created_by, existing.body) is not distinct from (p_ticket, (select auth.uid()), btrim(p_body)) then
      return 'queued';
    end if;
    return 'conflict';
  end if;
  if not exists (
    select 1 from public.service360_external_channels c where c.organization_id = p_org and c.id = channel_id and c.active
  ) then return 'unavailable'; end if;
  insert into public.service360_outbound_messages (organization_id, id, channel_id, ticket_id, body, created_by)
    values (p_org, p_message, channel_id, p_ticket, btrim(p_body), (select auth.uid()))
    on conflict (organization_id, id) do nothing;
  if not found then return 'conflict'; end if;
  return 'queued';
end
$$;
revoke all on function codezero_private.service360_enqueue_reply(uuid,uuid,uuid,text) from public, anon, authenticated, service_role;
grant execute on function codezero_private.service360_enqueue_reply(uuid,uuid,uuid,text) to authenticated;

create function public.service360_enqueue_reply(p_org uuid, p_ticket uuid, p_message uuid, p_body text)
returns text language sql security invoker set search_path = '' as $$
  select codezero_private.service360_enqueue_reply(p_org, p_ticket, p_message, p_body)
$$;
revoke all on function public.service360_enqueue_reply(uuid,uuid,uuid,text) from public, anon, authenticated, service_role;
grant execute on function public.service360_enqueue_reply(uuid,uuid,uuid,text) to authenticated;

create function codezero_private.service360_outbound_audit()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if (old.state, old.attempts) is not distinct from (new.state, new.attempts) then return null; end if;
  end if;
  insert into public.service360_audit (organization_id,entity,entity_id,ticket_id,action,actor_id,changes)
    values (new.organization_id,'service360_outbound_messages',new.id::text,new.ticket_id,tg_op,
      (select auth.uid()),jsonb_build_object('state',new.state,'attempts',new.attempts));
  return null;
end
$$;
revoke all on function codezero_private.service360_outbound_audit() from public, anon, authenticated, service_role;
create trigger service360_outbound_audit after insert or update on public.service360_outbound_messages
  for each row execute function codezero_private.service360_outbound_audit();

create function codezero_private.service360_external_delivery(
  p_channel uuid, p_digest text, p_action text, p_delivery uuid, p_lease uuid, p_outcome text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  channel public.service360_external_channels;
  delivery public.service360_outbound_messages;
  event_time timestamptz := clock_timestamp();
  quota integer;
  thread text;
  next_state text;
begin
  select * into channel from codezero_private.service360_lock_external_channel(p_channel, p_digest);
  if not found then return jsonb_build_object('status','unauthorized'); end if;
  event_time := clock_timestamp();

  if p_action is null or p_action not in ('claim','ack') or
    (p_action = 'ack' and (p_delivery is null or p_lease is null or p_outcome is null or p_outcome not in ('sent','retry','failed'))) then
    return jsonb_build_object('status','invalid');
  end if;

  insert into public.api_rate_limits (bucket_key, bucket_start, request_count)
    values ('service360:delivery:' || channel.id, date_trunc('minute',event_time), 1)
    on conflict (bucket_key, bucket_start) do update set request_count = api_rate_limits.request_count + 1
    where api_rate_limits.request_count < 240 returning request_count into quota;
  if quota is null then return jsonb_build_object('status','rate_limited'); end if;

  if p_action = 'claim' then
    update public.service360_outbound_messages set state = 'failed', lease_until = null, last_outcome = null
      where organization_id = channel.organization_id and channel_id = channel.id and state = 'leased'
        and lease_until <= event_time and attempts = 5;
    select * into delivery from public.service360_outbound_messages m
      where m.organization_id = channel.organization_id and m.channel_id = channel.id and m.attempts < 5
        and ((m.state = 'pending' and m.available_at <= event_time) or (m.state = 'leased' and m.lease_until <= event_time))
      order by m.created_at, m.id limit 1 for update;
    if not found then return jsonb_build_object('status','empty'); end if;
    update public.service360_outbound_messages
      set state = 'leased', attempts = attempts + 1, lease_token = gen_random_uuid(),
        lease_until = event_time + interval '2 minutes', last_outcome = null
      where organization_id = delivery.organization_id and id = delivery.id returning * into delivery;
    select t.external_id into strict thread from public.service360_external_threads t
      where t.organization_id = delivery.organization_id and t.channel_id = delivery.channel_id and t.ticket_id = delivery.ticket_id;
    return jsonb_build_object('status','leased','deliveryId',delivery.id,'leaseToken',delivery.lease_token,
      'leaseUntil',delivery.lease_until,'threadId',thread,'body',delivery.body,'attempt',delivery.attempts);
  end if;

  select * into delivery from public.service360_outbound_messages m
    where m.organization_id = channel.organization_id and m.channel_id = channel.id and m.id = p_delivery for update;
  if not found or delivery.lease_token is distinct from p_lease then
    return jsonb_build_object('status','conflict');
  end if;
  if delivery.state <> 'leased' and delivery.last_outcome = p_outcome then
    return jsonb_build_object('status','duplicate');
  end if;
  if delivery.state <> 'leased' or delivery.lease_until <= event_time then
    return jsonb_build_object('status','conflict');
  end if;
  next_state := case when p_outcome = 'sent' then 'sent'
    when p_outcome = 'retry' and delivery.attempts < 5 then 'pending' else 'failed' end;
  update public.service360_outbound_messages set state = next_state, lease_until = null, last_outcome = p_outcome,
    available_at = case when next_state = 'pending'
      then event_time + make_interval(secs => 15 * (1 << (delivery.attempts - 1))) else event_time end
    where organization_id = delivery.organization_id and id = delivery.id;
  return jsonb_build_object('status','acknowledged');
end
$$;
revoke all on function codezero_private.service360_external_delivery(uuid,text,text,uuid,uuid,text) from public, anon, authenticated, service_role;
grant execute on function codezero_private.service360_external_delivery(uuid,text,text,uuid,uuid,text) to service_role;

create function public.service360_external_delivery(
  p_channel uuid, p_digest text, p_action text, p_delivery uuid, p_lease uuid, p_outcome text
) returns jsonb language sql security invoker set search_path = '' as $$
  select codezero_private.service360_external_delivery(p_channel, p_digest, p_action, p_delivery, p_lease, p_outcome)
$$;
revoke all on function public.service360_external_delivery(uuid,text,text,uuid,uuid,text) from public, anon, authenticated, service_role;
grant execute on function public.service360_external_delivery(uuid,text,text,uuid,uuid,text) to service_role;
commit;
