begin;

create table public.service360_whatsapp_threads (
  organization_id uuid not null,
  channel_id uuid not null,
  thread_id text not null,
  phone_number_id text not null check (phone_number_id ~ '^\d{1,32}$'),
  encrypted_recipient text not null check (encrypted_recipient ~ '^[A-Za-z0-9_-]{32,100}$'),
  last_customer_message_at timestamptz not null,
  primary key (organization_id, channel_id, thread_id),
  foreign key (organization_id, channel_id, thread_id)
    references public.service360_external_threads(organization_id, channel_id, external_id)
);

create table public.service360_whatsapp_dispatch (
  organization_id uuid not null,
  channel_id uuid not null,
  delivery_id uuid not null,
  lease_token uuid not null,
  outcome text not null check (outcome in ('reserved','accepted','retry','failed','uncertain')),
  message_hash text check (message_hash ~ '^[a-f0-9]{64}$'),
  primary key (organization_id, delivery_id),
  unique (organization_id, channel_id, message_hash),
  foreign key (organization_id, channel_id) references public.service360_external_channels(organization_id, id),
  foreign key (organization_id, delivery_id) references public.service360_outbound_messages(organization_id, id),
  check ((outcome = 'accepted') = (message_hash is not null))
);

create table public.service360_whatsapp_receipts (
  organization_id uuid not null,
  channel_id uuid not null,
  message_hash text not null check (message_hash ~ '^[a-f0-9]{64}$'),
  state text not null check (state in ('sent','delivered','read','failed')),
  observed_at timestamptz not null,
  primary key (organization_id, channel_id, message_hash),
  foreign key (organization_id, channel_id) references public.service360_external_channels(organization_id, id)
);
alter table public.service360_whatsapp_threads enable row level security;
alter table public.service360_whatsapp_dispatch enable row level security;
alter table public.service360_whatsapp_receipts enable row level security;
revoke all on public.service360_whatsapp_threads, public.service360_whatsapp_dispatch, public.service360_whatsapp_receipts
  from public, anon, authenticated, service_role;

alter table public.service360_outbound_messages add column whatsapp_state text
  check (whatsapp_state in ('sent','delivered','read','failed'));
grant select (whatsapp_state) on public.service360_outbound_messages to authenticated;

create function codezero_private.service360_whatsapp_receive(
  p_channel uuid, p_digest text, p_phone_number text, p_event text, p_thread text,
  p_recipient text, p_body text, p_received timestamptz
) returns text language plpgsql security definer set search_path = '' as $$
declare
  channel public.service360_external_channels;
  result text;
begin
  select * into channel from codezero_private.service360_lock_external_channel(p_channel,p_digest);
  if not found then return 'unauthorized'; end if;
  if p_phone_number is null or p_phone_number !~ '^\d{1,32}$'
    or p_recipient is null or p_recipient !~ '^[A-Za-z0-9_-]{32,100}$'
    or p_thread is null or p_thread !~ '^wa:[a-f0-9]{64}$'
    or p_event is null or p_event !~ '^wa:[a-f0-9]{64}$'
    or p_received is null or p_received > clock_timestamp() + interval '5 minutes' then
    return 'invalid';
  end if;
  if exists (select 1 from public.service360_whatsapp_threads t
    where t.organization_id=channel.organization_id and t.channel_id=channel.id
      and t.thread_id=p_thread and t.phone_number_id<>p_phone_number) then return 'conflict'; end if;
  result := codezero_private.service360_receive_external(channel.id,p_digest,p_event,p_thread,'WhatsApp',p_body)->>'status';
  if result = 'accepted' then
    insert into public.service360_whatsapp_threads
      (organization_id,channel_id,thread_id,phone_number_id,encrypted_recipient,last_customer_message_at)
      values (channel.organization_id,channel.id,p_thread,p_phone_number,p_recipient,least(p_received,clock_timestamp()))
      on conflict (organization_id,channel_id,thread_id) do update
        set last_customer_message_at=greatest(service360_whatsapp_threads.last_customer_message_at,excluded.last_customer_message_at);
  end if;
  return result;
end
$$;

