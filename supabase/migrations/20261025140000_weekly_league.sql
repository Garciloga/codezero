-- Reto semanal y liga por equipos. Additive.
-- Opt-in por organización (owner/admin). La liga compara EQUIPOS, nunca personas: tasa de participación
-- en los casos semanales con evidencia revisada por una persona (manager/admin). Solo equipos con 5 o
-- más integrantes activos (no partners); sin nombres, sin puntuaciones individuales y sin datos de
-- otras organizaciones. Participar no evalúa desempeño ni decide ascensos.

create table public.organization_weekly_league(
 organization_id uuid primary key references public.organizations(id) on delete cascade,
 enabled boolean not null default false,
 updated_by uuid not null references public.profiles(id),
 updated_at timestamptz not null default now()
);
alter table public.organization_weekly_league enable row level security;
revoke all on public.organization_weekly_league from public,anon,authenticated;
grant select on public.organization_weekly_league to authenticated;
grant all on public.organization_weekly_league to service_role;
create policy organization_weekly_league_member_read on public.organization_weekly_league for select to authenticated
 using(exists(select 1 from public.organization_memberships m where m.organization_id=organization_weekly_league.organization_id and m.user_id=(select auth.uid()) and m.active));

create function public.set_weekly_league(p_org uuid,p_actor uuid,p_enabled boolean) returns void
language plpgsql security invoker set search_path='' as $$
begin
 if p_enabled is null or not exists(select 1 from public.organization_memberships m join public.profiles p on p.id=m.user_id
  where m.organization_id=p_org and m.user_id=p_actor and m.active and p.status='active' and m.role in('owner','admin')) then raise exception 'FORBIDDEN'; end if;
 insert into public.organization_weekly_league(organization_id,enabled,updated_by) values(p_org,p_enabled,p_actor)
  on conflict(organization_id) do update set enabled=excluded.enabled,updated_by=excluded.updated_by,updated_at=now();
 insert into public.organization_audit_log(organization_id,actor_id,action,metadata) values(p_org,p_actor,'weekly_league_'||case when p_enabled then 'enabled' else 'disabled' end,'{}'::jsonb);
end $$;

-- Totales por equipo. p_week_start: lunes de la semana en curso (hora de CDMX), calculado por el servidor.
create function public.weekly_league(p_org uuid,p_actor uuid,p_week_start timestamptz)
returns table(team_id uuid,team_name text,members integer,week_participants integer,season_participants integer,season_completions integer)
language plpgsql security invoker set search_path='' as $$
begin
 if not exists(select 1 from public.organization_memberships m join public.profiles p on p.id=m.user_id
  where m.organization_id=p_org and m.user_id=p_actor and m.active and p.status='active') then raise exception 'FORBIDDEN'; end if;
 if not exists(select 1 from public.organization_weekly_league l where l.organization_id=p_org and l.enabled) then raise exception 'LEAGUE_DISABLED'; end if;
 return query
 with roster as (
  select tm.team_id,tm.user_id from public.organization_team_members tm
  join public.organization_memberships m on m.organization_id=tm.organization_id and m.user_id=tm.user_id and m.active and m.member_kind<>'partner'
  where tm.organization_id=p_org
 ), done as (
  select distinct h.user_id,h.activity_key,h.observed_at from public.learning_evidence_history h
  join public.learning_activity_catalog c on (h.activity_key=c.content_key or h.activity_key='route_unit:'||c.id::text) and c.content_key ~ '^weekly-faro-[0-9]+$'
  where h.organization_id=p_org and h.review_source in('manager','admin') and h.reevaluation_of is null and cardinality(h.critical_errors)=0
 )
 select t.id,t.name,count(distinct r.user_id)::integer,
  count(distinct d.user_id) filter (where d.observed_at>=p_week_start)::integer,
  count(distinct d.user_id)::integer,
  count(distinct (d.user_id,d.activity_key)) filter (where d.user_id is not null)::integer
 from public.organization_teams t join roster r on r.team_id=t.id
 left join done d on d.user_id=r.user_id
 where t.organization_id=p_org
 group by t.id,t.name
 having count(distinct r.user_id)>=5;
end $$;

revoke all on function public.set_weekly_league(uuid,uuid,boolean),public.weekly_league(uuid,uuid,timestamptz) from public,anon,authenticated;
grant execute on function public.set_weekly_league(uuid,uuid,boolean),public.weekly_league(uuid,uuid,timestamptz) to service_role;
