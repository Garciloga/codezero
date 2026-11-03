-- Centro Global de Comunicados.
-- Anuncios de mantenimiento, incidentes, novedades, actualizaciones y comunicados generales,
-- segmentables por empresa, rol, grupo (equipo) o usuario, con historial y auditoría.
--
-- Reglas de permiso (todas se validan en servidor, dentro de funciones security definer):
--   * Anuncio global (organization_id is null): solo el propietario de la plataforma
--     (profiles.role='owner') o un administrador de plataforma con autorización expresa
--     y vigente en platform_announcement_authorizations (otorgada solo por el propietario).
--   * Anuncio de empresa (organization_id not null): propietario/administrador de plataforma
--     o propietario/administrador activo de ESA empresa. Nunca de otra.
--   * Esta migración no modifica roles ni permisos existentes de ningún administrador:
--     la tabla de autorizaciones nace vacía.
-- Los usuarios no escriben tablas directamente; RLS solo permite leer lo que les corresponde.

create table public.platform_announcement_authorizations(
 user_id uuid primary key references public.profiles(id) on delete cascade,
 granted_by uuid not null references public.profiles(id),
 granted_at timestamptz not null default now(),
 revoked_at timestamptz,
 revoked_by uuid references public.profiles(id)
);

create table public.platform_announcements(
 id uuid primary key default gen_random_uuid(),
 kind text not null check(kind in('maintenance','incident','feature','update','general')),
 title text not null check(length(btrim(title)) between 3 and 140),
 body text not null check(length(btrim(body)) between 3 and 2000),
 priority text not null default 'info' check(priority in('info','warning','critical')),
 mandatory boolean not null default false,
 organization_id uuid references public.organizations(id) on delete cascade,
 audience_roles text[] not null default '{}' check(cardinality(audience_roles)<=10 and audience_roles <@ array['owner','admin','manager','supervisor','learner']::text[]),
 audience_team_ids uuid[] not null default '{}' check(cardinality(audience_team_ids)<=100),
 audience_user_ids uuid[] not null default '{}' check(cardinality(audience_user_ids)<=500),
 starts_at timestamptz not null default now(),
 expires_at timestamptz,
 status text not null default 'draft' check(status in('draft','published','inactive','cancelled')),
 version integer not null default 1,
 created_by uuid not null references public.profiles(id),
 updated_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 published_at timestamptz,
 cancelled_at timestamptz,
 check(expires_at is null or expires_at>starts_at),
 -- Los grupos solo existen dentro de una empresa.
 check(cardinality(audience_team_ids)=0 or organization_id is not null)
);
create index platform_announcements_live_idx on public.platform_announcements(status,starts_at,expires_at);
create index platform_announcements_org_idx on public.platform_announcements(organization_id,created_at desc);

create table public.platform_announcement_dismissals(
 announcement_id uuid not null references public.platform_announcements(id) on delete cascade,
 user_id uuid not null references public.profiles(id) on delete cascade,
 dismissed_at timestamptz not null default now(),
 primary key(announcement_id,user_id)
);

create table public.platform_announcement_audit(
 id bigint generated always as identity primary key,
 announcement_id uuid references public.platform_announcements(id) on delete set null,
 organization_id uuid,
 actor_user_id uuid not null,
 action text not null check(action in('created','updated','published','inactivated','reactivated','cancelled','authorization_granted','authorization_revoked')),
 target_user_id uuid,
 before_state jsonb,
 after_state jsonb,
 created_at timestamptz not null default now()
);
create index platform_announcement_audit_idx on public.platform_announcement_audit(announcement_id,created_at desc);
create index platform_announcement_audit_org_idx on public.platform_announcement_audit(organization_id,created_at desc);

-- ¿Puede p_user administrar anuncios del ámbito p_org (null = global)?
create function public.can_manage_announcements(p_user uuid,p_org uuid) returns boolean
language sql stable security definer set search_path='' as $$
 -- Una sesión solo puede consultar sus propios permisos (no revela el rol de terceros).
 select case when p_user is null or (auth.uid() is not null and p_user<>auth.uid()) then false
 when p_org is null then exists(
   select 1 from public.profiles p where p.id=p_user and p.status='active' and p.deleted_at is null
   and (p.role='owner' or (p.role='admin' and exists(
     select 1 from public.platform_announcement_authorizations a where a.user_id=p.id and a.revoked_at is null))))
 else exists(
   select 1 from public.profiles p where p.id=p_user and p.status='active' and p.deleted_at is null and p.role in('owner','admin'))
  or exists(
   select 1 from public.organization_memberships m join public.organizations o on o.id=m.organization_id
   join public.profiles p on p.id=m.user_id
   where m.organization_id=p_org and m.user_id=p_user and m.active and o.active
   and p.status='active' and p.deleted_at is null and m.role in('owner','admin'))
 end $$;

