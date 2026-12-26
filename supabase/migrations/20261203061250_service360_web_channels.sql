begin;

alter table public.service360_external_channels add column web_kind text check (web_kind in ('chat','form'));
grant select (web_kind) on public.service360_external_channels to authenticated;

-- Web channels have a server-only digest so their public URL cannot be used to
-- obtain a generic API credential or claim the organization's outbound queue.
create function codezero_private.service360_protect_web_channel()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.web_kind is not null and (new.credential_digest, new.web_kind) is distinct from (old.credential_digest, old.web_kind) then
    raise exception using errcode = '42501', message = 'SERVICE360_WEB_CHANNEL_CREDENTIAL';
  end if;
  return new;
end
$$;
revoke all on function codezero_private.service360_protect_web_channel() from public, anon, authenticated, service_role;
create trigger service360_protect_web_channel before update on public.service360_external_channels
  for each row execute function codezero_private.service360_protect_web_channel();

create function codezero_private.service360_configure_web(p_org uuid, p_brand uuid, p_name text, p_kind text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  channel uuid;
  digest text := encode(sha256(convert_to(gen_random_uuid()::text || gen_random_uuid()::text,'UTF8')),'hex');
begin
  if p_kind is null or p_kind not in ('chat','form') then return null; end if;
  channel := codezero_private.service360_configure_channel(p_org,null,p_brand,p_name,digest);
  update public.service360_external_channels set web_kind = p_kind
    where organization_id = p_org and id = channel;
  return channel;
end
$$;

create function codezero_private.service360_web(
  p_channel uuid, p_action text, p_thread text, p_request uuid, p_subject text, p_body text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  channel public.service360_external_channels;
  digest text;
  thread text := 'web:' || p_thread;
  v_event text;
  target public.service360_tickets;
  quota integer;
  bucket timestamptz := date_trunc('minute', statement_timestamp());
  replies jsonb;
  incoming jsonb;
begin
  if p_action is null or p_action not in ('describe','send','read') then return jsonb_build_object('status','invalid'); end if;
  select c.credential_digest into digest from public.service360_external_channels c
    where c.id = p_channel and c.web_kind is not null and c.active;
  if not found then return jsonb_build_object('status','unavailable'); end if;
  select * into channel from codezero_private.service360_lock_external_channel(p_channel,digest);
  if not found then return jsonb_build_object('status','unavailable'); end if;
  if p_action = 'describe' then
    return jsonb_build_object('status','available','kind',channel.web_kind,'name',channel.name);
  end if;
  if p_thread is null or p_thread !~ '^[a-f0-9]{64}$' then return jsonb_build_object('status','invalid'); end if;

  insert into public.api_rate_limits (bucket_key,bucket_start,request_count)
    values ('service360:web:' || p_channel,bucket,1)
    on conflict (bucket_key,bucket_start) do update set request_count = api_rate_limits.request_count + 1
    where api_rate_limits.request_count < 600 returning request_count into quota;
  if quota is null then return jsonb_build_object('status','rate_limited'); end if;

  select t.* into target from public.service360_external_threads x join public.service360_tickets t
    on (t.organization_id,t.id) = (x.organization_id,x.ticket_id)
    where (x.organization_id,x.channel_id,x.external_id) = (channel.organization_id,channel.id,thread);
  if target.id is not null and target.created_at < statement_timestamp() - interval '7 days' then
    return jsonb_build_object('status','expired');
  end if;
  if p_action = 'send' then
    if p_request is null then return jsonb_build_object('status','invalid'); end if;
    -- Bind the idempotency key to the private thread, even if two visitors reuse a UUID.
    v_event := 'web:' || encode(sha256(convert_to(p_thread || ':' || p_request::text,'UTF8')),'hex');
    if target.id is not null then
      if exists (select 1 from public.service360_inbound_messages m
        where (m.organization_id,m.channel_id,m.event_id) = (channel.organization_id,channel.id,v_event)) then
        return codezero_private.service360_receive_external(p_channel,digest,v_event,thread,target.subject,p_body) - 'ticketId';
      end if;
      if channel.web_kind = 'form' then return jsonb_build_object('status','conflict'); end if;
      insert into public.api_rate_limits (bucket_key,bucket_start,request_count)
        values ('service360:web:send:' || p_channel || ':' || p_thread,bucket,1)
        on conflict (bucket_key,bucket_start) do update set request_count = api_rate_limits.request_count + 1
        where api_rate_limits.request_count < 10 returning request_count into quota;
    else
      insert into public.api_rate_limits (bucket_key,bucket_start,request_count)
        values ('service360:web:open:' || p_channel,bucket,1)
        on conflict (bucket_key,bucket_start) do update set request_count = api_rate_limits.request_count + 1
        where api_rate_limits.request_count < 30 returning request_count into quota;
    end if;
    if quota is null then return jsonb_build_object('status','rate_limited'); end if;
    return codezero_private.service360_receive_external(p_channel,digest,v_event,thread,coalesce(target.subject,p_subject),p_body) - 'ticketId';
  end if;

  if target.id is null then return jsonb_build_object('status','empty'); end if;
  insert into public.api_rate_limits (bucket_key,bucket_start,request_count)
    values ('service360:web:read:' || p_channel || ':' || p_thread,bucket,1)
    on conflict (bucket_key,bucket_start) do update set request_count = api_rate_limits.request_count + 1
    where api_rate_limits.request_count < 12 returning request_count into quota;
  if quota is null then return jsonb_build_object('status','rate_limited'); end if;

  select coalesce(jsonb_agg(jsonb_build_object('id',m.event_id,'body',m.body,'at',m.received_at)
    order by m.received_at,m.event_id),'[]'::jsonb) into incoming
    from (select event_id,body,received_at from public.service360_inbound_messages
      where organization_id=channel.organization_id and ticket_id=target.id
      order by received_at desc,event_id desc limit 50) m;

  with visible as materialized (
    select m.id,m.body,m.created_at from public.service360_outbound_messages m
    where (m.organization_id,m.channel_id,m.ticket_id)=(channel.organization_id,channel.id,target.id)
      and (m.state='sent' or (m.state='pending' and m.available_at<=statement_timestamp()))
    order by m.created_at desc,m.id desc limit 50
  ), served as (
    update public.service360_outbound_messages m set state='sent',last_outcome='sent'
    from visible v where (m.organization_id,m.id)=(channel.organization_id,v.id) and m.state='pending'
    returning m.id
  )
  select coalesce(jsonb_agg(jsonb_build_object('id',id,'body',body,'at',created_at) order by created_at,id),'[]'::jsonb)
    into replies from visible;
  return jsonb_build_object('status','conversation','incoming',incoming,'replies',replies);
end
$$;

create function public.service360_configure_web(p_org uuid,p_brand uuid,p_name text,p_kind text)
returns uuid language sql security invoker set search_path = '' as $$
  select codezero_private.service360_configure_web($1,$2,$3,$4)
$$;
create function public.service360_web(p_channel uuid,p_action text,p_thread text,p_request uuid,p_subject text,p_body text)
returns jsonb language sql security invoker set search_path = '' as $$
  select codezero_private.service360_web($1,$2,$3,$4,$5,$6)
$$;
revoke all on function public.service360_configure_web(uuid,uuid,text,text),
  codezero_private.service360_configure_web(uuid,uuid,text,text),
  public.service360_web(uuid,text,text,uuid,text,text),
  codezero_private.service360_web(uuid,text,text,uuid,text,text) from public,anon,authenticated,service_role;
grant execute on function public.service360_configure_web(uuid,uuid,text,text),
  codezero_private.service360_configure_web(uuid,uuid,text,text) to authenticated;
grant execute on function public.service360_web(uuid,text,text,uuid,text,text),
  codezero_private.service360_web(uuid,text,text,uuid,text,text) to service_role;

commit;
