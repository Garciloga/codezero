-- Garciloga 360° · Prompt 1 · Guilds públicos de la red (entre empresas). Additive.
-- Una comunidad marcada visibility='public' por owner/admin de su organización es visible para personas
-- empleadas (nunca partners) de cualquier organización que tenga Guilds activo y plan suficiente.
-- Solo se comparte la comunidad y sus publicaciones: nunca cursos, personas, equipos ni datos de la empresa.
-- La moderación sigue en la organización dueña. El nombre de autores externos no se expone.

-- Autor puede pertenecer a otra organización: se registra su organización de origen.
alter table public.eco_posts add column if not exists author_org uuid;
update public.eco_posts set author_org=organization_id where author_org is null;
alter table public.eco_posts alter column author_org set not null;
alter table public.eco_posts drop constraint if exists eco_posts_organization_id_author_id_fkey;
alter table public.eco_posts add constraint eco_posts_author_membership foreign key(author_org,author_id) references public.organization_memberships(organization_id,user_id) on delete cascade;

-- Organización desde la que una persona participa en la red (empleada activa con Guilds disponible).
create function codezero_private.eco_network_org(p_user uuid) returns uuid language sql stable security definer set search_path='' as $$
 select m.organization_id from public.organization_memberships m join public.profiles p on p.id=m.user_id join public.organizations o on o.id=m.organization_id
  where m.user_id=p_user and m.active and o.active and p.status='active' and m.member_kind='employee' and codezero_private.eco_module_allowed(m.organization_id,'guilds')
  order by m.organization_id limit 1 $$;
revoke all on function codezero_private.eco_network_org(uuid) from public,anon;
grant execute on function codezero_private.eco_network_org(uuid) to authenticated,service_role;

-- Solo owner/admin puede hacer pública una comunidad.
create function codezero_private.eco_guard_public_guild() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.module_key='guilds' and coalesce(new.content->>'visibility','corporate')='public'
  and (tg_op='INSERT' or coalesce(old.content->>'visibility','corporate')<>'public')
  and not exists(select 1 from public.organization_memberships m where m.organization_id=new.organization_id and m.user_id=new.updated_by and m.active and m.role in('owner','admin') and m.member_kind='employee') then
  raise exception 'PUBLIC_GUILD_ADMIN_ONLY';
 end if;
 if new.module_key='guilds' and coalesce(new.content->>'visibility','corporate')='public' and new.audience<>'employees' then new.audience:='employees'; end if;
 return new;
end $$;
create trigger eco_items_public_guild before insert or update on public.eco_items for each row execute function codezero_private.eco_guard_public_guild();

create table public.eco_network_guild_members(
 guild_id uuid not null references public.eco_items(id) on delete cascade,
 user_id uuid not null,
 member_org uuid not null,
 joined_at timestamptz not null default now(),
 primary key(guild_id,user_id),
 foreign key(member_org,user_id) references public.organization_memberships(organization_id,user_id) on delete cascade
);
alter table public.eco_network_guild_members enable row level security;
revoke all on public.eco_network_guild_members from public,anon,authenticated;
grant all on public.eco_network_guild_members to service_role;

-- Visibilidad: rama de red antes de la regla por organización.
create or replace function codezero_private.eco_can_view(p_item uuid,p_user uuid) returns boolean language plpgsql stable security definer set search_path='' as $$
declare i public.eco_items; k text;
begin
 select * into i from public.eco_items where id=p_item;
 if i.id is null then return false; end if;
 k:=codezero_private.eco_member_kind(i.organization_id,p_user);
 if k is null then
  return i.module_key='guilds' and i.state='published' and coalesce(i.content->>'visibility','corporate')='public'
   and codezero_private.eco_module_allowed(i.organization_id,'guilds') and codezero_private.eco_network_org(p_user) is not null;
 end if;
 if codezero_private.can_edit_academy(i.organization_id,p_user) and k='employee' then return true; end if;
 if i.state<>'published' or not codezero_private.eco_module_allowed(i.organization_id,i.module_key) then return false; end if;
 if k='partner' then
  if i.audience='employees' then return false; end if;
  if i.module_key='partner' then
   return exists(select 1 from public.eco_portal_members pm where pm.user_id=p_user and pm.portal_id=coalesce(case when i.kind='portal' then i.id end,i.parent_id));
  end if;
  if i.module_key in('guilds','launchpad') then return false; end if;
 elsif i.audience='partners' then return false;
 end if;
 if i.team_id is not null and k='employee' and not exists(select 1 from public.organization_team_members tm where tm.team_id=i.team_id and tm.user_id=p_user)
  and not codezero_private.eco_can_manage(i.organization_id,p_user) then return false; end if;
 if i.module_key='guilds' and coalesce(i.content->>'visibility','corporate')='private'
  and not exists(select 1 from public.eco_guild_members gm where gm.guild_id=i.id and gm.user_id=p_user) then return false; end if;
 return true;
