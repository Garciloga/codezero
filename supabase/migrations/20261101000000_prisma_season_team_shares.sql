-- Prisma Evolution · permissioned sharing of personal narrative journeys.
-- PRIVATE ONLY. NOT deployed to production by committing this file.
-- Separate from comparisonAuthorized and from the owner-only attempt store.
create schema if not exists codezero_private;

create table if not exists codezero_private.prisma_season_team_shares (
 organization_id uuid not null references public.organizations(id),
 owner_id uuid not null references public.profiles(id),
 attempt_id text not null references codezero_private.prisma_season_attempts(id) on delete cascade,
 granted_at timestamptz not null default now(),
 revoked_at timestamptz,
 primary key (organization_id,owner_id,attempt_id)
);
create index if not exists prisma_season_team_shares_owner on codezero_private.prisma_season_team_shares(owner_id,attempt_id);
alter table codezero_private.prisma_season_team_shares enable row level security;
revoke all on codezero_private.prisma_season_team_shares from public,anon,authenticated;
grant usage on schema codezero_private to service_role;
grant select,insert,update on codezero_private.prisma_season_team_shares to service_role;

create table if not exists codezero_private.prisma_season_team_access_audit (
 id bigint generated always as identity primary key,
 organization_id uuid not null,
 viewer_id uuid not null,
 owner_id uuid not null,
 attempt_id text not null,
 read_at timestamptz not null default now()
);
alter table codezero_private.prisma_season_team_access_audit enable row level security;
revoke all on codezero_private.prisma_season_team_access_audit from public,anon,authenticated;
grant select,insert on codezero_private.prisma_season_team_access_audit to service_role;

-- This function must be called ONLY by trusted server code supplying the session's actor.
-- In particular, an unrelated user cannot grant access to somebody else's attempt.
create or replace function public.prisma_season_team_share_manage(
 p_actor uuid,p_org uuid,p_attempt text,p_enable boolean
) returns boolean language plpgsql security invoker set search_path='' as $$
declare n integer;
begin
 if p_actor is null or p_org is null or p_attempt !~ '^[a-zA-Z0-9_-]{1,100}$' or p_enable is null
 then raise exception 'INVALID_SHARE' using errcode='22023'; end if;
 if not exists(select 1 from codezero_private.prisma_season_attempts a
    where a.id=p_attempt and a.owner_id=p_actor)
 then raise exception 'FORBIDDEN' using errcode='42501'; end if;
 if p_enable and not exists(
  select 1 from public.organization_memberships m join public.organizations o
   on o.id=m.organization_id and o.active
   join public.profiles p on p.id=m.user_id and p.status='active'
   where m.organization_id=p_org and m.user_id=p_actor and m.active
 ) then raise exception 'FORBIDDEN' using errcode='42501'; end if;
 if p_enable then
  insert into codezero_private.prisma_season_team_shares(organization_id,owner_id,attempt_id,granted_at,revoked_at)
  values(p_org,p_actor,p_attempt,now(),null)
  on conflict(organization_id,owner_id,attempt_id)
  do update set revoked_at=null,granted_at=now();
 else
  update codezero_private.prisma_season_team_shares set revoked_at=now()
  where organization_id=p_org and owner_id=p_actor and attempt_id=p_attempt and revoked_at is null;
 end if;
 return p_enable;
end $$;
revoke all on function public.prisma_season_team_share_manage(uuid,uuid,text,boolean) from public,anon,authenticated;
grant execute on function public.prisma_season_team_share_manage(uuid,uuid,text,boolean) to service_role;

create or replace function public.prisma_season_team_share_status(p_actor uuid,p_org uuid,p_attempt text)
returns boolean language sql stable security invoker set search_path='' as $$
 select exists (
  select 1 from codezero_private.prisma_season_team_shares s
  join codezero_private.prisma_season_attempts a on a.id=s.attempt_id and a.owner_id=s.owner_id
  where s.organization_id=p_org and s.owner_id=p_actor
    and s.attempt_id=p_attempt and s.revoked_at is null
 );
