-- Prisma · simulador v2: la persona comparte con su organización los resultados de simulaciones TERMINADAS.
-- Mismo modelo de consentimiento que prisma_season_team_shares (20261101000000):
--  * por defecto nada se comparte; la persona activa y revoca por organización y por simulación;
--  * el líder solo ve a quien dirige (organization_access) o es owner/admin de la organización;
--  * reactivar a un integrante invalida lo que compartió antes (last_activated_at);
--  * cada lectura queda en una bitácora; solo service_role ejecuta (la API valida la sesión).
-- Rollback: supabase/rollbacks/20261117120000_prisma_v2_team_shares.down.sql
create schema if not exists codezero_private;

create table if not exists codezero_private.prisma_v2_team_shares (
 organization_id uuid not null references public.organizations(id),
 owner_id uuid not null references public.profiles(id),
 attempt_id text not null references codezero_private.prisma_v2_attempts(id),
 granted_at timestamptz not null default now(),
 revoked_at timestamptz,
 primary key (organization_id, owner_id, attempt_id)
);
create index if not exists prisma_v2_team_shares_owner on codezero_private.prisma_v2_team_shares(owner_id, attempt_id);
create index if not exists prisma_v2_team_shares_attempt on codezero_private.prisma_v2_team_shares(attempt_id);
alter table codezero_private.prisma_v2_team_shares enable row level security;
revoke all on codezero_private.prisma_v2_team_shares from public, anon, authenticated;
grant usage on schema codezero_private to service_role;
grant select, insert, update on codezero_private.prisma_v2_team_shares to service_role;

create table if not exists codezero_private.prisma_v2_team_access_audit (
 id bigint generated always as identity primary key,
 organization_id uuid not null,
 viewer_id uuid not null,
 owner_id uuid not null,
 attempt_id text not null,
 read_at timestamptz not null default now()
);
create index if not exists prisma_v2_team_access_audit_org on codezero_private.prisma_v2_team_access_audit(organization_id, read_at desc);
alter table codezero_private.prisma_v2_team_access_audit enable row level security;
revoke all on codezero_private.prisma_v2_team_access_audit from public, anon, authenticated;
grant select, insert on codezero_private.prisma_v2_team_access_audit to service_role;

create or replace function public.prisma_v2_team_share_manage(p_actor uuid, p_org uuid, p_attempt text, p_enable boolean)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if p_actor is null or p_org is null or p_enable is null or p_attempt !~ '^[a-zA-Z0-9_-]{8,100}$'
 then raise exception 'INVALID_SHARE' using errcode='22023'; end if;
 if not exists(select 1 from codezero_private.prisma_v2_attempts a where a.id=p_attempt and a.owner_id=p_actor and a.finished)
 then raise exception 'FORBIDDEN' using errcode='42501'; end if;
 if p_enable and not exists(
  select 1 from public.organization_memberships m
   join public.organizations o on o.id=m.organization_id and o.active
   join public.profiles p on p.id=m.user_id and p.status='active'
  where m.organization_id=p_org and m.user_id=p_actor and m.active
 ) then raise exception 'FORBIDDEN' using errcode='42501'; end if;
 if p_enable then
  insert into codezero_private.prisma_v2_team_shares(organization_id, owner_id, attempt_id, granted_at, revoked_at)
  values(p_org, p_actor, p_attempt, now(), null)
  on conflict(organization_id, owner_id, attempt_id) do update set revoked_at=null, granted_at=now();
 else
  update codezero_private.prisma_v2_team_shares set revoked_at=now()
  where organization_id=p_org and owner_id=p_actor and attempt_id=p_attempt and revoked_at is null;
 end if;
 return p_enable;
end $$;
revoke all on function public.prisma_v2_team_share_manage(uuid,uuid,text,boolean) from public, anon, authenticated;
grant execute on function public.prisma_v2_team_share_manage(uuid,uuid,text,boolean) to service_role;