-- ¿Debe p_user ver el anuncio (publicado, vigente y dentro de su audiencia)?
create function public.announcement_visible_to(a public.platform_announcements,p_user uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select p_user is not null and (auth.uid() is null or p_user=auth.uid()) and a.status='published' and a.starts_at<=now() and (a.expires_at is null or a.expires_at>now())
 and exists(select 1 from public.profiles p where p.id=p_user and p.status='active' and p.deleted_at is null
   and (a.organization_id is not null or cardinality(a.audience_roles)=0 or p.role=any(a.audience_roles)))
 and (cardinality(a.audience_user_ids)=0 or p_user=any(a.audience_user_ids))
 and (a.organization_id is null or exists(
   select 1 from public.organization_memberships m join public.organizations o on o.id=m.organization_id
   where m.organization_id=a.organization_id and m.user_id=p_user and m.active and o.active
   and (cardinality(a.audience_roles)=0 or m.role=any(a.audience_roles))
   and (cardinality(a.audience_team_ids)=0 or exists(
     select 1 from public.organization_team_members t where t.organization_id=a.organization_id
     and t.user_id=p_user and t.team_id=any(a.audience_team_ids)))))
$$;

alter table public.platform_announcement_authorizations enable row level security;
alter table public.platform_announcements enable row level security;
alter table public.platform_announcement_dismissals enable row level security;
alter table public.platform_announcement_audit enable row level security;

create policy announcements_read on public.platform_announcements for select to authenticated
 using(public.announcement_visible_to(platform_announcements,(select auth.uid()))
  or public.can_manage_announcements((select auth.uid()),organization_id));
create policy announcement_dismissals_own on public.platform_announcement_dismissals for select to authenticated
 using(user_id=(select auth.uid()));
create policy announcement_audit_read on public.platform_announcement_audit for select to authenticated
 using(public.can_manage_announcements((select auth.uid()),organization_id));
create policy announcement_authorizations_read on public.platform_announcement_authorizations for select to authenticated
 using(user_id=(select auth.uid()) or exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='owner' and p.status='active'));

revoke all on public.platform_announcement_authorizations,public.platform_announcements,public.platform_announcement_dismissals,public.platform_announcement_audit from anon,authenticated;
grant select on public.platform_announcement_authorizations,public.platform_announcements,public.platform_announcement_dismissals,public.platform_announcement_audit to authenticated;

create function codezero_private.announcement_snapshot(a public.platform_announcements) returns jsonb
language sql immutable set search_path='' as $$
 select to_jsonb(a)-'created_by'-'updated_by' $$;

-- Crear (p_id null) o editar un comunicado. Los cancelados son definitivos y no se editan.
create function public.announcement_save(p_id uuid,p_payload jsonb,p_version integer default null) returns uuid
language plpgsql security definer set search_path='' as $$
declare
 actor uuid=auth.uid(); cur public.platform_announcements; v_org uuid; v_id uuid; v_after public.platform_announcements;
 v_roles text[]; v_teams uuid[]; v_users uuid[]; v_start timestamptz; v_end timestamptz;
