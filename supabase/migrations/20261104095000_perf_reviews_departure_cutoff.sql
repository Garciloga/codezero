-- Final HR access hardening for scheduled/effective company departures.
-- SECURITY DEFINER functions can bypass RLS so every public RPC guard needs
-- the same cutoff that protected direct table reads.
create or replace function codezero_private.perf_active_member(p_org uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select codezero_private.departure_access_allowed(p_org)
    and exists (
      select 1 from public.organization_memberships m
      where m.organization_id=p_org and m.user_id=(select auth.uid()) and m.active
    );
$$;

create or replace function codezero_private.perf_is_org_admin(p_org uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select codezero_private.perf_active_member(p_org) and exists (
    select 1 from public.organization_memberships m
    where m.organization_id=p_org and m.user_id=(select auth.uid())
      and m.role in ('owner','admin') and m.active);
$$;

create or replace function codezero_private.perf_is_leader(p_org uuid,p_target uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select codezero_private.perf_active_member(p_org) and exists (
    select 1 from codezero_private.organization_access a
    join public.organization_memberships target
      on target.organization_id=a.organization_id and target.user_id=a.target_id
     and target.active
    where a.organization_id=p_org and a.viewer_id=(select auth.uid())
      and a.target_id=p_target and a.can_manage and a.viewer_id<>p_target);
$$;

-- Narrow read-only peer discovery. A member can see active colleagues who share
-- one of their teams in the same organization and cycle; not a global directory.
create or replace function public.perf_peer_candidates(p_cycle uuid)
returns table(user_id uuid, display_name text)
language sql stable security definer set search_path = '' as $$
  select distinct other.user_id, other.display_name
  from public.perf_review_cycles c
  join public.organization_memberships actor
    on actor.organization_id = c.organization_id
   and actor.user_id = (select auth.uid())
   and actor.active
  join public.organization_team_members own_team
    on own_team.organization_id = c.organization_id
   and own_team.user_id = actor.user_id
  join public.organization_team_members team_member
    on team_member.organization_id = c.organization_id
   and team_member.team_id = own_team.team_id
   and team_member.user_id <> actor.user_id
  join public.organization_memberships other
    on other.organization_id = c.organization_id
   and other.user_id = team_member.user_id
   and other.active
  where codezero_private.departure_access_allowed(c.organization_id)
    and c.id = p_cycle and c.state = 'open' and c.includes_peers;
$$;
revoke all on function public.perf_peer_candidates(uuid) from public, anon;
grant execute on function public.perf_peer_candidates(uuid) to authenticated;

revoke all on function public.perf_peer_candidates(uuid) from public, anon;
grant execute on function public.perf_peer_candidates(uuid) to authenticated;