-- Organizaciones (activas, de la persona) y si cada una ve esta simulación.
create or replace function public.prisma_v2_team_share_status(p_actor uuid, p_attempt text)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
begin
 if not exists(select 1 from codezero_private.prisma_v2_attempts a where a.id=p_attempt and a.owner_id=p_actor)
 then raise exception 'FORBIDDEN' using errcode='42501'; end if;
 return coalesce((
  select jsonb_agg(jsonb_build_object('id', o.id, 'name', o.name, 'enabled', exists(
    select 1 from codezero_private.prisma_v2_team_shares s
    where s.organization_id=o.id and s.owner_id=p_actor and s.attempt_id=p_attempt and s.revoked_at is null)) order by o.name)
  from public.organization_memberships m join public.organizations o on o.id=m.organization_id and o.active
  where m.user_id=p_actor and m.active
 ), '[]'::jsonb);
end $$;
revoke all on function public.prisma_v2_team_share_status(uuid,text) from public, anon, authenticated;
grant execute on function public.prisma_v2_team_share_status(uuid,text) to service_role;

-- Resultados compartidos que este líder puede ver en la organización. Devuelve también las
-- simulaciones anteriores encadenadas (mismo dueño) solo para reconstruir el estado: no se muestran.
create or replace function public.prisma_v2_team_results(p_actor uuid, p_org uuid)
returns jsonb language plpgsql volatile security invoker set search_path='' as $$
declare visible jsonb; chain jsonb;
begin
 if p_actor is null or p_org is null then raise exception 'FORBIDDEN' using errcode='42501'; end if;
 if not exists(
  select 1 from public.organization_memberships v join public.organizations o on o.id=v.organization_id and o.active
   join public.profiles vp on vp.id=v.user_id and vp.status='active'
  where v.organization_id=p_org and v.user_id=p_actor and v.active and v.role in ('owner','admin','manager','supervisor')
 ) then raise exception 'FORBIDDEN' using errcode='42501'; end if;

 create temporary table if not exists pg_temp.v2_visible(owner_id uuid, display_name text, attempt_id text) on commit drop;
 delete from pg_temp.v2_visible;
 insert into pg_temp.v2_visible
 select s.owner_id, coalesce(nullif(trim(member.display_name),''), 'Integrante del equipo'), s.attempt_id
 from codezero_private.prisma_v2_team_shares s
  join public.organization_memberships viewer on viewer.organization_id=s.organization_id and viewer.user_id=p_actor and viewer.active
  join public.organization_memberships member on member.organization_id=s.organization_id and member.user_id=s.owner_id and member.active
  join public.profiles mp on mp.id=s.owner_id and mp.status='active'
  join codezero_private.prisma_v2_attempts a on a.id=s.attempt_id and a.owner_id=s.owner_id and a.finished
 where s.organization_id=p_org and s.revoked_at is null and s.owner_id<>p_actor
   and (member.last_activated_at is null or s.granted_at >= member.last_activated_at)
   and (viewer.role in ('owner','admin') or exists(select 1 from codezero_private.organization_access scope
        where scope.organization_id=p_org and scope.viewer_id=p_actor and scope.target_id=s.owner_id))
 order by a.updated_at desc limit 300;

 insert into codezero_private.prisma_v2_team_access_audit(organization_id, viewer_id, owner_id, attempt_id)
 select p_org, p_actor, owner_id, attempt_id from pg_temp.v2_visible;

 select coalesce(jsonb_agg(to_jsonb(a) || jsonb_build_object('display_name', v.display_name) order by a.updated_at desc), '[]'::jsonb)
 into visible from pg_temp.v2_visible v join codezero_private.prisma_v2_attempts a on a.id=v.attempt_id;

 with recursive anc as (
  select a.* from codezero_private.prisma_v2_attempts a
   join codezero_private.prisma_v2_attempts child on child.carry_from=a.id and child.owner_id=a.owner_id
   join pg_temp.v2_visible v on v.attempt_id=child.id
  union
  select a.* from codezero_private.prisma_v2_attempts a join anc on anc.carry_from=a.id and a.owner_id=anc.owner_id
 ) select coalesce(jsonb_agg(to_jsonb(anc)), '[]'::jsonb) into chain from anc;

 return jsonb_build_object('rows', visible, 'chain', chain);
end $$;
revoke all on function public.prisma_v2_team_results(uuid,uuid) from public, anon, authenticated;
grant execute on function public.prisma_v2_team_results(uuid,uuid) to service_role;