begin
 if actor is null then raise exception 'AUTH_REQUIRED' using errcode='42501'; end if;
 if jsonb_typeof(p_payload)<>'object' then raise exception 'INVALID_PAYLOAD' using errcode='22023'; end if;
 v_org=nullif(p_payload->>'organization_id','')::uuid;
 if not public.can_manage_announcements(actor,v_org) then raise exception 'FORBIDDEN' using errcode='42501'; end if;
 v_roles=coalesce(array(select jsonb_array_elements_text(coalesce(p_payload->'audience_roles','[]'))),'{}');
 v_teams=coalesce(array(select jsonb_array_elements_text(coalesce(p_payload->'audience_team_ids','[]'))::uuid),'{}');
 v_users=coalesce(array(select jsonb_array_elements_text(coalesce(p_payload->'audience_user_ids','[]'))::uuid),'{}');
 v_start=coalesce(nullif(p_payload->>'starts_at','')::timestamptz,now());
 v_end=nullif(p_payload->>'expires_at','')::timestamptz;
 -- Los grupos y usuarios de una empresa deben pertenecer a esa empresa (aislamiento).
 if v_org is not null and exists(select 1 from unnest(v_teams) t where not exists(
   select 1 from public.organization_teams x where x.organization_id=v_org and x.id=t)) then
  raise exception 'TEAM_OUTSIDE_ORGANIZATION' using errcode='22023'; end if;
 if v_org is not null and exists(select 1 from unnest(v_users) u where not exists(
   select 1 from public.organization_memberships m where m.organization_id=v_org and m.user_id=u)) then
  raise exception 'USER_OUTSIDE_ORGANIZATION' using errcode='22023'; end if;
 if p_id is null then
  insert into public.platform_announcements(kind,title,body,priority,mandatory,organization_id,audience_roles,audience_team_ids,audience_user_ids,starts_at,expires_at,created_by,updated_by)
  values(p_payload->>'kind',btrim(p_payload->>'title'),btrim(p_payload->>'body'),coalesce(p_payload->>'priority','info'),coalesce((p_payload->>'mandatory')::boolean,false),
   v_org,v_roles,v_teams,v_users,v_start,v_end,actor,actor) returning * into v_after;
  insert into public.platform_announcement_audit(announcement_id,organization_id,actor_user_id,action,after_state)
  values(v_after.id,v_org,actor,'created',codezero_private.announcement_snapshot(v_after));
  return v_after.id;
 end if;
 select * into cur from public.platform_announcements where id=p_id for update;
 if not found then raise exception 'NOT_FOUND' using errcode='P0002'; end if;
 -- Hay que poder administrar tanto el ámbito actual como el nuevo (impide "escalar" un aviso de empresa a global).
 if not public.can_manage_announcements(actor,cur.organization_id) then raise exception 'FORBIDDEN' using errcode='42501'; end if;
 if cur.status='cancelled' then raise exception 'ANNOUNCEMENT_CANCELLED' using errcode='22023'; end if;
 if p_version is not null and p_version<>cur.version then raise exception 'VERSION_CONFLICT' using errcode='40001'; end if;
 update public.platform_announcements set kind=p_payload->>'kind',title=btrim(p_payload->>'title'),body=btrim(p_payload->>'body'),
  priority=coalesce(p_payload->>'priority','info'),mandatory=coalesce((p_payload->>'mandatory')::boolean,false),organization_id=v_org,
  audience_roles=v_roles,audience_team_ids=v_teams,audience_user_ids=v_users,starts_at=v_start,expires_at=v_end,
  version=version+1,updated_by=actor,updated_at=now()
 where id=p_id returning * into v_after;
 -- Una edición sustancial vuelve a mostrar el aviso a quien lo había cerrado.
 delete from public.platform_announcement_dismissals where announcement_id=p_id;
 insert into public.platform_announcement_audit(announcement_id,organization_id,actor_user_id,action,before_state,after_state)
 values(p_id,v_org,actor,'updated',codezero_private.announcement_snapshot(cur),codezero_private.announcement_snapshot(v_after));
 return p_id;
end $$;

-- Publicar, desactivar, reactivar o cancelar (definitivo).
create function public.announcement_set_status(p_id uuid,p_status text) returns text
language plpgsql security definer set search_path='' as $$
declare actor uuid=auth.uid(); cur public.platform_announcements; v_after public.platform_announcements; v_action text;
begin
 if actor is null then raise exception 'AUTH_REQUIRED' using errcode='42501'; end if;
 select * into cur from public.platform_announcements where id=p_id for update;
 if not found then raise exception 'NOT_FOUND' using errcode='P0002'; end if;
 if not public.can_manage_announcements(actor,cur.organization_id) then raise exception 'FORBIDDEN' using errcode='42501'; end if;
 if cur.status='cancelled' then raise exception 'ANNOUNCEMENT_CANCELLED' using errcode='22023'; end if;
 v_action=case
  when p_status='published' and cur.status='draft' then 'published'
  when p_status='published' and cur.status='inactive' then 'reactivated'
  when p_status='inactive' and cur.status='published' then 'inactivated'
  when p_status='cancelled' then 'cancelled' end;
 if v_action is null then raise exception 'INVALID_TRANSITION' using errcode='22023'; end if;
 if p_status='published' and cur.expires_at is not null and cur.expires_at<=now() then raise exception 'ANNOUNCEMENT_EXPIRED' using errcode='22023'; end if;
 update public.platform_announcements set status=p_status,updated_by=actor,updated_at=now(),version=version+1,
  published_at=case when p_status='published' then coalesce(published_at,now()) else published_at end,
  cancelled_at=case when p_status='cancelled' then now() else cancelled_at end
 where id=p_id returning * into v_after;
 insert into public.platform_announcement_audit(announcement_id,organization_id,actor_user_id,action,before_state,after_state)
 values(p_id,cur.organization_id,actor,v_action,jsonb_build_object('status',cur.status),jsonb_build_object('status',p_status));
 return p_status;
