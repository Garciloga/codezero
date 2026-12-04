begin;

create table public.service360_resend_threads (
  organization_id uuid not null,
  channel_id uuid not null,
  thread_id text not null,
  sender_hash text not null check (sender_hash ~ '^[a-f0-9]{64}$'),
  envelope text not null check (char_length(envelope) between 32 and 4096 and envelope ~ '^[A-Za-z0-9_-]+$'),
  primary key (organization_id, channel_id, thread_id),
  foreign key (organization_id, channel_id, thread_id)
    references public.service360_external_threads(organization_id, channel_id, external_id)
);

create table public.service360_resend_references (
  organization_id uuid not null,
  channel_id uuid not null,
  sender_hash text not null check (sender_hash ~ '^[a-f0-9]{64}$'),
  message_hash text not null check (message_hash ~ '^[a-f0-9]{64}$'),
  thread_id text not null,
  primary key (organization_id, channel_id, sender_hash, message_hash),
  foreign key (organization_id, channel_id, thread_id)
    references public.service360_resend_threads(organization_id, channel_id, thread_id)
);

create table public.service360_resend_dispatch (
  organization_id uuid not null,
  channel_id uuid not null,
  delivery_id uuid not null,
  thread_id text not null,
  lease_token uuid not null,
  first_attempt_at timestamptz not null default clock_timestamp(),
  mailbox text not null,
  send_from text not null,
  provider_hash text check (provider_hash ~ '^[a-f0-9]{64}$'),
  primary key (organization_id, delivery_id),
  unique (organization_id, channel_id, provider_hash),
  foreign key (organization_id, delivery_id) references public.service360_outbound_messages(organization_id, id),
  foreign key (organization_id, channel_id, thread_id)
    references public.service360_resend_threads(organization_id, channel_id, thread_id)
);

create index service360_resend_threads_sender_idx
  on public.service360_resend_threads (organization_id, channel_id, sender_hash);
create index service360_resend_dispatch_thread_idx
  on public.service360_resend_dispatch (organization_id, channel_id, thread_id);

alter table public.service360_resend_threads enable row level security;
alter table public.service360_resend_references enable row level security;
alter table public.service360_resend_dispatch enable row level security;
revoke all on public.service360_resend_threads, public.service360_resend_references, public.service360_resend_dispatch
  from public, anon, authenticated, service_role;

alter table public.service360_outbound_messages add column resend_state text
  check (resend_state in ('sent','delayed','failed','delivered','bounced','suppressed','complained'));
grant select (resend_state) on public.service360_outbound_messages to authenticated;

create function codezero_private.service360_resend_receive(
  p_channel uuid, p_digest text, p_event text, p_thread text, p_reply_thread text, p_sender text, p_envelope text,
  p_message_hash text, p_reference_hashes text[], p_subject text, p_body text
) returns text language plpgsql security definer set search_path='' as $$
declare
  channel public.service360_external_channels;
  origin_thread text;
  result text;
begin
  select * into channel from codezero_private.service360_lock_external_channel(p_channel,p_digest);
  if not found then return 'unauthorized'; end if;
  if p_event is null or p_event !~ '^resend:[0-9a-f-]{36}$' or p_thread is null or p_thread !~ '^email:[a-f0-9]{32}$'
    or p_sender is null or p_sender !~ '^[a-f0-9]{64}$' or p_envelope is null or char_length(p_envelope) not between 32 and 4096 or p_envelope !~ '^[A-Za-z0-9_-]+$'
    or (p_message_hash is not null and p_message_hash !~ '^[a-f0-9]{64}$')
    or coalesce(cardinality(p_reference_hashes),0)>16 then return 'invalid'; end if;

  select m.external_thread_id into origin_thread
    from public.service360_inbound_messages m
    where (m.organization_id,m.channel_id,m.event_id)=(channel.organization_id,channel.id,p_event);
  if origin_thread is null and p_reply_thread is not null then
    select t.thread_id into origin_thread from public.service360_resend_threads t
      where (t.organization_id,t.channel_id,t.thread_id,t.sender_hash)=(channel.organization_id,channel.id,p_reply_thread,p_sender);
    -- An explicit alias is valid only for the sender on that thread.
    if origin_thread is null then return 'ignored'; end if;
  elsif origin_thread is null then
    select r.thread_id into origin_thread
      from unnest(p_reference_hashes) with ordinality h(hash, seq)
      join public.service360_resend_references r on (r.organization_id,r.channel_id,r.sender_hash,r.message_hash)
        =(channel.organization_id,channel.id,p_sender,h.hash)
      order by h.seq limit 1;
  end if;

  origin_thread := coalesce(origin_thread,p_thread);
  result := codezero_private.service360_receive_external(channel.id,p_digest,p_event,origin_thread,p_subject,p_body)->>'status';
  if result = 'accepted' then
    insert into public.service360_resend_threads (organization_id,channel_id,thread_id,sender_hash,envelope)
      values (channel.organization_id,channel.id,origin_thread,p_sender,p_envelope) on conflict do nothing;
    if p_message_hash is not null then
      insert into public.service360_resend_references (organization_id,channel_id,sender_hash,message_hash,thread_id)
        values (channel.organization_id,channel.id,p_sender,p_message_hash,origin_thread) on conflict do nothing;
    end if;
  end if;
  return result;
