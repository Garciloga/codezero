-- Bloque 3 · B3.3 · Academias privadas por empresa: bienvenida, acento de marca y catálogo curado.
-- Additive. Reutiliza logo/portada existentes (organizations.logo_version/cover_version). Solo
-- personas activas de la organización ven su academia publicada; editan owner/admin o can_brand.

create table public.organization_academies(
 organization_id uuid primary key references public.organizations(id) on delete cascade,
 title text not null check(length(title) between 3 and 120),
 welcome text not null check(length(welcome) between 20 and 3000),
 accent text check(accent is null or accent ~ '^#[0-9a-f]{6}$'),
 published boolean not null default false,
 updated_by uuid not null references public.profiles(id),
 updated_at timestamptz not null default now()
);

create table public.organization_academy_items(
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organization_academies(organization_id) on delete cascade,
 section text not null check(length(section) between 2 and 80),
 kind text not null check(kind in('activity','resource','note')),
 activity_id bigint references public.learning_activity_catalog(id),
 title text not null check(length(title) between 3 and 160),
 body text check(length(body)<=4000),
 url text check(url is null or (url ~ '^https://' and length(url)<=500)),
 positions text[] not null default '{}' check(cardinality(positions)<=20),
 position integer not null check(position between 1 and 500),
 created_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(),
 check((kind='activity')=(activity_id is not null)),
 check(kind<>'resource' or url is not null),
 check(kind<>'note' or length(coalesce(body,''))>=10),
 unique(organization_id,position)
);
create index organization_academy_items_org on public.organization_academy_items(organization_id,position);

alter table public.organization_academies enable row level security;
alter table public.organization_academy_items enable row level security;
revoke all on public.organization_academies,public.organization_academy_items from public,anon,authenticated;
grant select on public.organization_academies,public.organization_academy_items to authenticated;
grant all on public.organization_academies,public.organization_academy_items to service_role;

-- Lectura: personas activas de la organización, solo academia publicada.
create policy academy_member_read on public.organization_academies for select to authenticated using(
 published and exists(select 1 from public.organization_memberships m join public.organizations o on o.id=m.organization_id
  where m.organization_id=organization_academies.organization_id and m.user_id=(select auth.uid()) and m.active and o.active));
create policy academy_items_member_read on public.organization_academy_items for select to authenticated using(
 exists(select 1 from public.organization_academies a join public.organization_memberships m on m.organization_id=a.organization_id join public.organizations o on o.id=a.organization_id
  where a.organization_id=organization_academy_items.organization_id and a.published and m.user_id=(select auth.uid()) and m.active and o.active));

create function codezero_private.can_edit_academy(p_org uuid,p_actor uuid) returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select 1 from public.organization_memberships m join public.profiles p on p.id=m.user_id join public.organizations o on o.id=m.organization_id
  where m.organization_id=p_org and m.user_id=p_actor and m.active and o.active and p.status='active' and (m.role in('owner','admin') or m.can_brand))
$$;
revoke all on function codezero_private.can_edit_academy(uuid,uuid) from public,anon,authenticated;
grant execute on function codezero_private.can_edit_academy(uuid,uuid) to service_role;

-- Guardar la academia completa en una transacción: datos y lista ordenada de elementos.
create function public.save_company_academy(p_org uuid,p_actor uuid,p_title text,p_welcome text,p_accent text,p_published boolean,p_items jsonb)
returns integer language plpgsql security invoker set search_path='' as $$
declare item jsonb; i integer:=0;
begin
 if not codezero_private.can_edit_academy(p_org,p_actor) then raise exception 'FORBIDDEN'; end if;
 if p_items is null or jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)>200 then raise exception 'INVALID_ITEMS'; end if;
 insert into public.organization_academies(organization_id,title,welcome,accent,published,updated_by)
 values(p_org,p_title,p_welcome,p_accent,p_published,p_actor)
 on conflict(organization_id) do update set title=excluded.title,welcome=excluded.welcome,accent=excluded.accent,published=excluded.published,updated_by=excluded.updated_by,updated_at=now();
 with gone as (delete from public.organization_academy_items ai where ai.organization_id=p_org returning 1)
 select count(*) into i from gone;
 i:=0;
 for item in select * from jsonb_array_elements(p_items) loop
  i:=i+1;
  if item->>'kind'='activity' and not exists(select 1 from public.learning_activity_catalog where id=(item->>'activity_id')::bigint and active) then raise exception 'INVALID_ACTIVITY'; end if;
  insert into public.organization_academy_items(organization_id,section,kind,activity_id,title,body,url,positions,position,created_by)
  values(p_org,item->>'section',item->>'kind',nullif(item->>'activity_id','')::bigint,item->>'title',nullif(item->>'body',''),nullif(item->>'url',''),
   coalesce(array(select jsonb_array_elements_text(item->'positions')),'{}'),i,p_actor);
 end loop;
 insert into public.organization_audit_log(organization_id,actor_id,action,metadata) values(p_org,p_actor,'academy_saved',jsonb_build_object('items',i,'published',p_published));
 return i;
end $$;
revoke all on function public.save_company_academy(uuid,uuid,text,text,text,boolean,jsonb) from public,anon,authenticated;
grant execute on function public.save_company_academy(uuid,uuid,text,text,text,boolean,jsonb) to service_role;
