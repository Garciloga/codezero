begin;
-- Link to existing Documentos signature requests. Never assert a signature merely from this link.
create table public.inventory_responsibility_documents(
 organization_id uuid not null, event_id uuid not null, signer_user_id uuid not null, request_id uuid not null,
 file_sha256 text not null check(file_sha256 ~ '^[a-f0-9]{64}$'),
 linked_by uuid not null, linked_at timestamptz not null default clock_timestamp(),
 primary key(organization_id,event_id,request_id),unique(organization_id,request_id),
 foreign key(organization_id,event_id) references public.inventory_asset_events(organization_id,id),
 foreign key(organization_id,signer_user_id,request_id) references public.emp_doc_signature_requests(organization_id,signer_user_id,id),
 foreign key(organization_id,linked_by) references public.organization_memberships(organization_id,user_id)
);
create function codezero_private.inventory_responsibility_guard() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if not exists(select 1 from public.inventory_asset_events e where e.organization_id=new.organization_id and e.id=new.event_id and e.kind in ('assign','loan','return') and e.custodian_id=new.signer_user_id) then
 raise exception 'document signer must match custody event' using errcode='23514';end if;
 if not exists(select 1 from public.emp_doc_signature_requests r join public.emp_doc_files f on f.organization_id=r.organization_id and f.owner_user_id=r.signer_user_id and f.id=r.file_id
 where r.organization_id=new.organization_id and r.id=new.request_id and r.signer_user_id=new.signer_user_id and r.kind='SIGN' and r.status in ('PENDING','COMPLETED') and r.file_sha256=new.file_sha256 and f.sha256=new.file_sha256 and f.locked and f.deleted_at is null) then
 raise exception 'document evidence mismatch' using errcode='23514';end if;
 if not exists(select 1 from public.organization_memberships m where m.organization_id=new.organization_id and m.user_id=new.linked_by and m.active and m.role in ('admin','owner')) then raise exception 'document linker not authorized' using errcode='23514';end if;
 return new;
end $$;
create trigger inventory_responsibility_guard before insert on public.inventory_responsibility_documents for each row execute function codezero_private.inventory_responsibility_guard();
create trigger inventory_responsibility_immutable before update or delete on public.inventory_responsibility_documents for each row execute function codezero_private.inventory_reject_history_change();
create trigger inventory_responsibility_no_truncate before truncate on public.inventory_responsibility_documents for each statement execute function codezero_private.inventory_reject_history_change();
alter table public.inventory_responsibility_documents enable row level security;
revoke all on public.inventory_responsibility_documents from public,anon,authenticated,service_role;
revoke all on function codezero_private.inventory_responsibility_guard() from public,anon,authenticated,service_role;
-- Private asset photos and purchase/warranty evidence: metadata only. Upload and download remain disabled.
create table public.inventory_asset_evidence(
 organization_id uuid not null,id uuid not null default gen_random_uuid(),asset_id uuid not null,
 event_id uuid,kind text not null check(kind in ('photo','condition_photo','invoice','warranty','repair_report')),
 object_key text not null unique,filename text not null check(length(btrim(filename)) between 1 and 200),
 mime_type text not null check(mime_type in ('image/jpeg','image/png','application/pdf')),
 byte_size integer not null check(byte_size between 1 and 10485760),
 sha256 text not null check(sha256 ~ '^[a-f0-9]{64}$'),
 recorded_by uuid not null,recorded_at timestamptz not null default clock_timestamp(),
 primary key(organization_id,id),
 foreign key(organization_id,asset_id) references public.inventory_assets(organization_id,id),
 foreign key(organization_id,event_id) references public.inventory_asset_events(organization_id,id),
 foreign key(organization_id,recorded_by) references public.organization_memberships(organization_id,user_id),
 check(object_key=organization_id::text||'/'||asset_id::text||'/'||id::text),
 check(kind not in ('photo','condition_photo') or mime_type in ('image/jpeg','image/png'))
);
create function codezero_private.inventory_evidence_guard() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.event_id is not null and not exists(select 1 from public.inventory_asset_events e where e.organization_id=new.organization_id and e.id=new.event_id and e.asset_id=new.asset_id) then raise exception 'evidence event mismatch' using errcode='23514';end if;
 return new;
end $$;
create trigger inventory_evidence_guard before insert on public.inventory_asset_evidence for each row execute function codezero_private.inventory_evidence_guard();
create trigger inventory_evidence_immutable before update or delete on public.inventory_asset_evidence for each row execute function codezero_private.inventory_reject_history_change();
create trigger inventory_evidence_no_truncate before truncate on public.inventory_asset_evidence for each statement execute function codezero_private.inventory_reject_history_change();
alter table public.inventory_asset_evidence enable row level security;
revoke all on public.inventory_asset_evidence from public,anon,authenticated,service_role;
revoke all on function codezero_private.inventory_evidence_guard() from public,anon,authenticated,service_role;
commit;