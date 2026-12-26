begin;
-- Asset documents (responsivas, préstamo, devolución, daños, baja) linked to the existing employee archive and
-- simple-signature requests. The file and signature live in emp_doc_*; this table only links them, immutably.
create table public.inventory_asset_documents (
 organization_id uuid not null, id uuid not null default gen_random_uuid(), asset_id uuid not null,
 kind text not null check(kind in ('delivery','loan','return','damage','retirement')),
 file_id uuid not null, signer_id uuid not null, signature_request_id uuid not null, created_by uuid not null,
 created_at timestamptz not null default now(),
 primary key(organization_id,id), unique(organization_id,signature_request_id),
 foreign key(organization_id,asset_id) references public.inventory_assets(organization_id,id)
);
create index inventory_asset_documents_asset_idx on public.inventory_asset_documents(organization_id,asset_id,created_at desc);
create index inventory_asset_documents_signer_idx on public.inventory_asset_documents(organization_id,signer_id);
alter table public.inventory_asset_documents enable row level security;
revoke all on public.inventory_asset_documents from public,anon,authenticated;
create trigger inventory_asset_documents_immutable before update or delete on public.inventory_asset_documents for each row execute function codezero_private.inventory_reject_history_change();
-- Data for the document. Caller must be able to operate at the asset location. No cost is returned.
create function codezero_private.inventory_responsiva_source(p_org uuid,p_asset uuid,p_kind text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid(); c public.inventory_asset_custody%rowtype; a public.inventory_assets%rowtype; ev public.inventory_asset_events%rowtype; signer uuid; answer jsonb;
begin
 if actor is null or p_kind is null or p_kind not in ('delivery','loan','return','damage','retirement') then raise exception 'invalid document' using errcode='22023';end if;
 select * into c from public.inventory_asset_custody where organization_id=p_org and asset_id=p_asset;
 if not found or not codezero_private.inventory_can(p_org,c.location_id,'assets','operate') then raise exception 'inventory access denied' using errcode='42501';end if;
 select * into strict a from public.inventory_assets where organization_id=p_org and id=p_asset;
 if p_kind='delivery' and c.status<>'assigned' or p_kind='loan' and c.status<>'loaned' or p_kind='damage' and c.status not in ('assigned','loaned') then raise exception 'invalid asset state' using errcode='23514';end if;
 if p_kind in ('delivery','loan','damage') then signer:=c.custodian_id;
  select * into ev from public.inventory_asset_events e where e.organization_id=p_org and e.asset_id=p_asset and e.kind in ('assign','loan') order by e.expected_version desc limit 1;
 elsif p_kind='return' then
  if c.status<>'stored' then raise exception 'invalid asset state' using errcode='23514';end if;
  select * into ev from public.inventory_asset_events e where e.organization_id=p_org and e.asset_id=p_asset order by e.expected_version desc limit 1;
  if ev.kind is distinct from 'return' then raise exception 'invalid asset state' using errcode='23514';end if;
  signer:=ev.custodian_id;
 else
  if c.status<>'retired' then raise exception 'invalid asset state' using errcode='23514';end if;
  select * into ev from public.inventory_asset_events e where e.organization_id=p_org and e.asset_id=p_asset and e.kind='retire' order by e.expected_version desc limit 1;
  select r.decided_by into signer from public.inventory_retirement_requests r where r.organization_id=p_org and r.asset_id=p_asset and r.status='approved' order by r.decided_at desc limit 1;
 end if;
 if signer is null then raise exception 'invalid asset state' using errcode='23514';end if;
 select jsonb_build_object('kind',p_kind,'organization_name',(select o.name from public.organizations o where o.id=p_org),
  'location_name',(select l.name from public.inventory_locations l where l.organization_id=p_org and l.id=c.location_id),
  'signer_id',signer,'signer_name',(select coalesce(nullif(m.display_name,''),'Colaborador') from public.organization_memberships m where m.organization_id=p_org and m.user_id=signer and m.active),
  'asset',jsonb_build_object('id',a.id,'tag',a.tag,'name',a.name,'manufacturer',a.manufacturer,'model',a.model,'serial',a.serial,'condition',coalesce(ev.condition,c.condition),'status',c.status,'due_at',c.due_at),
  'event_at',ev.recorded_at,'event_reason',ev.reason,
  'accessories',(select coalesce(jsonb_agg(jsonb_build_object('tag',ch.tag,'name',ch.name,'serial',ch.serial,'condition',cc.condition) order by ch.tag),'[]'::jsonb)
    from public.inventory_accessory_links l join public.inventory_assets ch on ch.organization_id=l.organization_id and ch.id=l.child_id
    join public.inventory_asset_custody cc on cc.organization_id=l.organization_id and cc.asset_id=l.child_id
    where l.organization_id=p_org and l.parent_id=a.id)) into answer;
 if answer->>'signer_name' is null then raise exception 'inactive signer' using errcode='23514';end if;
 return answer;
end $$;
create function codezero_private.inventory_asset_document_link(p_org uuid,p_asset uuid,p_kind text,p_file uuid,p_signer uuid,p_request uuid)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare actor uuid:=auth.uid(); loc uuid; doc uuid:=gen_random_uuid();
begin
 select location_id into loc from public.inventory_asset_custody where organization_id=p_org and asset_id=p_asset;
 if actor is null or loc is null or not codezero_private.inventory_can(p_org,loc,'assets','operate') then raise exception 'inventory access denied' using errcode='42501';end if;
 if p_kind not in ('delivery','loan','return','damage','retirement') then raise exception 'invalid document' using errcode='22023';end if;
 if not exists(select 1 from public.emp_doc_signature_requests r join public.emp_doc_files f on f.organization_id=r.organization_id and f.id=r.file_id
   where r.organization_id=p_org and r.id=p_request and r.file_id=p_file and r.signer_user_id=p_signer and r.requested_by=actor and f.deleted_at is null) then raise exception 'document not found' using errcode='42501';end if;
 insert into public.inventory_asset_documents(organization_id,id,asset_id,kind,file_id,signer_id,signature_request_id,created_by) values(p_org,doc,p_asset,p_kind,p_file,p_signer,p_request,actor)
 on conflict(organization_id,signature_request_id) do nothing;
 return jsonb_build_object('ok',true,'event_id',doc);
end $$;
-- Viewers of the location see the documents of an asset; an employee sees the ones they must sign or signed.
create function codezero_private.inventory_asset_documents_read(p_org uuid,p_asset uuid,p_mine boolean)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid(); loc uuid; answer jsonb;
begin
 if actor is null then raise exception 'inventory access denied' using errcode='42501';end if;
 if not coalesce(p_mine,false) then
  select location_id into loc from public.inventory_asset_custody where organization_id=p_org and asset_id=p_asset;
  if loc is null or not codezero_private.inventory_can(p_org,loc,'assets','view') then raise exception 'inventory access denied' using errcode='42501';end if;
 elsif not exists(select 1 from public.organization_memberships m where m.organization_id=p_org and m.user_id=actor and m.active) then raise exception 'inventory access denied' using errcode='42501';
 end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',d.id,'asset_id',d.asset_id,'asset_name',a.name,'asset_tag',a.tag,'kind',d.kind,'created_at',d.created_at,'file_name',r.file_name,
   'signature_request_id',d.signature_request_id,'signature_kind',r.kind,'signature_status',r.status,'completed_at',r.completed_at,
   'signer_name',(select coalesce(nullif(m.display_name,''),'Colaborador') from public.organization_memberships m where m.organization_id=p_org and m.user_id=d.signer_id)) order by d.created_at desc),'[]'::jsonb) into answer
 from public.inventory_asset_documents d join public.emp_doc_signature_requests r on r.organization_id=d.organization_id and r.id=d.signature_request_id
 join public.inventory_assets a on a.organization_id=d.organization_id and a.id=d.asset_id
 where d.organization_id=p_org and (case when coalesce(p_mine,false) then d.signer_id=actor else d.asset_id=p_asset end);
 return answer;
