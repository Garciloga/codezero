-- Bloque 3 · B3.7 · Sucesión y academia de partners. Additive. Sin decisiones laborales automáticas:
-- la preparación la estima una persona, la persona candidata debe aceptar y el sistema solo muestra
-- información formativa (brecha de competencias) como referencia.

-- Partners externos: miembros marcados por owner/admin. Ven contenido para partners de la academia
-- y quedan fuera del feedback interno y de la sucesión.
alter table public.organization_memberships add column if not exists member_kind text not null default 'employee' check(member_kind in('employee','partner'));
alter table public.organization_academy_items add column if not exists audience text not null default 'all' check(audience in('all','employees','partners'));

create function public.set_member_kind(p_org uuid,p_actor uuid,p_user uuid,p_kind text) returns void language plpgsql security invoker set search_path='' as $$
begin
 if p_kind not in('employee','partner') then raise exception 'INVALID_KIND'; end if;
 if p_actor=p_user then raise exception 'SELF_CHANGE'; end if;
 if not exists(select 1 from public.organization_memberships m join public.profiles p on p.id=m.user_id where m.organization_id=p_org and m.user_id=p_actor and m.active and p.status='active' and m.role in('owner','admin')) then raise exception 'FORBIDDEN'; end if;
 update public.organization_memberships set member_kind=p_kind where organization_id=p_org and user_id=p_user and active and role not in('owner','admin');
 if not found then raise exception 'INVALID_TARGET'; end if;
 insert into public.organization_audit_log(organization_id,actor_id,target_id,action,metadata) values(p_org,p_actor,p_user,'member_kind_changed',jsonb_build_object('kind',p_kind));
end $$;

-- Guardar academia con audiencia por elemento (redefinición compatible de B3.3).
create or replace function public.save_company_academy(p_org uuid,p_actor uuid,p_title text,p_welcome text,p_accent text,p_published boolean,p_items jsonb)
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
  insert into public.organization_academy_items(organization_id,section,kind,activity_id,title,body,url,positions,audience,position,created_by)
  values(p_org,item->>'section',item->>'kind',nullif(item->>'activity_id','')::bigint,item->>'title',nullif(item->>'body',''),nullif(item->>'url',''),
   coalesce(array(select jsonb_array_elements_text(item->'positions')),'{}'),coalesce(nullif(item->>'audience',''),'all'),i,p_actor);
 end loop;
 insert into public.organization_audit_log(organization_id,actor_id,action,metadata) values(p_org,p_actor,'academy_saved',jsonb_build_object('items',i,'published',p_published));
 return i;
end $$;

-- Colegas para feedback y mentoría: solo personas empleadas (redefinición compatible de B3.6).
create or replace function codezero_private.colleagues(p_org uuid,p_user uuid) returns table(user_id uuid,display_name text) language sql stable security invoker set search_path='' as $$
 select distinct m.user_id,m.display_name from public.organization_memberships m
 join public.organization_memberships me on me.organization_id=m.organization_id and me.user_id=p_user and me.member_kind='employee'
 where m.organization_id=p_org and m.active and m.member_kind='employee' and m.user_id<>p_user and (
  (me.reports_to is not null and m.reports_to=me.reports_to) or m.reports_to=p_user or m.user_id=me.reports_to
  or exists(select 1 from public.organization_team_members a join public.organization_team_members b on b.organization_id=a.organization_id and b.team_id=a.team_id
   where a.organization_id=p_org and a.user_id=p_user and b.user_id=m.user_id))
$$;

create table public.succession_roles(
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 name text not null check(length(name) between 3 and 120),
 position_key text,
 why_critical text not null check(length(why_critical) between 10 and 1500),
 holder_id uuid,
 created_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(),
 archived_at timestamptz,
 foreign key(organization_id,holder_id) references public.organization_memberships(organization_id,user_id)
);
create table public.succession_candidates(
 role_id uuid not null references public.succession_roles(id) on delete cascade,
 organization_id uuid not null,
 user_id uuid not null,
 readiness text not null check(readiness in('ready_now','one_two_years','developing')),
 readiness_note text not null check(length(readiness_note) between 10 and 2000),
 nominated_by uuid not null references public.profiles(id),
 nominated_at timestamptz not null default now(),
 accepted_at timestamptz,
 declined_at timestamptz,
 training_plan_id uuid references public.training_plans(id) on delete set null,
 primary key(role_id,user_id),
 foreign key(organization_id,user_id) references public.organization_memberships(organization_id,user_id) on delete cascade
);
alter table public.succession_roles enable row level security;
alter table public.succession_candidates enable row level security;
revoke all on public.succession_roles,public.succession_candidates from public,anon,authenticated;
grant all on public.succession_roles,public.succession_candidates to service_role;

