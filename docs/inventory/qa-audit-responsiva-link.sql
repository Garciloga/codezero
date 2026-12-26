begin;
-- Existing documents have unknown event provenance. Do not invent historical links.
alter table public.inventory_asset_documents
 add column custody_event_id uuid,
 add column linked_file_sha256 text check(linked_file_sha256 ~ '^[a-f0-9]{64}$'),
 add constraint inventory_asset_document_event_fk foreign key(organization_id,custody_event_id) references public.inventory_asset_events(organization_id,id),
 add constraint inventory_asset_document_integrity_pair check((custody_event_id is null)=(linked_file_sha256 is null));
create unique index inventory_asset_document_event_kind_unique on public.inventory_asset_documents(organization_id,custody_event_id,kind) where custody_event_id is not null;
create trigger inventory_asset_documents_no_truncate before truncate on public.inventory_asset_documents for each statement execute function codezero_private.inventory_reject_history_change();
create or replace function codezero_private.inventory_responsiva_source(p_org uuid,p_asset uuid,p_kind text)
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
 if signer is null or ev.id is null then raise exception 'invalid asset state' using errcode='23514';end if;
 select jsonb_build_object('kind',p_kind,'organization_name',(select o.name from public.organizations o where o.id=p_org),
  'location_name',(select l.name from public.inventory_locations l where l.organization_id=p_org and l.id=c.location_id),
  'signer_id',signer,'signer_name',(select coalesce(nullif(m.display_name,''),'Colaborador') from public.organization_memberships m where m.organization_id=p_org and m.user_id=signer and m.active),
  'asset',jsonb_build_object('id',a.id,'tag',a.tag,'name',a.name,'manufacturer',a.manufacturer,'model',a.model,'serial',a.serial,'condition',coalesce(ev.condition,c.condition),'status',c.status,'due_at',c.due_at),
  'event_id',ev.id,'custody_version',c.version,'event_at',ev.recorded_at,'event_reason',ev.reason,
  'accessories',(select coalesce(jsonb_agg(jsonb_build_object('tag',ch.tag,'name',ch.name,'serial',ch.serial,'condition',cc.condition) order by ch.tag),'[]'::jsonb)
    from public.inventory_accessory_links l join public.inventory_assets ch on ch.organization_id=l.organization_id and ch.id=l.child_id
    join public.inventory_asset_custody cc on cc.organization_id=l.organization_id and cc.asset_id=l.child_id
    where l.organization_id=p_org and l.parent_id=a.id and codezero_private.inventory_can(p_org,cc.location_id,'assets','view'))) into answer;
 if answer->>'signer_name' is null then raise exception 'inactive signer' using errcode='23514';end if;
 return answer;
end $$;

-- Preserve the existing route signature during transition. This validates
-- metadata and the current event, not the semantic content of PDF bytes.
create or replace function codezero_private.inventory_asset_document_link(p_org uuid,p_asset uuid,p_kind text,p_file uuid,p_signer uuid,p_request uuid)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare actor uuid:=auth.uid(); loc uuid; doc uuid:=gen_random_uuid(); source jsonb; event_id uuid; file_hash text; previous public.inventory_asset_documents%rowtype;
begin
 if actor is null or p_org is null or p_asset is null or p_file is null or p_signer is null or p_request is null or p_kind is null or p_kind not in ('delivery','loan','return','damage','retirement') then raise exception 'invalid document' using errcode='22023';end if;
 -- Same lock order as accessory graph and custody commands.
 perform pg_advisory_xact_lock(hashtextextended('inventory-accessories:'||p_org::text,0));
 perform 1 from public.inventory_assets where organization_id=p_org and id=p_asset for update;
 select location_id into loc from public.inventory_asset_custody where organization_id=p_org and asset_id=p_asset for update;
 if loc is null or not codezero_private.inventory_can(p_org,loc,'assets','operate') then raise exception 'inventory access denied' using errcode='42501';end if;
 select * into previous from public.inventory_asset_documents where organization_id=p_org and signature_request_id=p_request;
 if found then
  if previous.asset_id is distinct from p_asset or previous.kind is distinct from p_kind or previous.file_id is distinct from p_file or previous.signer_id is distinct from p_signer or previous.created_by is distinct from actor or previous.custody_event_id is null then raise exception 'document link conflict or legacy unverified link' using errcode='23514';end if;
  return jsonb_build_object('ok',true,'event_id',previous.id,'custody_event_id',previous.custody_event_id,'replayed',true);
 end if;
 source:=codezero_private.inventory_responsiva_source(p_org,p_asset,p_kind);
 event_id:=(source->>'event_id')::uuid;
 if event_id is null or (source->>'signer_id')::uuid is distinct from p_signer or p_signer=actor then raise exception 'document signer mismatch' using errcode='23514';end if;
 select f.sha256 into file_hash from public.emp_doc_signature_requests r join public.emp_doc_files f on f.organization_id=r.organization_id and f.id=r.file_id and f.owner_user_id=r.signer_user_id
 where r.organization_id=p_org and r.id=p_request and r.file_id=p_file and r.signer_user_id=p_signer and r.requested_by=actor
 and r.kind=case when p_kind in ('return','retirement') then 'ACKNOWLEDGE' else 'SIGN' end
 and r.status in ('PENDING','COMPLETED') and f.deleted_at is null and f.locked and f.visibility='EMPLOYEE_VISIBLE'
 and f.mime_type='application/pdf' and f.sha256=r.file_sha256 and f.sha256 ~ '^[a-f0-9]{64}$'
 for share of r,f;
 if not found then raise exception 'document evidence mismatch' using errcode='42501';end if;
 if exists(select 1 from public.inventory_asset_documents d where d.organization_id=p_org and d.custody_event_id=event_id and d.kind=p_kind) then raise exception 'document already linked for this event and kind' using errcode='23505';end if;
 insert into public.inventory_asset_documents(organization_id,id,asset_id,kind,file_id,signer_id,signature_request_id,created_by,custody_event_id,linked_file_sha256)
 values(p_org,doc,p_asset,p_kind,p_file,p_signer,p_request,actor,event_id,file_hash);
 return jsonb_build_object('ok',true,'event_id',doc,'custody_event_id',event_id,'replayed',false);
end $$;
-- Explicitly preserve narrow grants; no direct table access.
revoke all on public.inventory_asset_documents from public,anon,authenticated,service_role;
commit;