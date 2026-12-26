-- Garciloga 360° · Prompt 1 · Archivos de Studio/Knowledge/Partner/Live. Additive.
-- Bucket privado: solo el servidor sube (tras validar bytes y re-codificar imágenes) y entrega (tras eco_can_view).
-- Video y audio pesados se enlazan a proveedores https externos; no se alojan aquí.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('eco-assets','eco-assets',false,4194304,array['application/pdf','image/webp'])
 on conflict(id) do update set public=false,file_size_limit=4194304,allowed_mime_types=array['application/pdf','image/webp'];

create table public.eco_assets(
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 item_id uuid not null,
 name text not null check(length(name) between 1 and 160),
 mime text not null check(mime in('application/pdf','image/webp')),
 bytes integer not null check(bytes between 1 and 4194304),
 sha256 text not null check(sha256 ~ '^[0-9a-f]{64}$'),
 storage_path text not null unique check(storage_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(pdf|webp)$'),
 uploaded_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(),
 foreign key(organization_id,item_id) references public.eco_items(organization_id,id) on delete cascade
);
create index eco_assets_item on public.eco_assets(item_id,created_at);
alter table public.eco_assets enable row level security;
revoke all on public.eco_assets from public,anon,authenticated;
grant select on public.eco_assets to authenticated;
grant all on public.eco_assets to service_role;
create policy eco_assets_visible on public.eco_assets for select to authenticated using(codezero_private.eco_can_view(item_id,(select auth.uid())));

create function public.eco_add_asset(p_org uuid,p_actor uuid,p_item uuid,p_name text,p_mime text,p_bytes integer,p_sha text,p_path text) returns uuid
language plpgsql security invoker set search_path='' as $$
declare v uuid;
begin
 if not codezero_private.can_edit_academy(p_org,p_actor) or codezero_private.eco_member_kind(p_org,p_actor)<>'employee' then raise exception 'FORBIDDEN'; end if;
 if not exists(select 1 from public.eco_items where id=p_item and organization_id=p_org and state<>'retired') then raise exception 'NOT_FOUND'; end if;
 if (select count(*) from public.eco_assets where item_id=p_item)>=20 then raise exception 'ITEM_LIMIT'; end if;
 if p_path not like p_org||'/%' then raise exception 'INVALID_ITEM'; end if;
 insert into public.eco_assets(organization_id,item_id,name,mime,bytes,sha256,storage_path,uploaded_by) values(p_org,p_item,p_name,p_mime,p_bytes,p_sha,p_path,p_actor) returning id into v;
 insert into public.organization_audit_log(organization_id,actor_id,action,metadata) values(p_org,p_actor,'eco_asset_added',jsonb_build_object('item',p_item,'asset',v,'mime',p_mime,'sha256',p_sha));
 return v;
end $$;
create function public.eco_remove_asset(p_org uuid,p_actor uuid,p_asset uuid) returns text
language plpgsql security invoker set search_path='' as $$
declare v_path text;
begin
 if not codezero_private.can_edit_academy(p_org,p_actor) then raise exception 'FORBIDDEN'; end if;
 delete from public.eco_assets where id=p_asset and organization_id=p_org returning storage_path into v_path;
 if v_path is null then raise exception 'NOT_FOUND'; end if;
 insert into public.organization_audit_log(organization_id,actor_id,action,metadata) values(p_org,p_actor,'eco_asset_removed',jsonb_build_object('asset',p_asset));
 return v_path;
end $$;
revoke all on function public.eco_add_asset(uuid,uuid,uuid,text,text,integer,text,text),public.eco_remove_asset(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.eco_add_asset(uuid,uuid,uuid,text,text,integer,text,text),public.eco_remove_asset(uuid,uuid,uuid) to service_role;
-- Garciloga 360° · Prompt 1 · Invitar partners por correo directamente a un portal. Additive.
-- Reutiliza la invitación de empresa existente (asientos, verificación de correo y envío). Cuando la persona
-- acepta, eco_apply_portal_invites la marca como partner y la agrega al portal/cohorte indicados.
create table public.eco_portal_invites(
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 portal_id uuid not null,
 cohort_id uuid,
 invitation_id uuid not null unique references public.organization_invitations(id) on delete cascade,
 created_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(),
 applied_at timestamptz,
 foreign key(organization_id,portal_id) references public.eco_items(organization_id,id) on delete cascade,
 foreign key(organization_id,cohort_id) references public.eco_items(organization_id,id) on delete set null (cohort_id)
);
alter table public.eco_portal_invites enable row level security;
revoke all on public.eco_portal_invites from public,anon,authenticated;
grant all on public.eco_portal_invites to service_role;

create function public.eco_invite_partner(p_org uuid,p_actor uuid,p_portal uuid,p_email text,p_cohort uuid) returns uuid
language plpgsql security invoker set search_path='' as $$
declare inv uuid;
begin
 if not codezero_private.can_edit_academy(p_org,p_actor) or codezero_private.eco_member_kind(p_org,p_actor)<>'employee' then raise exception 'FORBIDDEN'; end if;
 if not codezero_private.eco_module_allowed(p_org,'partner') then raise exception 'MODULE_DISABLED'; end if;
 if not exists(select 1 from public.eco_items where id=p_portal and organization_id=p_org and module_key='partner' and kind='portal' and state='published') then raise exception 'NOT_FOUND'; end if;
 if p_cohort is not null and not exists(select 1 from public.eco_items where id=p_cohort and organization_id=p_org and kind='cohort' and parent_id=p_portal) then raise exception 'INVALID_COHORT'; end if;
 inv:=public.create_company_invitation(p_org,p_actor,lower(trim(p_email)),'learner',null,null);
 insert into public.eco_portal_invites(organization_id,portal_id,cohort_id,invitation_id,created_by) values(p_org,p_portal,p_cohort,inv,p_actor)
  on conflict(invitation_id) do update set portal_id=excluded.portal_id,cohort_id=excluded.cohort_id;
 insert into public.organization_audit_log(organization_id,actor_id,action,metadata) values(p_org,p_actor,'eco_partner_invited',jsonb_build_object('portal',p_portal,'invitation',inv));
 return inv;
end $$;

-- Idempotente: solo aplica invitaciones aceptadas y aún no aplicadas; nunca convierte owner/admin en partner.
create function public.eco_apply_portal_invites(p_org uuid default null) returns integer
language plpgsql security invoker set search_path='' as $$
declare r record; n integer:=0;
begin
 for r in select pi.id,pi.organization_id,pi.portal_id,pi.cohort_id,pi.created_by,i.accepted_user_id from public.eco_portal_invites pi
   join public.organization_invitations i on i.id=pi.invitation_id
   join public.organization_memberships m on m.organization_id=pi.organization_id and m.user_id=i.accepted_user_id and m.active and m.role='learner'
   where pi.applied_at is null and i.accepted_user_id is not null and (p_org is null or pi.organization_id=p_org) for update of pi loop
  update public.organization_memberships set member_kind='partner' where organization_id=r.organization_id and user_id=r.accepted_user_id;
  insert into public.eco_portal_members(organization_id,portal_id,user_id,cohort_id,added_by) values(r.organization_id,r.portal_id,r.accepted_user_id,r.cohort_id,r.created_by)
   on conflict(portal_id,user_id) do update set cohort_id=excluded.cohort_id;
  update public.eco_portal_invites set applied_at=now() where id=r.id;
  insert into public.organization_audit_log(organization_id,actor_id,target_id,action,metadata) values(r.organization_id,r.created_by,r.accepted_user_id,'eco_partner_joined',jsonb_build_object('portal',r.portal_id));
  n:=n+1;
 end loop;
 return n;
end $$;
revoke all on function public.eco_invite_partner(uuid,uuid,uuid,text,uuid),public.eco_apply_portal_invites(uuid) from public,anon,authenticated;
grant execute on function public.eco_invite_partner(uuid,uuid,uuid,text,uuid),public.eco_apply_portal_invites(uuid) to service_role;