create function codezero_private.is_org_admin(p_org uuid,p_actor uuid) returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select 1 from public.organization_memberships m join public.profiles p on p.id=m.user_id join public.organizations o on o.id=m.organization_id
  where m.organization_id=p_org and m.user_id=p_actor and m.active and o.active and p.status='active' and m.role in('owner','admin') and m.member_kind='employee')
$$;

create function public.succession_role_save(p_org uuid,p_actor uuid,p_role uuid,p_name text,p_position text,p_why text,p_holder uuid,p_archive boolean)
returns uuid language plpgsql security invoker set search_path='' as $$
declare r uuid:=p_role;
begin
 if not codezero_private.is_org_admin(p_org,p_actor) then raise exception 'FORBIDDEN'; end if;
 if p_holder is not null and not exists(select 1 from public.organization_memberships where organization_id=p_org and user_id=p_holder and active and member_kind='employee') then raise exception 'INVALID_HOLDER'; end if;
 if r is null then
  insert into public.succession_roles(organization_id,name,position_key,why_critical,holder_id,created_by) values(p_org,p_name,nullif(p_position,''),p_why,p_holder,p_actor) returning id into r;
 else
  update public.succession_roles set name=p_name,position_key=nullif(p_position,''),why_critical=p_why,holder_id=p_holder,archived_at=case when p_archive then coalesce(archived_at,now()) else null end
  where id=r and organization_id=p_org;
  if not found then raise exception 'NOT_FOUND'; end if;
 end if;
 insert into public.organization_audit_log(organization_id,actor_id,action,metadata) values(p_org,p_actor,'succession_role_saved',jsonb_build_object('role',r,'archived',p_archive));
 return r;
end $$;

-- Nominar o actualizar la estimación de preparación. La persona candidata debe aceptar para que
-- su nominación cuente; nadie se nomina a sí mismo y quien ocupa el puesto no es candidato.
create function public.succession_nominate(p_org uuid,p_actor uuid,p_role uuid,p_user uuid,p_readiness text,p_note text,p_plan uuid,p_remove boolean)
returns void language plpgsql security invoker set search_path='' as $$
declare r public.succession_roles;
begin
 if not codezero_private.is_org_admin(p_org,p_actor) then raise exception 'FORBIDDEN'; end if;
 if p_actor=p_user then raise exception 'SELF_NOMINATION'; end if;
 select * into r from public.succession_roles where id=p_role and organization_id=p_org and archived_at is null;
 if r.id is null then raise exception 'NOT_FOUND'; end if;
 if p_remove then delete from public.succession_candidates where role_id=r.id and user_id=p_user; return; end if;
 if r.holder_id=p_user then raise exception 'HOLDER'; end if;
 if not exists(select 1 from public.organization_memberships where organization_id=p_org and user_id=p_user and active and member_kind='employee') then raise exception 'INVALID_TARGET'; end if;
 if p_plan is not null and not exists(select 1 from public.training_plans where id=p_plan and organization_id=p_org) then raise exception 'INVALID_PLAN'; end if;
 insert into public.succession_candidates(role_id,organization_id,user_id,readiness,readiness_note,nominated_by,training_plan_id)
 values(r.id,p_org,p_user,p_readiness,p_note,p_actor,p_plan)
 on conflict(role_id,user_id) do update set readiness=excluded.readiness,readiness_note=excluded.readiness_note,nominated_by=excluded.nominated_by,training_plan_id=excluded.training_plan_id;
 perform public.notify_in_app(p_user,'succession:'||r.id::text||':'||p_user::text,'invitation','Te invitaron a un plan de desarrollo para un puesto clave','/teams/'||p_org::text||'/succession');
 insert into public.organization_audit_log(organization_id,actor_id,target_id,action,metadata) values(p_org,p_actor,p_user,'succession_nominated',jsonb_build_object('role',r.id,'readiness',p_readiness));
end $$;

create function public.succession_respond(p_org uuid,p_actor uuid,p_role uuid,p_accept boolean) returns void language plpgsql security invoker set search_path='' as $$
begin
 update public.succession_candidates set accepted_at=case when p_accept then now() end,declined_at=case when p_accept then null else now() end
 where role_id=p_role and organization_id=p_org and user_id=p_actor;
 if not found then raise exception 'NOT_NOMINATED'; end if;
end $$;

revoke all on function public.set_member_kind(uuid,uuid,uuid,text),codezero_private.is_org_admin(uuid,uuid),public.succession_role_save(uuid,uuid,uuid,text,text,text,uuid,boolean),public.succession_nominate(uuid,uuid,uuid,uuid,text,text,uuid,boolean),public.succession_respond(uuid,uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.set_member_kind(uuid,uuid,uuid,text),codezero_private.is_org_admin(uuid,uuid),public.succession_role_save(uuid,uuid,uuid,text,text,text,uuid,boolean),public.succession_nominate(uuid,uuid,uuid,uuid,text,text,uuid,boolean),public.succession_respond(uuid,uuid,uuid,boolean) to service_role;