end $$;

-- Cerrar un aviso no obligatorio. La preferencia se conserva por usuario.
create function public.announcement_dismiss(p_id uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare actor uuid=auth.uid(); a public.platform_announcements;
begin
 if actor is null then raise exception 'AUTH_REQUIRED' using errcode='42501'; end if;
 select * into a from public.platform_announcements where id=p_id;
 if not found or not public.announcement_visible_to(a,actor) then raise exception 'NOT_FOUND' using errcode='P0002'; end if;
 if a.mandatory then raise exception 'ANNOUNCEMENT_MANDATORY' using errcode='22023'; end if;
 insert into public.platform_announcement_dismissals(announcement_id,user_id) values(p_id,actor) on conflict do nothing;
 return true;
end $$;

-- Avisos que la persona debe ver ahora: vigentes, en su audiencia y no cerrados (los obligatorios siempre).
create function public.announcements_for_me() returns table(id uuid,kind text,title text,body text,priority text,mandatory boolean,organization_id uuid,starts_at timestamptz,expires_at timestamptz,published_at timestamptz)
language sql stable security definer set search_path='' as $$
 select a.id,a.kind,a.title,a.body,a.priority,a.mandatory,a.organization_id,a.starts_at,a.expires_at,a.published_at
 from public.platform_announcements a
 where public.announcement_visible_to(a,auth.uid())
 and (a.mandatory or not exists(select 1 from public.platform_announcement_dismissals d where d.announcement_id=a.id and d.user_id=auth.uid()))
 order by case a.priority when 'critical' then 0 when 'warning' then 1 else 2 end,a.starts_at desc
 limit 5 $$;

-- Autorización expresa para anuncios globales: solo el propietario la otorga o revoca, y solo a administradores.
create function public.announcement_authorize(p_user uuid,p_grant boolean) returns boolean
language plpgsql security definer set search_path='' as $$
declare actor uuid=auth.uid();
begin
 if not exists(select 1 from public.profiles p where p.id=actor and p.role='owner' and p.status='active' and p.deleted_at is null) then
  raise exception 'FORBIDDEN' using errcode='42501'; end if;
 if p_grant then
  if not exists(select 1 from public.profiles p where p.id=p_user and p.role='admin' and p.status='active' and p.deleted_at is null) then
   raise exception 'ADMIN_REQUIRED' using errcode='22023'; end if;
  insert into public.platform_announcement_authorizations(user_id,granted_by) values(p_user,actor)
  on conflict(user_id) do update set granted_by=excluded.granted_by,granted_at=now(),revoked_at=null,revoked_by=null;
 else
  update public.platform_announcement_authorizations set revoked_at=now(),revoked_by=actor where user_id=p_user and revoked_at is null;
 end if;
 insert into public.platform_announcement_audit(actor_user_id,action,target_user_id)
 values(actor,case when p_grant then 'authorization_granted' else 'authorization_revoked' end,p_user);
 return p_grant;
end $$;

revoke all on function public.can_manage_announcements(uuid,uuid),public.announcement_visible_to(public.platform_announcements,uuid),
 public.announcement_save(uuid,jsonb,integer),public.announcement_set_status(uuid,text),public.announcement_dismiss(uuid),
 public.announcements_for_me(),public.announcement_authorize(uuid,boolean),codezero_private.announcement_snapshot(public.platform_announcements) from public,anon;
grant execute on function public.can_manage_announcements(uuid,uuid),public.announcement_visible_to(public.platform_announcements,uuid),
 public.announcement_save(uuid,jsonb,integer),public.announcement_set_status(uuid,text),public.announcement_dismiss(uuid),
 public.announcements_for_me(),public.announcement_authorize(uuid,boolean) to authenticated;
