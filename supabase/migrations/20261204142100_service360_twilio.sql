begin;

alter table public.service360_external_channels add column phone_enabled boolean not null default false
  check (not phone_enabled or web_kind is null);
grant select (phone_enabled) on public.service360_external_channels to authenticated;

alter table public.service360_calls
  alter column recorded_by drop not null,
  add column source text not null default 'manual' check (source in ('manual','twilio')),
  add constraint service360_call_source_actor check ((source='manual')=(recorded_by is not null));

drop trigger service360_limit_call on public.service360_calls;
create trigger service360_limit_call before insert on public.service360_calls
  for each row when (new.source='manual') execute function codezero_private.service360_limit_write();

create function codezero_private.service360_enable_phone_channel(p_org uuid,p_channel uuid)
returns text language plpgsql security definer set search_path='' as $$
begin
  if not codezero_private.service360_can(p_org,'configure') then
    raise exception using errcode='42501',message='SERVICE360_PHONE_CHANNEL_FORBIDDEN';
  end if;
  perform 1 from public.service360_external_channels c
    where (c.organization_id,c.id)=(p_org,p_channel) and c.active and c.web_kind is null for update;
  if not found then return 'invalid'; end if;

  if exists (select 1 from public.service360_tickets t
    where (t.organization_id,t.external_channel_id)=(p_org,p_channel)) then
    if exists (select 1 from public.service360_external_channels c
      where (c.organization_id,c.id)=(p_org,p_channel) and c.phone_enabled) then return 'saved'; end if;
    return 'invalid';
  end if;
  update public.service360_external_channels set phone_enabled=true
    where (organization_id,id)=(p_org,p_channel) and not phone_enabled;
  if found then
    insert into public.service360_audit(organization_id,entity,entity_id,action,actor_id,changes)
    values(p_org,'service360_external_channels',p_channel::text,'UPDATE',auth.uid(),'{"phone_enabled":true}');
  end if;
  return 'saved';
end
$$;

create function public.service360_enable_phone_channel(p_org uuid,p_channel uuid)
returns text language sql security invoker set search_path='' as $$
  select codezero_private.service360_enable_phone_channel($1,$2)
$$;

create function codezero_private.service360_block_phone_reply()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if exists(select 1 from public.service360_external_channels c
    where (c.organization_id,c.id)=(new.organization_id,new.channel_id) and c.phone_enabled) then
    raise exception using errcode='23514',message='SERVICE360_PHONE_CHANNEL';
  end if;
  return new;
end
$$;
create trigger service360_block_phone_reply before insert on public.service360_outbound_messages
  for each row execute function codezero_private.service360_block_phone_reply();

create function codezero_private.service360_receive_twilio_call(
  p_channel uuid,p_digest text,p_reference text,p_direction text,p_outcome text,p_duration integer
) returns jsonb language plpgsql security definer set search_path='' as $$
declare channel public.service360_external_channels; received jsonb; target uuid; call_id uuid;
begin
  select * into channel from codezero_private.service360_lock_external_channel(p_channel,p_digest);
  if not found or not channel.phone_enabled then return '{"status":"unauthorized"}'; end if;
  if p_reference is null or p_reference!~'^[a-f0-9]{64}$'
    or p_direction is null or p_direction not in ('inbound','outbound')
    or p_outcome is null or p_outcome not in ('answered','missed','failed')
    or (p_duration is not null and p_duration not between 0 and 86400)
    or (p_outcome='answered' and p_duration is null)
  then return '{"status":"invalid"}'; end if;

  received:=codezero_private.service360_receive_external(p_channel,p_digest,'twilio:'||p_reference,'twilio:'||p_reference,
    case when p_direction='inbound' then 'Twilio · Llamada entrante' else 'Twilio · Llamada saliente' end,
    concat('Twilio · ',p_outcome,' · ',coalesce(p_duration::text,'—')));
  if received->>'status' not in ('accepted','duplicate') then return received; end if;
  target:=(received->>'ticketId')::uuid;
  if received->>'status'='duplicate' then
    if exists (select 1 from public.service360_calls c
      where (c.organization_id,c.ticket_id)=(channel.organization_id,target) and c.source='twilio') then
      return '{"status":"duplicate"}';
    end if;
    return '{"status":"conflict"}';
  end if;

  insert into public.service360_calls(organization_id,id,ticket_id,direction,outcome,duration_seconds,recorded_by,source)
  values(channel.organization_id,gen_random_uuid(),target,p_direction,p_outcome,p_duration,null,'twilio')
  returning id into call_id;
  insert into public.service360_audit(organization_id,entity,entity_id,ticket_id,action,changes)
  values(channel.organization_id,'service360_calls',call_id::text,target,'INSERT',
    jsonb_strip_nulls(jsonb_build_object('direction',p_direction,'outcome',p_outcome,'duration_seconds',p_duration,'source','twilio')));
  return '{"status":"accepted"}';
end
$$;

create function public.service360_receive_twilio_call(
  p_channel uuid,p_digest text,p_reference text,p_direction text,p_outcome text,p_duration integer
) returns jsonb language sql security invoker set search_path='' as $$
  select codezero_private.service360_receive_twilio_call($1,$2,$3,$4,$5,$6)
$$;

revoke all on function codezero_private.service360_enable_phone_channel(uuid,uuid),
  public.service360_enable_phone_channel(uuid,uuid),codezero_private.service360_block_phone_reply(),
  codezero_private.service360_receive_twilio_call(uuid,text,text,text,text,integer),
  public.service360_receive_twilio_call(uuid,text,text,text,text,integer) from public,anon,authenticated,service_role;
grant execute on function codezero_private.service360_enable_phone_channel(uuid,uuid),
  public.service360_enable_phone_channel(uuid,uuid) to authenticated;
grant execute on function codezero_private.service360_receive_twilio_call(uuid,text,text,text,text,integer),
  public.service360_receive_twilio_call(uuid,text,text,text,text,integer) to service_role;

commit;
