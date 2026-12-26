begin;

create table codezero_private.service360_portal_documents (
  id uuid primary key,
  organization_id uuid not null,
  ticket_id uuid not null,
  customer_id uuid not null,
  filename text not null check (char_length(filename) between 1 and 120 and filename !~ '[[:cntrl:]]' and lower(right(filename,4)) = '.pdf'),
  payload bytea not null check (octet_length(payload) between 5 and 524288 and substring(payload from 1 for 5) = decode('255044462d','hex')),
  foreign key (organization_id, ticket_id) references public.service360_tickets(organization_id, id),
  foreign key (organization_id, customer_id) references public.service360_customers(organization_id, id)
);
create index service360_portal_documents_ticket_idx on codezero_private.service360_portal_documents(organization_id,ticket_id);
alter table codezero_private.service360_portal_documents enable row level security;
revoke all on codezero_private.service360_portal_documents from public, anon, authenticated, service_role;

create function codezero_private.service360_share_portal_document(
  p_org uuid, p_ticket uuid, p_customer uuid, p_id uuid, p_filename text, p_payload text
) returns boolean language plpgsql security definer set search_path = '' as $$
declare
  linked uuid;
begin
  if not codezero_private.service360_can(p_org, 'supervise') then raise insufficient_privilege; end if;
  if p_payload is null or char_length(p_payload) not between 8 and 699052 or p_id is null
    or p_filename is null or char_length(p_filename) not between 1 and 120 or p_filename ~ '[[:cntrl:]]' then
    return false;
  end if;
  perform 1 from public.service360_tickets where (organization_id,id)=(p_org,p_ticket) for update;
  if not found then return false; end if;
  select customer_id into linked from public.service360_customer_tickets where (organization_id,ticket_id)=(p_org,p_ticket);
  if linked is null or linked is distinct from p_customer then return false; end if;
  if exists(select 1 from codezero_private.service360_portal_documents
    where (id,organization_id,ticket_id,customer_id)=(p_id,p_org,p_ticket,p_customer)
      and filename=p_filename and payload=decode(p_payload,'base64')) then return true; end if;
  if (select count(*) from codezero_private.service360_portal_documents where (organization_id,ticket_id)=(p_org,p_ticket)) >= 10
    then return false; end if;
  insert into codezero_private.service360_portal_documents values(p_id,p_org,p_ticket,p_customer,p_filename,decode(p_payload,'base64'));
  insert into public.service360_audit(organization_id,entity,entity_id,ticket_id,action,actor_id,changes)
    values(p_org,'service360_portal_documents',p_id::text,p_ticket,'INSERT',auth.uid(),'{}');
  return true;
exception when invalid_parameter_value or check_violation or unique_violation then return false;
end
$$;

create function codezero_private.service360_remove_portal_document(p_org uuid,p_ticket uuid,p_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not codezero_private.service360_can(p_org, 'supervise') then raise insufficient_privilege; end if;
  delete from codezero_private.service360_portal_documents where (organization_id,ticket_id,id)=(p_org,p_ticket,p_id);
  if found then
    insert into public.service360_audit(organization_id,entity,entity_id,ticket_id,action,actor_id,changes)
      values(p_org,'service360_portal_documents',p_id::text,p_ticket,'DELETE',auth.uid(),'{}');
  end if;
  return true;
end
$$;

create function codezero_private.service360_portal_documents()
returns table(id uuid,ticket_id uuid,filename text)
language sql stable security definer set search_path = '' as $$
  select d.id,d.ticket_id,d.filename
  from codezero_private.service360_portal_documents d
  join public.service360_customer_tickets x
    on (x.organization_id,x.ticket_id,x.customer_id)=(d.organization_id,d.ticket_id,d.customer_id)
  where exists(select 1 from codezero_private.service360_portal_scope() s
    where (s.organization_id,s.customer_id)=(d.organization_id,d.customer_id))
  and exists(select 1 from codezero_private.service360_portal_cases() c where c.ticket_id=d.ticket_id)
  order by d.id
$$;

create function codezero_private.service360_ticket_documents(p_org uuid,p_ticket uuid)
returns table(id uuid,filename text)
language sql stable security definer set search_path = '' as $$
  select d.id,d.filename from codezero_private.service360_portal_documents d
  where (d.organization_id,d.ticket_id)=(p_org,p_ticket) and codezero_private.service360_can(p_org,'supervise')
  order by d.id
$$;

create function codezero_private.service360_download_portal_document(p_id uuid)
returns table(filename text,payload text)
language sql stable security definer set search_path = '' as $$
  select d.filename,encode(d.payload,'base64')
  from codezero_private.service360_portal_documents d
  join public.service360_customer_tickets x
    on (x.organization_id,x.ticket_id,x.customer_id)=(d.organization_id,d.ticket_id,d.customer_id)
  where d.id=p_id and exists(select 1 from codezero_private.service360_portal_scope() s
    where (s.organization_id,s.customer_id)=(d.organization_id,d.customer_id))
$$;

create function public.service360_share_portal_document(p_org uuid,p_ticket uuid,p_customer uuid,p_id uuid,p_filename text,p_payload text)
returns boolean language sql security invoker set search_path = '' as $$
  select codezero_private.service360_share_portal_document(p_org,p_ticket,p_customer,p_id,p_filename,p_payload)
$$;
create function public.service360_remove_portal_document(p_org uuid,p_ticket uuid,p_id uuid)
returns boolean language sql security invoker set search_path = '' as $$
  select codezero_private.service360_remove_portal_document(p_org,p_ticket,p_id)
$$;
create function public.service360_portal_documents()
returns table(id uuid,ticket_id uuid,filename text) language sql stable security invoker set search_path = '' as $$
  select * from codezero_private.service360_portal_documents()
$$;
create function public.service360_ticket_documents(p_org uuid,p_ticket uuid)
returns table(id uuid,filename text) language sql stable security invoker set search_path = '' as $$
  select * from codezero_private.service360_ticket_documents(p_org,p_ticket)
$$;
create function public.service360_download_portal_document(p_id uuid)
returns table(filename text,payload text) language sql stable security invoker set search_path = '' as $$
  select * from codezero_private.service360_download_portal_document(p_id)
$$;

revoke all on function
  codezero_private.service360_share_portal_document(uuid,uuid,uuid,uuid,text,text), public.service360_share_portal_document(uuid,uuid,uuid,uuid,text,text),
  codezero_private.service360_remove_portal_document(uuid,uuid,uuid), public.service360_remove_portal_document(uuid,uuid,uuid),
  codezero_private.service360_portal_documents(), public.service360_portal_documents(),
  codezero_private.service360_ticket_documents(uuid,uuid), public.service360_ticket_documents(uuid,uuid),
  codezero_private.service360_download_portal_document(uuid), public.service360_download_portal_document(uuid)
  from public, anon, authenticated, service_role;
grant execute on function
  codezero_private.service360_share_portal_document(uuid,uuid,uuid,uuid,text,text), public.service360_share_portal_document(uuid,uuid,uuid,uuid,text,text),
  codezero_private.service360_remove_portal_document(uuid,uuid,uuid), public.service360_remove_portal_document(uuid,uuid,uuid),
  codezero_private.service360_portal_documents(), public.service360_portal_documents(),
  codezero_private.service360_ticket_documents(uuid,uuid), public.service360_ticket_documents(uuid,uuid),
  codezero_private.service360_download_portal_document(uuid), public.service360_download_portal_document(uuid)
  to authenticated;

commit;