$$;
revoke all on function public.prisma_season_team_share_status(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.prisma_season_team_share_status(uuid,uuid,text) to service_role;

-- Rows are returned only after BOTH explicit owner sharing and current hierarchy
-- (or current org owner/admin) are verified. No future editorial content is returned.
-- Returned JSON is PRIVATE to the server, where it is replayed into a safe DTO.
-- p_check_only revalidates authorization after projection without returning raw runs.
create or replace function public.prisma_season_team_share_read(
 p_actor uuid,p_org uuid,p_member uuid,p_attempt text,p_check_only boolean default false
) returns jsonb language plpgsql volatile security invoker set search_path='' as $$
declare a codezero_private.prisma_season_attempts%rowtype; access_granted boolean;
begin
 if p_actor is null or p_member is null or p_actor=p_member or p_org is null
    or p_attempt !~ '^[a-zA-Z0-9_-]{1,100}$'
 then raise exception 'FORBIDDEN' using errcode='42501'; end if;
 select exists (
  select 1 from public.organizations o
   join public.organization_memberships viewer on viewer.organization_id=o.id and viewer.user_id=p_actor and viewer.active
   join public.organization_memberships member on member.organization_id=o.id and member.user_id=p_member and member.active
   join public.profiles vp on vp.id=p_actor and vp.status='active'
   join public.profiles mp on mp.id=p_member and mp.status='active'
   join codezero_private.prisma_season_team_shares share on share.organization_id=o.id
      and share.owner_id=p_member and share.attempt_id=p_attempt and share.revoked_at is null
      and (member.last_activated_at is null or share.granted_at >= member.last_activated_at)
   where o.id=p_org and o.active
     and viewer.role in ('owner','admin','manager','supervisor')
     and (
        viewer.role in ('owner','admin')
        or exists(select 1 from codezero_private.organization_access scope
          where scope.organization_id=o.id and scope.viewer_id=p_actor and scope.target_id=p_member)
     )
 ) into access_granted;
 if not access_granted then raise exception 'FORBIDDEN' using errcode='42501'; end if;
 select * into a from codezero_private.prisma_season_attempts
  where id=p_attempt and owner_id=p_member;
 if a.id is null then raise exception 'FORBIDDEN' using errcode='42501'; end if;
 if p_check_only then return jsonb_build_object('authorized',true,'revision',a.revision); end if;
 insert into codezero_private.prisma_season_team_access_audit(
   organization_id,viewer_id,owner_id,attempt_id
 ) values(p_org,p_actor,p_member,p_attempt);
 return jsonb_build_object(
   'attemptId',a.id,'ownerId',a.owner_id,'role',a.role,'experience',a.experience,
   'comparisonAuthorized',a.comparison_authorized,'revision',a.revision,'runs',a.runs
 );
end $$;
revoke all on function public.prisma_season_team_share_read(uuid,uuid,uuid,text,boolean) from public,anon,authenticated;
grant execute on function public.prisma_season_team_share_read(uuid,uuid,uuid,text,boolean) to service_role;

-- Enumerate only specifically shared attempt identifiers, never unconsented attempts.
-- Same active-manager/team authorization as share_read, with no raw commands.
create or replace function public.prisma_season_team_share_list(
 p_actor uuid,p_org uuid,p_member uuid,p_limit integer default 20
) returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare result jsonb;
begin
 if p_actor is null or p_member is null or p_actor=p_member or p_org is null then
  raise exception 'FORBIDDEN' using errcode='42501'; end if;
 if not exists(
  select 1 from public.organizations o
   join public.organization_memberships viewer on viewer.organization_id=o.id and viewer.user_id=p_actor and viewer.active
   join public.organization_memberships member on member.organization_id=o.id and member.user_id=p_member and member.active
   join public.profiles vp on vp.id=p_actor and vp.status='active'
   join public.profiles mp on mp.id=p_member and mp.status='active'
  where o.id=p_org and o.active and viewer.role in ('owner','admin','manager','supervisor')
    and (viewer.role in ('owner','admin') or exists(
      select 1 from codezero_private.organization_access a
       where a.organization_id=o.id and a.viewer_id=p_actor and a.target_id=p_member
    ))
 ) then raise exception 'FORBIDDEN' using errcode='42501'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'updatedAt',x.updated_at)
   order by x.updated_at desc),'[]'::jsonb) into result
 from (select a.id,a.updated_at from codezero_private.prisma_season_team_shares share
  join codezero_private.prisma_season_attempts a on a.id=share.attempt_id and a.owner_id=share.owner_id
  where share.organization_id=p_org and share.owner_id=p_member and share.revoked_at is null
    and exists(select 1 from public.organization_memberships m where m.organization_id=p_org and m.user_id=p_member
       and m.active and (m.last_activated_at is null or share.granted_at >= m.last_activated_at))
  order by a.updated_at desc limit least(greatest(coalesce(p_limit,20),1),20)) x;
 return result;
end $$;
revoke all on function public.prisma_season_team_share_list(uuid,uuid,uuid,integer) from public,anon,authenticated;
grant execute on function public.prisma_season_team_share_list(uuid,uuid,uuid,integer) to service_role;