end $$;
create function public.inventory_responsiva_source(p_org uuid,p_asset uuid,p_kind text) returns jsonb language sql stable security invoker set search_path='' as $$ select codezero_private.inventory_responsiva_source(p_org,p_asset,p_kind); $$;
create function public.inventory_asset_document_link(p_org uuid,p_asset uuid,p_kind text,p_file uuid,p_signer uuid,p_request uuid) returns jsonb language sql volatile security invoker set search_path='' as $$ select codezero_private.inventory_asset_document_link(p_org,p_asset,p_kind,p_file,p_signer,p_request); $$;
create function public.inventory_asset_documents_read(p_org uuid,p_asset uuid,p_mine boolean default false) returns jsonb language sql stable security invoker set search_path='' as $$ select codezero_private.inventory_asset_documents_read(p_org,p_asset,p_mine); $$;
revoke all on function codezero_private.inventory_responsiva_source(uuid,uuid,text),codezero_private.inventory_asset_document_link(uuid,uuid,text,uuid,uuid,uuid),codezero_private.inventory_asset_documents_read(uuid,uuid,boolean),public.inventory_responsiva_source(uuid,uuid,text),public.inventory_asset_document_link(uuid,uuid,text,uuid,uuid,uuid),public.inventory_asset_documents_read(uuid,uuid,boolean) from public,anon,authenticated,service_role;
grant execute on function codezero_private.inventory_responsiva_source(uuid,uuid,text),codezero_private.inventory_asset_document_link(uuid,uuid,text,uuid,uuid,uuid),codezero_private.inventory_asset_documents_read(uuid,uuid,boolean),public.inventory_responsiva_source(uuid,uuid,text),public.inventory_asset_document_link(uuid,uuid,text,uuid,uuid,uuid),public.inventory_asset_documents_read(uuid,uuid,boolean) to authenticated;
commit;