end
$$;

create function codezero_private.service360_resend_prepare(
  p_channel uuid, p_digest text, p_delivery uuid, p_lease uuid, p_mailbox text, p_send_from text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  channel public.service360_external_channels;
  delivery public.service360_outbound_messages;
  dispatch public.service360_resend_dispatch;
  thread public.service360_resend_threads;
begin
  select * into channel from codezero_private.service360_lock_external_channel(p_channel,p_digest);
  if not found then return jsonb_build_object('status','unauthorized'); end if;
  select * into delivery from public.service360_outbound_messages m
    where (m.organization_id,m.channel_id,m.id,m.lease_token)=(channel.organization_id,channel.id,p_delivery,p_lease)
      and m.state='leased' and m.lease_until>clock_timestamp() for update;
  if not found then return jsonb_build_object('status','conflict'); end if;
  select w.* into thread from public.service360_resend_threads w
    join public.service360_external_threads t on (t.organization_id,t.channel_id,t.external_id)=(w.organization_id,w.channel_id,w.thread_id)
    where (t.organization_id,t.channel_id,t.ticket_id)=(delivery.organization_id,delivery.channel_id,delivery.ticket_id);
  if not found then return jsonb_build_object('status','unavailable'); end if;
  select * into dispatch from public.service360_resend_dispatch d
    where (d.organization_id,d.delivery_id)=(channel.organization_id,delivery.id);
  if found then
    if dispatch.provider_hash is not null then
      return jsonb_build_object('status',case when delivery.resend_state in ('failed','bounced','suppressed','complained')
        then 'failed' else 'accepted' end);
    end if;
    if dispatch.first_attempt_at + interval '23 hours' <= clock_timestamp()
      or (dispatch.mailbox,dispatch.send_from) is distinct from (p_mailbox,p_send_from) then
      return jsonb_build_object('status','unavailable');
    end if;
  end if;
  if exists (
    select 1 from public.service360_resend_threads w
      join public.service360_resend_dispatch d using (organization_id,channel_id,thread_id)
      join public.service360_outbound_messages m on (m.organization_id,m.channel_id,m.id)=(d.organization_id,d.channel_id,d.delivery_id)
      where (w.organization_id,w.channel_id,w.sender_hash)=(channel.organization_id,channel.id,thread.sender_hash)
        and m.resend_state in ('bounced','suppressed','complained')
  ) then return jsonb_build_object('status','suppressed'); end if;

  insert into public.service360_resend_dispatch
    (organization_id,channel_id,delivery_id,thread_id,lease_token,mailbox,send_from)
    values (channel.organization_id,channel.id,delivery.id,thread.thread_id,p_lease,p_mailbox,p_send_from)
    on conflict (organization_id,delivery_id) do update set lease_token=excluded.lease_token;
  return jsonb_build_object('status','reserved','threadId',thread.thread_id,'envelope',thread.envelope,'body',delivery.body,
    'sendBefore',least(delivery.lease_until,coalesce(dispatch.first_attempt_at,clock_timestamp())+interval '23 hours'));
end
$$;

create function codezero_private.service360_resend_finish(
  p_channel uuid, p_digest text, p_delivery uuid, p_lease uuid, p_hash text
) returns text language plpgsql security definer set search_path='' as $$
declare
  channel public.service360_external_channels;
begin
  select * into channel from codezero_private.service360_lock_external_channel(p_channel,p_digest);
  if not found then return 'unauthorized'; end if;
  if p_hash is null or p_hash !~ '^[a-f0-9]{64}$' then return 'invalid'; end if;
  update public.service360_resend_dispatch d set provider_hash=p_hash
    where (d.organization_id,d.channel_id,d.delivery_id,d.lease_token)=(channel.organization_id,channel.id,p_delivery,p_lease)
      and (d.provider_hash is null or d.provider_hash=p_hash);
  if not found then return 'conflict'; end if;
  return 'recorded';
end
$$;

create function codezero_private.service360_resend_receipt(
  p_channel uuid, p_digest text, p_delivery uuid, p_hash text, p_state text, p_message_hash text
) returns text language plpgsql security definer set search_path='' as $$
declare
  channel public.service360_external_channels;
  dispatch public.service360_resend_dispatch;
  progression constant text[] := array['sent','delayed','failed','delivered','bounced','suppressed','complained'];
begin
  select * into channel from codezero_private.service360_lock_external_channel(p_channel,p_digest);
  if not found then return 'unauthorized'; end if;
  if p_hash is null or p_hash !~ '^[a-f0-9]{64}$' or p_state is null or not (p_state=any(progression))
    or (p_message_hash is not null and p_message_hash !~ '^[a-f0-9]{64}$') then return 'invalid'; end if;
  update public.service360_resend_dispatch d set provider_hash=p_hash
    where (d.organization_id,d.channel_id,d.delivery_id)=(channel.organization_id,channel.id,p_delivery)
      and (d.provider_hash is null or d.provider_hash=p_hash)
    returning * into dispatch;
  if not found then return 'ignored'; end if;

  if p_message_hash is not null then
    insert into public.service360_resend_references (organization_id,channel_id,sender_hash,message_hash,thread_id)
      select t.organization_id,t.channel_id,t.sender_hash,p_message_hash,t.thread_id
        from public.service360_resend_threads t
        where (t.organization_id,t.channel_id,t.thread_id)=(dispatch.organization_id,dispatch.channel_id,dispatch.thread_id)
      on conflict do nothing;
  end if;
  update public.service360_outbound_messages m set resend_state=p_state
    where (m.organization_id,m.channel_id,m.id)=(channel.organization_id,channel.id,dispatch.delivery_id)
      and array_position(progression,p_state)>coalesce(array_position(progression,m.resend_state),0);
  if not found then return 'duplicate'; end if;
  return 'recorded';
end
$$;

create or replace function codezero_private.service360_outbound_audit()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if tg_op='UPDATE' then
    if (old.state,old.attempts,old.whatsapp_state,old.resend_state) is not distinct from
      (new.state,new.attempts,new.whatsapp_state,new.resend_state) then return null; end if;
  end if;
  insert into public.service360_audit (organization_id,entity,entity_id,ticket_id,action,actor_id,changes)
    values (new.organization_id,'service360_outbound_messages',new.id::text,new.ticket_id,tg_op,
      (select auth.uid()),jsonb_strip_nulls(jsonb_build_object('state',new.state,'attempts',new.attempts,
        'whatsapp_state',new.whatsapp_state,'resend_state',new.resend_state)));
  return null;
end
$$;

create function public.service360_resend_receive(
  p_channel uuid,p_digest text,p_event text,p_thread text,p_reply_thread text,p_sender text,p_envelope text,
  p_message_hash text,p_reference_hashes text[],p_subject text,p_body text
) returns text language sql security invoker set search_path='' as $$
  select codezero_private.service360_resend_receive($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
$$;
create function public.service360_resend_prepare(
  p_channel uuid,p_digest text,p_delivery uuid,p_lease uuid,p_mailbox text,p_send_from text
) returns jsonb language sql security invoker set search_path='' as $$
  select codezero_private.service360_resend_prepare($1,$2,$3,$4,$5,$6)
$$;
create function public.service360_resend_finish(
  p_channel uuid,p_digest text,p_delivery uuid,p_lease uuid,p_hash text
) returns text language sql security invoker set search_path='' as $$
  select codezero_private.service360_resend_finish($1,$2,$3,$4,$5)
$$;
create function public.service360_resend_receipt(
  p_channel uuid,p_digest text,p_delivery uuid,p_hash text,p_state text,p_message_hash text
) returns text language sql security invoker set search_path='' as $$
  select codezero_private.service360_resend_receipt($1,$2,$3,$4,$5,$6)
$$;

revoke all on function codezero_private.service360_resend_receive(uuid,text,text,text,text,text,text,text,text[],text,text),
  codezero_private.service360_resend_prepare(uuid,text,uuid,uuid,text,text),
  codezero_private.service360_resend_finish(uuid,text,uuid,uuid,text),
  codezero_private.service360_resend_receipt(uuid,text,uuid,text,text,text),
  public.service360_resend_receive(uuid,text,text,text,text,text,text,text,text[],text,text),
  public.service360_resend_prepare(uuid,text,uuid,uuid,text,text),
  public.service360_resend_finish(uuid,text,uuid,uuid,text),
  public.service360_resend_receipt(uuid,text,uuid,text,text,text)
  from public, anon, authenticated, service_role;
grant execute on function codezero_private.service360_resend_receive(uuid,text,text,text,text,text,text,text,text[],text,text),
  codezero_private.service360_resend_prepare(uuid,text,uuid,uuid,text,text),
  codezero_private.service360_resend_finish(uuid,text,uuid,uuid,text),
  codezero_private.service360_resend_receipt(uuid,text,uuid,text,text,text),
  public.service360_resend_receive(uuid,text,text,text,text,text,text,text,text[],text,text),
  public.service360_resend_prepare(uuid,text,uuid,uuid,text,text),
  public.service360_resend_finish(uuid,text,uuid,uuid,text),
  public.service360_resend_receipt(uuid,text,uuid,text,text,text) to service_role;
commit;