create function codezero_private.service360_whatsapp_prepare(
  p_channel uuid, p_digest text, p_phone_number text, p_delivery uuid, p_lease uuid
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  channel public.service360_external_channels;
  delivery public.service360_outbound_messages;
  previous public.service360_whatsapp_dispatch;
  recipient public.service360_whatsapp_threads;
begin
  select * into channel from codezero_private.service360_lock_external_channel(p_channel,p_digest);
  if not found then return jsonb_build_object('status','unauthorized'); end if;
  select * into delivery from public.service360_outbound_messages m
    where m.organization_id=channel.organization_id and m.channel_id=channel.id
      and m.id=p_delivery and m.state='leased' and m.lease_token=p_lease and m.lease_until>clock_timestamp() for update;
  if not found then return jsonb_build_object('status','conflict'); end if;
  select * into previous from public.service360_whatsapp_dispatch s
    where s.organization_id=channel.organization_id and s.delivery_id=delivery.id;
  if found and (previous.outcome <> 'retry' or previous.lease_token=p_lease) then
    return jsonb_build_object('status',case when previous.outcome='reserved' then 'uncertain' else previous.outcome end);
  end if;

  select w.* into recipient from public.service360_whatsapp_threads w
    join public.service360_external_threads t on (t.organization_id,t.channel_id,t.external_id)=(w.organization_id,w.channel_id,w.thread_id)
    where (t.organization_id,t.channel_id,t.ticket_id)=(delivery.organization_id,delivery.channel_id,delivery.ticket_id)
      and w.phone_number_id=p_phone_number and w.last_customer_message_at + interval '24 hours'>clock_timestamp();
  if not found or char_length(delivery.body)>4096 then return jsonb_build_object('status','unavailable'); end if;

  insert into public.service360_whatsapp_dispatch (organization_id,channel_id,delivery_id,lease_token,outcome)
    values (channel.organization_id,channel.id,delivery.id,p_lease,'reserved')
    on conflict (organization_id,delivery_id) do update set lease_token=excluded.lease_token,outcome='reserved';
  return jsonb_build_object('status','reserved','encryptedRecipient',recipient.encrypted_recipient,
    'threadId',recipient.thread_id,'body',delivery.body,
    'sendBefore',least(delivery.lease_until,recipient.last_customer_message_at + interval '24 hours'));
end
$$;

create function codezero_private.service360_whatsapp_finish(
  p_channel uuid, p_digest text, p_delivery uuid, p_lease uuid, p_outcome text, p_hash text
) returns text language plpgsql security definer set search_path = '' as $$
declare
  channel public.service360_external_channels;
  previous public.service360_whatsapp_dispatch;
begin
  select * into channel from codezero_private.service360_lock_external_channel(p_channel,p_digest);
  if not found then return 'unauthorized'; end if;
  if p_outcome is null or p_outcome not in ('accepted','retry','failed','uncertain')
    or (p_outcome='accepted') <> (p_hash is not null)
    or (p_hash is not null and p_hash !~ '^[a-f0-9]{64}$') then return 'invalid'; end if;
  select * into previous from public.service360_whatsapp_dispatch s
    where s.organization_id=channel.organization_id and s.channel_id=channel.id
      and s.delivery_id=p_delivery and s.lease_token=p_lease for update;
  if not found then return 'conflict'; end if;
  if (previous.outcome,previous.message_hash) is not distinct from (p_outcome,p_hash) then return 'recorded'; end if;
  if previous.outcome <> 'reserved' then return 'conflict'; end if;
  update public.service360_whatsapp_dispatch set outcome=p_outcome,message_hash=p_hash
    where organization_id=channel.organization_id and delivery_id=p_delivery;
  if p_outcome='accepted' then
    update public.service360_outbound_messages m set whatsapp_state=r.state
      from public.service360_whatsapp_receipts r
      where (r.organization_id,r.channel_id,r.message_hash)=(channel.organization_id,channel.id,p_hash)
        and (m.organization_id,m.channel_id,m.id)=(channel.organization_id,channel.id,p_delivery);
  end if;
  return 'recorded';
end
$$;

create function codezero_private.service360_whatsapp_receipt(
  p_channel uuid, p_digest text, p_hash text, p_state text, p_observed timestamptz
) returns text language plpgsql security definer set search_path = '' as $$
declare
  channel public.service360_external_channels;
  effective_state text;
  delivery_id uuid;
  progression constant text[] := array['sent','failed','delivered','read'];
begin
  select * into channel from codezero_private.service360_lock_external_channel(p_channel,p_digest);
  if not found then return 'unauthorized'; end if;
  if p_hash is null or p_hash !~ '^[a-f0-9]{64}$' or p_state is null or not (p_state=any(progression))
    or p_observed is null or p_observed>clock_timestamp()+interval '5 minutes' then return 'invalid'; end if;
  insert into public.service360_whatsapp_receipts (organization_id,channel_id,message_hash,state,observed_at)
    values (channel.organization_id,channel.id,p_hash,p_state,p_observed)
    on conflict (organization_id,channel_id,message_hash) do update
      set state=excluded.state,observed_at=excluded.observed_at
      where array_position(progression,excluded.state)>array_position(progression,service360_whatsapp_receipts.state)
    returning state into effective_state;
  if not found then return 'duplicate'; end if;
  select s.delivery_id into delivery_id from public.service360_whatsapp_dispatch s
    where (s.organization_id,s.channel_id,s.message_hash)=(channel.organization_id,channel.id,p_hash);
  if found then
    update public.service360_outbound_messages m set whatsapp_state=effective_state
      where (m.organization_id,m.channel_id,m.id)=(channel.organization_id,channel.id,delivery_id);
  end if;
  return 'recorded';
end
$$;

create or replace function codezero_private.service360_outbound_audit()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if (old.state, old.attempts, old.whatsapp_state) is not distinct from (new.state, new.attempts, new.whatsapp_state) then
      return null;
    end if;
  end if;
  insert into public.service360_audit (organization_id,entity,entity_id,ticket_id,action,actor_id,changes)
    values (new.organization_id,'service360_outbound_messages',new.id::text,new.ticket_id,tg_op,
      (select auth.uid()),jsonb_strip_nulls(jsonb_build_object('state',new.state,'attempts',new.attempts,'whatsapp_state',new.whatsapp_state)));
  return null;
end
$$;

create function public.service360_whatsapp_receive(p_channel uuid,p_digest text,p_phone_number text,p_event text,p_thread text,p_recipient text,p_body text,p_received timestamptz)
returns text language sql security invoker set search_path = '' as $$
  select codezero_private.service360_whatsapp_receive($1,$2,$3,$4,$5,$6,$7,$8)
$$;
create function public.service360_whatsapp_prepare(p_channel uuid,p_digest text,p_phone_number text,p_delivery uuid,p_lease uuid)
returns jsonb language sql security invoker set search_path = '' as $$
  select codezero_private.service360_whatsapp_prepare($1,$2,$3,$4,$5)
$$;
create function public.service360_whatsapp_finish(p_channel uuid,p_digest text,p_delivery uuid,p_lease uuid,p_outcome text,p_hash text)
returns text language sql security invoker set search_path = '' as $$
  select codezero_private.service360_whatsapp_finish($1,$2,$3,$4,$5,$6)
$$;
create function public.service360_whatsapp_receipt(p_channel uuid,p_digest text,p_hash text,p_state text,p_observed timestamptz)
returns text language sql security invoker set search_path = '' as $$
  select codezero_private.service360_whatsapp_receipt($1,$2,$3,$4,$5)
$$;

revoke all on function codezero_private.service360_whatsapp_receive(uuid,text,text,text,text,text,text,timestamptz),
  codezero_private.service360_whatsapp_prepare(uuid,text,text,uuid,uuid),
  codezero_private.service360_whatsapp_finish(uuid,text,uuid,uuid,text,text),
  codezero_private.service360_whatsapp_receipt(uuid,text,text,text,timestamptz),
  public.service360_whatsapp_receive(uuid,text,text,text,text,text,text,timestamptz),
  public.service360_whatsapp_prepare(uuid,text,text,uuid,uuid),
  public.service360_whatsapp_finish(uuid,text,uuid,uuid,text,text),
  public.service360_whatsapp_receipt(uuid,text,text,text,timestamptz)
  from public, anon, authenticated, service_role;
grant execute on function codezero_private.service360_whatsapp_receive(uuid,text,text,text,text,text,text,timestamptz),
  codezero_private.service360_whatsapp_prepare(uuid,text,text,uuid,uuid),
  codezero_private.service360_whatsapp_finish(uuid,text,uuid,uuid,text,text),
  codezero_private.service360_whatsapp_receipt(uuid,text,text,text,timestamptz),
  public.service360_whatsapp_receive(uuid,text,text,text,text,text,text,timestamptz),
  public.service360_whatsapp_prepare(uuid,text,text,uuid,uuid),
  public.service360_whatsapp_finish(uuid,text,uuid,uuid,text,text),
  public.service360_whatsapp_receipt(uuid,text,text,text,timestamptz) to service_role;
commit;
