begin;
create table public.inventory_responsiva_intents(
 organization_id uuid not null,id uuid not null default gen_random_uuid(),asset_id uuid not null,event_id uuid not null,
 kind text not null check(kind in ('delivery','loan','return','damage','retirement')),
 actor_id uuid not null,signer_id uuid not null,source jsonb not null,damage_note text not null,
 file_id uuid not null default gen_random_uuid(),request_id uuid not null default gen_random_uuid(),
 created_at timestamptz not null default clock_timestamp(),
 sha256 text check(sha256 ~ '^[a-f0-9]{64}$'),byte_size bigint check(byte_size between 1 and 4194304),
 completed_at timestamptz,
 primary key(organization_id,id),unique(organization_id,event_id,kind),unique(file_id),unique(request_id),
 foreign key(organization_id,asset_id) references public.inventory_assets(organization_id,id),
 foreign key(organization_id,event_id) references public.inventory_asset_events(organization_id,id),
 foreign key(organization_id,actor_id) references public.organization_memberships(organization_id,user_id),
 foreign key(organization_id,signer_id) references public.organization_memberships(organization_id,user_id),
 check(actor_id<>signer_id),check(length(damage_note)<=1000),check((sha256 is null)=(byte_size is null)),check(completed_at is null or sha256 is not null)
);
alter table public.inventory_responsiva_intents enable row level security;
revoke all on public.inventory_responsiva_intents from public,anon,authenticated,service_role;
create function codezero_private.inventory_responsiva_archive_role(p_org uuid,p_actor uuid,p_signer uuid)
returns text language sql stable security invoker set search_path='' as $$
 select case when a.role in ('owner','admin') then 'ADMIN' when a.role in ('manager','supervisor') and t.reports_to=a.user_id then 'MANAGER' else null end
 from public.organization_memberships a join public.organization_memberships t on t.organization_id=a.organization_id
 where a.organization_id=p_org and a.user_id=p_actor and a.active and t.user_id=p_signer and t.active and a.user_id<>t.user_id
$$;
create function codezero_private.inventory_responsiva_reserve(p_org uuid,p_asset uuid,p_kind text,p_note text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); snapshot jsonb; ev uuid; signer uuid; j public.inventory_responsiva_intents%rowtype; note_text text:=btrim(coalesce(p_note,''));
begin
 if actor is null or p_kind is null or p_kind not in ('delivery','loan','return','damage','retirement') or length(note_text)>1000 or (p_kind='damage')<>(note_text<>'') then raise exception 'invalid document request' using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtextextended('inventory-accessories:'||p_org::text,0));
 perform 1 from public.inventory_assets where organization_id=p_org and id=p_asset for update;
 perform 1 from public.inventory_asset_custody where organization_id=p_org and asset_id=p_asset for update;
 snapshot:=codezero_private.inventory_responsiva_source(p_org,p_asset,p_kind);
 ev:=(snapshot->>'event_id')::uuid;signer:=(snapshot->>'signer_id')::uuid;
 if codezero_private.inventory_responsiva_archive_role(p_org,actor,signer) is null then raise exception 'archive forbidden' using errcode='42501';end if;
 if exists(select 1 from public.inventory_asset_documents d where d.organization_id=p_org and d.custody_event_id=ev and d.kind=p_kind and not exists(select 1 from public.inventory_responsiva_intents i where i.organization_id=p_org and i.request_id=d.signature_request_id)) then raise exception 'existing document requires review' using errcode='23505';end if;
 insert into public.inventory_responsiva_intents(organization_id,asset_id,event_id,kind,actor_id,signer_id,source,damage_note)
 values(p_org,p_asset,ev,p_kind,actor,signer,snapshot,note_text) on conflict(organization_id,event_id,kind) do nothing;
 select * into strict j from public.inventory_responsiva_intents i where i.organization_id=p_org and i.event_id=ev and i.kind=p_kind for update;
 if j.actor_id<>actor or j.asset_id<>p_asset or j.damage_note<>note_text or j.signer_id<>signer or (j.completed_at is null and j.source<>snapshot) then raise exception 'document intent conflict' using errcode='23514';end if;
 return jsonb_build_object('id',j.id,'file_id',j.file_id,'request_id',j.request_id,'object_path',p_org::text||'/'||signer::text||'/'||j.file_id::text,'source',j.source,'damage_note',j.damage_note,'issued_at',j.created_at,'sha256',j.sha256,'completed',j.completed_at is not null);
end $$;
-- The trusted server must download and validate bytes from the reserved object
-- path before attesting. No user session may call this function.
create function codezero_private.inventory_responsiva_attest(p_org uuid,p_id uuid,p_sha text,p_size bigint)
returns boolean language plpgsql security definer set search_path='' as $$
declare j public.inventory_responsiva_intents%rowtype;
begin
 if p_sha is null or p_sha !~ '^[a-f0-9]{64}$' or p_size is null or p_size not between 1 and 4194304 then raise exception 'invalid evidence' using errcode='22023';end if;
 select * into j from public.inventory_responsiva_intents where organization_id=p_org and id=p_id for update;
 if not found then raise exception 'intent not found' using errcode='42501';end if;
 if j.sha256 is not null and (j.sha256<>p_sha or j.byte_size<>p_size) then raise exception 'immutable evidence conflict' using errcode='23514';end if;
 if j.sha256 is null then update public.inventory_responsiva_intents set sha256=p_sha,byte_size=p_size where organization_id=p_org and id=p_id;end if;
 return true;
