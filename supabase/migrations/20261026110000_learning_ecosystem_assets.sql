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