end $$;

-- Publicar: interno como antes; desde otra organización solo en comunidades públicas.
create or replace function public.eco_post(p_org uuid,p_actor uuid,p_guild uuid,p_parent uuid,p_title text,p_body text,p_url text) returns uuid
language plpgsql security invoker set search_path='' as $$
declare v_id uuid; v_parent public.eco_posts; recent integer; v_author_org uuid;
begin
 if not exists(select 1 from public.eco_items where id=p_guild and organization_id=p_org and module_key='guilds') then raise exception 'NOT_FOUND'; end if;
 if not codezero_private.eco_can_view(p_guild,p_actor) then raise exception 'FORBIDDEN'; end if;
 if codezero_private.eco_member_kind(p_org,p_actor)='employee' then v_author_org:=p_org;
 elsif codezero_private.eco_member_kind(p_org,p_actor) is null then v_author_org:=codezero_private.eco_network_org(p_actor);
 end if;
 if v_author_org is null then raise exception 'FORBIDDEN'; end if;
 select count(*) into recent from public.eco_posts where author_id=p_actor and created_at>now()-interval '10 minutes';
 if recent>=20 then raise exception 'RATE_LIMITED'; end if;
 if p_parent is not null then
  select * into v_parent from public.eco_posts where id=p_parent and guild_id=p_guild and parent_id is null and state='visible';
  if v_parent.id is null then raise exception 'INVALID_PARENT'; end if;
 end if;
 insert into public.eco_posts(organization_id,guild_id,parent_id,author_id,author_org,title,body,resource_url)
  values(p_org,p_guild,p_parent,p_actor,v_author_org,case when p_parent is null then nullif(btrim(p_title),'') end,p_body,nullif(p_url,'')) returning id into v_id;
 if v_parent.id is not null and v_parent.author_id<>p_actor then
  perform public.notify_in_app(v_parent.author_id,'eco-reply:'||v_parent.id||':'||p_actor,'message','Respondieron tu publicación','/teams/'||v_parent.author_org||'/eco/guilds/'||p_guild);
 end if;
 return v_id;
end $$;

-- Unirse: miembros de la organización como antes; desde otra organización solo a comunidades públicas.
create or replace function public.eco_guild_join(p_org uuid,p_actor uuid,p_guild uuid,p_leave boolean) returns boolean
language plpgsql security invoker set search_path='' as $$
declare v public.eco_items; net uuid;
begin
 select * into v from public.eco_items where id=p_guild and organization_id=p_org and module_key='guilds' and state='published';
 if v.id is null then raise exception 'FORBIDDEN'; end if;
 if codezero_private.eco_member_kind(p_org,p_actor) is null then
  net:=codezero_private.eco_network_org(p_actor);
  if net is null or not codezero_private.eco_can_view(p_guild,p_actor) then raise exception 'FORBIDDEN'; end if;
  if p_leave then delete from public.eco_network_guild_members where guild_id=p_guild and user_id=p_actor; return false; end if;
  insert into public.eco_network_guild_members(guild_id,user_id,member_org) values(p_guild,p_actor,net) on conflict do nothing;
  return true;
 end if;
 if codezero_private.eco_member_kind(p_org,p_actor) is distinct from 'employee' or not codezero_private.eco_module_allowed(p_org,'guilds') then raise exception 'FORBIDDEN'; end if;
 if p_leave then delete from public.eco_guild_members where guild_id=p_guild and user_id=p_actor; return false; end if;
 if coalesce(v.content->>'visibility','corporate')='private' then raise exception 'PRIVATE_GUILD'; end if;
 insert into public.eco_guild_members(organization_id,guild_id,user_id) values(p_org,p_guild,p_actor) on conflict do nothing;
 return true;
end $$;
