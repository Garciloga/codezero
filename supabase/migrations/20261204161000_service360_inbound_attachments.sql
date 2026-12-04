begin;

-- Private staging for inbound files. No direct table access and no public URLs.
create table codezero_private.service360_inbound_attachments (
  organization_id uuid not null,
  channel_id uuid not null,
  event_id text not null,
  attachment_id uuid not null,
  filename text not null check (char_length(filename) between 1 and 120 and filename !~ '[[:cntrl:]/\\]' and lower(right(filename,4))='.pdf'),
  payload bytea not null check (octet_length(payload) between 5 and 524288 and substring(payload from 1 for 5)=decode('255044462d','hex')),
  created_at timestamptz not null default clock_timestamp(),
  primary key (organization_id,channel_id,event_id,attachment_id),
  foreign key (organization_id,channel_id,event_id)
    references public.service360_inbound_messages(organization_id,channel_id,event_id) on delete cascade
);
alter table codezero_private.service360_inbound_attachments enable row level security;
revoke all on codezero_private.service360_inbound_attachments from public,anon,authenticated,service_role;

create function codezero_private.service360_store_inbound_attachment(
  p_channel uuid,p_digest text,p_event text,p_id uuid,p_filename text,p_payload text
) returns text language plpgsql security definer set search_path='' as $$
declare
  channel public.service360_external_channels;
  parent public.service360_inbound_messages;
  v_binary bytea;
begin
  select * into channel from codezero_private.service360_lock_external_channel(p_channel,p_digest);
  if not found then return 'unauthorized'; end if;
  if p_id is null or p_event is null or p_event !~ '^resend:[0-9a-f-]{36}$'
    or p_filename is null or char_length(p_filename) not between 1 and 120
    or p_filename ~ '[[:cntrl:]/\\]' or lower(right(p_filename,4))<>'.pdf'
    or p_payload is null or char_length(p_payload) not between 8 and 699052 then return 'invalid'; end if;
  v_binary := decode(p_payload,'base64');
  if octet_length(v_binary) not between 5 and 524288 or substring(v_binary from 1 for 5)<>decode('255044462d','hex') then return 'invalid'; end if;
  select * into parent from public.service360_inbound_messages m
    where (m.organization_id,m.channel_id,m.event_id)=(channel.organization_id,channel.id,p_event) for update;
  if not found then return 'not_found'; end if;
  if exists(select 1 from codezero_private.service360_inbound_attachments a
    where (a.organization_id,a.channel_id,a.event_id,a.attachment_id)=(channel.organization_id,channel.id,p_event,p_id)) then
    if exists(select 1 from codezero_private.service360_inbound_attachments a
      where (a.organization_id,a.channel_id,a.event_id,a.attachment_id)=(channel.organization_id,channel.id,p_event,p_id)
        and a.filename=p_filename and a.payload=v_binary) then return 'duplicate'; end if;
    return 'conflict';
  end if;
  if (select count(*) from codezero_private.service360_inbound_attachments a
    where (a.organization_id,a.channel_id,a.event_id)=(channel.organization_id,channel.id,p_event))>=5 then return 'limit'; end if;
  insert into codezero_private.service360_inbound_attachments(organization_id,channel_id,event_id,attachment_id,filename,payload)
    values(channel.organization_id,channel.id,p_event,p_id,p_filename,v_binary);
  insert into public.service360_audit(organization_id,entity,entity_id,ticket_id,action,actor_id,changes)
    values(channel.organization_id,'service360_inbound_attachments',p_id::text,parent.ticket_id,'INSERT',null,
      jsonb_build_object('bytes',octet_length(v_binary)));
  return 'stored';
exception when invalid_parameter_value or check_violation or data_exception then return 'invalid';
end
$$;

create function public.service360_store_inbound_attachment(p_channel uuid,p_digest text,p_event text,p_id uuid,p_filename text,p_payload text)
returns text language sql security invoker set search_path='' as $$
  select codezero_private.service360_store_inbound_attachment($1,$2,$3,$4,$5,$6)
$$;
revoke all on function codezero_private.service360_store_inbound_attachment(uuid,text,text,uuid,text,text),
  public.service360_store_inbound_attachment(uuid,text,text,uuid,text,text) from public,anon,authenticated,service_role;
grant execute on function codezero_private.service360_store_inbound_attachment(uuid,text,text,uuid,text,text),
  public.service360_store_inbound_attachment(uuid,text,text,uuid,text,text) to service_role;

-- Staff reads are scoped to the ticket's organization and current module permissions.
create function codezero_private.service360_list_inbound_attachments(p_org uuid,p_ticket uuid)
returns table(channel_id uuid,event_id text,attachment_id uuid,filename text,bytes integer)
language sql stable security definer set search_path='' as $$
  select a.channel_id,a.event_id,a.attachment_id,a.filename,octet_length(a.payload)
  from codezero_private.service360_inbound_attachments a
  join public.service360_inbound_messages m using(organization_id,channel_id,event_id)
  where m.organization_id=p_org and m.ticket_id=p_ticket
    and auth.uid() is not null and codezero_private.service360_can(p_org,'read')
  order by a.created_at,a.attachment_id
$$;
create function codezero_private.service360_read_inbound_attachment(p_org uuid,p_ticket uuid,p_channel uuid,p_event text,p_id uuid)
returns table(filename text,payload text)
language sql stable security definer set search_path='' as $$
  select a.filename,encode(a.payload,'base64')
  from codezero_private.service360_inbound_attachments a
  join public.service360_inbound_messages m using(organization_id,channel_id,event_id)
  where (m.organization_id,m.ticket_id,a.channel_id,a.event_id,a.attachment_id)=(p_org,p_ticket,p_channel,p_event,p_id)
    and auth.uid() is not null and codezero_private.service360_can(p_org,'read')
$$;
create function public.service360_list_inbound_attachments(p_org uuid,p_ticket uuid)
returns table(channel_id uuid,event_id text,attachment_id uuid,filename text,bytes integer)
language sql stable security invoker set search_path='' as $$
  select * from codezero_private.service360_list_inbound_attachments($1,$2)
$$;
create function public.service360_read_inbound_attachment(p_org uuid,p_ticket uuid,p_channel uuid,p_event text,p_id uuid)
returns table(filename text,payload text)
language sql stable security invoker set search_path='' as $$
  select * from codezero_private.service360_read_inbound_attachment($1,$2,$3,$4,$5)
$$;
revoke all on function codezero_private.service360_list_inbound_attachments(uuid,uuid),
  public.service360_list_inbound_attachments(uuid,uuid),
  codezero_private.service360_read_inbound_attachment(uuid,uuid,uuid,text,uuid),
  public.service360_read_inbound_attachment(uuid,uuid,uuid,text,uuid) from public,anon,authenticated,service_role;
grant execute on function codezero_private.service360_list_inbound_attachments(uuid,uuid),
  public.service360_list_inbound_attachments(uuid,uuid),
  codezero_private.service360_read_inbound_attachment(uuid,uuid,uuid,text,uuid),
  public.service360_read_inbound_attachment(uuid,uuid,uuid,text,uuid) to authenticated;

commit;
