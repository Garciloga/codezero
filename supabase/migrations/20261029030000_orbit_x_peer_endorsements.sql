-- Orbit X 3.0 · team-scoped optional skill endorsements.
-- Isolated in PR #302: do not apply before the final integration gate.
begin;

create table if not exists public.orbit_skill_endorsement_consent (
 organization_id uuid not null,
 user_id uuid not null,
 enabled boolean not null default false,
 updated_at timestamptz not null default now(),
 primary key (organization_id,user_id),
 foreign key (organization_id,user_id)
  references public.organization_memberships(organization_id,user_id) on delete cascade
);
create table if not exists public.orbit_skill_endorsements (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 team_id uuid not null,
 actor_id uuid not null,
 subject_id uuid not null,
 skill text not null check (skill in ('collaboration','communication','leadership','problem_solving','planning')),
 created_at timestamptz not null default now(),
 check (actor_id<>subject_id),
 unique (organization_id,team_id,actor_id,subject_id,skill),
 foreign key (organization_id,team_id,actor_id) references public.organization_team_members(organization_id,team_id,user_id) on delete cascade,
 foreign key (organization_id,team_id,subject_id) references public.organization_team_members(organization_id,team_id,user_id) on delete cascade
);
create index if not exists orbit_skill_endorsements_subject_idx
 on public.orbit_skill_endorsements(organization_id,subject_id,created_at desc);

alter table public.orbit_skill_endorsement_consent enable row level security;
alter table public.orbit_skill_endorsements enable row level security;
revoke all on public.orbit_skill_endorsement_consent from public,anon,authenticated;
revoke all on public.orbit_skill_endorsements from public,anon,authenticated;
grant select,insert,update,delete on public.orbit_skill_endorsement_consent to service_role;
grant select,insert,update,delete on public.orbit_skill_endorsements to service_role;

create or replace function public.orbit_set_skill_consent(p_org uuid,p_actor uuid,p_enabled boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not exists(
  select 1 from public.organization_memberships m
  join public.organizations o on o.id=m.organization_id
  join public.profiles p on p.id=m.user_id
  where m.organization_id=p_org and m.user_id=p_actor
  and m.active and o.active and p.status='active'
 ) then raise exception 'FORBIDDEN' using errcode='42501'; end if;
 insert into public.orbit_skill_endorsement_consent(organization_id,user_id,enabled,updated_at)
 values(p_org,p_actor,p_enabled,now())
 on conflict(organization_id,user_id) do update set enabled=excluded.enabled,updated_at=excluded.updated_at;
 if not p_enabled then
  delete from public.orbit_skill_endorsements where organization_id=p_org and subject_id=p_actor;
 end if;
end $$;
revoke all on function public.orbit_set_skill_consent(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.orbit_set_skill_consent(uuid,uuid,boolean) to service_role;

create or replace function public.orbit_give_skill_endorsement(p_org uuid,p_team uuid,p_actor uuid,p_subject uuid,p_skill text)
returns boolean language plpgsql security definer set search_path='' as $$
declare inserted uuid;
begin
 if p_actor=p_subject or p_skill not in ('collaboration','communication','leadership','problem_solving','planning') then
  raise exception 'INVALID_REQUEST' using errcode='22023';
 end if;
 if not exists(
  select 1 from public.organization_team_members a
  join public.organization_team_members b
   on b.organization_id=a.organization_id and b.team_id=a.team_id
  join public.organization_memberships am on am.organization_id=a.organization_id and am.user_id=a.user_id
  join public.organization_memberships bm on bm.organization_id=b.organization_id and bm.user_id=b.user_id
  join public.organizations o on o.id=a.organization_id
  join public.profiles ap on ap.id=a.user_id
  join public.profiles bp on bp.id=b.user_id
  join public.orbit_skill_endorsement_consent c on c.organization_id=b.organization_id and c.user_id=b.user_id and c.enabled
  where a.organization_id=p_org and a.team_id=p_team and a.user_id=p_actor
    and b.user_id=p_subject and am.active and bm.active and o.active
    and ap.status='active' and bp.status='active'
 ) then raise exception 'FORBIDDEN' using errcode='42501'; end if;
 insert into public.orbit_skill_endorsements(organization_id,team_id,actor_id,subject_id,skill)
 values(p_org,p_team,p_actor,p_subject,p_skill) on conflict do nothing returning id into inserted;
 return inserted is not null;
end $$;
revoke all on function public.orbit_give_skill_endorsement(uuid,uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.orbit_give_skill_endorsement(uuid,uuid,uuid,uuid,text) to service_role;

-- Only the owner of the recognized skill sees their aggregate counts.
create or replace function public.orbit_my_skill_endorsements(p_org uuid,p_actor uuid)
returns table(skill text,endorsements bigint) language sql stable security definer set search_path='' as $$
 select e.skill,count(*)::bigint from public.orbit_skill_endorsements e
 join public.organization_memberships m on m.organization_id=e.organization_id and m.user_id=e.subject_id and m.active
 where e.organization_id=p_org and e.subject_id=p_actor and
 exists(select 1 from public.organization_memberships v where v.organization_id=p_org and v.user_id=p_actor and v.active)
 group by e.skill order by e.skill
$$;
revoke all on function public.orbit_my_skill_endorsements(uuid,uuid) from public,anon,authenticated;
grant execute on function public.orbit_my_skill_endorsements(uuid,uuid) to service_role;
commit;