end $$;
create function codezero_private.inventory_responsiva_finalize(p_org uuid,p_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); j public.inventory_responsiva_intents%rowtype; snapshot jsonb; loc uuid; archive_role text; title text; filename text; sig_kind text; result jsonb; sig_status text;
begin
 if actor is null then raise exception 'inventory access denied' using errcode='42501';end if;
 select * into j from public.inventory_responsiva_intents where organization_id=p_org and id=p_id and actor_id=actor;
 if not found then raise exception 'inventory access denied' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended('inventory-accessories:'||p_org::text,0));
 perform 1 from public.inventory_assets where organization_id=p_org and id=j.asset_id for update;
 select location_id into loc from public.inventory_asset_custody where organization_id=p_org and asset_id=j.asset_id for update;
 select * into strict j from public.inventory_responsiva_intents where organization_id=p_org and id=p_id for update;
 archive_role:=codezero_private.inventory_responsiva_archive_role(p_org,actor,j.signer_id);
 if archive_role is null or not codezero_private.inventory_can(p_org,loc,'assets','operate') then raise exception 'archive forbidden' using errcode='42501';end if;
 if j.completed_at is not null then
  select r.status into sig_status from public.emp_doc_signature_requests r where r.organization_id=p_org and r.id=j.request_id;
  return jsonb_build_object('fileId',j.file_id,'requestId',j.request_id,'status',sig_status,'replayed',true);
 end if;
 if j.sha256 is null then raise exception 'bytes not attested' using errcode='23514';end if;
 snapshot:=codezero_private.inventory_responsiva_source(p_org,j.asset_id,j.kind);
 if snapshot is distinct from j.source then raise exception 'custody or accessory snapshot changed' using errcode='23514';end if;
 title:=case j.kind when 'delivery' then 'Carta responsiva de entrega de equipo' when 'loan' then 'Carta de préstamo de equipo' when 'return' then 'Acuse de devolución de equipo' when 'damage' then 'Acta de daños de equipo' else 'Acta de baja patrimonial' end;
 filename:=title||' '||j.event_id::text||'.pdf';
 sig_kind:=case when j.kind in ('return','retirement') then 'ACKNOWLEDGE' else 'SIGN' end;
 insert into public.emp_doc_files(id,organization_id,owner_user_id,object_path,filename,mime_type,byte_size,sha256,uploaded_by,uploaded_by_role,visibility,locked,locked_by,note)
 values(j.file_id,p_org,j.signer_id,p_org::text||'/'||j.signer_id::text||'/'||j.file_id::text,filename,'application/pdf',j.byte_size,j.sha256,actor,archive_role,'EMPLOYEE_VISIBLE',true,actor,'Generado por Inventory 360°');
 insert into public.emp_doc_signature_requests(id,organization_id,signer_user_id,file_id,kind,title,file_name,file_sha256,requested_by,requested_by_role)
 values(j.request_id,p_org,j.signer_id,j.file_id,sig_kind,title,filename,j.sha256,actor,archive_role);
 result:=codezero_private.inventory_asset_document_link(p_org,j.asset_id,j.kind,j.file_id,j.signer_id,j.request_id);
 if result->>'custody_event_id' is distinct from j.event_id::text then raise exception 'event mismatch' using errcode='23514';end if;
 insert into public.emp_doc_activity(organization_id,owner_user_id,actor_id,actor_role,action,file_id,detail)
 values(p_org,j.signer_id,actor,archive_role,'UPLOADED',j.file_id,jsonb_build_object('sha256',j.sha256,'inventory_event_id',j.event_id)),
 (p_org,j.signer_id,actor,archive_role,'SIGNATURE_REQUESTED',j.file_id,jsonb_build_object('requestId',j.request_id,'kind',sig_kind));
 update public.inventory_responsiva_intents set completed_at=clock_timestamp() where organization_id=p_org and id=p_id;
 return jsonb_build_object('fileId',j.file_id,'requestId',j.request_id,'status','PENDING','replayed',false);
end $$;
create function public.inventory_responsiva_reserve(p_org uuid,p_asset uuid,p_kind text,p_note text default '')
returns jsonb language sql security invoker set search_path='' as $$select codezero_private.inventory_responsiva_reserve(p_org,p_asset,p_kind,p_note)$$;
create function public.inventory_responsiva_attest(p_org uuid,p_id uuid,p_sha text,p_size bigint)
returns boolean language sql security invoker set search_path='' as $$select codezero_private.inventory_responsiva_attest(p_org,p_id,p_sha,p_size)$$;
create function public.inventory_responsiva_finalize(p_org uuid,p_id uuid)
returns jsonb language sql security invoker set search_path='' as $$select codezero_private.inventory_responsiva_finalize(p_org,p_id)$$;
revoke all on function codezero_private.inventory_responsiva_archive_role(uuid,uuid,uuid),codezero_private.inventory_responsiva_reserve(uuid,uuid,text,text),public.inventory_responsiva_reserve(uuid,uuid,text,text),codezero_private.inventory_responsiva_attest(uuid,uuid,text,bigint),public.inventory_responsiva_attest(uuid,uuid,text,bigint),codezero_private.inventory_responsiva_finalize(uuid,uuid),public.inventory_responsiva_finalize(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.inventory_responsiva_reserve(uuid,uuid,text,text),codezero_private.inventory_responsiva_reserve(uuid,uuid,text,text),public.inventory_responsiva_finalize(uuid,uuid),codezero_private.inventory_responsiva_finalize(uuid,uuid) to authenticated;
grant usage on schema codezero_private to service_role;
grant execute on function public.inventory_responsiva_attest(uuid,uuid,text,bigint),codezero_private.inventory_responsiva_attest(uuid,uuid,text,bigint) to service_role;
commit;